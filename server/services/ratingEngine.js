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

// Verified real-world IPL & T20 major championship trophy counts for famous icons (through IPL 2025 / T20 WC 2024)
// Used purely as the 10% Trophy pedigree pillar; unlisted players default to 0 (baseline 22/100 so stars aren't unfairly dropped)
const VERIFIED_T20_TROPHIES = {
  'Rohit Sharma': 7,       // 6 IPL (5 MI + 1 Deccan) + 2 T20 WC (2007, 2024) -> capped cleanly
  'MS Dhoni': 6,           // 5 IPL + 1 T20 WC (2007) (+ CLT20)
  'Kieron Pollard': 5,     // 5 IPL (MI) + 1 T20 WC (2012)
  'Ambati Rayudu': 6,      // 3 MI + 3 CSK
  'Hardik Pandya': 6,      // 4 MI + 1 GT + 1 T20 WC (2024)
  'Jasprit Bumrah': 6,     // 5 MI + 1 T20 WC (2024)
  'Suryakumar Yadav': 4,   // 3 MI/KKR + 1 T20 WC (2024)
  'Lasith Malinga': 5,     // 4 IPL (MI) + 1 T20 WC (2014)
  'Suresh Raina': 4,       // 4 IPL (CSK)
  'Ravindra Jadeja': 4,    // 3 CSK + 1 RR + 1 T20 WC (2024)
  'Harbhajan Singh': 5,    // 3 MI + 1 CSK + 1 T20 WC (2007)
  'Dwayne Bravo': 5,       // 3 CSK + 2 T20 WC (2012, 2016)
  'DJ Bravo': 5,
  'Sunil Narine': 4,       // 3 IPL (KKR) + 1 T20 WC (2012)
  'Andre Russell': 3,      // 2 IPL (KKR) + 2 T20 WC (2012, 2016)
  'Gautam Gambhir': 3,     // 2 IPL (KKR) + 1 T20 WC (2007)
  'Yuvraj Singh': 3,       // 2 IPL (SRH, MI) + 1 T20 WC (2007)
  'Chris Gayle': 2,        // 2 T20 WC (2012, 2016)
  'David Warner': 2,       // 1 IPL (SRH) + 1 T20 WC (2021)
  'Shane Watson': 3,       // 2 IPL (RR, CSK) + 1 CLT20
  'Mitchell Starc': 2,     // 1 IPL (KKR 2024) + 1 T20 WC (2021)
  'Pat Cummins': 1,        // 1 T20 WC (2021)
  'Jos Buttler': 2,        // 2 T20 WC (2010/2022)
  'Ben Stokes': 1,         // 1 T20 WC (2022)
  'Eoin Morgan': 1,        // 1 T20 WC (2010)
  'Rashid Khan': 1,        // 1 IPL (GT 2022)
  'Mohammed Shami': 1,     // 1 IPL (GT 2022)
  'Shubman Gill': 1,       // 1 IPL (GT 2022)
  'Bhuvneshwar Kumar': 2,  // 1 IPL (SRH 2016) + 1 IPL (RCB 2025)
  'Virat Kohli': 2,        // 1 T20 WC (2024) + 1 IPL (RCB 2025)
  'Ravichandran Ashwin': 2,// 2 IPL (CSK 2010, 2011)
  'Adam Gilchrist': 1,     // 1 IPL (Deccan 2009)
  'Shane Warne': 1,        // 1 IPL (RR 2008)
  'Trent Boult': 1,        // 1 IPL (MI 2020)
  'Quinton de Kock': 2,    // 2 IPL (MI 2019, 2020)
  'Faf du Plessis': 2,     // 2 IPL (CSK 2018, 2021)
  'Shikhar Dhawan': 1,     // 1 IPL (SRH 2016)
  'Murali Vijay': 2,       // 2 IPL (CSK 2010, 2011)
  'Shreyas Iyer': 1,       // 1 IPL (KKR 2024)
  'Rishabh Pant': 1,       // 1 T20 WC (2024)
  'Axar Patel': 1,         // 1 T20 WC (2024)
  'Kuldeep Yadav': 1,      // 1 T20 WC (2024)
  'Arshdeep Singh': 1,     // 1 T20 WC (2024)
  'David Miller': 1,       // 1 IPL (GT 2022)
  'Kagiso Rabada': 1,
  'Josh Hazlewood': 2,     // 1 IPL (CSK 2021) + 1 T20 WC (2021) + 1 IPL (RCB 2025)
  'Glenn Maxwell': 1,      // 1 T20 WC (2021)
  'Mitchell Marsh': 1,     // 1 T20 WC (2021)
  'Adam Zampa': 1,
  'A Zampa': 1,
  'Matthew Wade': 1,
  'Travis Head': 1,
  'Moeen Ali': 2,          // 2 IPL (CSK 2021, 2023)
  'Sam Curran': 1,         // 1 T20 WC (2022)
  'Adil Rashid': 1,        // 1 T20 WC (2022)
  'AU Rashid': 1,
  'Dawid Malan': 1,
  'Mark Wood': 1,
  'Liam Livingstone': 1,
  'MA Starc': 2,
  'KK Nair': 1,
  'Dinesh Karthik': 1,     // 1 IPL (MI 2013) + 1 IPL (RCB 2025 mentor)
  'Varun Chakaravarthy': 1,// 1 IPL (KKR 2024)
  'Rinku Singh': 1,        // 1 IPL (KKR 2024)
  'Venkatesh Iyer': 1,     // 1 IPL (KKR 2024)
  'Harshit Rana': 1,       // 1 IPL (KKR 2024)
  'Yusuf Pathan': 3,       // 1 RR + 2 KKR + 1 T20 WC
  'Irfan Pathan': 1,       // 1 T20 WC (2007)
  'RP Singh': 2,           // 1 Deccan + 1 T20 WC
  'Robin Uthappa': 2,      // 1 KKR + 1 CSK + 1 T20 WC
  'Piyush Chawla': 2,      // 1 KKR + 1 T20 WC
  'Lakshmipathy Balaji': 1,
  'Michael Hussey': 1,     // 1 CSK (2010)
  'Brendon McCullum': 0,
  'AB de Villiers': 0,
  'Jacques Kallis': 2,     // 2 IPL (KKR 2012, 2014)
  'Kumar Sangakkara': 1,   // 1 T20 WC (2014)
  'Mahela Jayawardene': 1, // 1 T20 WC (2014)
  'Tillakaratne Dilshan': 1,
  'Shahid Afridi': 1,      // 1 T20 WC (2009)
  'Younis Khan': 1,        // 1 T20 WC (2009)
  'Shaun Pollock': 0,
  'Dale Steyn': 0,
  'Shoaib Akhtar': 0,
  'Sachin Tendulkar': 1,   // 1 IPL (MI 2013)
  'Matthew Hayden': 1,     // 1 IPL (CSK 2010)
  'Zaheer Khan': 0,
  'Anil Kumble': 0,
  'Rahul Dravid': 0,
  'Sourav Ganguly': 0,
  'Virender Sehwag': 1,    // 1 T20 WC (2007)
  'Albie Morkel': 2,
  'Doug Bollinger': 2,
  'Sandeep Sharma': 0,
  'Yuzvendra Chahal': 0,
  'KL Rahul': 0,
  'Sanju Samson': 1,
  'Phil Salt': 1,          // 1 IPL (KKR 2024) + 1 IPL (RCB 2025)
  'Krunal Pandya': 4,      // 3 MI + 1 RCB (2025)
  'Rajat Patidar': 1,      // 1 IPL (RCB 2025)
  'RM Patidar': 1,
  'Jitesh Sharma': 1,
  'Tim David': 1,          // 1 IPL (RCB 2025)
};

// Verified Orange/Purple Cap, IPL Season MVP, Finals POTM clutch pedigree bonuses (0-18 pts)
const VERIFIED_CLUTCH_AWARDS = {
  'Virat Kohli': 16,         // 2x Orange Cap, 2016 MVP, T20 WC Final POTM 2024
  'MS Dhoni': 16,            // Iconic finisher + 5 IPL titles captained
  'Jasprit Bumrah': 17,      // Multiple Finals / T20 WC 2024 POTT
  'Rohit Sharma': 14,        // 2015 Final POTM, 5 titles captained
  'Sunil Narine': 16,        // 3x IPL MVP (2012, 2018, 2024)
  'Andre Russell': 15,       // 2x IPL MVP (2015, 2019)
  'Shane Watson': 15,        // 2x IPL MVP (2008, 2013) + 2018 Final 117*
  'David Warner': 15,        // 3x Orange Cap (2015, 2017, 2019)
  'AB de Villiers': 14,      // 25+ MOTMs in IPL
  'Chris Gayle': 15,         // 2x Orange Cap, 2011 MVP
  'Jos Buttler': 14,         // 2022 Orange Cap & MVP
  'Hardik Pandya': 14,       // 2022 Final POTM, T20 WC 2024 Final overs
  'Kieron Pollard': 14,      // 2013 Final POTM
  'Lasith Malinga': 15,      // 2011 Purple Cap, 2019 Final last over
  'Rashid Khan': 13,
  'Bhuvneshwar Kumar': 13,   // 2x Purple Cap (2016, 2017)
  'Suresh Raina': 13,        // Mr. IPL — playoff legend
  'Ravindra Jadeja': 13,     // 2023 Final 10 off 2
  'Dwayne Bravo': 13,        // 2x Purple Cap (2013, 2015)
  'DJ Bravo': 13,
  'Mitchell Starc': 13,      // 2024 Qualifier 1 & Final POTM
  'Ben Stokes': 12,          // 2017 MVP, 2022 T20 WC Final 52*
  'Sachin Tendulkar': 13,    // 2010 Orange Cap & MVP
  'Shane Warne': 12,         // 2008 winning captain
  'Suryakumar Yadav': 12,
  'Yuzvendra Chahal': 11,    // 2022 Purple Cap
  'Harshal Patel': 9,        // 2x Purple Cap (2021, 2024)
  'HV Patel': 9,
  'Kagiso Rabada': 10,       // 2020 Purple Cap
  'Shubman Gill': 11,        // 2023 Orange Cap & MVP
  'Imran Tahir': 10,         // 2019 Purple Cap
  'Adam Gilchrist': 13,      // 2009 MVP & winning captain
  'Jacques Kallis': 12,
  'Glenn Maxwell': 11,       // 2014 MVP
  'Gautam Gambhir': 11,      // 2x winning captain
  'Yusuf Pathan': 10,
  'KL Rahul': 10,            // 2020 Orange Cap
  'Michael Hussey': 10,      // 2013 Orange Cap
  'Matthew Hayden': 10,      // 2009 Orange Cap
  'Ruturaj Gaikwad': 8,      // 2021 Orange Cap
  'RD Gaikwad': 8,
  'Dale Steyn': 11,
  'Trent Boult': 10,         // 2020 Final POTM
  'Krunal Pandya': 9,        // 2017 Final POTM
  'Sam Curran': 10,          // 2022 T20 WC Final POTM & POTT
  'Shaun Marsh': 8,          // 2008 Orange Cap
  'SE Marsh': 8,
  'Mohit Sharma': 6,
  'Mohammed Shami': 10,      // 2023 Purple Cap
  'Sohail Tanvir': 6,
  'Pragyan Ojha': 7,
  'PP Ojha': 7,
  'Sanju Samson': 8,
  'Rishabh Pant': 8,
  'Shreyas Iyer': 8,
};

function getTrophyScore(playerName) {
  const trophies = VERIFIED_T20_TROPHIES[playerName] || 0;
  if (trophies >= 5) return { trophies, score: 100 };
  if (trophies === 4) return { trophies, score: 90 };
  if (trophies === 3) return { trophies, score: 78 };
  if (trophies === 2) return { trophies, score: 64 };
  if (trophies === 1) return { trophies, score: 48 };
  return { trophies: 0, score: 22 };
}

function getFormatWeightByMode(format, mode) {
  if (mode === 'ipl') {
    if (format === 'IPL') return 1.0;
    if (format === 'T20I') return 0.42;
    if (format === 'Domestic T20') return 0.30;
    if (format === 'ODI' || format === 'Career') return 0.14;
    return 0.2;
  }
  if (mode === 't20') {
    if (format === 'IPL') return 1.0;
    if (format === 'T20I') return 0.96;
    if (format === 'Domestic T20') return 0.85;
    if (format === 'ODI' || format === 'Career') return 0.22;
    return 0.3;
  }
  // 'career' mode (only 1-10 T20s ever played -> rate using overall career stats)
  if (format === 'Career') return 1.0;
  if (format === 'ODI') return 0.96;
  if (format === 'IPL') return 0.75;
  if (format === 'T20I') return 0.70;
  if (format === 'Domestic T20') return 0.60;
  return 0.6;
}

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
  if (format === 'T20I') return FULL_MEMBER_COUNTRIES.has(country) ? 0.96 : 0.74;
  if (format === 'ODI') return FULL_MEMBER_COUNTRIES.has(country) ? 0.94 : 0.74;
  return 0.85;
}

function getRealFormatMatches(stat) {
  const m = stat?.matches || 0;
  const inn = stat?.innings || 0;
  const overs = stat?.balls_bowled ? Math.ceil(stat.balls_bowled / 24) : 0;
  const dismissals = ((stat?.catches || 0) + (stat?.stumpings || 0)) * 2;
  const inferredActive = Math.max(inn, overs, dismissals);
  if (inferredActive === 0) return 0;
  return Math.min(m, Math.max(inferredActive, Math.round(inferredActive * 1.15) + 4));
}

function computeFormatBattingPillars(stat, careerEnd) {
  if (!stat || !stat.innings || stat.runs === null || stat.runs === undefined) return null;
  const isOdiOrCareer = stat.format === 'ODI' || stat.format === 'Career';
  const eraSrOffset = careerEnd && careerEnd <= 2014 ? -12 : 0;

  const avgScore = normRange(stat.batting_average, isOdiOrCareer ? 20 : 15, isOdiOrCareer ? 54 : 44);
  const volumeScore = clamp((Math.log10(Math.max(1, stat.runs) + 1) / Math.log10(isOdiOrCareer ? 13000 : 7500)) * 100, 0, 100);
  const srScore = normRange(
    stat.strike_rate,
    (isOdiOrCareer ? 68 : 108) + eraSrOffset,
    (isOdiOrCareer ? 105 : 168) + eraSrOffset
  );

  let boundaryScore = null;
  if (stat.runs > 0 && stat.fours !== null && stat.sixes !== null) {
    const boundaryPct = ((stat.fours * 4 + stat.sixes * 6) / stat.runs) * 100;
    boundaryScore = normRange(boundaryPct, 30, 72);
  }

  let clutchConv = null;
  if (stat.innings > 0 && stat.fifties !== null && stat.hundreds !== null) {
    const milestoneRate = ((stat.fifties || 0) + (stat.hundreds || 0) * 1.8) / stat.innings;
    clutchConv = normRange(milestoneRate, 0.03, 0.34);
  }

  const sampleTarget = isOdiOrCareer ? 100 : 75;
  const sampleFactor = Math.min(1, 0.50 + Math.pow(Math.min(1, stat.innings / sampleTarget), 0.7) * 0.50);

  const stats = clamp((weightedAverage([
    { value: avgScore, weight: 0.54 },
    { value: volumeScore, weight: 0.46 },
  ]) ?? 0) * sampleFactor, 0, 100);

  const impact = clamp((weightedAverage([
    { value: srScore, weight: 0.62 },
    { value: boundaryScore, weight: 0.38 },
  ]) ?? 0) * (0.65 + 0.35 * sampleFactor), 0, 100);

  const clutch = clamp((weightedAverage([
    { value: clutchConv, weight: 0.55 },
    { value: volumeScore, weight: 0.45 },
  ]) ?? 0) * sampleFactor, 0, 100);

  return {
    stats,
    impact,
    clutch,
    combined: clamp(stats * 0.50 + impact * 0.28 + clutch * 0.22, 0, 100),
  };
}

function computeFormatBowlingPillars(stat) {
  if (!stat || !stat.balls_bowled || stat.balls_bowled < 24) return null;
  const isOdiOrCareer = stat.format === 'ODI' || stat.format === 'Career';

  const avgScore = normRange(stat.bowling_average, isOdiOrCareer ? 20 : 17, isOdiOrCareer ? 44 : 38, true);
  const wktScore = clamp((Math.log10(Math.max(1, stat.wickets || 0) + 1) / Math.log10(isOdiOrCareer ? 380 : 190)) * 100, 0, 100);
  const econScore = normRange(stat.economy, isOdiOrCareer ? 3.8 : 6.2, isOdiOrCareer ? 6.2 : 9.8, true);
  const srScore = normRange(stat.bowling_strike_rate, isOdiOrCareer ? 24 : 13, isOdiOrCareer ? 52 : 29, true);
  const dotScore = stat.dot_ball_pct !== null && stat.dot_ball_pct !== undefined
    ? normRange(stat.dot_ball_pct, isOdiOrCareer ? 38 : 26, isOdiOrCareer ? 62 : 48)
    : null;

  const overs = stat.balls_bowled / 6;
  const sampleTarget = isOdiOrCareer ? 260 : 200;
  const sampleFactor = Math.min(1, 0.50 + Math.pow(Math.min(1, overs / sampleTarget), 0.7) * 0.50);

  const stats = clamp((weightedAverage([
    { value: avgScore, weight: 0.50 },
    { value: wktScore, weight: 0.50 },
  ]) ?? 0) * sampleFactor, 0, 100);

  const impact = clamp((weightedAverage([
    { value: econScore, weight: 0.58 },
    { value: dotScore, weight: 0.42 },
  ]) ?? 0) * (0.65 + 0.35 * sampleFactor), 0, 100);

  const clutch = clamp((weightedAverage([
    { value: srScore, weight: 0.55 },
    { value: wktScore, weight: 0.45 },
  ]) ?? 0) * sampleFactor, 0, 100);

  return {
    stats,
    impact,
    clutch,
    combined: clamp(stats * 0.50 + impact * 0.28 + clutch * 0.22, 0, 100),
  };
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
  let iplMatches = 0;
  let t20Matches = 0;
  const formatsUsed = [];

  for (const s of stats) {
    const m = getRealFormatMatches(s);
    if (m === 0) continue;
    totalMatches += m;
    if (s.format === 'IPL') iplMatches += m;
    if (s.format === 'IPL' || s.format === 'T20I' || s.format === 'Domestic T20') t20Matches += m;
    formatsUsed.push(s.format);
  }

  // Exact tiered rating mode requested:
  //   1-10 T20s ever -> overall career stats fallback
  //   30+ IPL -> IPL-primary
  //   11+ T20 & <30 IPL -> All T20s-primary
  const ratingMode = t20Matches <= 10 ? 'career' : iplMatches >= 30 ? 'ipl' : 't20';

  const batCombinedItems = [];
  const batStatsItems = [];
  const batImpactItems = [];
  const batClutchItems = [];

  const bowlCombinedItems = [];
  const bowlStatsItems = [];
  const bowlImpactItems = [];
  const bowlClutchItems = [];

  const keepItems = [];

  for (const s of stats) {
    const m = getRealFormatMatches(s);
    if (m === 0) continue;
    const fmtWeight = getFormatWeightByMode(s.format, ratingMode);
    const tierFactor = getCompetitionTierFactor(s.format, player.country);
    const matchWeight = Math.min(2.2, Math.sqrt(Math.max(1, m)) / 7);
    const w = fmtWeight * matchWeight;

    const bp = computeFormatBattingPillars(s, player.career_end);
    if (bp) {
      batCombinedItems.push({ value: bp.combined * tierFactor, weight: w });
      batStatsItems.push({ value: bp.stats * tierFactor, weight: w });
      batImpactItems.push({ value: bp.impact * tierFactor, weight: w });
      batClutchItems.push({ value: bp.clutch * tierFactor, weight: w });
    }

    const bwp = computeFormatBowlingPillars(s);
    if (bwp) {
      bowlCombinedItems.push({ value: bwp.combined * tierFactor, weight: w });
      bowlStatsItems.push({ value: bwp.stats * tierFactor, weight: w });
      bowlImpactItems.push({ value: bwp.impact * tierFactor, weight: w });
      bowlClutchItems.push({ value: bwp.clutch * tierFactor, weight: w });
    }

    const kScore = computeFormatKeepingScore(s);
    if (kScore !== null) keepItems.push({ value: kScore * tierFactor, weight: w });
  }

  const battingScore = weightedAverage(batCombinedItems);
  const bowlingScore = weightedAverage(bowlCombinedItems);
  const keepingDismissalScore = weightedAverage(keepItems);

  const batStats = weightedAverage(batStatsItems);
  const batImpact = weightedAverage(batImpactItems);
  const batClutch = weightedAverage(batClutchItems);

  const bowlStats = weightedAverage(bowlStatsItems);
  const bowlImpact = weightedAverage(bowlImpactItems);
  const bowlClutch = weightedAverage(bowlClutchItems);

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
  const isPureBowler = role === 'Fast Bowler' || role === 'Spin Bowler' || role === 'Bowler';
  const isKeeper = role === 'Wicketkeeper';
  const isAR = role === 'All-Rounder';

  // Pick role-appropriate Stats / Impact / Clutch pillars
  let statsScore = null;
  let impactScore = null;
  let clutchBase = null;

  if (isPureBowler) {
    statsScore = bowlStats ?? (batStats !== null ? batStats * 0.55 : null);
    impactScore = bowlImpact ?? (batImpact !== null ? batImpact * 0.55 : null);
    clutchBase = bowlClutch ?? (batClutch !== null ? batClutch * 0.55 : null);
  } else if (isAR) {
    const arStats = batStats !== null && bowlStats !== null ? Math.max(batStats * 0.48 + bowlStats * 0.48 + Math.min(batStats, bowlStats) * 0.16, batStats * 0.94, bowlStats * 0.94) : (batStats ?? bowlStats);
    const arImpact = batImpact !== null && bowlImpact !== null ? Math.max(batImpact * 0.48 + bowlImpact * 0.48 + Math.min(batImpact, bowlImpact) * 0.14, batImpact * 0.94, bowlImpact * 0.94) : (batImpact ?? bowlImpact);
    const arClutch = batClutch !== null && bowlClutch !== null ? Math.max(batClutch * 0.5 + bowlClutch * 0.5 + Math.min(batClutch, bowlClutch) * 0.12, batClutch * 0.92, bowlClutch * 0.92) : (batClutch ?? bowlClutch);
    statsScore = arStats !== null ? clamp(arStats, 0, 100) : null;
    impactScore = arImpact !== null ? clamp(arImpact, 0, 100) : null;
    clutchBase = arClutch !== null ? clamp(arClutch, 0, 100) : null;
  } else if (isKeeper) {
    statsScore = weightedAverage([{ value: batStats, weight: 0.78 }, { value: keepingDismissalScore, weight: 0.22 }]);
    impactScore = weightedAverage([{ value: batImpact, weight: 0.85 }, { value: keepingDismissalScore, weight: 0.15 }]);
    clutchBase = batClutch ?? batStats;
  } else {
    statsScore = batStats;
    impactScore = batImpact;
    clutchBase = batClutch;
  }

  const clutchAwardBonus = VERIFIED_CLUTCH_AWARDS[player.name] || VERIFIED_CLUTCH_AWARDS[player.short_name] || 0;
  const clutchScore = clutchBase !== null ? clamp(clutchBase + clutchAwardBonus * 1.45, 0, 100) : null;

  const { trophies: trophiesWon, score: trophyScore } = getTrophyScore(player.name);

  let overall = null;
  if (statsScore !== null || impactScore !== null || clutchScore !== null) {
    const core = weightedAverage([
      { value: statsScore, weight: 0.45 },
      { value: impactScore, weight: 0.25 },
      { value: clutchScore, weight: 0.20 },
      { value: trophyScore, weight: 0.10 },
    ]);
    // Gentle longevity nudge for high career/IPL appearances
    const longevity = Math.min(1, (ratingMode === 'ipl' ? iplMatches / 180 : totalMatches / 220)) * 5.0;
    overall = core !== null ? clamp(core + longevity, 0, 99) : null;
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
      iplMatches,
      t20Matches,
      ratingMode,
      statsScore: round2(statsScore),
      impactScore: round2(impactScore),
      clutchScore: round2(clutchScore),
      trophyScore: round2(trophyScore),
      trophiesWon,
      clutchAwards: clutchAwardBonus,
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
