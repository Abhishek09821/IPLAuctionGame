const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');
require('dotenv').config();
const { pool, withTransaction } = require('../config/db');
const { calculatePlayerRating, DEFAULT_WEIGHTS } = require('../services/ratingEngine');

const PLAYER_BATCH_SIZE = 150;
const STATS_BATCH_SIZE = 250;

function buildBatchInsert(table, columns, rows, casts = {}, conflictClause = '', returningClause = '') {
  const params = [];
  const valueGroups = rows.map((row, rIdx) => {
    const placeholders = columns.map((col, cIdx) => {
      params.push(row[cIdx]);
      const idx = rIdx * columns.length + cIdx + 1;
      return casts[col] ? `$${idx}${casts[col]}` : `$${idx}`;
    });
    return `(${placeholders.join(', ')})`;
  });

  const sql = [
    `INSERT INTO ${table} (${columns.join(', ')})`,
    `VALUES ${valueGroups.join(',\n')}`,
    conflictClause,
    returningClause,
  ]
    .filter(Boolean)
    .join('\n');

  return { sql, params };
}

async function seed() {
  const seedPath = path.join(__dirname, '..', '..', 'data', 'players_seed.json');
  if (!fs.existsSync(seedPath)) {
    throw new Error(`Missing dataset at ${seedPath}`);
  }

  const rawPlayers = JSON.parse(fs.readFileSync(seedPath, 'utf8'));
  // Deduplicate by external_id so multi-row ON CONFLICT never touches the same key twice
  const playerMap = new Map();
  for (const p of rawPlayers) {
    if (p?.external_id) playerMap.set(p.external_id, p);
  }
  const players = Array.from(playerMap.values());
  const startedAt = Date.now();
  console.log(`Seeding ${players.length} players into PostgreSQL (batched)...`);

  await withTransaction(async (client) => {
    // Default platform rating weights
    await client.query(
      `INSERT INTO platform_settings (key, value)
       VALUES ('rating_weights', $1::jsonb)
       ON CONFLICT (key) DO NOTHING`,
      [JSON.stringify(DEFAULT_WEIGHTS)]
    );

    // Default admin user for player database management
    const adminHash = await bcrypt.hash('Admin@123', 10);
    await client.query(
      `INSERT INTO users (username, email, password_hash, role)
       VALUES ('admin', 'admin@iplauction.local', $1, 'admin')
       ON CONFLICT (email) DO NOTHING`,
      [adminHash]
    );

    // Default demo host user
    const hostHash = await bcrypt.hash('Host@123', 10);
    await client.query(
      `INSERT INTO users (username, email, password_hash, role)
       VALUES ('auctioneer', 'host@iplauction.local', $1, 'user')
       ON CONFLICT (email) DO NOTHING`,
      [hostHash]
    );

    const playerColumns = [
      'external_id',
      'name',
      'short_name',
      'country',
      'primary_role',
      'secondary_role',
      'batting_style',
      'bowling_style',
      'career_start',
      'career_end',
      'status',
      'image_url',
      'base_price',
      'is_legend',
      'nickname',
      'calculated_rating',
      'rating_confidence',
      'rating_breakdown',
      'data_source',
    ];

    const playerRows = players.map((p) => {
      const ratingResult = calculatePlayerRating(p, p.stats || []);
      return [
        p.external_id,
        p.name,
        p.short_name || p.name,
        p.country,
        p.primary_role,
        p.secondary_role || null,
        p.batting_style || null,
        p.bowling_style || null,
        p.career_start || null,
        p.career_end || null,
        p.status || 'Active',
        p.image_url || null,
        p.base_price || 0.50,
        Boolean(p.is_legend),
        p.is_legend ? (ratingResult.nickname || null) : null,
        ratingResult.overall,
        ratingResult.confidence,
        JSON.stringify({
          confidenceLabel: ratingResult.confidenceLabel,
          battingScore: ratingResult.battingScore,
          bowlingScore: ratingResult.bowlingScore,
          allrounderScore: ratingResult.allrounderScore,
          keepingScore: ratingResult.keepingScore,
          ...ratingResult.breakdown,
        }),
        p.data_source || 'Cricsheet',
      ];
    });

    const playerIdByExternal = new Map();
    const playerConflict = `ON CONFLICT (external_id) DO UPDATE SET
      name = EXCLUDED.name,
      short_name = EXCLUDED.short_name,
      country = EXCLUDED.country,
      primary_role = EXCLUDED.primary_role,
      secondary_role = EXCLUDED.secondary_role,
      career_start = EXCLUDED.career_start,
      career_end = EXCLUDED.career_end,
      status = EXCLUDED.status,
      base_price = EXCLUDED.base_price,
      is_legend = EXCLUDED.is_legend,
      nickname = EXCLUDED.nickname,
      calculated_rating = EXCLUDED.calculated_rating,
      rating_confidence = EXCLUDED.rating_confidence,
      rating_breakdown = EXCLUDED.rating_breakdown,
      data_source = EXCLUDED.data_source,
      last_updated = NOW()`;

    for (let i = 0; i < playerRows.length; i += PLAYER_BATCH_SIZE) {
      const chunk = playerRows.slice(i, i + PLAYER_BATCH_SIZE);
      const { sql, params } = buildBatchInsert(
        'players',
        playerColumns,
        chunk,
        { rating_breakdown: '::jsonb' },
        playerConflict,
        'RETURNING id, external_id'
      );
      const res = await client.query(sql, params);
      for (const r of res.rows) {
        playerIdByExternal.set(r.external_id, r.id);
      }
      console.log(`  ↳ Players batch ${Math.min(i + chunk.length, playerRows.length)}/${playerRows.length}`);
    }

    // Deduplicate statistics by (player_id, format, competition)
    const statColumns = [
      'player_id',
      'format',
      'competition',
      'matches',
      'innings',
      'runs',
      'not_outs',
      'balls_faced',
      'batting_average',
      'strike_rate',
      'fours',
      'sixes',
      'fifties',
      'hundreds',
      'wickets',
      'balls_bowled',
      'runs_conceded',
      'bowling_average',
      'economy',
      'bowling_strike_rate',
      'dot_ball_pct',
      'catches',
      'stumpings',
    ];

    const statMap = new Map();
    for (const p of players) {
      const playerId = playerIdByExternal.get(p.external_id);
      if (!playerId) continue;
      for (const s of p.stats || []) {
        const key = `${playerId}::${s.format}::${s.competition}`;
        statMap.set(key, [
          playerId,
          s.format,
          s.competition,
          s.matches,
          s.innings,
          s.runs,
          s.not_outs,
          s.balls_faced,
          s.batting_average,
          s.strike_rate,
          s.fours,
          s.sixes,
          s.fifties,
          s.hundreds,
          s.wickets,
          s.balls_bowled,
          s.runs_conceded,
          s.bowling_average,
          s.economy,
          s.bowling_strike_rate,
          s.dot_ball_pct,
          s.catches,
          s.stumpings,
        ]);
      }
    }

    const statRows = Array.from(statMap.values());
    const statConflict = `ON CONFLICT (player_id, format, competition) DO UPDATE SET
      matches = EXCLUDED.matches,
      innings = EXCLUDED.innings,
      runs = EXCLUDED.runs,
      not_outs = EXCLUDED.not_outs,
      balls_faced = EXCLUDED.balls_faced,
      batting_average = EXCLUDED.batting_average,
      strike_rate = EXCLUDED.strike_rate,
      fours = EXCLUDED.fours,
      sixes = EXCLUDED.sixes,
      fifties = EXCLUDED.fifties,
      hundreds = EXCLUDED.hundreds,
      wickets = EXCLUDED.wickets,
      balls_bowled = EXCLUDED.balls_bowled,
      runs_conceded = EXCLUDED.runs_conceded,
      bowling_average = EXCLUDED.bowling_average,
      economy = EXCLUDED.economy,
      bowling_strike_rate = EXCLUDED.bowling_strike_rate,
      dot_ball_pct = EXCLUDED.dot_ball_pct,
      catches = EXCLUDED.catches,
      stumpings = EXCLUDED.stumpings`;

    for (let i = 0; i < statRows.length; i += STATS_BATCH_SIZE) {
      const chunk = statRows.slice(i, i + STATS_BATCH_SIZE);
      const { sql, params } = buildBatchInsert('player_statistics', statColumns, chunk, {}, statConflict);
      await client.query(sql, params);
      console.log(`  ↳ Stats batch ${Math.min(i + chunk.length, statRows.length)}/${statRows.length}`);
    }

    const elapsedSec = ((Date.now() - startedAt) / 1000).toFixed(2);
    console.log(`Seeded ${players.length} players and ${statRows.length} stat rows in ${elapsedSec}s.`);
  });
}

if (require.main === module) {
  seed()
    .then(() => {
      console.log('Database seeding finished.');
      process.exit(0);
    })
    .catch((err) => {
      console.error('Seeding failed:', err);
      process.exit(1);
    });
}

module.exports = { seed };
