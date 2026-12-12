/**
 * Transparent, Explainable Player & Team Rating Engine (0-100 scale)
 * Follows PRD Section 8:
 *  - Role-specific metrics
 *  - T20/IPL prioritized, era-normalized
 *  - Missing statistics treated as unavailable (no fabricated defaults)
 *  - Avoids double-counting across team rating components
 */

const DEFAULT_WEIGHTS = {
  batting: 0.30,
  bowling: 0.30,
  allrounder: 0.15,
  wicketkeeping: 0.10,
  balance: 0.15,
};

function clamp(val, min = 0, max = 100) {
  return Math.max(min, Math.min(max, val));
}

function normRange(val, low, high, invert = false) {
  if (val === null || val === undefined || Number.isNaN(Number(val))) return null;
  const num = Number(val);
  const ratio = invert ? (high - num) / (high - low) : (num - low) / (high - low);
  return clamp(ratio * 100, 0, 100);
}

function weightedAverage(items) {
  let sumW = 0;
  let sumV = 0;
  for (const { value, weight } of items) {
    if (value !== null && value !== undefined && !Number.isNaN(value) && weight > 0) {
      sumW += weight;
      sumV += value * weight;
    }
  }
  if (sumW === 0) return null;
  return sumV / sumW;
}

const FORMAT_PRIORITY = {
  IPL: 1.0,
  T20I: 0.95,
  Career: 0.96,
  ODI: 0.90,
  'Domestic T20': 0.80,
};

const FULL_MEMBER_COUNTRIES = new Set([
  'India',
  'Australia',
  'England',
  'South Africa',
  'New Zealand',
  'Pakistan',
  'Sri Lanka',
  'West Indies',
  'Bangladesh',
  'Afghanistan',
  'Zimbabwe',
  'Ireland',
]);

function getCompetitionTierFactor(format, country) {
  if (format === 'Career') return FULL_MEMBER_COUNTRIES.has(country) ? 0.98 : 0.82;
  if (format === 'IPL') return 1.0;
  if (format === 'Domestic T20') return 0.90;
  if (format === 'T20I') return FULL_MEMBER_COUNTRIES.has(country) ? 0.96 : 0.72;
  if (format === 'ODI') return FULL_MEMBER_COUNTRIES.has(country) ? 0.92 : 0.72;
  return 0.85;
}

function getRealFormatMatches(stat) {
  const m = stat?.matches || 0;
  const inn = stat?.innings || 0;
  const overs = stat?.balls_bowled ? Math.ceil(stat.balls_bowled / 24) : 0;
  const dismissals = ((stat?.catches || 0) + (stat?.stumpings || 0)) * 2;
  const inferredActive = Math.max(inn, overs, dismissals);
  if (inferredActive === 0) return 0;
  // Prevents match-referee/umpire officiating counts from inflating career matches
  return Math.min(m, Math.max(inferredActive, Math.round(inferredActive * 1.15) + 4));
}

function computeFormatBattingScore(stat, careerEnd) {
  if (!stat || !stat.innings || stat.runs === null || stat.runs === undefined) return null;
  const isOdiOrCareer = stat.format === 'ODI' || stat.format === 'Career';
  // Era normalization for strike rate (pre-2015 T20/ODI scoring rates were lower)
  const eraSrOffset = careerEnd && careerEnd <= 2014 ? -12 : 0;

  const avgScore = normRange(stat.batting_average, isOdiOrCareer ? 20 : 15, isOdiOrCareer ? 56 : 48);
  const srScore = normRange(
    stat.strike_rate,
    (isOdiOrCareer ? 68 : 105) + eraSrOffset,
    (isOdiOrCareer ? 105 : 162) + eraSrOffset
  );
  // True career volume curve (rewards multi-thousand career runs, not short 15-match streaks)
  const volumeScore = clamp((Math.log10(Math.max(1, stat.runs) + 1) / Math.log10(14000)) * 100, 0, 100);

  let consistencyScore = null;
  if (stat.innings > 0 && stat.fifties !== null && stat.hundreds !== null) {
    const milestoneRate = ((stat.fifties || 0) + (stat.hundreds || 0) * 1.8) / stat.innings;
    consistencyScore = normRange(milestoneRate, 0.03, 0.36);
  }

  let boundaryScore = null;
  if (stat.runs > 0 && stat.fours !== null && stat.sixes !== null) {
    const boundaryPct = ((stat.fours * 4 + stat.sixes * 6) / stat.runs) * 100;
    boundaryScore = normRange(boundaryPct, 30, 72);
  }

  const raw = weightedAverage([
    { value: avgScore, weight: 0.27 },
    { value: srScore, weight: 0.22 },
    { value: volumeScore, weight: 0.29 },
    { value: consistencyScore, weight: 0.14 },
    { value: boundaryScore, weight: 0.08 },
  ]);

  if (raw === null) return null;
  // Overall career sample depth factor (scales up to 110 innings instead of capping at 25!)
  const sampleFactor = Math.min(1, 0.50 + Math.pow(Math.min(1, stat.innings / 110), 0.72) * 0.50);
  return clamp(raw * sampleFactor, 0, 100);
}

function computeFormatBowlingScore(stat) {
  if (!stat || !stat.balls_bowled || stat.balls_bowled < 24) return null;
  const isOdiOrCareer = stat.format === 'ODI' || stat.format === 'Career';

  const avgScore = normRange(stat.bowling_average, isOdiOrCareer ? 20 : 17, isOdiOrCareer ? 44 : 38, true);
  const econScore = normRange(stat.economy, isOdiOrCareer ? 3.8 : 6.0, isOdiOrCareer ? 6.2 : 9.8, true);
  const srScore = normRange(stat.bowling_strike_rate, isOdiOrCareer ? 24 : 13, isOdiOrCareer ? 52 : 30, true);
  const wktScore = clamp((Math.log10(Math.max(1, stat.wickets || 0) + 1) / Math.log10(420)) * 100, 0, 100);
  const dotScore = stat.dot_ball_pct !== null && stat.dot_ball_pct !== undefined
    ? normRange(stat.dot_ball_pct, isOdiOrCareer ? 38 : 26, isOdiOrCareer ? 64 : 48)
    : null;

  const raw = weightedAverage([
    { value: econScore, weight: 0.24 },
    { value: avgScore, weight: 0.25 },
    { value: srScore, weight: 0.18 },
    { value: wktScore, weight: 0.24 },
    { value: dotScore, weight: 0.09 },
  ]);

  if (raw === null) return null;
  const overs = stat.balls_bowled / 6;
  // Overall career bowling sample depth factor (scales up to 300 overs)
  const sampleFactor = Math.min(1, 0.50 + Math.pow(Math.min(1, overs / 300), 0.72) * 0.50);
  return clamp(raw * sampleFactor, 0, 100);
}

function computeFormatKeepingScore(stat) {
  if (!stat || !stat.matches || stat.matches === 0) return null;
  const stumpings = stat.stumpings || 0;
  const catches = stat.catches || 0;
  if (stumpings === 0 && catches === 0) return null;
  const dismissalsPerMatch = (catches + stumpings * 1.5) / stat.matches;
  return normRange(dismissalsPerMatch, 0.15, 1.05);
}

function calculatePlayerRating(player, stats = []) {
  if (!stats || stats.length === 0) {
    return {
      overall: null,
      confidence: 0,
      confidenceLabel: 'Insufficient Data',
      battingScore: null,
      bowlingScore: null,
      allrounderScore: null,
      keepingScore: null,
      breakdown: { note: 'No match statistics available' },
    };
  }

  let totalMatches = 0;
  let t20Matches = 0;
  const batItems = [];
  const bowlItems = [];
  const keepItems = [];
  const formatsUsed = [];

  for (const s of stats) {
    const m = getRealFormatMatches(s);
    if (m === 0) continue;
    totalMatches += m;
    if (s.format !== 'ODI' && s.format !== 'Career') t20Matches += m;
    const fmtWeight = FORMAT_PRIORITY[s.format] || 0.7;
    const tierFactor = getCompetitionTierFactor(s.format, player.country);
    // Career depth weight rewards proven multi-season volume up to 300+ matches per format
    const matchWeight = Math.min(2.2, Math.sqrt(Math.max(1, m)) / 7);
    const w = fmtWeight * matchWeight;

    const bScore = computeFormatBattingScore(s, player.career_end);
    if (bScore !== null) batItems.push({ value: bScore * tierFactor, weight: w });

    const bwScore = computeFormatBowlingScore(s);
    if (bwScore !== null) bowlItems.push({ value: bwScore * tierFactor, weight: w });

    const kScore = computeFormatKeepingScore(s);
    if (kScore !== null) keepItems.push({ value: kScore * tierFactor, weight: w });

    formatsUsed.push(s.format);
  }

  const battingScore = weightedAverage(batItems);
  const bowlingScore = weightedAverage(bowlItems);
  const keepingDismissalScore = weightedAverage(keepItems);

  let allrounderScore = null;
  if (battingScore !== null && bowlingScore !== null) {
    const balanceBonus = Math.min(battingScore, bowlingScore) * 0.22;
    allrounderScore = clamp(battingScore * 0.45 + bowlingScore * 0.45 + balanceBonus, 0, 100);
  }

  let keepingScore = null;
  if (player.primary_role === 'Wicketkeeper' || player.secondary_role === 'Wicketkeeper') {
    keepingScore = weightedAverage([
      { value: battingScore, weight: 0.72 },
      { value: keepingDismissalScore, weight: 0.28 },
    ]);
  }

  const role = player.primary_role;
  let overall = null;
  if (role === 'Batter') {
    overall = battingScore;
  } else if (role === 'Wicketkeeper') {
    overall = keepingScore ?? battingScore;
  } else if (role === 'Fast Bowler' || role === 'Spin Bowler' || role === 'Bowler') {
    overall = bowlingScore ?? (battingScore !== null ? battingScore * 0.5 : null);
  } else if (role === 'All-Rounder') {
    const batCap = battingScore !== null ? battingScore * 0.96 : 0;
    const bowlCap = bowlingScore !== null ? bowlingScore * 0.96 : 0;
    overall = Math.max(allrounderScore ?? 0, batCap, bowlCap) || null;
  }

  // Overall Career Longevity & Stature Adjustment (rewards career performance over short hot streaks)
  if (overall !== null) {
    const careerDepth = Math.min(1, totalMatches / 320);
    const multiFormatBonus = formatsUsed.length >= 3 ? 4.5 : formatsUsed.length === 2 ? 2.5 : 0;
    const longevityAdjustment = careerDepth * 8.0 + multiFormatBonus;
    // Short-career damping for < 45 total matches so hot 15-match rookies don't outrank proven legends
    const shortCareerDamping = totalMatches < 45 ? 0.80 + (totalMatches / 45) * 0.20 : 1.0;
    overall = clamp(overall * shortCareerDamping + longevityAdjustment, 0, 99);
  }

  // Confidence indicator (0-100)
  const volumeConf = clamp((totalMatches / 75) * 65, 0, 65);
  const t20Bonus = t20Matches > 0 ? Math.min(25, (t20Matches / 40) * 25) : 0;
  const formatBonus = formatsUsed.includes('IPL') ? 10 : formatsUsed.includes('T20I') ? 7 : 3;
  const confidence = Math.round(clamp(volumeConf + t20Bonus + formatBonus, 0, 100));

  let confidenceLabel = 'High';
  if (totalMatches < 5 || overall === null) confidenceLabel = 'Insufficient Data';
  else if (confidence < 45) confidenceLabel = 'Low';
  else if (confidence < 75) confidenceLabel = 'Medium';

  const round2 = (v) => (v === null || v === undefined ? null : Math.round(v * 100) / 100);

  return {
    overall: totalMatches < 3 ? null : round2(overall),
    confidence,
    confidenceLabel,
    battingScore: round2(battingScore),
    bowlingScore: round2(bowlingScore),
    allrounderScore: round2(allrounderScore),
    keepingScore: round2(keepingScore),
    breakdown: {
      formatsUsed,
      totalMatches,
      t20Matches,
      prioritizedT20: t20Matches > 0,
      eraNormalized: Boolean(player.career_end && player.career_end <= 2014),
    },
  };
}

function isOverseas(country) {
  return country && country.toLowerCase() !== 'india';
}

function isBowlerRole(role) {
  return role === 'Bowler' || role === 'Fast Bowler' || role === 'Spin Bowler';
}

/**
 * Evaluates a submitted 11-player Playing XI without double-counting players across components.
 * @param {Array} xiEntries Array of { player, stats, batting_position, is_captain, is_wicketkeeper }
 * @param {Object} customWeights Optional { batting, bowling, allrounder, wicketkeeping, balance }
 */
function evaluatePlayingXI(xiEntries, customWeights = DEFAULT_WEIGHTS) {
  const weights = { ...DEFAULT_WEIGHTS, ...(customWeights || {}) };
  const weightSum =
    weights.batting + weights.bowling + weights.allrounder + weights.wicketkeeping + weights.balance || 1;

  const enriched = xiEntries
    .slice()
    .sort((a, b) => a.batting_position - b.batting_position)
    .map((entry) => {
      const p = entry.player;
      const r = calculatePlayerRating(p, entry.stats || []);
      return { ...entry, rating: r };
    });

  // 1. Batting Strength (30%): Top 7 batting order + specialist batting / AR / WK batting scores
  // Pure tail-end bowlers (#8-#11) are excluded from dragging down top-order batting score unless they contribute positively.
  const topOrderBatScores = [];
  const depthBatScores = [];
  for (const item of enriched) {
    const bScore = item.rating.battingScore;
    if (bScore === null) continue;
    const isSpecialistTail = isBowlerRole(item.player.primary_role) && item.batting_position >= 8;
    if (item.batting_position <= 7) {
      const posWeight = item.batting_position <= 4 ? 1.15 : 1.0;
      topOrderBatScores.push({ value: bScore, weight: posWeight, name: item.player.name });
    } else if (!isSpecialistTail || bScore > 55) {
      depthBatScores.push({ value: bScore, weight: 0.45, name: item.player.name });
    }
  }
  const battingPool = [...topOrderBatScores, ...depthBatScores];
  const battingAvg = weightedAverage(battingPool) ?? 0;
  // Coverage penalty if fewer than 6 capable batters with data
  const battingCoverage = Math.min(1, topOrderBatScores.length / 6);
  const battingScore = clamp(battingAvg * (0.75 + 0.25 * battingCoverage), 0, 100);

  // 2. Bowling Strength (30%): Top 5 bowling options ONLY (avoiding double-counting non-bowlers)
  const bowlingCandidates = enriched
    .filter(
      (x) =>
        (isBowlerRole(x.player.primary_role) ||
          x.player.primary_role === 'All-Rounder' ||
          x.player.secondary_role === 'Spin Bowler' ||
          x.player.secondary_role === 'Fast Bowler') &&
        x.rating.bowlingScore !== null
    )
    .sort((a, b) => (b.rating.bowlingScore || 0) - (a.rating.bowlingScore || 0));

  const top5Bowlers = bowlingCandidates.slice(0, 5);
  const bowlingBase =
    top5Bowlers.length > 0
      ? top5Bowlers.reduce((acc, x) => acc + x.rating.bowlingScore, 0) / 5
      : 0;
  const sixthOptionBonus = bowlingCandidates.length >= 6 ? Math.min(4, (bowlingCandidates[5].rating.bowlingScore || 0) * 0.05) : 0;
  const bowlingScore = clamp(bowlingBase + sixthOptionBonus, 0, 100);

  // 3. All-Rounder Depth (15%): Dedicated All-Rounders (and secondary ARs) in XI
  const allRounders = enriched
    .filter((x) => x.player.primary_role === 'All-Rounder' || x.player.secondary_role === 'All-Rounder')
    .map((x) => ({
      name: x.player.name,
      score: x.rating.allrounderScore ?? x.rating.overall ?? 0,
    }))
    .sort((a, b) => b.score - a.score);

  let allrounderScore = 0;
  if (allRounders.length === 1) {
    allrounderScore = allRounders[0].score * 0.72;
  } else if (allRounders.length >= 2) {
    const top2Avg = (allRounders[0].score + allRounders[1].score) / 2;
    const thirdBonus = allRounders.length >= 3 ? Math.min(8, allRounders[2].score * 0.1) : 0;
    allrounderScore = clamp(top2Avg + thirdBonus, 0, 100);
  }

  // 4. Wicketkeeping (10%): Designated keeper in XI
  const designatedKeeper = enriched.find((x) => x.is_wicketkeeper);
  let wicketkeepingScore = 0;
  if (designatedKeeper) {
    const isNaturalKeeper =
      designatedKeeper.player.primary_role === 'Wicketkeeper' ||
      designatedKeeper.player.secondary_role === 'Wicketkeeper';
    const baseKeep = designatedKeeper.rating.keepingScore ?? designatedKeeper.rating.battingScore ?? 45;
    wicketkeepingScore = clamp(isNaturalKeeper ? baseKeep : baseKeep * 0.65, 0, 100);
  }

  // 5. Team Balance (15%): Transparent composition rules
  const battersCount = enriched.filter((x) => x.player.primary_role === 'Batter').length;
  const specialistBowlersCount = enriched.filter((x) => isBowlerRole(x.player.primary_role)).length;
  const bowlingOptionsCount = enriched.filter(
    (x) => isBowlerRole(x.player.primary_role) || x.player.primary_role === 'All-Rounder'
  ).length;
  const allRounderCount = enriched.filter((x) => x.player.primary_role === 'All-Rounder').length;
  const hasNaturalKeeper = Boolean(
    designatedKeeper &&
      (designatedKeeper.player.primary_role === 'Wicketkeeper' ||
        designatedKeeper.player.secondary_role === 'Wicketkeeper')
  );
  const spinCount = enriched.filter(
    (x) => x.player.primary_role === 'Spin Bowler' || x.player.secondary_role === 'Spin Bowler'
  ).length;
  const paceCount = enriched.filter(
    (x) => x.player.primary_role === 'Fast Bowler' || x.player.secondary_role === 'Fast Bowler'
  ).length;
  const hasCaptain = enriched.some((x) => x.is_captain);

  let balancePoints = 0;
  const balanceReasons = [];

  // Specialist batters (ideal 3-5): 25 pts
  if (battersCount >= 3 && battersCount <= 5) {
    balancePoints += 25;
  } else if (battersCount === 2 || battersCount === 6) {
    balancePoints += 17;
    balanceReasons.push(`Sub-optimal specialist batter count (${battersCount}; ideal 3-5)`);
  } else {
    balancePoints += 8;
    balanceReasons.push(`Imbalanced specialist batter count (${battersCount}; ideal 3-5)`);
  }

  // Bowling options (ideal >= 5, with >= 3 specialist bowlers): 30 pts
  if (bowlingOptionsCount >= 5 && specialistBowlersCount >= 3) {
    balancePoints += 30;
  } else if (bowlingOptionsCount >= 5) {
    balancePoints += 24;
    balanceReasons.push(`Only ${specialistBowlersCount} specialist bowlers (ideal >= 3)`);
  } else {
    balancePoints += Math.max(5, bowlingOptionsCount * 5);
    balanceReasons.push(`Insufficient bowling options (${bowlingOptionsCount}; need >= 5)`);
  }

  // All-rounder availability (ideal 2-3): 20 pts
  if (allRounderCount >= 2 && allRounderCount <= 3) {
    balancePoints += 20;
  } else if (allRounderCount === 1 || allRounderCount === 4) {
    balancePoints += 14;
    balanceReasons.push(`All-rounder count is ${allRounderCount} (ideal 2-3)`);
  } else {
    balancePoints += 5;
    balanceReasons.push(`Missing all-rounder depth (${allRounderCount} all-rounders)`);
  }

  // Wicketkeeping coverage: 15 pts
  if (designatedKeeper && hasNaturalKeeper) {
    balancePoints += 15;
  } else if (designatedKeeper) {
    balancePoints += 7;
    balanceReasons.push('Designated wicketkeeper is not a specialist keeper');
  } else {
    balanceReasons.push('No designated wicketkeeper in Playing XI');
  }

  // Variety & leadership: 10 pts
  let varietyPts = hasCaptain ? 5 : 0;
  if (spinCount >= 1 && paceCount >= 1) varietyPts += 5;
  else if (bowlingOptionsCount >= 5) varietyPts += 3;
  balancePoints += varietyPts;

  const balanceScore = clamp(balancePoints, 0, 100);

  const finalScore =
    (battingScore * weights.batting +
      bowlingScore * weights.bowling +
      allrounderScore * weights.allrounder +
      wicketkeepingScore * weights.wicketkeeping +
      balanceScore * weights.balance) /
    weightSum;

  const round2 = (v) => Math.round(v * 100) / 100;

  const insufficientPlayers = enriched
    .filter((x) => x.rating.confidenceLabel === 'Insufficient Data')
    .map((x) => x.player.name);

  const topPlayer = enriched
    .slice()
    .sort((a, b) => (b.rating.overall || 0) - (a.rating.overall || 0))[0];

  return {
    batting_score: round2(battingScore),
    bowling_score: round2(bowlingScore),
    allrounder_score: round2(allrounderScore),
    wicketkeeping_score: round2(wicketkeepingScore),
    balance_score: round2(balanceScore),
    final_score: round2(finalScore),
    explanation: {
      weights,
      composition: {
        batters: battersCount,
        specialistBowlers: specialistBowlersCount,
        allRounders: allRounderCount,
        bowlingOptions: bowlingOptionsCount,
        hasNaturalKeeper,
        overseasCount: enriched.filter((x) => isOverseas(x.player.country)).length,
      },
      topBattingContributors: topOrderBatScores
        .sort((a, b) => b.value - a.value)
        .slice(0, 3)
        .map((x) => ({ name: x.name, score: round2(x.value) })),
      topBowlingContributors: top5Bowlers
        .slice(0, 3)
        .map((x) => ({ name: x.player.name, score: round2(x.rating.bowlingScore) })),
      allRounderContributors: allRounders.slice(0, 3).map((x) => ({ name: x.name, score: round2(x.score) })),
      mvpPlayer: topPlayer ? { name: topPlayer.player.name, rating: topPlayer.rating.overall } : null,
      balanceNotes: balanceReasons.length ? balanceReasons : ['Well-balanced XI across batting, bowling, keeping, and all-round depth.'],
      insufficientDataPlayers: insufficientPlayers,
    },
  };
}

module.exports = {
  DEFAULT_WEIGHTS,
  calculatePlayerRating,
  evaluatePlayingXI,
  isOverseas,
  isBowlerRole,
};
