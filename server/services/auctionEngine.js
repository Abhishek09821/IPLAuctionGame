const { query, withTransaction } = require('../config/db');
const autoManager = require('./autoManagerEngine');

const roomTimers = new Map();
let ioInstance = null;

async function ensureSchemaExtensions() {
  await query(`ALTER TABLE auction_rooms ADD COLUMN IF NOT EXISTS auto_advance BOOLEAN NOT NULL DEFAULT TRUE`);
  await query(`ALTER TABLE auction_rooms ADD COLUMN IF NOT EXISTS ai_fill BOOLEAN NOT NULL DEFAULT TRUE`);
  await query(`ALTER TABLE auction_rooms DROP CONSTRAINT IF EXISTS auction_rooms_auction_player_limit_check`);
  await query(`ALTER TABLE auction_rooms ADD CONSTRAINT auction_rooms_auction_player_limit_check CHECK (auction_player_limit BETWEEN 30 AND 300)`);
  await query(`ALTER TABLE teams ADD COLUMN IF NOT EXISTS is_auto BOOLEAN NOT NULL DEFAULT FALSE`);
  await query(`ALTER TABLE teams ADD COLUMN IF NOT EXISTS auto_profile JSONB`);
  await query(`
    CREATE TABLE IF NOT EXISTS room_messages (
      id SERIAL PRIMARY KEY,
      room_id UUID NOT NULL REFERENCES auction_rooms(id) ON DELETE CASCADE,
      user_id UUID REFERENCES users(id) ON DELETE SET NULL,
      sender_name VARCHAR(80) NOT NULL,
      team_short VARCHAR(10),
      team_color VARCHAR(16),
      message TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  await query(`CREATE INDEX IF NOT EXISTS idx_room_messages_room ON room_messages (room_id, created_at DESC)`);
}

function setIO(io) {
  ioInstance = io;
}

function roundMoney(val) {
  return Math.round(Number(val) * 100) / 100;
}

function clearRoomTimer(roomId) {
  const existing = roomTimers.get(roomId);
  if (existing) {
    clearTimeout(existing);
    roomTimers.delete(roomId);
  }
}

function scheduleRoomTimer(roomId, lotId, endsAt) {
  clearRoomTimer(roomId);
  if (!endsAt) return;
  const delayMs = Math.max(50, new Date(endsAt).getTime() - Date.now());
  const handle = setTimeout(async () => {
    roomTimers.delete(roomId);
    try {
      await resolveCurrentLot(roomId, lotId);
    } catch (err) {
      console.error(`Auto-resolve error for room ${roomId}:`, err);
    }
  }, delayMs);
  roomTimers.set(roomId, handle);
}

async function getFullRoomState(roomId, { includeInternal = false } = {}) {
  const roomRes = await query(
    `SELECT r.*, u.username AS host_username
     FROM auction_rooms r
     JOIN users u ON u.id = r.host_id
     WHERE r.id = $1`,
    [roomId]
  );
  const room = roomRes.rows[0];
  if (!room) return null;

  const teamsRes = await query(
    `SELECT t.*,
            COUNT(tr.id)::int AS purchased_count,
            COALESCE(JSON_AGG(
              JSON_BUILD_OBJECT(
                'id', p.id,
                'name', p.name,
                'country', p.country,
                'primary_role', p.primary_role,
                'secondary_role', p.secondary_role,
                'calculated_rating', p.calculated_rating,
                'rating_breakdown', p.rating_breakdown,
                'purchase_price', tr.purchase_price,
                'image_url', p.image_url,
                'status', p.status
              ) ORDER BY tr.purchased_at ASC
            ) FILTER (WHERE tr.id IS NOT NULL), '[]'::json) AS roster
     FROM teams t
     LEFT JOIN team_rosters tr ON tr.team_id = t.id
     LEFT JOIN players p ON p.id = tr.player_id
     WHERE t.room_id = $1
     GROUP BY t.id
     ORDER BY t.slot_index ASC`,
    [roomId]
  );

  const squadSize = room.squad_size;
  const minPrice = Number(room.min_base_price);
  const teams = teamsRes.rows.map((t) => {
    const remainingSlots = Math.max(0, squadSize - t.purchased_count);
    const reserveNeeded = Math.max(0, remainingSlots - 1) * minPrice;
    const maxBidAllowed = remainingSlots > 0 ? Math.max(0, roundMoney(Number(t.remaining_purse) - reserveNeeded)) : 0;
    const baseTeam = {
      ...t,
      remaining_purse: Number(t.remaining_purse),
      total_spent: Number(t.total_spent),
      initial_purse: Number(t.initial_purse),
      remaining_slots: remainingSlots,
      reserve_needed: roundMoney(reserveNeeded),
      max_bid_allowed: maxBidAllowed,
    };
    if (!includeInternal) {
      delete baseTeam.is_auto;
      delete baseTeam.auto_profile;
    }
    return baseTeam;
  });

  let currentLot = null;
  if (room.current_lot_id) {
    const lotRes = await query(
      `SELECT l.*,
              p.name, p.short_name, p.country, p.primary_role, p.secondary_role,
              p.batting_style, p.bowling_style, p.career_start, p.career_end,
              p.status AS player_status, p.image_url, p.calculated_rating,
              p.rating_confidence, p.rating_breakdown, p.data_source,
              bt.team_name AS current_bidder_name, bt.short_name AS current_bidder_short,
              bt.color AS current_bidder_color,
              (
                SELECT JSON_AGG(s ORDER BY CASE s.format WHEN 'IPL' THEN 1 WHEN 'T20I' THEN 2 WHEN 'Domestic T20' THEN 3 ELSE 4 END)
                FROM player_statistics s WHERE s.player_id = p.id
              ) AS stats
       FROM auction_lots l
       JOIN players p ON p.id = l.player_id
       LEFT JOIN teams bt ON bt.id = l.current_bidder_team_id
       WHERE l.id = $1`,
      [room.current_lot_id]
    );
    if (lotRes.rows[0]) {
      const bidsRes = await query(
        `SELECT b.*, t.team_name, t.short_name, t.color
         FROM bids b
         JOIN teams t ON t.id = b.team_id
         WHERE b.lot_id = $1
         ORDER BY b.created_at DESC, b.id DESC
         LIMIT 25`,
        [room.current_lot_id]
      );
      currentLot = {
        ...lotRes.rows[0],
        base_price: Number(lotRes.rows[0].base_price),
        current_bid: lotRes.rows[0].current_bid !== null ? Number(lotRes.rows[0].current_bid) : null,
        bids: bidsRes.rows.map((b) => ({ ...b, bid_amount: Number(b.bid_amount) })),
      };
    }
  }

  const lotsRes = await query(
    `SELECT l.id, l.player_id, l.base_price, l.status, l.winning_team_id, l.sold_price,
            l.auction_order, l.round_number,
            p.name, p.country, p.primary_role, p.calculated_rating, p.image_url,
            wt.team_name AS winning_team_name, wt.short_name AS winning_team_short, wt.color AS winning_team_color
     FROM auction_lots l
     JOIN players p ON p.id = l.player_id
     LEFT JOIN teams wt ON wt.id = l.winning_team_id
     WHERE l.room_id = $1
     ORDER BY l.auction_order ASC`,
    [roomId]
  );

  const eventsRes = await query(
    `SELECT * FROM auction_events WHERE room_id = $1 ORDER BY created_at DESC, id DESC LIMIT 30`,
    [roomId]
  );

  const messagesRes = await query(
    `SELECT id, room_id, user_id, sender_name, team_short, team_color, message, created_at
     FROM (
       SELECT * FROM room_messages WHERE room_id = $1 ORDER BY created_at DESC, id DESC LIMIT 60
     ) sub
     ORDER BY created_at ASC, id ASC`,
    [roomId]
  );

  const rawTeams = teamsRes.rows;
  const allSlotsFilled = rawTeams.length === 8 && teams.every((t) => t.purchased_count === squadSize);
  const totalSlotsRemaining = teams.reduce((acc, t) => acc + t.remaining_slots, 0);
  const humanJoinedTeams = rawTeams.filter((t) => Boolean(t.owner_id));
  const joinedCount = rawTeams.filter((t) => Boolean(t.owner_id) || Boolean(t.owner_display_name)).length;

  return {
    serverNow: Date.now(),
    room: {
      ...room,
      purse: Number(room.purse),
      min_base_price: Number(room.min_base_price),
      bid_increment: Number(room.bid_increment),
    },
    teams,
    currentLot,
    passedTeamIds: currentLot ? autoManager.getPassedTeamIds(roomId, currentLot.id) : [],
    lots: lotsRes.rows.map((l) => ({
      ...l,
      base_price: Number(l.base_price),
      sold_price: l.sold_price !== null ? Number(l.sold_price) : null,
    })),
    events: eventsRes.rows,
    messages: messagesRes.rows,
    checklist: {
      joinedCount,
      humanJoinedCount: humanJoinedTeams.length,
      allTeamsJoined: rawTeams.every((t) => Boolean(t.owner_id) || Boolean(t.owner_display_name)),
      allTeamsReady: rawTeams.every((t) => t.is_ready),
      allJoinedReady: humanJoinedTeams.every((t) => t.is_ready),
      poolCount: lotsRes.rows.length,
      pendingCount: lotsRes.rows.filter((l) => l.status === 'pending').length,
      soldCount: lotsRes.rows.filter((l) => l.status === 'sold').length,
      unsoldCount: lotsRes.rows.filter((l) => l.status === 'unsold').length,
      allSlotsFilled,
      totalSlotsRemaining,
      canFinalize: allSlotsFilled && !currentLot,
    },
  };
}

async function broadcastRoomState(roomId, extraEvent = null) {
  if (!ioInstance) return;
  const state = await getFullRoomState(roomId);
  if (!state) return;
  ioInstance.to(`room:${roomId}`).emit('auction:state', state);
  if (extraEvent) {
    ioInstance.to(`room:${roomId}`).emit(extraEvent.name, extraEvent.payload);
  }
}

async function introduceNextLot(roomId, actorUserId, { systemAdvance = false } = {}) {
  const result = await withTransaction(async (client) => {
    const { rows: rRows } = await client.query('SELECT * FROM auction_rooms WHERE id = $1 FOR UPDATE', [roomId]);
    const room = rRows[0];
    if (!room) throw new Error('Auction room not found');
    if (!systemAdvance && actorUserId && room.host_id !== actorUserId) {
      throw new Error('Only the host can introduce the next player');
    }
    if (!['live', 'paused'].includes(room.status)) {
      throw new Error('Auction must be live to introduce a player');
    }
    if (room.current_lot_id) {
      throw new Error('Resolve the current active player before introducing the next');
    }

    const { rows: nextLots } = await client.query(
      `SELECT l.*, p.name FROM auction_lots l
       JOIN players p ON p.id = l.player_id
       WHERE l.room_id = $1 AND l.status = 'pending'
       ORDER BY l.auction_order ASC
       LIMIT 1
       FOR UPDATE OF l`,
      [roomId]
    );

    if (!nextLots[0]) {
      return { finishedQueue: true };
    }

    const lot = nextLots[0];
    const endsAt = new Date(Date.now() + room.bid_timer_seconds * 1000);

    await client.query(
      `UPDATE auction_lots SET status = 'active', current_bid = NULL, current_bidder_team_id = NULL WHERE id = $1`,
      [lot.id]
    );
    await client.query(
      `UPDATE auction_rooms SET current_lot_id = $1, lot_ends_at = $2, paused_remaining_ms = NULL, status = 'live', updated_at = NOW() WHERE id = $3`,
      [lot.id, endsAt, roomId]
    );
    await client.query(
      `INSERT INTO auction_events (room_id, event_type, event_payload) VALUES ($1, 'LOT_STARTED', $2::jsonb)`,
      [roomId, JSON.stringify({ lotId: lot.id, playerName: lot.name, basePrice: Number(lot.base_price) })]
    );

    return { lotId: lot.id, endsAt, playerName: lot.name };
  });

  if (result.finishedQueue) {
    await broadcastRoomState(roomId, { name: 'auction:queue_empty', payload: { roomId } });
    return { finishedQueue: true };
  }

  scheduleRoomTimer(roomId, result.lotId, result.endsAt);
  await broadcastRoomState(roomId, {
    name: 'auction:lot_started',
    payload: { lotId: result.lotId, playerName: result.playerName },
  });
  autoManager.onLotActivated(roomId, result.lotId);
  return result;
}

async function startAuction(roomId, hostUserId) {
  await withTransaction(async (client) => {
    const { rows: rRows } = await client.query('SELECT * FROM auction_rooms WHERE id = $1 FOR UPDATE', [roomId]);
    const room = rRows[0];
    if (!room) throw new Error('Room not found');
    if (room.host_id !== hostUserId) throw new Error('Only the host can start the auction');
    if (room.status !== 'lobby') throw new Error('Auction has already started');

    const { rows: tRows } = await client.query('SELECT * FROM teams WHERE room_id = $1', [roomId]);
    if (tRows.length !== 8) {
      throw new Error('Room must have 8 franchise slots');
    }

    // Any other joined human owners (besides host's own team) must have marked Ready
    const otherUnreadyHumans = tRows.filter(
      (t) => t.owner_id && t.owner_id !== hostUserId && !t.is_ready
    );
    if (otherUnreadyHumans.length > 0) {
      throw new Error(
        `Waiting for joined owners to mark Ready: ${otherUnreadyHumans.map((t) => t.team_name).join(', ')}`
      );
    }

    // Auto-ready host's own claimed team if present
    await client.query(
      `UPDATE teams SET is_ready = TRUE WHERE room_id = $1 AND owner_id = $2`,
      [roomId, hostUserId]
    );

    const openSlotsCount = tRows.filter((t) => !t.owner_id).length;
    if (openSlotsCount > 0) {
      if (room.ai_fill === false) {
        throw new Error(`Waiting for ${openSlotsCount} more player(s) to join — or enable AI Fill Mode to start now`);
      }
      // Fill any remaining open franchise seats seamlessly with Smart AI managers
      await autoManager.assignOpenFranchiseManagers(client, roomId);
    }

    const { rows: lRows } = await client.query('SELECT COUNT(*)::int AS cnt FROM auction_lots WHERE room_id = $1', [roomId]);
    if (lRows[0].cnt < 1) {
      throw new Error('Select players for the auction pool before starting');
    }

    await client.query(`UPDATE auction_rooms SET status = 'live', updated_at = NOW() WHERE id = $1`, [roomId]);
    await client.query(
      `INSERT INTO auction_events (room_id, event_type, event_payload) VALUES ($1, 'AUCTION_STARTED', '{}'::jsonb)`,
      [roomId]
    );
  });

  return introduceNextLot(roomId, hostUserId);
}

async function shortenLotTimer(roomId, expectedLotId, newEndsAt) {
  const updated = await withTransaction(async (client) => {
    const { rows } = await client.query('SELECT * FROM auction_rooms WHERE id = $1 FOR UPDATE', [roomId]);
    const room = rows[0];
    if (!room || room.status !== 'live' || room.current_lot_id !== expectedLotId) return false;
    if (room.lot_ends_at && new Date(room.lot_ends_at).getTime() <= newEndsAt.getTime()) return false;
    await client.query(`UPDATE auction_rooms SET lot_ends_at = $1, updated_at = NOW() WHERE id = $2`, [
      newEndsAt,
      roomId,
    ]);
    return true;
  });
  if (updated) {
    scheduleRoomTimer(roomId, expectedLotId, newEndsAt);
    await broadcastRoomState(roomId);
  }
}

async function placeBid({ roomId, teamId, userId, requestedAmount = null, isAuto = false }) {
  const outcome = await withTransaction(async (client) => {
    const { rows: rRows } = await client.query('SELECT * FROM auction_rooms WHERE id = $1 FOR UPDATE', [roomId]);
    const room = rRows[0];
    if (!room) throw new Error('Auction room not found');
    if (room.status !== 'live') throw new Error('Auction is not currently live');
    if (!room.current_lot_id) throw new Error('No active player on the block');

    if (room.lot_ends_at && new Date(room.lot_ends_at).getTime() <= Date.now()) {
      throw new Error('Bidding time has expired for this player');
    }

    const { rows: lRows } = await client.query(
      `SELECT l.*, p.name AS player_name
       FROM auction_lots l
       JOIN players p ON p.id = l.player_id
       WHERE l.id = $1 FOR UPDATE`,
      [room.current_lot_id]
    );
    const lot = lRows[0];
    if (!lot || lot.status !== 'active') throw new Error('Current lot is no longer active');

    const { rows: tRows } = await client.query('SELECT * FROM teams WHERE id = $1 FOR UPDATE', [teamId]);
    const team = tRows[0];
    if (!team || team.room_id !== roomId) throw new Error('Team not found in this room');
    if (isAuto) {
      if (!team.is_auto) throw new Error('Unauthorized automated bid');
    } else if (team.owner_id !== userId) {
      throw new Error('Unauthorized: you can only bid for your own team');
    }

    if (lot.current_bidder_team_id === team.id) {
      throw new Error('Your team already holds the highest bid');
    }

    const minRequiredBid =
      lot.current_bid === null
        ? roundMoney(lot.base_price)
        : roundMoney(Number(lot.current_bid) + Number(room.bid_increment));

    const bidAmount =
      requestedAmount !== null && requestedAmount !== undefined
        ? roundMoney(requestedAmount)
        : minRequiredBid;

    if (bidAmount < minRequiredBid) {
      throw new Error(`Bid must be at least ₹${minRequiredBid.toFixed(2)} Cr`);
    }

    const { rows: rosterCountRows } = await client.query(
      'SELECT COUNT(*)::int AS cnt FROM team_rosters WHERE team_id = $1',
      [team.id]
    );
    const purchasedCount = rosterCountRows[0].cnt;
    const remainingSlots = room.squad_size - purchasedCount;
    if (remainingSlots <= 0) {
      throw new Error(`Your squad is already full (${room.squad_size}/${room.squad_size})`);
    }

    const minReserve = roundMoney(Math.max(0, remainingSlots - 1) * Number(room.min_base_price));
    const maxAllowed = roundMoney(Number(team.remaining_purse) - minReserve);

    if (bidAmount > Number(team.remaining_purse)) {
      throw new Error(`Insufficient purse: ₹${Number(team.remaining_purse).toFixed(2)} Cr remaining`);
    }
    if (bidAmount > maxAllowed) {
      throw new Error(
        `Max allowed bid is ₹${maxAllowed.toFixed(2)} Cr (must reserve ₹${minReserve.toFixed(2)} Cr for ${remainingSlots - 1} remaining slots)`
      );
    }

    await client.query(
      `UPDATE auction_lots SET current_bid = $1, current_bidder_team_id = $2 WHERE id = $3`,
      [bidAmount, team.id, lot.id]
    );
    await client.query(
      `INSERT INTO bids (lot_id, room_id, team_id, bid_amount) VALUES ($1, $2, $3, $4)`,
      [lot.id, roomId, team.id, bidAmount]
    );

    // Anti-sniping extension
    let newEndsAt = room.lot_ends_at ? new Date(room.lot_ends_at) : new Date(Date.now() + room.bid_timer_seconds * 1000);
    const remainingMs = newEndsAt.getTime() - Date.now();
    const antiSnipeMs = Number(room.anti_snipe_seconds) * 1000;
    let extended = false;
    if (antiSnipeMs > 0 && remainingMs < antiSnipeMs) {
      newEndsAt = new Date(Date.now() + antiSnipeMs);
      extended = true;
      await client.query(`UPDATE auction_rooms SET lot_ends_at = $1, updated_at = NOW() WHERE id = $2`, [
        newEndsAt,
        roomId,
      ]);
    }

    await client.query(
      `INSERT INTO auction_events (room_id, event_type, event_payload) VALUES ($1, 'BID_PLACED', $2::jsonb)`,
      [
        roomId,
        JSON.stringify({
          lotId: lot.id,
          playerName: lot.player_name,
          teamId: team.id,
          teamName: team.team_name,
          shortName: team.short_name,
          bidAmount,
          extended,
        }),
      ]
    );

    return {
      lotId: lot.id,
      playerName: lot.player_name,
      teamId: team.id,
      teamName: team.team_name,
      shortName: team.short_name,
      bidAmount,
      endsAt: newEndsAt,
      extended,
    };
  });

  scheduleRoomTimer(roomId, outcome.lotId, outcome.endsAt);
  await broadcastRoomState(roomId, { name: 'auction:bid', payload: outcome });
  autoManager.onBidPlaced(roomId, outcome.lotId);
  return outcome;
}

async function resolveCurrentLot(roomId, expectedLotId = null, hostOverrideUserId = null) {
  const resolution = await withTransaction(async (client) => {
    const { rows: rRows } = await client.query('SELECT * FROM auction_rooms WHERE id = $1 FOR UPDATE', [roomId]);
    const room = rRows[0];
    if (!room || !room.current_lot_id) return null;
    if (expectedLotId && room.current_lot_id !== expectedLotId) return null;
    if (hostOverrideUserId && room.host_id !== hostOverrideUserId) {
      throw new Error('Only the host can manually close a lot');
    }

    const { rows: lRows } = await client.query(
      `SELECT l.*, p.name AS player_name
       FROM auction_lots l
       JOIN players p ON p.id = l.player_id
       WHERE l.id = $1 FOR UPDATE`,
      [room.current_lot_id]
    );
    const lot = lRows[0];
    if (!lot || lot.status !== 'active') return null;

    clearRoomTimer(roomId);

    let resultPayload;
    if (lot.current_bidder_team_id && lot.current_bid !== null) {
      const soldPrice = roundMoney(lot.current_bid);
      const { rows: tRows } = await client.query('SELECT * FROM teams WHERE id = $1 FOR UPDATE', [
        lot.current_bidder_team_id,
      ]);
      const winner = tRows[0];
      if (!winner || Number(winner.remaining_purse) < soldPrice) {
        throw new Error('Winning team failed final purse verification');
      }

      await client.query(
        `INSERT INTO team_rosters (room_id, team_id, player_id, purchase_price, lot_id)
         VALUES ($1, $2, $3, $4, $5)`,
        [roomId, winner.id, lot.player_id, soldPrice, lot.id]
      );
      await client.query(
        `UPDATE teams
         SET remaining_purse = remaining_purse - $1, total_spent = total_spent + $1
         WHERE id = $2`,
        [soldPrice, winner.id]
      );
      await client.query(
        `UPDATE auction_lots
         SET status = 'sold', winning_team_id = $1, sold_price = $2
         WHERE id = $3`,
        [winner.id, soldPrice, lot.id]
      );

      resultPayload = {
        outcome: 'sold',
        lotId: lot.id,
        playerId: lot.player_id,
        playerName: lot.player_name,
        winningTeamId: winner.id,
        winningTeamName: winner.team_name,
        winningTeamShort: winner.short_name,
        soldPrice,
      };
      await client.query(
        `INSERT INTO auction_events (room_id, event_type, event_payload) VALUES ($1, 'LOT_SOLD', $2::jsonb)`,
        [roomId, JSON.stringify(resultPayload)]
      );
    } else {
      await client.query(`UPDATE auction_lots SET status = 'unsold' WHERE id = $1`, [lot.id]);
      resultPayload = {
        outcome: 'unsold',
        lotId: lot.id,
        playerId: lot.player_id,
        playerName: lot.player_name,
      };
      await client.query(
        `INSERT INTO auction_events (room_id, event_type, event_payload) VALUES ($1, 'LOT_UNSOLD', $2::jsonb)`,
        [roomId, JSON.stringify(resultPayload)]
      );
    }

    await client.query(
      `UPDATE auction_rooms SET current_lot_id = NULL, lot_ends_at = NULL, paused_remaining_ms = NULL, updated_at = NOW() WHERE id = $1`,
      [roomId]
    );
    return resultPayload;
  });

  if (resolution) {
    await broadcastRoomState(roomId, { name: 'auction:lot_resolved', payload: resolution });
    autoManager.onLotResolved(roomId);
  }
  return resolution;
}

async function pauseAuction(roomId, hostUserId) {
  autoManager.clearRoomAutoState(roomId);
  await withTransaction(async (client) => {
    const { rows } = await client.query('SELECT * FROM auction_rooms WHERE id = $1 FOR UPDATE', [roomId]);
    const room = rows[0];
    if (!room) throw new Error('Room not found');
    if (room.host_id !== hostUserId) throw new Error('Only host can pause');
    if (room.status !== 'live') throw new Error('Auction is not live');

    const remMs = room.lot_ends_at ? Math.max(1000, new Date(room.lot_ends_at).getTime() - Date.now()) : null;
    clearRoomTimer(roomId);
    await client.query(
      `UPDATE auction_rooms SET status = 'paused', paused_remaining_ms = $1, lot_ends_at = NULL, updated_at = NOW() WHERE id = $2`,
      [remMs, roomId]
    );
    await client.query(
      `INSERT INTO auction_events (room_id, event_type, event_payload) VALUES ($1, 'AUCTION_PAUSED', '{}'::jsonb)`,
      [roomId]
    );
  });
  await broadcastRoomState(roomId);
}

async function resumeAuction(roomId, hostUserId) {
  const res = await withTransaction(async (client) => {
    const { rows } = await client.query('SELECT * FROM auction_rooms WHERE id = $1 FOR UPDATE', [roomId]);
    const room = rows[0];
    if (!room) throw new Error('Room not found');
    if (room.host_id !== hostUserId) throw new Error('Only host can resume');
    if (room.status !== 'paused') throw new Error('Auction is not paused');

    let endsAt = null;
    if (room.current_lot_id) {
      const ms = room.paused_remaining_ms || room.bid_timer_seconds * 1000;
      endsAt = new Date(Date.now() + ms);
    }
    await client.query(
      `UPDATE auction_rooms SET status = 'live', lot_ends_at = $1, paused_remaining_ms = NULL, updated_at = NOW() WHERE id = $2`,
      [endsAt, roomId]
    );
    await client.query(
      `INSERT INTO auction_events (room_id, event_type, event_payload) VALUES ($1, 'AUCTION_RESUMED', '{}'::jsonb)`,
      [roomId]
    );
    return { lotId: room.current_lot_id, endsAt };
  });

  if (res.lotId && res.endsAt) {
    scheduleRoomTimer(roomId, res.lotId, res.endsAt);
  }
  await broadcastRoomState(roomId);
  if (res.lotId) {
    autoManager.onLotActivated(roomId, res.lotId);
  }
}

async function startRound2Unsold(roomId, hostUserId) {
  const count = await withTransaction(async (client) => {
    const { rows } = await client.query('SELECT * FROM auction_rooms WHERE id = $1 FOR UPDATE', [roomId]);
    const room = rows[0];
    if (!room) throw new Error('Room not found');
    if (room.host_id !== hostUserId) throw new Error('Only host can re-auction unsold players');
    if (room.current_lot_id) throw new Error('Finish the active lot first');

    const nextRound = room.round_number + 1;
    const upd = await client.query(
      `UPDATE auction_lots
       SET status = 'pending', current_bid = NULL, current_bidder_team_id = NULL, round_number = $1
       WHERE room_id = $2 AND status = 'unsold'
       RETURNING id`,
      [nextRound, roomId]
    );
    if (upd.rows.length === 0) throw new Error('No unsold players available for Round 2');

    await client.query(
      `UPDATE auction_rooms SET round_number = $1, status = 'live', updated_at = NOW() WHERE id = $2`,
      [nextRound, roomId]
    );
    await client.query(
      `INSERT INTO auction_events (room_id, event_type, event_payload) VALUES ($1, 'ROUND_2_STARTED', $2::jsonb)`,
      [roomId, JSON.stringify({ round: nextRound, count: upd.rows.length })]
    );
    return upd.rows.length;
  });

  await broadcastRoomState(roomId);
  return count;
}

async function nominateExtraPlayers(roomId, hostUserId, playerIds) {
  const added = await withTransaction(async (client) => {
    const { rows } = await client.query('SELECT * FROM auction_rooms WHERE id = $1 FOR UPDATE', [roomId]);
    const room = rows[0];
    if (!room) throw new Error('Room not found');
    if (room.host_id !== hostUserId) throw new Error('Only host can nominate additional players');

    const maxOrderRes = await client.query(
      'SELECT COALESCE(MAX(auction_order), 0)::int AS max_order FROM auction_lots WHERE room_id = $1',
      [roomId]
    );
    let order = maxOrderRes.rows[0].max_order + 1;
    let count = 0;

    for (const pid of playerIds) {
      const pRes = await client.query('SELECT id, base_price FROM players WHERE id = $1', [pid]);
      if (!pRes.rows[0]) continue;
      const base = Math.max(Number(room.min_base_price), Number(pRes.rows[0].base_price));
      const ins = await client.query(
        `INSERT INTO auction_lots (room_id, player_id, base_price, status, auction_order, round_number)
         VALUES ($1, $2, $3, 'pending', $4, $5)
         ON CONFLICT (room_id, player_id) DO NOTHING
         RETURNING id`,
        [roomId, pid, base, order, room.round_number]
      );
      if (ins.rows.length > 0) {
        order++;
        count++;
      }
    }
    if (count > 0) {
      await client.query(
        `INSERT INTO auction_events (room_id, event_type, event_payload) VALUES ($1, 'EXTRA_PLAYERS_NOMINATED', $2::jsonb)`,
        [roomId, JSON.stringify({ count })]
      );
    }
    return count;
  });

  await broadcastRoomState(roomId);
  return added;
}

async function toggleAutoAdvance(roomId, hostUserId, enabled) {
  await withTransaction(async (client) => {
    const { rows } = await client.query('SELECT * FROM auction_rooms WHERE id = $1 FOR UPDATE', [roomId]);
    const room = rows[0];
    if (!room) throw new Error('Room not found');
    if (room.host_id !== hostUserId) throw new Error('Only host can change room pacing');
    const nextVal = enabled !== undefined ? Boolean(enabled) : !room.auto_advance;
    await client.query(`UPDATE auction_rooms SET auto_advance = $1, updated_at = NOW() WHERE id = $2`, [
      nextVal,
      roomId,
    ]);
  });
  await broadcastRoomState(roomId);
}

async function toggleAiFill(roomId, hostUserId, enabled) {
  await withTransaction(async (client) => {
    const { rows } = await client.query('SELECT * FROM auction_rooms WHERE id = $1 FOR UPDATE', [roomId]);
    const room = rows[0];
    if (!room) throw new Error('Room not found');
    if (room.host_id !== hostUserId) throw new Error('Only host can change AI mode');
    if (room.status !== 'lobby') throw new Error('AI mode can only be changed in lobby');
    const nextVal = enabled !== undefined ? Boolean(enabled) : !room.ai_fill;
    await client.query(`UPDATE auction_rooms SET ai_fill = $1, updated_at = NOW() WHERE id = $2`, [
      nextVal,
      roomId,
    ]);
  });
  await broadcastRoomState(roomId);
}

async function postChatMessage({ roomId, userId, username, message }) {
  const clean = String(message || '').trim().slice(0, 400);
  if (!clean) throw new Error('Message cannot be empty');

  const { rows: teamRows } = await query(
    `SELECT owner_display_name, short_name, color FROM teams WHERE room_id = $1 AND owner_id = $2 LIMIT 1`,
    [roomId, userId]
  );
  const team = teamRows[0];
  const senderName = (team?.owner_display_name || username || 'Owner').trim();

  const { rows } = await query(
    `INSERT INTO room_messages (room_id, user_id, sender_name, team_short, team_color, message)
     VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING *`,
    [roomId, userId, senderName, team?.short_name || 'HOST', team?.color || '#15803D', clean]
  );
  const saved = rows[0];
  if (ioInstance) {
    ioInstance.to(`room:${roomId}`).emit('room:chat_message', saved);
  }
  return saved;
}

async function finalizeAuction(roomId, hostUserId) {
  autoManager.clearRoomAutoState(roomId);
  await withTransaction(async (client) => {
    const { rows: rRows } = await client.query('SELECT * FROM auction_rooms WHERE id = $1 FOR UPDATE', [roomId]);
    const room = rRows[0];
    if (!room) throw new Error('Room not found');
    if (room.host_id !== hostUserId) throw new Error('Only host can finalize the auction');
    if (room.current_lot_id) throw new Error('Resolve the active player first');

    const { rows: teams } = await client.query(
      `SELECT t.id, t.team_name, t.remaining_purse, COUNT(tr.id)::int AS cnt
       FROM teams t
       LEFT JOIN team_rosters tr ON tr.team_id = t.id
       WHERE t.room_id = $1
       GROUP BY t.id`,
      [roomId]
    );
    if (teams.length !== 8) throw new Error('Room must have 8 teams');
    const incomplete = teams.filter((t) => t.cnt !== room.squad_size);
    if (incomplete.length > 0) {
      throw new Error(
        `Cannot finalize: ${incomplete.map((t) => `${t.team_name} (${t.cnt}/${room.squad_size})`).join(', ')} do not have ${room.squad_size} players`
      );
    }

    await client.query(`UPDATE auction_rooms SET status = 'xi_selection', updated_at = NOW() WHERE id = $1`, [roomId]);
    await client.query(
      `INSERT INTO auction_events (room_id, event_type, event_payload) VALUES ($1, 'AUCTION_FINALIZED', '{}'::jsonb)`,
      [roomId]
    );
  });

  await autoManager.submitAutoPlayingXIs(roomId);
  await broadcastRoomState(roomId);
}

async function restoreActiveTimers() {
  const { rows } = await query(
    `SELECT id, current_lot_id, lot_ends_at FROM auction_rooms WHERE status = 'live' AND current_lot_id IS NOT NULL`
  );
  for (const r of rows) {
    if (r.lot_ends_at) {
      scheduleRoomTimer(r.id, r.current_lot_id, r.lot_ends_at);
      autoManager.onLotActivated(r.id, r.current_lot_id);
    }
  }
  if (rows.length > 0) {
    console.log(`Restored ${rows.length} active auction timer(s).`);
  }
}

autoManager.bindEngineHooks({
  getFullRoomState: (rid) => getFullRoomState(rid, { includeInternal: true }),
  broadcastRoomState,
  placeBid,
  introduceNextLot,
  shortenLotTimer,
});

module.exports = {
  setIO,
  ensureSchemaExtensions,
  getFullRoomState,
  broadcastRoomState,
  startAuction,
  introduceNextLot,
  placeBid,
  resolveCurrentLot,
  pauseAuction,
  resumeAuction,
  toggleAutoAdvance,
  toggleAiFill,
  postChatMessage,
  startRound2Unsold,
  nominateExtraPlayers,
  finalizeAuction,
  restoreActiveTimers,
  markTeamPassed: autoManager.markTeamPassed,
};

