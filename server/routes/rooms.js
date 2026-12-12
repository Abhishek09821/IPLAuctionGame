const express = require('express');
const crypto = require('crypto');
const { query, withTransaction } = require('../config/db');
const { requireAuth, optionalAuth } = require('../middleware/auth');
const auctionEngine = require('../services/auctionEngine');
const { evaluatePlayingXI, isOverseas, isBowlerRole, DEFAULT_WEIGHTS } = require('../services/ratingEngine');

const router = express.Router();

const DEFAULT_FRANCHISES = [
  { team_name: 'Mumbai Kings', short_name: 'MUK', color: '#0ea5e9' },
  { team_name: 'Chennai Super Stars', short_name: 'CSS', color: '#eab308' },
  { team_name: 'Bangalore Challengers', short_name: 'BGC', color: '#ef4444' },
  { team_name: 'Kolkata Knight Force', short_name: 'KKF', color: '#a855f7' },
  { team_name: 'Delhi Capitals XI', short_name: 'DCX', color: '#3b82f6' },
  { team_name: 'Rajasthan Royals XI', short_name: 'RRX', color: '#ec4899' },
  { team_name: 'Hyderabad Sunrisers', short_name: 'HSR', color: '#f97316' },
  { team_name: 'Punjab Lions', short_name: 'PJL', color: '#dc2626' },
];

function generateRoomCode() {
  return crypto.randomBytes(3).toString('hex').toUpperCase();
}

async function computeAndSaveResults(roomId) {
  return withTransaction(async (client) => {
    const { rows: rRows } = await client.query('SELECT * FROM auction_rooms WHERE id = $1 FOR UPDATE', [roomId]);
    const room = rRows[0];
    if (!room) throw new Error('Room not found');

    const { rows: teams } = await client.query(
      'SELECT * FROM teams WHERE room_id = $1 ORDER BY slot_index ASC',
      [roomId]
    );
    if (teams.length !== 8) throw new Error('Room must have 8 teams');

    const notSubmitted = teams.filter((t) => !t.xi_submitted);
    if (notSubmitted.length > 0) {
      throw new Error(
        `Waiting for Playing XI submission from: ${notSubmitted.map((t) => t.team_name).join(', ')}`
      );
    }

    const weights = room.rating_weights || DEFAULT_WEIGHTS;
    const evaluations = [];

    for (const team of teams) {
      const { rows: xiRows } = await client.query(
        `SELECT xi.*, p.*
         FROM playing_xis xi
         JOIN players p ON p.id = xi.player_id
         WHERE xi.team_id = $1
         ORDER BY xi.batting_position ASC`,
        [team.id]
      );
      const playerIds = xiRows.map((x) => x.player_id);
      const { rows: statRows } = await client.query(
        `SELECT * FROM player_statistics WHERE player_id = ANY($1::int[])`,
        [playerIds]
      );
      const statsByPlayer = new Map();
      for (const s of statRows) {
        if (!statsByPlayer.has(s.player_id)) statsByPlayer.set(s.player_id, []);
        statsByPlayer.get(s.player_id).push(s);
      }

      const entries = xiRows.map((row) => ({
        player: row,
        stats: statsByPlayer.get(row.player_id) || [],
        batting_position: row.batting_position,
        is_captain: row.is_captain,
        is_wicketkeeper: row.is_wicketkeeper,
      }));

      const evalResult = evaluatePlayingXI(entries, weights);
      evaluations.push({ team, evalResult });
    }

    // Rank by final_score DESC, then balance_score DESC (tie-breaker per PRD Section 8)
    evaluations.sort((a, b) => {
      if (b.evalResult.final_score !== a.evalResult.final_score) {
        return b.evalResult.final_score - a.evalResult.final_score;
      }
      return b.evalResult.balance_score - a.evalResult.balance_score;
    });

    const topFinal = evaluations[0].evalResult.final_score;
    const topBalance = evaluations[0].evalResult.balance_score;
    const topTiedCount = evaluations.filter(
      (e) => e.evalResult.final_score === topFinal && e.evalResult.balance_score === topBalance
    ).length;

    await client.query('DELETE FROM team_ratings WHERE room_id = $1', [roomId]);

    let currentRank = 1;
    for (let i = 0; i < evaluations.length; i++) {
      const { team, evalResult } = evaluations[i];
      if (
        i > 0 &&
        (evalResult.final_score !== evaluations[i - 1].evalResult.final_score ||
          evalResult.balance_score !== evaluations[i - 1].evalResult.balance_score)
      ) {
        currentRank = i + 1;
      }
      const isSharedChamp = currentRank === 1 && topTiedCount > 1;
      await client.query(
        `INSERT INTO team_ratings (
          room_id, team_id, batting_score, bowling_score, allrounder_score,
          wicketkeeping_score, balance_score, final_score, rank, is_shared_champion, explanation
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11::jsonb)`,
        [
          roomId,
          team.id,
          evalResult.batting_score,
          evalResult.bowling_score,
          evalResult.allrounder_score,
          evalResult.wicketkeeping_score,
          evalResult.balance_score,
          evalResult.final_score,
          currentRank,
          isSharedChamp,
          JSON.stringify(evalResult.explanation),
        ]
      );
    }

    await client.query(`UPDATE auction_rooms SET status = 'finished', updated_at = NOW() WHERE id = $1`, [roomId]);
    await client.query(
      `INSERT INTO auction_events (room_id, event_type, event_payload) VALUES ($1, 'RESULTS_CALCULATED', $2::jsonb)`,
      [roomId, JSON.stringify({ championTeam: evaluations[0].team.team_name, topScore: topFinal, shared: topTiedCount > 1 })]
    );
  });
}

router.get('/', optionalAuth, async (req, res) => {
  try {
    const { rows: publicFinished } = await query(
      `SELECT r.id, r.room_code, r.name, r.status, r.purse, r.squad_size, r.created_at,
              u.username AS host_username,
              (SELECT JSON_AGG(JSON_BUILD_OBJECT(
                'team_name', t.team_name, 'short_name', t.short_name, 'color', t.color,
                'final_score', tr.final_score, 'rank', tr.rank, 'is_shared_champion', tr.is_shared_champion
              ) ORDER BY tr.rank ASC)
              FROM team_ratings tr JOIN teams t ON t.id = tr.team_id WHERE tr.room_id = r.id) AS standings
       FROM auction_rooms r
       JOIN users u ON u.id = r.host_id
       WHERE r.status = 'finished'
       ORDER BY r.updated_at DESC
       LIMIT 10`
    );

    const { rows: openRooms } = await query(
      `SELECT r.id, r.room_code, r.name, r.status, r.purse, r.squad_size, r.auction_player_limit,
              r.bid_timer_seconds, r.ai_fill, r.created_at, u.username AS host_username,
              (SELECT COUNT(*)::int FROM teams t WHERE t.room_id = r.id AND (t.owner_id IS NOT NULL OR t.is_auto = TRUE)) AS joined_teams
       FROM auction_rooms r
       JOIN users u ON u.id = r.host_id
       WHERE r.status IN ('lobby', 'live')
       ORDER BY r.created_at DESC
       LIMIT 12`
    );

    let myRooms = [];
    if (req.user) {
      const { rows } = await query(
        `SELECT DISTINCT r.id, r.room_code, r.name, r.status, r.purse, r.squad_size,
                r.auction_player_limit, r.ai_fill, r.created_at, r.host_id,
                (r.host_id = $1) AS is_host,
                (SELECT COUNT(*)::int FROM teams t WHERE t.room_id = r.id AND (t.owner_id IS NOT NULL OR t.is_auto = TRUE)) AS joined_teams
         FROM auction_rooms r
         LEFT JOIN teams t ON t.room_id = r.id
         WHERE r.host_id = $1 OR t.owner_id = $1
         ORDER BY r.created_at DESC
         LIMIT 25`,
        [req.user.id]
      );
      myRooms = rows;
    }

    res.json({ myRooms, openRooms, previousResults: publicFinished });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/', requireAuth, async (req, res) => {
  try {
    const b = req.body;
    const roomName = (b.name || `${req.user.username}'s All-Time IPL Auction`).trim();
    const purse = Number(b.purse || 100);
    const squadSize = parseInt(b.squad_size || '16', 10);
    const playerLimit = parseInt(b.auction_player_limit || '150', 10);
    const minBasePrice = Number(b.min_base_price || 0.25);
    const bidTimerSeconds = parseInt(b.bid_timer_seconds || '20', 10);
    const antiSnipeSeconds = parseInt(b.anti_snipe_seconds ?? '5', 10);
    const bidIncrement = Number(b.bid_increment || 0.25);
    const enforceOverseasLimit = b.enforce_overseas_limit !== false;
    const maxOverseasXi = parseInt(b.max_overseas_xi || '4', 10);
    const aiFill = b.ai_fill !== false;

    const settingsRes = await query(`SELECT value FROM platform_settings WHERE key = 'rating_weights'`);
    const ratingWeights = b.rating_weights || settingsRes.rows[0]?.value || DEFAULT_WEIGHTS;

    const room = await withTransaction(async (client) => {
      let code = generateRoomCode();
      for (let i = 0; i < 5; i++) {
        const chk = await client.query('SELECT id FROM auction_rooms WHERE room_code = $1', [code]);
        if (chk.rows.length === 0) break;
        code = generateRoomCode();
      }

      const { rows } = await client.query(
        `INSERT INTO auction_rooms (
          room_code, name, host_id, purse, squad_size, auction_player_limit,
          min_base_price, bid_timer_seconds, anti_snipe_seconds, bid_increment,
          enforce_overseas_limit, max_overseas_xi, rating_weights, ai_fill
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13::jsonb,$14)
        RETURNING *`,
        [
          code,
          roomName,
          req.user.id,
          purse,
          squadSize,
          playerLimit,
          minBasePrice,
          bidTimerSeconds,
          antiSnipeSeconds,
          bidIncrement,
          enforceOverseasLimit,
          maxOverseasXi,
          JSON.stringify(ratingWeights),
          aiFill,
        ]
      );
      const created = rows[0];

      const teamNames = Array.isArray(b.teams) && b.teams.length === 8 ? b.teams : DEFAULT_FRANCHISES;
      for (let i = 0; i < 8; i++) {
        const tm = teamNames[i] || DEFAULT_FRANCHISES[i];
        await client.query(
          `INSERT INTO teams (
            room_id, slot_index, team_name, short_name, color, initial_purse, remaining_purse, total_spent
          ) VALUES ($1,$2,$3,$4,$5,$6,$6,0)`,
          [
            created.id,
            i + 1,
            tm.team_name || DEFAULT_FRANCHISES[i].team_name,
            tm.short_name || DEFAULT_FRANCHISES[i].short_name,
            tm.color || DEFAULT_FRANCHISES[i].color,
            purse,
          ]
        );
      }

      await client.query(
        `INSERT INTO auction_events (room_id, event_type, event_payload) VALUES ($1, 'ROOM_CREATED', $2::jsonb)`,
        [created.id, JSON.stringify({ roomCode: code, host: req.user.username })]
      );
      return created;
    });

    const fullState = await auctionEngine.getFullRoomState(room.id);
    res.status(201).json(fullState);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/by-code/:code', async (req, res) => {
  try {
    const code = req.params.code.trim().toUpperCase();
    const { rows } = await query('SELECT id FROM auction_rooms WHERE room_code = $1', [code]);
    if (!rows[0]) return res.status(404).json({ error: 'Auction room not found for that code' });
    const state = await auctionEngine.getFullRoomState(rows[0].id);
    res.json(state);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/:roomId', async (req, res) => {
  try {
    const state = await auctionEngine.getFullRoomState(req.params.roomId);
    if (!state) return res.status(404).json({ error: 'Auction room not found' });
    res.json(state);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.patch('/:roomId/config', requireAuth, async (req, res) => {
  try {
    const b = req.body;
    await withTransaction(async (client) => {
      const { rows } = await client.query('SELECT * FROM auction_rooms WHERE id = $1 FOR UPDATE', [req.params.roomId]);
      const room = rows[0];
      if (!room) throw new Error('Room not found');
      if (room.host_id !== req.user.id) throw new Error('Only the host can update settings');
      if (room.status !== 'lobby') throw new Error('Settings can only be changed in the lobby');

      const nextPurse = b.purse !== undefined ? Number(b.purse) : Number(room.purse);
      await client.query(
        `UPDATE auction_rooms SET
          name = $1, purse = $2, squad_size = $3, auction_player_limit = $4,
          min_base_price = $5, bid_timer_seconds = $6, anti_snipe_seconds = $7,
          bid_increment = $8, enforce_overseas_limit = $9, max_overseas_xi = $10,
          rating_weights = $11::jsonb, updated_at = NOW()
         WHERE id = $12`,
        [
          b.name || room.name,
          nextPurse,
          b.squad_size || room.squad_size,
          b.auction_player_limit || room.auction_player_limit,
          b.min_base_price || room.min_base_price,
          b.bid_timer_seconds || room.bid_timer_seconds,
          b.anti_snipe_seconds !== undefined ? b.anti_snipe_seconds : room.anti_snipe_seconds,
          b.bid_increment || room.bid_increment,
          b.enforce_overseas_limit !== undefined ? b.enforce_overseas_limit : room.enforce_overseas_limit,
          b.max_overseas_xi || room.max_overseas_xi,
          JSON.stringify(b.rating_weights || room.rating_weights),
          room.id,
        ]
      );

      if (nextPurse !== Number(room.purse)) {
        await client.query(
          `UPDATE teams SET initial_purse = $1, remaining_purse = $1, total_spent = 0 WHERE room_id = $2`,
          [nextPurse, room.id]
        );
      }
    });

    await auctionEngine.broadcastRoomState(req.params.roomId);
    const state = await auctionEngine.getFullRoomState(req.params.roomId);
    res.json(state);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

router.post('/:roomId/pool', requireAuth, async (req, res) => {
  try {
    const { items, autoCurate, limit } = req.body;
    await withTransaction(async (client) => {
      const { rows } = await client.query('SELECT * FROM auction_rooms WHERE id = $1 FOR UPDATE', [req.params.roomId]);
      const room = rows[0];
      if (!room) throw new Error('Room not found');
      if (room.host_id !== req.user.id) throw new Error('Only the host can configure the auction pool');
      if (room.status !== 'lobby') throw new Error('Auction pool can only be replaced in lobby');

      let poolItems = [];
      if (autoCurate) {
        const targetCount = Math.min(200, Math.max(30, parseInt(limit || room.auction_player_limit || 150, 10)));
        // Balanced selection across roles, eras, and countries sorted by rating
        const roleTargets = [
          { roles: ['Batter'], take: Math.round(targetCount * 0.34) },
          { roles: ['Wicketkeeper'], take: Math.round(targetCount * 0.13) },
          { roles: ['All-Rounder'], take: Math.round(targetCount * 0.23) },
          { roles: ['Fast Bowler', 'Spin Bowler', 'Bowler'], take: targetCount },
        ];
        const chosenIds = new Set();
        for (const rt of roleTargets) {
          const remainingNeed = targetCount - chosenIds.size;
          const cap = Math.min(rt.take, remainingNeed);
          if (cap <= 0) break;
          const { rows: pRows } = await client.query(
            `SELECT id, base_price FROM players
             WHERE primary_role = ANY($1::text[]) AND calculated_rating IS NOT NULL
             ORDER BY calculated_rating DESC, id ASC
             LIMIT $2`,
            [rt.roles, cap + 30]
          );
          for (const p of pRows) {
            if (chosenIds.size >= targetCount) break;
            if (!chosenIds.has(p.id)) {
              chosenIds.add(p.id);
              poolItems.push({ player_id: p.id, base_price: Math.max(Number(room.min_base_price), Number(p.base_price)) });
            }
          }
        }
      } else if (Array.isArray(items)) {
        poolItems = items.map((it) => ({
          player_id: it.player_id || it.id,
          base_price: Math.max(Number(room.min_base_price), Number(it.base_price || 0.5)),
        }));
      }

      if (poolItems.length === 0) throw new Error('No players provided for auction pool');

      await client.query('DELETE FROM auction_lots WHERE room_id = $1', [room.id]);
      for (let idx = 0; idx < poolItems.length; idx++) {
        const it = poolItems[idx];
        await client.query(
          `INSERT INTO auction_lots (room_id, player_id, base_price, status, auction_order, round_number)
           VALUES ($1, $2, $3, 'pending', $4, 1)
           ON CONFLICT (room_id, player_id) DO UPDATE SET base_price = EXCLUDED.base_price, auction_order = EXCLUDED.auction_order`,
          [room.id, it.player_id, it.base_price, idx + 1]
        );
      }

      await client.query(
        `UPDATE auction_rooms SET auction_player_limit = $1, updated_at = NOW() WHERE id = $2`,
        [poolItems.length, room.id]
      );
    });

    await auctionEngine.broadcastRoomState(req.params.roomId);
    const state = await auctionEngine.getFullRoomState(req.params.roomId);
    res.json(state);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

router.post('/:roomId/join', requireAuth, async (req, res) => {
  try {
    const { teamId, displayName, customTeamName } = req.body;
    await withTransaction(async (client) => {
      const { rows: rRows } = await client.query('SELECT * FROM auction_rooms WHERE id = $1 FOR UPDATE', [req.params.roomId]);
      const room = rRows[0];
      if (!room) throw new Error('Room not found');

      // Check if user already owns a team in this room
      const { rows: already } = await client.query(
        'SELECT * FROM teams WHERE room_id = $1 AND owner_id = $2',
        [room.id, req.user.id]
      );
      if (already[0]) {
        if (displayName || customTeamName) {
          await client.query(
            `UPDATE teams SET owner_display_name = COALESCE($1, owner_display_name),
                              team_name = COALESCE($2, team_name)
             WHERE id = $3`,
            [displayName || null, customTeamName || null, already[0].id]
          );
        }
        return;
      }

      if (room.status !== 'lobby') {
        throw new Error('Cannot claim a new team once the auction has started');
      }

      let targetTeam = null;
      if (teamId) {
        const { rows: tRows } = await client.query(
          'SELECT * FROM teams WHERE id = $1 AND room_id = $2 FOR UPDATE',
          [teamId, room.id]
        );
        targetTeam = tRows[0];
        if (!targetTeam) throw new Error('Team slot not found');
        if (targetTeam.owner_id && targetTeam.owner_id !== req.user.id) {
          throw new Error('That team slot is already taken');
        }
      } else {
        const { rows: open } = await client.query(
          'SELECT * FROM teams WHERE room_id = $1 AND owner_id IS NULL ORDER BY slot_index ASC LIMIT 1 FOR UPDATE',
          [room.id]
        );
        targetTeam = open[0];
        if (!targetTeam) throw new Error('All 8 team slots are already claimed');
      }

      await client.query(
        `UPDATE teams
         SET owner_id = $1,
             owner_display_name = $2,
             team_name = COALESCE($3, team_name),
             is_ready = FALSE
         WHERE id = $4`,
        [req.user.id, (displayName || req.user.username).trim(), customTeamName?.trim() || null, targetTeam.id]
      );

      await client.query(
        `INSERT INTO auction_events (room_id, event_type, event_payload) VALUES ($1, 'TEAM_JOINED', $2::jsonb)`,
        [
          room.id,
          JSON.stringify({
            teamName: customTeamName?.trim() || targetTeam.team_name,
            owner: (displayName || req.user.username).trim(),
          }),
        ]
      );
    });

    await auctionEngine.broadcastRoomState(req.params.roomId);
    const state = await auctionEngine.getFullRoomState(req.params.roomId);
    res.json(state);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

router.post('/:roomId/ready', requireAuth, async (req, res) => {
  try {
    const { isReady, teamId } = req.body;
    await withTransaction(async (client) => {
      const { rows: rRows } = await client.query('SELECT * FROM auction_rooms WHERE id = $1', [req.params.roomId]);
      const room = rRows[0];
      if (!room) throw new Error('Room not found');

      let queryText = 'SELECT * FROM teams WHERE room_id = $1 AND owner_id = $2 FOR UPDATE';
      let params = [room.id, req.user.id];
      if (teamId && room.host_id === req.user.id) {
        queryText = 'SELECT * FROM teams WHERE room_id = $1 AND id = $2 FOR UPDATE';
        params = [room.id, teamId];
      }

      const { rows: tRows } = await client.query(queryText, params);
      const team = tRows[0];
      if (!team) throw new Error('You do not own a team in this room');

      const nextReady = isReady !== undefined ? Boolean(isReady) : !team.is_ready;
      await client.query('UPDATE teams SET is_ready = $1 WHERE id = $2', [nextReady, team.id]);
    });

    await auctionEngine.broadcastRoomState(req.params.roomId);
    const state = await auctionEngine.getFullRoomState(req.params.roomId);
    res.json(state);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// Host & Auction Actions (HTTP endpoints)
router.post('/:roomId/start', requireAuth, async (req, res) => {
  try {
    await auctionEngine.startAuction(req.params.roomId, req.user.id);
    const state = await auctionEngine.getFullRoomState(req.params.roomId);
    res.json(state);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

router.post('/:roomId/next-lot', requireAuth, async (req, res) => {
  try {
    const out = await auctionEngine.introduceNextLot(req.params.roomId, req.user.id);
    const state = await auctionEngine.getFullRoomState(req.params.roomId);
    res.json({ ...state, finishedQueue: Boolean(out?.finishedQueue) });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

router.post('/:roomId/resolve-lot', requireAuth, async (req, res) => {
  try {
    const resolution = await auctionEngine.resolveCurrentLot(req.params.roomId, null, req.user.id);
    const state = await auctionEngine.getFullRoomState(req.params.roomId);
    res.json({ ...state, resolution });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

router.post('/:roomId/pause', requireAuth, async (req, res) => {
  try {
    await auctionEngine.pauseAuction(req.params.roomId, req.user.id);
    const state = await auctionEngine.getFullRoomState(req.params.roomId);
    res.json(state);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

router.post('/:roomId/resume', requireAuth, async (req, res) => {
  try {
    await auctionEngine.resumeAuction(req.params.roomId, req.user.id);
    const state = await auctionEngine.getFullRoomState(req.params.roomId);
    res.json(state);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

router.post('/:roomId/round2', requireAuth, async (req, res) => {
  try {
    const count = await auctionEngine.startRound2Unsold(req.params.roomId, req.user.id);
    const state = await auctionEngine.getFullRoomState(req.params.roomId);
    res.json({ ...state, requeuedCount: count });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

router.post('/:roomId/nominate', requireAuth, async (req, res) => {
  try {
    const { playerIds } = req.body;
    if (!Array.isArray(playerIds) || playerIds.length === 0) {
      return res.status(400).json({ error: 'Select at least one player to nominate' });
    }
    const added = await auctionEngine.nominateExtraPlayers(req.params.roomId, req.user.id, playerIds);
    const state = await auctionEngine.getFullRoomState(req.params.roomId);
    res.json({ ...state, addedCount: added });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

router.post('/:roomId/finalize', requireAuth, async (req, res) => {
  try {
    await auctionEngine.finalizeAuction(req.params.roomId, req.user.id);
    const state = await auctionEngine.getFullRoomState(req.params.roomId);
    res.json(state);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

router.post('/:roomId/bid', requireAuth, async (req, res) => {
  try {
    const { teamId, amount } = req.body;
    const bid = await auctionEngine.placeBid({
      roomId: req.params.roomId,
      teamId,
      userId: req.user.id,
      requestedAmount: amount,
    });
    res.json({ bid });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

router.post('/:roomId/pass-lot', requireAuth, async (req, res) => {
  try {
    await auctionEngine.markTeamPassed(req.params.roomId, req.user.id);
    const state = await auctionEngine.getFullRoomState(req.params.roomId);
    res.json(state);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

router.post('/:roomId/auto-advance', requireAuth, async (req, res) => {
  try {
    await auctionEngine.toggleAutoAdvance(req.params.roomId, req.user.id, req.body?.enabled);
    const state = await auctionEngine.getFullRoomState(req.params.roomId);
    res.json(state);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

router.post('/:roomId/ai-mode', requireAuth, async (req, res) => {
  try {
    await auctionEngine.toggleAiFill(req.params.roomId, req.user.id, req.body?.enabled);
    const state = await auctionEngine.getFullRoomState(req.params.roomId);
    res.json(state);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

router.post('/:roomId/leave-team', requireAuth, async (req, res) => {
  try {
    await withTransaction(async (client) => {
      const { rows } = await client.query('SELECT * FROM auction_rooms WHERE id = $1 FOR UPDATE', [req.params.roomId]);
      const room = rows[0];
      if (!room) throw new Error('Room not found');
      if (room.status !== 'lobby') throw new Error('Cannot release franchise once auction has started');
      await client.query(
        `UPDATE teams SET owner_id = NULL, owner_display_name = NULL, is_ready = FALSE WHERE room_id = $1 AND owner_id = $2`,
        [room.id, req.user.id]
      );
    });
    await auctionEngine.broadcastRoomState(req.params.roomId);
    const state = await auctionEngine.getFullRoomState(req.params.roomId);
    res.json(state);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

router.post('/:roomId/chat', requireAuth, async (req, res) => {
  try {
    const saved = await auctionEngine.postChatMessage({
      roomId: req.params.roomId,
      userId: req.user.id,
      username: req.user.username,
      message: req.body?.message,
    });
    res.json({ message: saved });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// Team Dashboard & Playing XI
router.get('/:roomId/teams/:teamId', async (req, res) => {
  try {
    const { rows: tRows } = await query(
      `SELECT t.*, r.squad_size, r.purse, r.enforce_overseas_limit, r.max_overseas_xi, r.status AS room_status, r.host_id
       FROM teams t
       JOIN auction_rooms r ON r.id = t.room_id
       WHERE t.id = $1 AND t.room_id = $2`,
      [req.params.teamId, req.params.roomId]
    );
    const team = tRows[0];
    if (!team) return res.status(404).json({ error: 'Team not found' });

    const { rows: roster } = await query(
      `SELECT tr.purchase_price, tr.purchased_at, p.*,
              (
                SELECT JSON_AGG(s ORDER BY CASE s.format WHEN 'IPL' THEN 1 WHEN 'T20I' THEN 2 WHEN 'Domestic T20' THEN 3 ELSE 4 END)
                FROM player_statistics s WHERE s.player_id = p.id
              ) AS stats
       FROM team_rosters tr
       JOIN players p ON p.id = tr.player_id
       WHERE tr.team_id = $1
       ORDER BY tr.purchased_at ASC`,
      [team.id]
    );

    const { rows: xi } = await query(
      `SELECT xi.*, p.name, p.country, p.primary_role, p.secondary_role, p.calculated_rating
       FROM playing_xis xi
       JOIN players p ON p.id = xi.player_id
       WHERE xi.team_id = $1
       ORDER BY xi.batting_position ASC`,
      [team.id]
    );

    const { is_auto: _ia, auto_profile: _ap, ...publicTeam } = team;
    res.json({
      team: {
        ...publicTeam,
        initial_purse: Number(team.initial_purse),
        remaining_purse: Number(team.remaining_purse),
        total_spent: Number(team.total_spent),
      },
      roster: roster.map((r) => ({ ...r, purchase_price: Number(r.purchase_price) })),
      playingXI: xi,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.put('/:roomId/teams/:teamId/xi', requireAuth, async (req, res) => {
  try {
    const { players } = req.body; // [{ player_id, batting_position, is_captain, is_wicketkeeper }]
    if (!Array.isArray(players) || players.length !== 11) {
      return res.status(400).json({ error: 'Playing XI must contain exactly 11 players' });
    }

    await withTransaction(async (client) => {
      const { rows: tRows } = await client.query(
        `SELECT t.*, r.status AS room_status, r.enforce_overseas_limit, r.max_overseas_xi
         FROM teams t
         JOIN auction_rooms r ON r.id = t.room_id
         WHERE t.id = $1 AND t.room_id = $2
         FOR UPDATE OF t`,
        [req.params.teamId, req.params.roomId]
      );
      const team = tRows[0];
      if (!team) throw new Error('Team not found');
      if (team.owner_id !== req.user.id) throw new Error('Unauthorized: only the team owner can edit this Playing XI');
      if (team.xi_locked || ['xi_locked', 'finished'].includes(team.room_status)) {
        throw new Error('Playing XI submissions have been locked by the host');
      }
      if (!['xi_selection', 'completed'].includes(team.room_status)) {
        throw new Error('Finalize the auction before submitting Playing XI');
      }

      const uniqueIds = new Set(players.map((p) => p.player_id));
      if (uniqueIds.size !== 11) throw new Error('Playing XI cannot contain duplicate players');

      const captains = players.filter((p) => p.is_captain);
      const keepers = players.filter((p) => p.is_wicketkeeper);
      if (captains.length !== 1) throw new Error('Designate exactly 1 Captain');
      if (keepers.length !== 1) throw new Error('Designate exactly 1 Wicketkeeper');

      const { rows: rosterRows } = await client.query(
        `SELECT p.* FROM team_rosters tr JOIN players p ON p.id = tr.player_id WHERE tr.team_id = $1`,
        [team.id]
      );
      const rosterMap = new Map(rosterRows.map((p) => [p.id, p]));

      const selectedRecords = [];
      for (const entry of players) {
        const p = rosterMap.get(entry.player_id);
        if (!p) throw new Error(`Player ID ${entry.player_id} is not in your squad`);
        selectedRecords.push(p);
      }

      // Bowling options validation: >= 5 bowlers/all-rounders
      const bowlingOptions = selectedRecords.filter(
        (p) =>
          isBowlerRole(p.primary_role) ||
          p.primary_role === 'All-Rounder' ||
          p.secondary_role === 'Spin Bowler' ||
          p.secondary_role === 'Fast Bowler'
      );
      if (bowlingOptions.length < 5) {
        throw new Error(`At least 5 bowling options (including all-rounders) are required; found ${bowlingOptions.length}`);
      }

      // Optional IPL-style max 4 overseas check
      if (team.enforce_overseas_limit) {
        const overseasCount = selectedRecords.filter((p) => isOverseas(p.country)).length;
        if (overseasCount > team.max_overseas_xi) {
          throw new Error(
            `Overseas limit exceeded: ${overseasCount} selected (maximum ${team.max_overseas_xi} allowed)`
          );
        }
      }

      await client.query('DELETE FROM playing_xis WHERE team_id = $1', [team.id]);
      for (let i = 0; i < players.length; i++) {
        const p = players[i];
        await client.query(
          `INSERT INTO playing_xis (team_id, player_id, batting_position, is_captain, is_wicketkeeper)
           VALUES ($1, $2, $3, $4, $5)`,
          [team.id, p.player_id, p.batting_position || i + 1, Boolean(p.is_captain), Boolean(p.is_wicketkeeper)]
        );
      }
      await client.query('UPDATE teams SET xi_submitted = TRUE WHERE id = $1', [team.id]);
      await client.query(
        `INSERT INTO auction_events (room_id, event_type, event_payload) VALUES ($1, 'XI_SUBMITTED', $2::jsonb)`,
        [team.room_id, JSON.stringify({ teamId: team.id, teamName: team.team_name })]
      );
    });

    await auctionEngine.broadcastRoomState(req.params.roomId);
    res.json({ submitted: true });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

router.post('/:roomId/lock-xis', requireAuth, async (req, res) => {
  try {
    await withTransaction(async (client) => {
      const { rows } = await client.query('SELECT * FROM auction_rooms WHERE id = $1 FOR UPDATE', [req.params.roomId]);
      const room = rows[0];
      if (!room) throw new Error('Room not found');
      if (room.host_id !== req.user.id) throw new Error('Only host can lock Playing XIs');

      const { rows: teams } = await client.query('SELECT * FROM teams WHERE room_id = $1', [room.id]);
      const missing = teams.filter((t) => !t.xi_submitted);
      if (missing.length > 0) {
        throw new Error(`All 8 teams must submit Playing XI first. Missing: ${missing.map((t) => t.team_name).join(', ')}`);
      }
      await client.query('UPDATE teams SET xi_locked = TRUE WHERE room_id = $1', [room.id]);
      await client.query(`UPDATE auction_rooms SET status = 'xi_locked', updated_at = NOW() WHERE id = $1`, [room.id]);
    });

    await computeAndSaveResults(req.params.roomId);
    await auctionEngine.broadcastRoomState(req.params.roomId);
    res.json({ locked: true, calculated: true });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

router.post('/:roomId/calculate-results', requireAuth, async (req, res) => {
  try {
    const { rows } = await query('SELECT host_id FROM auction_rooms WHERE id = $1', [req.params.roomId]);
    if (!rows[0]) return res.status(404).json({ error: 'Room not found' });
    if (rows[0].host_id !== req.user.id) return res.status(403).json({ error: 'Only host can calculate results' });

    await computeAndSaveResults(req.params.roomId);
    await auctionEngine.broadcastRoomState(req.params.roomId);
    res.json({ calculated: true });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

router.get('/:roomId/results', async (req, res) => {
  try {
    const { rows: rRows } = await query('SELECT * FROM auction_rooms WHERE id = $1', [req.params.roomId]);
    const room = rRows[0];
    if (!room) return res.status(404).json({ error: 'Room not found' });

    const { rows: rankings } = await query(
      `SELECT tr.*, t.team_name, t.short_name, t.color, t.owner_display_name, t.remaining_purse, t.total_spent,
              (
                SELECT JSON_AGG(JSON_BUILD_OBJECT(
                  'player_id', xi.player_id,
                  'batting_position', xi.batting_position,
                  'is_captain', xi.is_captain,
                  'is_wicketkeeper', xi.is_wicketkeeper,
                  'name', p.name,
                  'country', p.country,
                  'primary_role', p.primary_role,
                  'calculated_rating', p.calculated_rating,
                  'rating_breakdown', p.rating_breakdown,
                  'purchase_price', ro.purchase_price
                ) ORDER BY xi.batting_position ASC)
                FROM playing_xis xi
                JOIN players p ON p.id = xi.player_id
                LEFT JOIN team_rosters ro ON ro.team_id = xi.team_id AND ro.player_id = xi.player_id
                WHERE xi.team_id = t.id
              ) AS playing_xi
       FROM team_ratings tr
       JOIN teams t ON t.id = tr.team_id
       WHERE tr.room_id = $1
       ORDER BY tr.rank ASC, tr.final_score DESC, tr.balance_score DESC`,
      [room.id]
    );

    if (rankings.length === 0) {
      return res.json({ room, rankings: [], highlights: null });
    }

    const bestBatting = rankings.slice().sort((a, b) => Number(b.batting_score) - Number(a.batting_score))[0];
    const bestBowling = rankings.slice().sort((a, b) => Number(b.bowling_score) - Number(a.bowling_score))[0];
    const bestAllRounder = rankings.slice().sort((a, b) => Number(b.allrounder_score) - Number(a.allrounder_score))[0];

    const allXiPlayers = [];
    for (const r of rankings) {
      for (const p of r.playing_xi || []) {
        allXiPlayers.push({ ...p, team_name: r.team_name, team_short: r.short_name, team_color: r.color });
      }
    }
    const topRatedPlayers = allXiPlayers
      .filter((p) => p.calculated_rating !== null)
      .sort((a, b) => Number(b.calculated_rating) - Number(a.calculated_rating))
      .slice(0, 6);

    const mostExpensive = allXiPlayers
      .slice()
      .sort((a, b) => Number(b.purchase_price || 0) - Number(a.purchase_price || 0))
      .slice(0, 5);

    res.json({
      room,
      rankings: rankings.map((r) => ({
        ...r,
        batting_score: Number(r.batting_score),
        bowling_score: Number(r.bowling_score),
        allrounder_score: Number(r.allrounder_score),
        wicketkeeping_score: Number(r.wicketkeeping_score),
        balance_score: Number(r.balance_score),
        final_score: Number(r.final_score),
        remaining_purse: Number(r.remaining_purse),
        total_spent: Number(r.total_spent),
      })),
      highlights: {
        champions: rankings.filter((r) => r.rank === 1).map((r) => ({
          team_id: r.team_id,
          team_name: r.team_name,
          short_name: r.short_name,
          color: r.color,
          final_score: Number(r.final_score),
          is_shared_champion: r.is_shared_champion,
        })),
        bestBatting: { team_name: bestBatting.team_name, score: Number(bestBatting.batting_score) },
        bestBowling: { team_name: bestBowling.team_name, score: Number(bestBowling.bowling_score) },
        bestAllRounder: { team_name: bestAllRounder.team_name, score: Number(bestAllRounder.allrounder_score) },
        topRatedPlayers,
        mostExpensive,
      },
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;

