const { query, withTransaction } = require('../config/db');
const { evaluatePlayingXI, isOverseas, isBowlerRole } = require('./ratingEngine');

const MANAGER_PERSONAS = [
  { name: 'Rohan Mehta', archetype: 'balanced_analyst', risk: 1.01, marqueeBias: 1.03, paceBias: 1.02, spinBias: 1.01, batBias: 1.02, arBias: 1.06, wkBias: 1.03 },
  { name: 'Vikram Singhania', archetype: 'marquee_hunter', risk: 1.10, marqueeBias: 1.15, paceBias: 1.04, spinBias: 0.96, batBias: 1.08, arBias: 1.03, wkBias: 1.00 },
  { name: 'Kabir Malhotra', archetype: 'bowling_fortress', risk: 1.02, marqueeBias: 0.98, paceBias: 1.15, spinBias: 1.12, batBias: 0.95, arBias: 1.10, wkBias: 1.00 },
  { name: 'Ananya Rao', archetype: 'value_sniper', risk: 0.94, marqueeBias: 0.95, paceBias: 1.03, spinBias: 1.06, batBias: 1.01, arBias: 1.12, wkBias: 1.02 },
  { name: 'Siddharth Verma', archetype: 'batting_juggernaut', risk: 1.07, marqueeBias: 1.10, paceBias: 0.96, spinBias: 0.98, batBias: 1.15, arBias: 1.04, wkBias: 1.05 },
  { name: 'Devansh Patel', archetype: 'balanced_analyst', risk: 1.00, marqueeBias: 1.01, paceBias: 1.05, spinBias: 1.04, batBias: 1.01, arBias: 1.08, wkBias: 1.04 },
  { name: 'Meera Krishnan', archetype: 'allround_architect', risk: 1.04, marqueeBias: 1.03, paceBias: 1.00, spinBias: 1.08, batBias: 1.02, arBias: 1.16, wkBias: 1.02 },
  { name: 'Arjun Deshmukh', archetype: 'marquee_hunter', risk: 1.08, marqueeBias: 1.12, paceBias: 1.09, spinBias: 0.96, batBias: 1.05, arBias: 1.01, wkBias: 1.03 },
  { name: 'Nikhil Joshi', archetype: 'value_sniper', risk: 0.96, marqueeBias: 0.97, paceBias: 1.02, spinBias: 1.05, batBias: 1.03, arBias: 1.06, wkBias: 1.04 },
  { name: 'Tara Nair', archetype: 'bowling_fortress', risk: 1.02, marqueeBias: 1.00, paceBias: 1.13, spinBias: 1.08, batBias: 0.97, arBias: 1.07, wkBias: 1.01 },
];

// In-memory state per room for bid pacing, passed lots, and post-lot advance timers
const roomAutoStates = new Map();
let engineHooks = null;

function bindEngineHooks(hooks) {
  engineHooks = hooks;
}

function getRoomAutoState(roomId) {
  let st = roomAutoStates.get(roomId);
  if (!st) {
    st = {
      bidTimeout: null,
      advanceTimeout: null,
      activeLotId: null,
      passedTeamIds: new Set(),
      evaluating: false,
    };
    roomAutoStates.set(roomId, st);
  }
  return st;
}

function clearBidTimeout(roomId) {
  const st = roomAutoStates.get(roomId);
  if (st?.bidTimeout) {
    clearTimeout(st.bidTimeout);
    st.bidTimeout = null;
  }
}

function clearAdvanceTimeout(roomId) {
  const st = roomAutoStates.get(roomId);
  if (st?.advanceTimeout) {
    clearTimeout(st.advanceTimeout);
    st.advanceTimeout = null;
  }
}

function clearRoomAutoState(roomId) {
  clearBidTimeout(roomId);
  clearAdvanceTimeout(roomId);
  const st = roomAutoStates.get(roomId);
  if (st) {
    st.activeLotId = null;
    st.passedTeamIds.clear();
  }
}

function getPassedTeamIds(roomId, lotId) {
  const st = roomAutoStates.get(roomId);
  if (!st || st.activeLotId !== lotId) return [];
  return Array.from(st.passedTeamIds);
}

function deterministicHash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967295; // [0, 1]
}

function roundToIncrement(val, increment, floor = 0) {
  const inc = Math.max(0.05, Number(increment) || 0.25);
  const stepped = Math.floor((val + 1e-6) / inc) * inc;
  return Math.max(floor, Math.round(stepped * 100) / 100);
}

function roundMoney(val) {
  return Math.round(Number(val) * 100) / 100;
}

function getEffectiveRating(player) {
  const raw = player.calculated_rating !== null && player.calculated_rating !== undefined
    ? Number(player.calculated_rating)
    : 42;
  const bd = player.rating_breakdown || {};
  let bonus = 0;
  if (player.primary_role === 'All-Rounder') {
    bonus += 2.5;
  } else if (isBowlerRole(player.primary_role) && bd.battingScore && Number(bd.battingScore) >= 52) {
    bonus += 2.2;
  } else if (player.primary_role === 'Batter' && bd.bowlingScore && Number(bd.bowlingScore) >= 50) {
    bonus += 2.0;
  } else if (player.primary_role === 'Wicketkeeper' && bd.battingScore && Number(bd.battingScore) >= 65) {
    bonus += 1.8;
  }
  return raw + bonus;
}

function isPlayerKeeper(p) {
  return p.primary_role === 'Wicketkeeper' || p.secondary_role === 'Wicketkeeper';
}

function isPlayerBowlingOption(p) {
  return (
    isBowlerRole(p.primary_role) ||
    p.primary_role === 'All-Rounder' ||
    p.secondary_role === 'Spin Bowler' ||
    p.secondary_role === 'Fast Bowler'
  );
}

function isPacePlayer(p) {
  return p.primary_role === 'Fast Bowler' || p.secondary_role === 'Fast Bowler' || p.primary_role === 'Bowler';
}

function isSpinPlayer(p) {
  return p.primary_role === 'Spin Bowler' || p.secondary_role === 'Spin Bowler';
}

/**
 * Populates any unclaimed team slots in a room with realistic, balanced manager personas.
 */
async function assignOpenFranchiseManagers(client, roomId) {
  const { rows: teams } = await client.query(
    'SELECT * FROM teams WHERE room_id = $1 ORDER BY slot_index ASC FOR UPDATE',
    [roomId]
  );

  const takenNames = new Set(
    teams
      .filter((t) => t.owner_display_name)
      .map((t) => t.owner_display_name.trim().toLowerCase())
  );

  const shuffledPersonas = MANAGER_PERSONAS.slice().sort(() => Math.random() - 0.5);
  let pIdx = 0;

  for (const t of teams) {
    if (t.owner_id || t.is_auto) continue;
    let persona = null;
    while (pIdx < shuffledPersonas.length) {
      const candidate = shuffledPersonas[pIdx++];
      if (!takenNames.has(candidate.name.toLowerCase())) {
        persona = candidate;
        break;
      }
    }
    if (!persona) {
      persona = {
        ...MANAGER_PERSONAS[t.slot_index % MANAGER_PERSONAS.length],
        name: `Manager ${t.short_name}`,
      };
    }
    takenNames.add(persona.name.toLowerCase());

    await client.query(
      `UPDATE teams
       SET owner_display_name = $1,
           is_auto = TRUE,
           is_ready = TRUE,
           auto_profile = $2::jsonb
       WHERE id = $3`,
      [persona.name, JSON.stringify(persona), t.id]
    );
  }
}

/**
 * Core strategic auction valuation model aligned with Rating Engine + IPL squad constraints.
 */
function computeLotValuation(team, lot, context) {
  const { room, pendingStats, totalOpenSlots, totalPendingLots } = context;
  const squadSize = room.squad_size;
  const minPrice = Number(room.min_base_price);
  const increment = Number(room.bid_increment);
  const roster = team.roster || [];
  const remainingSlots = Math.max(0, squadSize - roster.length);

  if (remainingSlots <= 0) return 0;

  const reserveNeeded = Math.max(0, remainingSlots - 1) * minPrice;
  const maxBidAllowed = roundMoney(Number(team.remaining_purse) - reserveNeeded);
  const minNextBid =
    lot.current_bid === null
      ? roundMoney(lot.base_price)
      : roundMoney(Number(lot.current_bid) + increment);

  if (maxBidAllowed < minNextBid) return 0;

  const playerIsOverseas = isOverseas(lot.country);
  const indianCountOwned = roster.filter((p) => !isOverseas(p.country)).length;
  const overseasOwned = roster.length - indianCountOwned;
  const minRequiredIndiansInSquad = room.enforce_overseas_limit
    ? Math.max(0, 11 - (room.max_overseas_xi || 4))
    : 0;

  // Hard constraint: never pick an overseas player if doing so leaves too few remaining slots for 7 Indians
  const remainingSlotsAfterThis = remainingSlots - 1;
  if (playerIsOverseas && indianCountOwned + remainingSlotsAfterThis < minRequiredIndiansInSquad) {
    return 0;
  }

  const effRating = getEffectiveRating(lot);
  const purseScale = Math.max(0.25, Number(room.purse) / 100);
  const persona = team.auto_profile || MANAGER_PERSONAS[0];

  // 1. Base fair market value curve (in Cr, scaled by purse)
  let baseFairCr;
  if (effRating >= 88) baseFairCr = (14.5 + (effRating - 88) * 0.9) * purseScale;
  else if (effRating >= 82) baseFairCr = (9.5 + (effRating - 82) * 0.82) * purseScale;
  else if (effRating >= 75) baseFairCr = (5.2 + (effRating - 75) * 0.61) * purseScale;
  else if (effRating >= 66) baseFairCr = (2.4 + (effRating - 66) * 0.31) * purseScale;
  else if (effRating >= 55) baseFairCr = (0.9 + (effRating - 55) * 0.13) * purseScale;
  else baseFairCr = Math.max(minPrice, (0.25 + Math.max(0, effRating - 30) * 0.025) * purseScale);

  // 2. Analyze current squad composition vs ideal 16-man IPL blueprint
  const keepers = roster.filter(isPlayerKeeper);
  const batters = roster.filter((p) => p.primary_role === 'Batter');
  const allRounders = roster.filter((p) => p.primary_role === 'All-Rounder');
  const specBowlers = roster.filter((p) => isBowlerRole(p.primary_role));
  const bowlingOpts = roster.filter(isPlayerBowlingOption);
  const paceOwned = roster.filter(isPacePlayer);
  const spinOwned = roster.filter(isSpinPlayer);
  const osRosterRatings = roster
    .filter((p) => isOverseas(p.country))
    .map(getEffectiveRating)
    .sort((a, b) => b - a);

  let needMult = 1.0;
  let personaRoleBias = 1.0;

  if (isPlayerKeeper(lot)) {
    personaRoleBias *= persona.wkBias || 1.0;
    if (keepers.length === 0) {
      // Urgently need primary wicketkeeper (huge rating engine penalty without natural WK)
      const scarcity = pendingStats.keepersLeft <= 4 ? 1.18 : 1.0;
      needMult *= (effRating >= 66 ? 1.38 : 1.18) * scarcity;
    } else if (keepers.length === 1) {
      const bestWkRating = getEffectiveRating(keepers[0]);
      if (effRating > bestWkRating + 5) needMult *= 1.12; // genuine starter upgrade
      else needMult *= 0.68; // decent backup
    } else {
      needMult *= 0.34; // already hold 2 keepers
    }
  } else if (lot.primary_role === 'All-Rounder') {
    personaRoleBias *= persona.arBias || 1.0;
    if (allRounders.length < 2) {
      // Top 2 all-rounders feed batting (30%), bowling (30%), AR (15%), AND balance (15%)
      needMult *= effRating >= 68 ? 1.28 : 1.12;
    } else if (allRounders.length === 2) {
      needMult *= 1.04;
    } else if (allRounders.length >= 4) {
      needMult *= 0.55;
    }
  } else if (lot.primary_role === 'Batter') {
    personaRoleBias *= persona.batBias || 1.0;
    if (batters.length < 3) {
      needMult *= 1.18;
    } else if (batters.length < 5) {
      needMult *= 0.96;
    } else if (batters.length === 5) {
      needMult *= 0.72;
    } else {
      needMult *= 0.42;
    }
  } else if (isBowlerRole(lot.primary_role)) {
    if (isSpinPlayer(lot)) {
      personaRoleBias *= persona.spinBias || 1.0;
      if (spinOwned.length === 0) needMult *= 1.26;
      else if (spinOwned.length === 1) needMult *= 1.06;
      else if (spinOwned.length >= 3) needMult *= 0.52;
    } else {
      personaRoleBias *= persona.paceBias || 1.0;
      if (paceOwned.length < 2) needMult *= 1.24;
      else if (paceOwned.length < 4) needMult *= 1.02;
      else needMult *= 0.55;
    }
    if (specBowlers.length < 3 || bowlingOpts.length < 5) {
      needMult *= 1.12;
    }
  }

  // Marquee hunter boost on S-tier icons
  if (effRating >= 80) {
    personaRoleBias *= persona.marqueeBias || 1.0;
  }

  // Late-squad mandatory hole protection: if <= 3 slots left & still missing keeper or 5 bowling options
  const missingKeeper = keepers.length === 0;
  const missingBowlersNeeded = Math.max(0, 5 - bowlingOpts.length);
  const reserveSlotsForMandatory = (missingKeeper && !isPlayerKeeper(lot) ? 1 : 0) +
    (!isPlayerBowlingOption(lot) ? missingBowlersNeeded : 0);

  if (remainingSlots - 1 < reserveSlotsForMandatory) {
    // Buying this non-mandatory player would leave too few slots for keeper/bowlers!
    return 0;
  }
  if (missingKeeper && remainingSlots <= 3 && !isPlayerKeeper(lot)) {
    needMult *= 0.35; // conserve purse for upcoming keeper
  }

  // 3. Overseas vs Indian domestic economics
  let originMult = 1.0;
  if (!playerIsOverseas) {
    // Elite Indian talent avoids the 4-overseas XI bottleneck — high strategic premium
    originMult = effRating >= 72 ? 1.22 : effRating >= 60 ? 1.12 : 1.05;
  } else if (room.enforce_overseas_limit) {
    const maxOsXi = room.max_overseas_xi || 4;
    if (osRosterRatings.length < maxOsXi) {
      originMult = effRating >= 76 ? 1.02 : 0.90;
    } else if (osRosterRatings.length < 6) {
      const fourthBestOs = osRosterRatings[maxOsXi - 1] || 0;
      if (effRating > fourthBestOs + 4) {
        originMult = 0.84; // starter upgrade
      } else {
        originMult = 0.42; // overseas backup only
      }
    } else {
      originMult = 0.16; // already 6+ overseas in squad
    }
  }

  // 4. Purse liquidity factor (richer teams bid harder; cash-strapped teams economize)
  const initialPerSlot = Number(team.initial_purse) / squadSize;
  const currentPerSlot = Number(team.remaining_purse) / remainingSlots;
  const liquidityRatio = initialPerSlot > 0 ? currentPerSlot / initialPerSlot : 1.0;
  const liquidityMult = Math.max(0.55, Math.min(1.65, Math.pow(liquidityRatio, 0.72)));

  // 5. Pool scarcity & deterministic team-lot flavor variance
  const poolSupplyRatio = totalOpenSlots > 0 ? totalPendingLots / totalOpenSlots : 1.5;
  const scarcityMult = poolSupplyRatio < 1.25 ? 1.15 : poolSupplyRatio < 1.5 ? 1.06 : 1.0;

  const h = deterministicHash(`${room.id}:${lot.id}:${team.id}`);
  const jitter = 0.88 + h * 0.26; // 0.88x .. 1.14x

  // Strategic rival-check bluff: rarely push +15% on an underpriced S-tier star if team has surplus cash
  let bluffBump = 1.0;
  if (effRating >= 82 && liquidityRatio >= 1.05 && lot.current_bid !== null && lot.current_bid < baseFairCr * 0.55 && h > 0.78) {
    bluffBump = 1.12;
  }

  let rawTarget =
    baseFairCr *
    needMult *
    personaRoleBias *
    originMult *
    liquidityMult *
    scarcityMult *
    (persona.risk || 1.0) *
    jitter *
    bluffBump;

  // 6. Pacing cap so early roster doesn't over-concentrate purse on 1 slot
  let singleLotShareCap = 1.0;
  if (remainingSlots >= 10) singleLotShareCap = 0.29;
  else if (remainingSlots >= 6) singleLotShareCap = 0.42;
  else if (remainingSlots >= 3) singleLotShareCap = 0.62;
  const pacingCap = roundMoney(maxBidAllowed * singleLotShareCap);
  const softMaxCap = Math.max(minPrice, effRating >= 84 ? Math.max(pacingCap, maxBidAllowed * 0.34) : pacingCap);

  rawTarget = Math.min(rawTarget, softMaxCap, maxBidAllowed);

  // 7. Endgame squad completion override: do not finish short of 16 players!
  const remainingRatioForLeague = totalOpenSlots > 0 ? totalPendingLots / totalOpenSlots : 2;
  if (
    (remainingRatioForLeague <= 1.38 || totalPendingLots <= remainingSlots * 2 + 4) &&
    remainingSlots > 0 &&
    lot.base_price <= maxBidAllowed
  ) {
    const floorCompletionBid = Math.min(
      maxBidAllowed,
      Math.max(Number(lot.base_price), Math.min(currentPerSlot * 0.9, Number(lot.base_price) + increment * 3))
    );
    if (effRating >= 45 || totalPendingLots <= totalOpenSlots * 1.12) {
      rawTarget = Math.max(rawTarget, floorCompletionBid);
    }
  }

  const finalValuation = roundToIncrement(rawTarget, increment, 0);
  return Math.min(maxBidAllowed, finalValuation);
}

/**
 * Evaluate active lot and schedule either the next smart virtual bid or timer fast-forward.
 */
async function evaluateRoomLot(roomId, expectedLotId) {
  if (!engineHooks) return;
  const st = getRoomAutoState(roomId);
  if (st.evaluating) return;
  st.evaluating = true;

  try {
    const state = await engineHooks.getFullRoomState(roomId);
    if (!state || state.room.status !== 'live' || !state.currentLot) return;
    const { room, teams, currentLot, lots } = state;
    if (expectedLotId && currentLot.id !== expectedLotId) return;

    const autoTeams = teams.filter((t) => t.is_auto && t.remaining_slots > 0);
    if (autoTeams.length === 0) {
      await maybeFastForwardIfDone(room, currentLot, teams, false);
      return;
    }

    const pendingLots = (lots || []).filter((l) => l.status === 'pending');
    const pendingStats = {
      keepersLeft: pendingLots.filter((l) => l.primary_role === 'Wicketkeeper').length,
      allRoundersLeft: pendingLots.filter((l) => l.primary_role === 'All-Rounder').length,
      bowlersLeft: pendingLots.filter((l) => isBowlerRole(l.primary_role)).length,
    };
    const totalOpenSlots = teams.reduce((acc, t) => acc + t.remaining_slots, 0);

    const minNextBid =
      currentLot.current_bid === null
        ? roundMoney(currentLot.base_price)
        : roundMoney(Number(currentLot.current_bid) + Number(room.bid_increment));

    const context = {
      room,
      pendingStats,
      totalOpenSlots,
      totalPendingLots: pendingLots.length,
    };

    const hungryCandidates = [];
    for (const t of autoTeams) {
      if (t.id === currentLot.current_bidder_team_id) continue;
      if (t.max_bid_allowed < minNextBid) continue;

      const maxPay = computeLotValuation(t, currentLot, context);
      if (maxPay >= minNextBid) {
        const headroom = roundMoney(maxPay - minNextBid);
        hungryCandidates.push({ team: t, maxPay, headroom });
      }
    }

    if (hungryCandidates.length === 0) {
      await maybeFastForwardIfDone(room, currentLot, teams, false);
      return;
    }

    // Weighted choice among top hungry contenders so wars look realistic
    hungryCandidates.sort((a, b) => b.headroom - a.headroom);
    const pool = hungryCandidates.slice(0, Math.min(3, hungryCandidates.length));
    const chosen =
      pool.length === 1
        ? pool[0]
        : pool[Math.floor(Math.pow(Math.random(), 1.65) * pool.length)];

    const inc = Number(room.bid_increment);
    let bidAmount = minNextBid;
    const msRemaining = room.lot_ends_at
      ? Math.max(0, new Date(room.lot_ends_at).getTime() - Date.now())
      : room.bid_timer_seconds * 1000;

    // Decisive +2x increment jump ~16% of the time when headroom is huge & plenty of clock left
    if (
      currentLot.current_bid !== null &&
      chosen.headroom >= inc * 8 &&
      msRemaining > 7000 &&
      Math.random() < 0.16
    ) {
      bidAmount = roundMoney(minNextBid + inc);
    }

    // Natural human-like reaction delay clamped safely before lot expiration
    let delayMs;
    if (currentLot.current_bid === null) {
      // Give human players a clear view before an AI places the opening bid
      delayMs = room.timer_phase === 'final_call'
        ? 1800 + Math.random() * 2400
        : 2200 + Math.random() * 2800;
    } else if (msRemaining <= 5500) {
      delayMs = Math.min(Math.max(450, msRemaining - 650), 750 + Math.random() * 850);
    } else if (chosen.headroom >= inc * 6) {
      delayMs = 1150 + Math.random() * 1250;
    } else {
      delayMs = 1750 + Math.random() * 1750;
    }
    delayMs = Math.max(450, Math.min(delayMs, Math.max(450, msRemaining - 600)));

    clearBidTimeout(roomId);
    st.activeLotId = currentLot.id;
    st.bidTimeout = setTimeout(async () => {
      st.bidTimeout = null;
      try {
        await engineHooks.placeBid({
          roomId,
          teamId: chosen.team.id,
          userId: null,
          requestedAmount: bidAmount,
          isAuto: true,
        });
      } catch {
        // Race with human bid or expiry — re-evaluate cleanly if still live
        evaluateRoomLot(roomId, currentLot.id).catch(() => {});
      }
    }, delayMs);
  } catch (err) {
    console.error(`Auto-manager evaluate error for room ${roomId}:`, err);
  } finally {
    st.evaluating = false;
  }
}

/**
 * If no virtual manager wants to outbid AND every active human franchise with open slots
 * already leads the bid, lacks purse/slots, or clicked Pass, fast-forward timer to ~2.2s.
 */
async function maybeFastForwardIfDone(room, currentLot, teams, hasScheduledAutoBid) {
  if (hasScheduledAutoBid || !engineHooks || !room.lot_ends_at) return;
  const st = getRoomAutoState(room.id);
  const msRemaining = new Date(room.lot_ends_at).getTime() - Date.now();
  if (msRemaining <= 2100) return;

  const inc = Number(room.bid_increment);
  const minNextBid =
    currentLot.current_bid === null
      ? roundMoney(currentLot.base_price)
      : roundMoney(Number(currentLot.current_bid) + inc);

  const humanTeamsStillInPlay = teams.filter((t) => {
    if (t.is_auto || !t.owner_id) return false;
    if (t.remaining_slots <= 0) return false;
    if (t.id === currentLot.current_bidder_team_id) return false;
    if (t.max_bid_allowed < minNextBid) return false;
    if (st.activeLotId === currentLot.id && st.passedTeamIds.has(t.id)) return false;
    return true;
  });

  if (humanTeamsStillInPlay.length === 0) {
    // Only skip past 'waiting' into immediate resolve when every human explicitly passed/cannot bid
    const shortenedEnd = new Date(Date.now() + 1100);
    await engineHooks.shortenLotTimer(
      room.id,
      currentLot.id,
      shortenedEnd,
      room.timer_phase === 'waiting' ? 'final_call' : null
    );
  }
}

function onLotActivated(roomId, lotId) {
  clearAdvanceTimeout(roomId);
  clearBidTimeout(roomId);
  const st = getRoomAutoState(roomId);
  st.activeLotId = lotId;
  st.passedTeamIds.clear();
  evaluateRoomLot(roomId, lotId).catch(() => {});
}

function onBidPlaced(roomId, lotId) {
  clearBidTimeout(roomId);
  const st = getRoomAutoState(roomId);
  st.activeLotId = lotId;
  evaluateRoomLot(roomId, lotId).catch(() => {});
}

async function markTeamPassed(roomId, userId) {
  if (!engineHooks) return null;
  const state = await engineHooks.getFullRoomState(roomId);
  if (!state || state.room.status !== 'live' || !state.currentLot) {
    throw new Error('No active lot to pass');
  }
  const myTeam = state.teams.find((t) => t.owner_id === userId);
  if (!myTeam) throw new Error('You do not own a team in this room');
  if (state.currentLot.current_bidder_team_id === myTeam.id) {
    throw new Error('You already hold the highest bid');
  }

  const st = getRoomAutoState(roomId);
  st.activeLotId = state.currentLot.id;
  st.passedTeamIds.add(myTeam.id);

  // Re-check whether all bidding is now settled -> fast-forward!
  if (!st.bidTimeout) {
    await evaluateRoomLot(roomId, state.currentLot.id);
  }
  await engineHooks.broadcastRoomState(roomId);
  return myTeam.id;
}

function onLotResolved(roomId) {
  clearRoomAutoState(roomId);
  if (!engineHooks) return;
  const st = getRoomAutoState(roomId);
  st.advanceTimeout = setTimeout(async () => {
    st.advanceTimeout = null;
    try {
      const state = await engineHooks.getFullRoomState(roomId);
      if (!state) return;
      if (state.room.status !== 'live') return;
      if (state.currentLot) return;
      // Auto-advance straight into Playing XI selection once all squads fill in auto-managed rooms
      if (state.checklist.allSlotsFilled) {
        if (state.room.is_auto_room && engineHooks.finalizeAuctionSystem) {
          await engineHooks.finalizeAuctionSystem(roomId);
        }
        return;
      }
      if (!state.room.auto_advance) return;
      if (state.checklist.pendingCount <= 0) return;
      await engineHooks.introduceNextLot(roomId, null, { systemAdvance: true });
    } catch (err) {
      console.error(`Auto-advance error for room ${roomId}:`, err);
    }
  }, 2900);
}

/**
 * Generates ordered batting lineup [1..11], captain, and keeper from an 11-player subset,
 * optimizing top-7 batting vs tail bowlers [8..11] per Rating Engine rules.
 */
function arrangeOptimalBattingOrder(elevenEntries) {
  // Separate players with specialist bowler role vs top-7 batters/ARs/WKs
  const scored = elevenEntries.map((entry) => {
    const bd = entry.player.rating_breakdown || {};
    const bat = bd.battingScore !== null && bd.battingScore !== undefined ? Number(bd.battingScore) : 30;
    const bowl = bd.bowlingScore !== null && bd.bowlingScore !== undefined ? Number(bd.bowlingScore) : 0;
    const overall = entry.player.calculated_rating !== null && entry.player.calculated_rating !== undefined
      ? Number(entry.player.calculated_rating)
      : 40;
    const isSpecTail = isBowlerRole(entry.player.primary_role) && bat < 55;
    return { entry, bat, bowl, overall, isSpecTail };
  });

  scored.sort((a, b) => {
    if (a.isSpecTail !== b.isSpecTail) return a.isSpecTail ? 1 : -1;
    if (!a.isSpecTail) return b.bat - a.bat;
    return b.bat - a.bat;
  });

  const bestKeeper = elevenEntries
    .slice()
    .sort((a, b) => {
      const aNatural = isPlayerKeeper(a.player) ? 1 : 0;
      const bNatural = isPlayerKeeper(b.player) ? 1 : 0;
      if (bNatural !== aNatural) return bNatural - aNatural;
      const aKeep = Number(a.player.rating_breakdown?.keepingScore ?? a.player.calculated_rating ?? 0);
      const bKeep = Number(b.player.rating_breakdown?.keepingScore ?? b.player.calculated_rating ?? 0);
      return bKeep - aKeep;
    })[0];

  const bestCaptain = elevenEntries
    .slice()
    .sort((a, b) => Number(b.player.calculated_rating ?? 0) - Number(a.player.calculated_rating ?? 0))[0];

  return scored.map((s, idx) => ({
    ...s.entry,
    batting_position: idx + 1,
    is_captain: s.entry.player.id === bestCaptain.player.id,
    is_wicketkeeper: s.entry.player.id === bestKeeper.player.id,
  }));
}

/**
 * Enumerates valid 11-player combinations from up to ~18 players and picks the exact
 * highest-scoring Playing XI under ratingEngine.evaluatePlayingXI.
 */
function pickOptimalPlayingXI(rosterEntries, room) {
  const n = rosterEntries.length;
  if (n < 11) return null;

  const enforceOs = room.enforce_overseas_limit !== false;
  const maxOs = room.max_overseas_xi || 4;
  const hasNaturalKeeperInSquad = rosterEntries.some((e) => isPlayerKeeper(e.player));
  const weights = room.rating_weights;

  // Quick pre-sort if squad > 18 to keep combinations under ~30k max
  const candidates = n <= 18
    ? rosterEntries
    : rosterEntries.slice().sort((a, b) => getEffectiveRating(b.player) - getEffectiveRating(a.player)).slice(0, 18);

  const m = candidates.length;
  const current = [];
  const topSubsets = [];

  function dfs(start, osCount, bowlCount, keeperCount) {
    const need = 11 - current.length;
    if (need === 0) {
      if (bowlCount < 5) return;
      if (hasNaturalKeeperInSquad && keeperCount < 1) return;
      // Fast proxy heuristic before exact evaluatePlayingXI on top finalists
      let proxy = 0;
      for (const e of current) proxy += getEffectiveRating(e.player);
      topSubsets.push({ proxy, list: current.slice() });
      return;
    }
    if (m - start < need) return;

    for (let i = start; i <= m - need; i++) {
      const e = candidates[i];
      const nextOs = osCount + (isOverseas(e.player.country) ? 1 : 0);
      if (enforceOs && nextOs > maxOs) continue;
      const nextBowl = bowlCount + (isPlayerBowlingOption(e.player) ? 1 : 0);
      const nextKeeper = keeperCount + (isPlayerKeeper(e.player) ? 1 : 0);
      current.push(e);
      dfs(i + 1, nextOs, nextBowl, nextKeeper);
      current.pop();
    }
  }

  dfs(0, 0, 0, 0);

  // Fallback if strict keeper/bowler filter yielded nothing (should rarely happen)
  if (topSubsets.length === 0) {
    const relaxed = [];
    function dfsRelaxed(start, osCount) {
      const need = 11 - relaxed.length;
      if (need === 0) {
        let proxy = 0;
        for (const e of relaxed) proxy += getEffectiveRating(e.player);
        topSubsets.push({ proxy, list: relaxed.slice() });
        return;
      }
      if (m - start < need) return;
      for (let i = start; i <= m - need; i++) {
        const e = candidates[i];
        const nextOs = osCount + (isOverseas(e.player.country) ? 1 : 0);
        if (enforceOs && nextOs > maxOs && relaxed.length + (m - i) > 11) continue;
        relaxed.push(e);
        dfsRelaxed(i + 1, nextOs);
        relaxed.pop();
      }
    }
    dfsRelaxed(0, 0);
  }

  if (topSubsets.length === 0) {
    return arrangeOptimalBattingOrder(candidates.slice(0, 11));
  }

  // Evaluate top 180 highest-proxy subsets with exact evaluatePlayingXI
  topSubsets.sort((a, b) => b.proxy - a.proxy);
  const finalists = topSubsets.slice(0, 180);

  let bestScore = -1;
  let bestOrdered = null;
  for (const sub of finalists) {
    const ordered = arrangeOptimalBattingOrder(sub.list);
    const ev = evaluatePlayingXI(ordered, weights);
    if (ev.final_score > bestScore) {
      bestScore = ev.final_score;
      bestOrdered = ordered;
    }
  }

  return bestOrdered || arrangeOptimalBattingOrder(candidates.slice(0, 11));
}

/**
 * Automatically builds & submits optimal Playing XIs for all auto-managed teams in a room.
 */
async function submitAutoPlayingXIs(roomId) {
  await withTransaction(async (client) => {
    const { rows: rRows } = await client.query('SELECT * FROM auction_rooms WHERE id = $1', [roomId]);
    const room = rRows[0];
    if (!room) return;

    const { rows: teams } = await client.query(
      'SELECT * FROM teams WHERE room_id = $1 AND is_auto = TRUE AND xi_submitted = FALSE ORDER BY slot_index ASC',
      [roomId]
    );

    for (const team of teams) {
      const { rows: rosterRows } = await client.query(
        `SELECT p.* FROM team_rosters tr JOIN players p ON p.id = tr.player_id WHERE tr.team_id = $1`,
        [team.id]
      );
      if (rosterRows.length < 11) continue;

      const playerIds = rosterRows.map((p) => p.id);
      const { rows: statRows } = await client.query(
        'SELECT * FROM player_statistics WHERE player_id = ANY($1::int[])',
        [playerIds]
      );
      const statsMap = new Map();
      for (const s of statRows) {
        if (!statsMap.has(s.player_id)) statsMap.set(s.player_id, []);
        statsMap.get(s.player_id).push(s);
      }

      const entries = rosterRows.map((p) => ({
        player: p,
        stats: statsMap.get(p.id) || [],
      }));

      const bestXI = pickOptimalPlayingXI(entries, room);
      if (!bestXI) continue;

      await client.query('DELETE FROM playing_xis WHERE team_id = $1', [team.id]);
      for (const entry of bestXI) {
        await client.query(
          `INSERT INTO playing_xis (team_id, player_id, batting_position, is_captain, is_wicketkeeper)
           VALUES ($1, $2, $3, $4, $5)`,
          [team.id, entry.player.id, entry.batting_position, entry.is_captain, entry.is_wicketkeeper]
        );
      }
      await client.query('UPDATE teams SET xi_submitted = TRUE WHERE id = $1', [team.id]);
      await client.query(
        `INSERT INTO auction_events (room_id, event_type, event_payload) VALUES ($1, 'XI_SUBMITTED', $2::jsonb)`,
        [room.id, JSON.stringify({ teamId: team.id, teamName: team.team_name })]
      );
    }
  });
}

/**
 * Computes objective category strength scores (opening_pair, middle_order, all_rounders, spinners, pace_attack)
 * for any franchise's 11-player Playing XI so AI managers vote intelligently and humans can inspect stats.
 */
function scoreXIUnitCategories(xiRows) {
  const byPos = (p) => Number(p.batting_position || 99);
  const ratingOf = (p) => Number(p.calculated_rating ?? 48);
  const batScoreOf = (p) => Number(p.rating_breakdown?.battingScore ?? ratingOf(p));
  const bowlScoreOf = (p) => Number(p.rating_breakdown?.bowlingScore ?? ratingOf(p));
  const arScoreOf = (p) => Number(p.rating_breakdown?.allrounderScore ?? ratingOf(p));

  const openers = xiRows.filter((p) => byPos(p) <= 2);
  const middleOrder = xiRows.filter((p) => byPos(p) >= 3 && byPos(p) <= 6);
  const allRounders = xiRows.filter(
    (p) => p.primary_role === 'All-Rounder' || p.secondary_role === 'All-Rounder'
  );
  const spinners = xiRows.filter(
    (p) => p.primary_role === 'Spin Bowler' || p.secondary_role === 'Spin Bowler'
  );
  const pacers = xiRows.filter(
    (p) => p.primary_role === 'Fast Bowler' || p.secondary_role === 'Fast Bowler' || p.primary_role === 'Bowler'
  );

  const avgTop = (arr, fn, minCount = 1) => {
    if (arr.length === 0) return 0;
    const sum = arr.reduce((a, p) => a + fn(p), 0);
    return sum / Math.max(minCount, arr.length);
  };

  return {
    opening_pair: Math.round(avgTop(openers, batScoreOf, 2) * 100) / 100,
    middle_order: Math.round(avgTop(middleOrder, batScoreOf, 3) * 100) / 100,
    all_rounders: Math.round(
      (allRounders.length > 0 ? avgTop(allRounders.slice(0, 3), arScoreOf, 2) + Math.min(8, allRounders.length * 2.5) : 25) * 100
    ) / 100,
    spinners: Math.round(
      (spinners.length > 0 ? avgTop(spinners.slice(0, 2), bowlScoreOf, 1.5) + Math.min(8, spinners.length * 3) : 25) * 100
    ) / 100,
    pace_attack: Math.round(
      (pacers.length > 0 ? avgTop(pacers.slice(0, 3), bowlScoreOf, 2) + Math.min(8, pacers.length * 2.5) : 25) * 100
    ) / 100,
  };
}

/**
 * Submits intelligent, objective category votes across all 5 categories for every AI-managed team
 * (never voting for itself).
 */
async function submitAutoVotes(roomId) {
  const categories = ['opening_pair', 'middle_order', 'all_rounders', 'spinners', 'pace_attack'];
  await withTransaction(async (client) => {
    const { rows: teams } = await client.query(
      'SELECT * FROM teams WHERE room_id = $1 ORDER BY slot_index ASC',
      [roomId]
    );
    if (teams.length !== 8) return;

    const unitScoresByTeam = new Map();
    for (const t of teams) {
      const { rows: xiRows } = await client.query(
        `SELECT xi.batting_position, xi.is_captain, xi.is_wicketkeeper,
                p.id, p.name, p.primary_role, p.secondary_role, p.calculated_rating, p.rating_breakdown
         FROM playing_xis xi
         JOIN players p ON p.id = xi.player_id
         WHERE xi.team_id = $1
         ORDER BY xi.batting_position ASC`,
        [t.id]
      );
      unitScoresByTeam.set(t.id, scoreXIUnitCategories(xiRows));
    }

    for (const voter of teams) {
      if (!voter.is_auto) continue;
      for (const cat of categories) {
        const candidates = teams
          .filter((cand) => cand.id !== voter.id)
          .map((cand) => {
            const base = unitScoresByTeam.get(cand.id)?.[cat] || 40;
            // Subtle deterministic persona tie-break so voting feels natural without being rigged
            const jitter = (deterministicHash(`${voter.id}:${cat}:${cand.id}`) - 0.5) * 4.5;
            return { teamId: cand.id, score: base + jitter };
          })
          .sort((a, b) => b.score - a.score);

        if (candidates[0]) {
          await client.query(
            `INSERT INTO xi_votes (room_id, voter_team_id, category, voted_team_id)
             VALUES ($1, $2, $3, $4)
             ON CONFLICT (room_id, voter_team_id, category) DO NOTHING`,
            [roomId, voter.id, cat, candidates[0].teamId]
          );
        }
      }
    }
  });
}

module.exports = {
  bindEngineHooks,
  assignOpenFranchiseManagers,
  onLotActivated,
  onBidPlaced,
  onLotResolved,
  markTeamPassed,
  getPassedTeamIds,
  clearRoomAutoState,
  submitAutoPlayingXIs,
  scoreXIUnitCategories,
  submitAutoVotes,
};

