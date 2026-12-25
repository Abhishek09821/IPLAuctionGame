const { query, withTransaction } = require('../config/db');
const autoManager = require('./autoManagerEngine');

const roomTimers = new Map();
let ioInstance = null;

const WAIT_FOR_FIRST_BID_MS = 10000;   // 10s quiet wait before final call timer starts
const FINAL_CALL_NO_BID_MS = 30000;    // 30s final call countdown if nobody bids in the 10s wait

async function ensureSchemaExtensions() {
  await query(`ALTER TABLE players ADD COLUMN IF NOT EXISTS is_legend BOOLEAN NOT NULL DEFAULT FALSE`);
  await query(`ALTER TABLE players ADD COLUMN IF NOT EXISTS nickname VARCHAR(80)`);
  await query(`ALTER TABLE auction_rooms ADD COLUMN IF NOT EXISTS auto_advance BOOLEAN NOT NULL DEFAULT TRUE`);
  await query(`ALTER TABLE auction_rooms ADD COLUMN IF NOT EXISTS ai_fill BOOLEAN NOT NULL DEFAULT TRUE`);
  await query(`ALTER TABLE auction_rooms ADD COLUMN IF NOT EXISTS is_auto_room BOOLEAN NOT NULL DEFAULT FALSE`);
  await query(`ALTER TABLE auction_rooms ADD COLUMN IF NOT EXISTS timer_phase VARCHAR(16) NOT NULL DEFAULT 'idle'`);
  await query(`ALTER TABLE auction_rooms DROP CONSTRAINT IF EXISTS auction_rooms_status_check`);
  await query(`ALTER TABLE auction_rooms ADD CONSTRAINT auction_rooms_status_check CHECK (status IN ('lobby', 'live', 'paused', 'round1_done', 'completed', 'xi_selection', 'voting', 'xi_locked', 'finished'))`);
  await query(`ALTER TABLE auction_rooms DROP CONSTRAINT IF EXISTS auction_rooms_auction_player_limit_check`);
  await query(`ALTER TABLE auction_rooms ADD CONSTRAINT auction_rooms_auction_player_limit_check CHECK (auction_player_limit BETWEEN 30 AND 300)`);
  await query(`ALTER TABLE teams ADD COLUMN IF NOT EXISTS is_auto BOOLEAN NOT NULL DEFAULT FALSE`);
  await query(`ALTER TABLE teams ADD COLUMN IF NOT EXISTS auto_profile JSONB`);
  await query(`ALTER TABLE team_ratings ADD COLUMN IF NOT EXISTS rating_avg NUMERIC(5, 2) NOT NULL DEFAULT 0`);
  await query(`ALTER TABLE team_ratings ADD COLUMN IF NOT EXISTS vote_count INTEGER NOT NULL DEFAULT 0`);
  await query(`ALTER TABLE team_ratings ADD COLUMN IF NOT EXISTS vote_score NUMERIC(6, 2) NOT NULL DEFAULT 0`);
  await query(`ALTER TABLE team_ratings ADD COLUMN IF NOT EXISTS combined_score NUMERIC(6, 2) NOT NULL DEFAULT 0`);
  await query(`ALTER TABLE team_ratings ADD COLUMN IF NOT EXISTS qualification_stage VARCHAR(32) NOT NULL DEFAULT 'group'`);
  await query(`ALTER TABLE team_ratings ALTER COLUMN final_score TYPE NUMERIC(6, 2)`);
  await query(`
    CREATE TABLE IF NOT EXISTS xi_votes (
      id SERIAL PRIMARY KEY,
      room_id UUID NOT NULL REFERENCES auction_rooms(id) ON DELETE CASCADE,
      voter_team_id UUID NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
      category VARCHAR(32) NOT NULL CHECK (category IN ('opening_pair', 'middle_order', 'all_rounders', 'spinners', 'pace_attack')),
      voted_team_id UUID NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      CHECK (voter_team_id <> voted_team_id),
      UNIQUE (room_id, voter_team_id, category)
    )
  `);
  await query(`CREATE INDEX IF NOT EXISTS idx_xi_votes_room ON xi_votes (room_id, category)`);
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

function scheduleRoomTimer(roomId, lotId, endsAt, phase = 'bidding') {
  clearRoomTimer(roomId);
  if (!endsAt) return;
  const delayMs = Math.max(50, new Date(endsAt).getTime() - Date.now());
  const handle = setTimeout(async () => {
    roomTimers.delete(roomId);
    try {
      if (phase === 'waiting') {
        await startFinalCallTimer(roomId, lotId);
      } else {
        await resolveCurrentLot(roomId, lotId);
      }
    } catch (err) {
      console.error(`Auto-timer (${phase}) error for room ${roomId}:`, err);
    }
  }, delayMs);
  roomTimers.set(roomId, handle);
}

/**
 * After 10 seconds with zero bids on a newly introduced lot, transitions from 'waiting'
 * into a 30-second 'final_call' countdown. If nobody bids in those 30s, player goes UNSOLD.
 */
async function startFinalCallTimer(roomId, expectedLotId) {
  const transitioned = await withTransaction(async (client) => {
    const { rows: rRows } = await client.query('SELECT * FROM auction_rooms WHERE id = $1 FOR UPDATE', [roomId]);
    const room = rRows[0];
    if (!room || room.status !== 'live' || room.current_lot_id !== expectedLotId) return null;
    if (room.timer_phase !== 'waiting') return null;

    const { rows: lRows } = await client.query('SELECT * FROM auction_lots WHERE id = $1 FOR UPDATE', [expectedLotId]);
    const lot = lRows[0];
    if (!lot || lot.status !== 'active' || lot.current_bid !== null) return null;

    const finalCallEndsAt = new Date(Date.now() + FINAL_CALL_NO_BID_MS);
    await client.query(
      `UPDATE auction_rooms SET timer_phase = 'final_call', lot_ends_at = $1, updated_at = NOW() WHERE id = $2`,
      [finalCallEndsAt, roomId]
    );
    await client.query(
      `INSERT INTO auction_events (room_id, event_type, event_payload) VALUES ($1, 'FINAL_CALL_STARTED', $2::jsonb)`,
      [roomId, JSON.stringify({ lotId: expectedLotId, durationSec: 30 })]
    );
    return { lotId: expectedLotId, endsAt: finalCallEndsAt };
  });

  if (transitioned) {
    scheduleRoomTimer(roomId, transitioned.lotId, transitioned.endsAt, 'final_call');
    await broadcastRoomState(roomId, {
      name: 'auction:final_call',
      payload: { lotId: transitioned.lotId, endsAt: transitioned.endsAt, durationSec: 30 },
    });
  }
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
                'is_legend', p.is_legend,
                'nickname', p.nickname,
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
      is_auto_mode: Boolean(t.is_auto),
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
              p.status AS player_status, p.image_url, p.is_legend, p.nickname, p.calculated_rating,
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
            p.name, p.country, p.primary_role, p.is_legend, p.nickname, p.calculated_rating, p.image_url,
            wt.team_name AS winning_team_name, wt.short_name AS winning_team_short, wt.color AS winning_team_color
     FROM auction_lots l
     JOIN players p ON p.id = l.player_id
     LEFT JOIN teams wt ON wt.id = l.winning_team_id
     WHERE l.room_id = $1
     ORDER BY l.auction_order ASC`,
    [roomId]
  );

  const votesRes = await query(
    `SELECT voter_team_id, category, voted_team_id FROM xi_votes WHERE room_id = $1`,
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
    votes: votesRes.rows,
    checklist: {
      joinedCount,
      humanJoinedCount: humanJoinedTeams.length,
      allTeamsJoined: rawTeams.every((t) => Boolean(t.owner_id) || Boolean(t.owner_display_name)),
      allTeamsReady: rawTeams.every((t) => t.is_ready),
      allJoinedReady: humanJoinedTeams.every((t) => t.is_ready),
      poolCount: lotsRes.rows.length,
      legendCount: lotsRes.rows.filter((l) => l.is_legend).length,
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
    // New lot starts in 'waiting' phase (NO bidding countdown yet — waits 10s for first bid, then 30s final call!)
    const waitEndsAt = new Date(Date.now() + WAIT_FOR_FIRST_BID_MS);

    await client.query(
      `UPDATE auction_lots SET status = 'active', current_bid = NULL, current_bidder_team_id = NULL WHERE id = $1`,
      [lot.id]
    );
    await client.query(
      `UPDATE auction_rooms SET current_lot_id = $1, lot_ends_at = $2, timer_phase = 'waiting', paused_remaining_ms = NULL, status = 'live', updated_at = NOW() WHERE id = $3`,
      [lot.id, waitEndsAt, roomId]
    );
    await client.query(
      `INSERT INTO auction_events (room_id, event_type, event_payload) VALUES ($1, 'LOT_STARTED', $2::jsonb)`,
      [roomId, JSON.stringify({ lotId: lot.id, playerName: lot.name, basePrice: Number(lot.base_price), timerPhase: 'waiting' })]
    );

    return { lotId: lot.id, endsAt: waitEndsAt, playerName: lot.name };
  });

  if (result.finishedQueue) {
    await broadcastRoomState(roomId, { name: 'auction:queue_empty', payload: { roomId } });
    return { finishedQueue: true };
  }

  scheduleRoomTimer(roomId, result.lotId, result.endsAt, 'waiting');
  await broadcastRoomState(roomId, {
    name: 'auction:lot_started',
    payload: { lotId: result.lotId, playerName: result.playerName, timerPhase: 'waiting' },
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

async function shortenLotTimer(roomId, expectedLotId, newEndsAt, forcePhase = null) {
  const updated = await withTransaction(async (client) => {
    const { rows } = await client.query('SELECT * FROM auction_rooms WHERE id = $1 FOR UPDATE', [roomId]);
    const room = rows[0];
    if (!room || room.status !== 'live' || room.current_lot_id !== expectedLotId) return null;
    if (!forcePhase && room.lot_ends_at && new Date(room.lot_ends_at).getTime() <= newEndsAt.getTime()) return null;
    const nextPhase = forcePhase || room.timer_phase || 'bidding';
    await client.query(`UPDATE auction_rooms SET lot_ends_at = $1, timer_phase = $2, updated_at = NOW() WHERE id = $3`, [
      newEndsAt,
      nextPhase,
      roomId,
    ]);
    return { nextPhase };
  });
  if (updated) {
    scheduleRoomTimer(roomId, expectedLotId, newEndsAt, updated.nextPhase);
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

    if (room.timer_phase !== 'waiting' && room.lot_ends_at && new Date(room.lot_ends_at).getTime() <= Date.now()) {
      throw new Error('Bidding time has expired for this player');
    }

    const { rows: lRows } = await client.query(
      `SELECT l.*,
              p.name AS player_name, p.country, p.primary_role, p.is_legend, p.nickname,
              p.calculated_rating, p.image_url, p.career_start, p.career_end
       FROM auction_lots l
       JOIN players p ON p.id = l.player_id
       WHERE l.id = $1 FOR UPDATE OF l`,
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

    const isOpeningBid = lot.current_bid === null;

    await client.query(
      `UPDATE auction_lots SET current_bid = $1, current_bidder_team_id = $2 WHERE id = $3`,
      [bidAmount, team.id, lot.id]
    );
    await client.query(
      `INSERT INTO bids (lot_id, room_id, team_id, bid_amount) VALUES ($1, $2, $3, $4)`,
      [lot.id, roomId, team.id, bidAmount]
    );

    // Bid-triggered timer: opening bid STARTS the bidding countdown; subsequent bids extend when running low
    let newEndsAt;
    let extended = false;
    if (isOpeningBid || room.timer_phase !== 'bidding') {
      const startSec = Math.max(10, Number(room.bid_timer_seconds) || 15);
      newEndsAt = new Date(Date.now() + startSec * 1000);
      await client.query(
        `UPDATE auction_rooms SET timer_phase = 'bidding', lot_ends_at = $1, updated_at = NOW() WHERE id = $2`,
        [newEndsAt, roomId]
      );
    } else {
      newEndsAt = room.lot_ends_at ? new Date(room.lot_ends_at) : new Date(Date.now() + room.bid_timer_seconds * 1000);
      const remainingMs = newEndsAt.getTime() - Date.now();
      const antiSnipeMs = Math.max(6000, Number(room.anti_snipe_seconds || 0) * 1000);
      if (remainingMs < antiSnipeMs) {
        newEndsAt = new Date(Date.now() + antiSnipeMs);
        extended = true;
        await client.query(`UPDATE auction_rooms SET timer_phase = 'bidding', lot_ends_at = $1, updated_at = NOW() WHERE id = $2`, [
          newEndsAt,
          roomId,
        ]);
      }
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

  scheduleRoomTimer(roomId, outcome.lotId, outcome.endsAt, 'bidding');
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
      `SELECT l.*,
              p.name AS player_name, p.country, p.primary_role, p.is_legend, p.nickname,
              p.calculated_rating, p.image_url, p.career_start, p.career_end
       FROM auction_lots l
       JOIN players p ON p.id = l.player_id
       WHERE l.id = $1 FOR UPDATE OF l`,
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
        playerImage: lot.image_url,
        country: lot.country,
        primaryRole: lot.primary_role,
        isLegend: Boolean(lot.is_legend),
        nickname: lot.is_legend ? (lot.nickname || null) : null,
        calculatedRating: lot.calculated_rating !== null ? Number(lot.calculated_rating) : null,
        careerStart: lot.career_start,
        careerEnd: lot.career_end,
        winningTeamId: winner.id,
        winningTeamName: winner.team_name,
        winningTeamShort: winner.short_name,
        winningTeamColor: winner.color,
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
        playerImage: lot.image_url,
        country: lot.country,
        primaryRole: lot.primary_role,
        isLegend: Boolean(lot.is_legend),
        nickname: lot.is_legend ? (lot.nickname || null) : null,
        calculatedRating: lot.calculated_rating !== null ? Number(lot.calculated_rating) : null,
        careerStart: lot.career_start,
        careerEnd: lot.career_end,
      };
      await client.query(
        `INSERT INTO auction_events (room_id, event_type, event_payload) VALUES ($1, 'LOT_UNSOLD', $2::jsonb)`,
        [roomId, JSON.stringify(resultPayload)]
      );
    }

    await client.query(
      `UPDATE auction_rooms SET current_lot_id = NULL, lot_ends_at = NULL, timer_phase = 'idle', paused_remaining_ms = NULL, updated_at = NOW() WHERE id = $1`,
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
    return { lotId: room.current_lot_id, endsAt, phase: room.timer_phase || 'bidding' };
  });

  if (res.lotId && res.endsAt) {
    scheduleRoomTimer(roomId, res.lotId, res.endsAt, res.phase);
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
    if (hostUserId && room.host_id !== hostUserId) throw new Error('Only host can finalize the auction');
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

async function finalizeAuctionSystem(roomId) {
  await finalizeAuction(roomId, null);
}

async function toggleMyAutoMode(roomId, userId, enabled) {
  const nextVal = await withTransaction(async (client) => {
    const { rows } = await client.query('SELECT * FROM teams WHERE room_id = $1 AND owner_id = $2 FOR UPDATE', [
      roomId,
      userId,
    ]);
    const team = rows[0];
    if (!team) throw new Error('You do not own a team in this room');
    const target = enabled !== undefined ? Boolean(enabled) : !team.is_auto;
    const defaultProfile = team.auto_profile || {
      name: team.owner_display_name || 'Auto Strategist',
      archetype: 'balanced_analyst',
      risk: 1.0,
      marqueeBias: 1.04,
      paceBias: 1.03,
      spinBias: 1.02,
      batBias: 1.03,
      arBias: 1.07,
      wkBias: 1.03,
    };
    await client.query(
      `UPDATE teams SET is_auto = $1, auto_profile = COALESCE(auto_profile, $2::jsonb) WHERE id = $3`,
      [target, JSON.stringify(defaultProfile), team.id]
    );
    return target;
  });

  const st = await getFullRoomState(roomId);
  if (nextVal && st?.room?.status === 'live' && st?.currentLot) {
    autoManager.onLotActivated(roomId, st.currentLot.id);
  }
  await broadcastRoomState(roomId);
  return nextVal;
}

/**
 * Allows a player in a Solo / Auto room (no other un-automated human opponents)
 * to skip through the remaining auction deck via Smart Auto-Draft and jump straight to Playing XI.
 */
async function skipDeckAutoComplete(roomId, userId) {
  clearRoomTimer(roomId);
  autoManager.clearRoomAutoState(roomId);

  await withTransaction(async (client) => {
    const { rows: rRows } = await client.query('SELECT * FROM auction_rooms WHERE id = $1 FOR UPDATE', [roomId]);
    const room = rRows[0];
    if (!room) throw new Error('Room not found');
    if (!['live', 'paused'].includes(room.status)) {
      throw new Error('Auction is not currently running');
    }

    const { rows: teams } = await client.query(
      `SELECT t.*, COUNT(tr.id)::int AS purchased_count
       FROM teams t
       LEFT JOIN team_rosters tr ON tr.team_id = t.id
       WHERE t.room_id = $1
       GROUP BY t.id
       ORDER BY t.slot_index ASC`,
      [roomId]
    );

    const otherManualHumans = teams.filter(
      (t) => t.owner_id && t.owner_id !== userId && !t.is_auto
    );
    if (otherManualHumans.length > 0) {
      throw new Error('Cannot skip entire deck while other human players are actively drafting manually. You can enable Auto Mode or Quit instead.');
    }

    // Resolve any active lot to its current leader or mark pending so pool is available
    if (room.current_lot_id) {
      const { rows: cLots } = await client.query('SELECT * FROM auction_lots WHERE id = $1 FOR UPDATE', [room.current_lot_id]);
      const clot = cLots[0];
      if (clot && clot.status === 'active') {
        if (clot.current_bidder_team_id && clot.current_bid !== null) {
          const soldPrice = roundMoney(clot.current_bid);
          await client.query(
            `INSERT INTO team_rosters (room_id, team_id, player_id, purchase_price, lot_id) VALUES ($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING`,
            [roomId, clot.current_bidder_team_id, clot.player_id, soldPrice, clot.id]
          );
          await client.query(
            `UPDATE teams SET remaining_purse = remaining_purse - $1, total_spent = total_spent + $1 WHERE id = $2`,
            [soldPrice, clot.current_bidder_team_id]
          );
          await client.query(
            `UPDATE auction_lots SET status = 'sold', winning_team_id = $1, sold_price = $2 WHERE id = $3`,
            [clot.current_bidder_team_id, soldPrice, clot.id]
          );
        } else {
          await client.query(`UPDATE auction_lots SET status = 'pending' WHERE id = $1`, [clot.id]);
        }
      }
      await client.query(`UPDATE auction_rooms SET current_lot_id = NULL, lot_ends_at = NULL, paused_remaining_ms = NULL WHERE id = $1`, [roomId]);
    }

    // Reload fresh team states + remaining slots
    const { rows: freshTeams } = await client.query(
      `SELECT t.*, COUNT(tr.id)::int AS purchased_count,
              COALESCE(ARRAY_AGG(p.country) FILTER (WHERE tr.id IS NOT NULL), ARRAY[]::text[]) AS countries,
              COALESCE(ARRAY_AGG(p.primary_role) FILTER (WHERE tr.id IS NOT NULL), ARRAY[]::text[]) AS roles
       FROM teams t
       LEFT JOIN team_rosters tr ON tr.team_id = t.id
       LEFT JOIN players p ON p.id = tr.player_id
       WHERE t.room_id = $1
       GROUP BY t.id
       ORDER BY t.slot_index ASC`,
      [roomId]
    );

    const { rows: poolLots } = await client.query(
      `SELECT l.*, p.country, p.primary_role, p.secondary_role, p.calculated_rating, p.is_legend
       FROM auction_lots l
       JOIN players p ON p.id = l.player_id
       WHERE l.room_id = $1 AND l.status IN ('pending', 'unsold')
       ORDER BY l.auction_order ASC`,
      [roomId]
    );

    // If pool isn't large enough for any reason, pull additional rated players from DB
    const totalSlotsNeeded = freshTeams.reduce((a, t) => a + Math.max(0, room.squad_size - t.purchased_count), 0);
    let candidateLots = poolLots.slice();
    if (candidateLots.length < totalSlotsNeeded) {
      const { rows: extraPlayers } = await client.query(
        `SELECT id, base_price, country, primary_role, secondary_role, calculated_rating, is_legend
         FROM players
         WHERE id NOT IN (SELECT player_id FROM auction_lots WHERE room_id = $1)
           AND calculated_rating IS NOT NULL
         ORDER BY calculated_rating DESC
         LIMIT $2`,
        [roomId, totalSlotsNeeded - candidateLots.length + 20]
      );
      let nextOrder = 1000;
      for (const ep of extraPlayers) {
        const bp = Math.max(Number(room.min_base_price), Number(ep.base_price));
        const ins = await client.query(
          `INSERT INTO auction_lots (room_id, player_id, base_price, status, auction_order, round_number)
           VALUES ($1,$2,$3,'pending',$4,$5)
           ON CONFLICT (room_id, player_id) DO NOTHING RETURNING *`,
          [roomId, ep.id, bp, nextOrder++, room.round_number]
        );
        if (ins.rows[0]) {
          candidateLots.push({ ...ep, ...ins.rows[0], player_id: ep.id });
        }
      }
    }

    // Track in-memory mutable team state for balanced round-robin auto-drafting
    const simTeams = freshTeams.map((t) => ({
      ...t,
      remaining_purse: Number(t.remaining_purse),
      count: t.purchased_count,
      indians: (t.countries || []).filter((c) => c && c.toLowerCase() === 'india').length,
      keepers: (t.roles || []).filter((r) => r === 'Wicketkeeper').length,
      bowlers: (t.roles || []).filter((r) => ['Bowler', 'Fast Bowler', 'Spin Bowler', 'All-Rounder'].includes(r)).length,
    }));

    const minReservePrice = Number(room.min_base_price);
    const minReqIndians = room.enforce_overseas_limit ? Math.max(0, 11 - (room.max_overseas_xi || 4)) : 0;
    let nextOrder = 1000;

    const draftLot = async (lot) => {
      const base = roundMoney(lot.base_price);
      const isOs = lot.country && lot.country.toLowerCase() !== 'india';
      const isKeep = lot.primary_role === 'Wicketkeeper' || lot.secondary_role === 'Wicketkeeper';
      const isBowl = ['Bowler', 'Fast Bowler', 'Spin Bowler', 'All-Rounder'].includes(lot.primary_role);

      const eligible = simTeams
        .filter((t) => {
          const remSlots = room.squad_size - t.count;
          if (remSlots <= 0) return false;
          const reserve = Math.max(0, remSlots - 1) * minReservePrice;
          if (t.remaining_purse - reserve < base) return false;
          if (isOs && t.indians + (remSlots - 1) < minReqIndians) return false;
          return true;
        })
        .map((t) => {
          const remSlots = room.squad_size - t.count;
          const avgPerSlot = t.remaining_purse / remSlots;
          let need = avgPerSlot * 10 + remSlots * 4;
          if (isKeep && t.keepers === 0) need += 28;
          if (isBowl && t.bowlers < 5) need += 16;
          if (lot.is_legend) need += 12;
          return { team: t, score: need + Math.random() * 8 };
        })
        .sort((a, b) => b.score - a.score);

      const winner = eligible[0]?.team;
      if (!winner) return false;

      const remSlots = room.squad_size - winner.count;
      const maxSpend = roundMoney(winner.remaining_purse - Math.max(0, remSlots - 1) * minReservePrice);
      const rtg = Number(lot.calculated_rating ?? 55);
      const desiredFactor = rtg >= 82 ? 1.8 : rtg >= 72 ? 1.35 : 1.0;
      const simulatedPrice = Math.min(
        maxSpend,
        roundMoney(Math.max(base, Math.min(base * desiredFactor, (winner.remaining_purse / remSlots) * 1.15)))
      );

      await client.query(
        `INSERT INTO team_rosters (room_id, team_id, player_id, purchase_price, lot_id)
         VALUES ($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING`,
        [roomId, winner.id, lot.player_id, simulatedPrice, lot.id]
      );
      await client.query(
        `UPDATE teams SET remaining_purse = remaining_purse - $1, total_spent = total_spent + $1 WHERE id = $2`,
        [simulatedPrice, winner.id]
      );
      await client.query(
        `UPDATE auction_lots SET status = 'sold', winning_team_id = $1, sold_price = $2 WHERE id = $3`,
        [winner.id, simulatedPrice, lot.id]
      );

      winner.remaining_purse = roundMoney(winner.remaining_purse - simulatedPrice);
      winner.count++;
      if (!isOs) winner.indians++;
      if (isKeep) winner.keepers++;
      if (isBowl) winner.bowlers++;
      return true;
    };

    for (const lot of candidateLots) {
      if (!simTeams.some((t) => t.count < room.squad_size)) break;
      await draftLot(lot);
    }

    if (simTeams.some((t) => t.count < room.squad_size)) {
      const stillNeeded = simTeams.reduce((a, t) => a + Math.max(0, room.squad_size - t.count), 0);
      const { rows: reservePlayers } = await client.query(
        `SELECT id, base_price, country, primary_role, secondary_role, calculated_rating, is_legend
         FROM players
         WHERE id NOT IN (SELECT player_id FROM auction_lots WHERE room_id = $1)
           AND calculated_rating IS NOT NULL
         ORDER BY (CASE WHEN country = 'India' THEN 0 ELSE 1 END), calculated_rating DESC
         LIMIT $2`,
        [roomId, stillNeeded + 25]
      );
      for (const rp of reservePlayers) {
        if (!simTeams.some((t) => t.count < room.squad_size)) break;
        const bp = Math.max(minReservePrice, Number(rp.base_price));
        const ins = await client.query(
          `INSERT INTO auction_lots (room_id, player_id, base_price, status, auction_order, round_number)
           VALUES ($1,$2,$3,'pending',$4,$5)
           ON CONFLICT (room_id, player_id) DO NOTHING RETURNING *`,
          [roomId, rp.id, bp, nextOrder++, room.round_number]
        );
        if (ins.rows[0]) {
          await draftLot({ ...rp, ...ins.rows[0], player_id: rp.id });
        }
      }
    }

    await client.query(`UPDATE auction_rooms SET status = 'xi_selection', current_lot_id = NULL, lot_ends_at = NULL, updated_at = NOW() WHERE id = $1`, [roomId]);
    await client.query(
      `INSERT INTO auction_events (room_id, event_type, event_payload) VALUES ($1, 'DECK_SKIPPED_TO_XI', '{}'::jsonb)`,
      [roomId]
    );
  });

  await autoManager.submitAutoPlayingXIs(roomId);
  await broadcastRoomState(roomId);
}

/**
 * Allows a human player to quit cleanly in the middle of a room or live auction.
 */
async function quitRoom(roomId, userId, username) {
  let shouldClearTimers = false;
  await withTransaction(async (client) => {
    const { rows: rRows } = await client.query('SELECT * FROM auction_rooms WHERE id = $1 FOR UPDATE', [roomId]);
    const room = rRows[0];
    if (!room) throw new Error('Room not found');

    const { rows: tRows } = await client.query(
      'SELECT * FROM teams WHERE room_id = $1 AND owner_id = $2 FOR UPDATE',
      [roomId, userId]
    );
    const myTeam = tRows[0];

    if (room.status === 'lobby') {
      if (myTeam) {
        await client.query(
          `UPDATE teams SET owner_id = NULL, owner_display_name = NULL, is_ready = FALSE WHERE id = $1`,
          [myTeam.id]
        );
      }
    } else if (myTeam) {
      // Mid-game quit: transfer control to intelligent AI manager seamlessly so game continues cleanly for friends
      await client.query(
        `UPDATE teams
         SET owner_id = NULL,
             owner_display_name = COALESCE(owner_display_name, $1) || ' (Auto)',
             is_auto = TRUE,
             is_ready = TRUE
         WHERE id = $2`,
        [username || 'Player', myTeam.id]
      );
      await client.query(
        `INSERT INTO room_messages (room_id, user_id, sender_name, team_short, team_color, message)
         VALUES ($1, NULL, 'System', $2, $3, $4)`,
        [roomId, myTeam.short_name, myTeam.color, `${username || 'Player'} left the room — Smart Auto Manager took over ${myTeam.team_name}.`]
      );
    }

    const { rows: remHumans } = await client.query(
      'SELECT COUNT(*)::int AS cnt FROM teams WHERE room_id = $1 AND owner_id IS NOT NULL',
      [roomId]
    );
    if (remHumans[0].cnt === 0 && room.is_auto_room && ['live', 'lobby'].includes(room.status)) {
      await client.query(`UPDATE auction_rooms SET status = 'paused', updated_at = NOW() WHERE id = $1`, [roomId]);
      shouldClearTimers = true;
    }
  });

  if (shouldClearTimers) {
    clearRoomTimer(roomId);
    autoManager.clearRoomAutoState(roomId);
  }
  await broadcastRoomState(roomId);
}

async function openVotingPhase(roomId) {
  await withTransaction(async (client) => {
    const { rows } = await client.query('SELECT * FROM auction_rooms WHERE id = $1 FOR UPDATE', [roomId]);
    const room = rows[0];
    if (!room) throw new Error('Room not found');
    const { rows: teams } = await client.query('SELECT * FROM teams WHERE room_id = $1', [roomId]);
    const missing = teams.filter((t) => !t.xi_submitted);
    if (missing.length > 0) {
      throw new Error(`All 8 teams must submit Playing XI first. Missing: ${missing.map((t) => t.team_name).join(', ')}`);
    }
    await client.query('UPDATE teams SET xi_locked = TRUE WHERE room_id = $1', [roomId]);
    await client.query(`UPDATE auction_rooms SET status = 'voting', updated_at = NOW() WHERE id = $1`, [roomId]);
    await client.query(
      `INSERT INTO auction_events (room_id, event_type, event_payload) VALUES ($1, 'VOTING_STARTED', '{}'::jsonb)`,
      [roomId]
    );
  });

  await autoManager.submitAutoVotes(roomId);
  await broadcastRoomState(roomId);
}

async function deleteRoom(roomId, userId, isAdmin = false) {
  clearRoomTimer(roomId);
  autoManager.clearRoomAutoState(roomId);
  const outcome = await withTransaction(async (client) => {
    const { rows } = await client.query('SELECT * FROM auction_rooms WHERE id = $1 FOR UPDATE', [roomId]);
    const room = rows[0];
    if (!room) throw new Error('Room not found');
    if (room.host_id === userId || isAdmin) {
      await client.query('DELETE FROM auction_rooms WHERE id = $1', [roomId]);
      return { deleted: true, unlinked: false };
    }
    await client.query(
      'UPDATE teams SET owner_id = NULL, owner_display_name = NULL, is_ready = FALSE WHERE room_id = $1 AND owner_id = $2',
      [roomId, userId]
    );
    return { deleted: false, unlinked: true };
  });
  return outcome;
}

async function restoreActiveTimers() {
  const { rows } = await query(
    `SELECT id, current_lot_id, lot_ends_at, timer_phase FROM auction_rooms WHERE status = 'live' AND current_lot_id IS NOT NULL`
  );
  for (const r of rows) {
    if (r.lot_ends_at) {
      scheduleRoomTimer(r.id, r.current_lot_id, r.lot_ends_at, r.timer_phase || 'bidding');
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
  finalizeAuctionSystem,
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
  toggleMyAutoMode,
  skipDeckAutoComplete,
  quitRoom,
  deleteRoom,
  openVotingPhase,
  postChatMessage,
  startRound2Unsold,
  nominateExtraPlayers,
  finalizeAuction,
  restoreActiveTimers,
  markTeamPassed: autoManager.markTeamPassed,
};

