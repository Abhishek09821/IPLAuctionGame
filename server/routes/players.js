const express = require('express');
const fs = require('fs');
const path = require('path');
const multer = require('multer');
const { parse } = require('csv-parse/sync');
const { query, withTransaction } = require('../config/db');
const { LIMITS, PATHS } = require('../config/constants');
const { requireAuth, requireAdmin } = require('../middleware/auth');
const { calculatePlayerRating, DEFAULT_WEIGHTS } = require('../services/ratingEngine');

const router = express.Router();

const uploadDir = PATHS.PLAYER_UPLOADS;
fs.mkdirSync(uploadDir, { recursive: true });

const ALLOWED_IMAGE_EXT = new Map([
  ['image/png', '.png'],
  ['image/jpeg', '.jpg'],
  ['image/webp', '.webp'],
]);

const uploadCsv = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: LIMITS.UPLOAD_CSV_BYTES },
});
const uploadImg = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, uploadDir),
    filename: (req, file, cb) => {
      const safeExt = ALLOWED_IMAGE_EXT.get(file.mimetype) || '.png';
      const safeId = String(req.params.id || '').replace(/[^a-zA-Z0-9_-]/g, '');
      cb(null, `player_${safeId}_${Date.now()}${safeExt}`);
    },
  }),
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_IMAGE_EXT.has(file.mimetype)) {
      return cb(new Error('Only PNG, JPEG, and WebP images are allowed'));
    }
    cb(null, true);
  },
  limits: { fileSize: LIMITS.UPLOAD_IMAGE_BYTES },
});

function nullableNum(v) {
  if (v === undefined || v === null || v === '') return null;
  const n = Number(v);
  return Number.isNaN(n) ? null : n;
}

function nullableInt(v) {
  if (v === undefined || v === null || v === '') return null;
  const n = parseInt(v, 10);
  return Number.isNaN(n) ? null : n;
}

async function recomputePlayerRating(client, playerId) {
  const { rows: pRows } = await client.query('SELECT * FROM players WHERE id = $1', [playerId]);
  if (!pRows[0]) return null;
  const { rows: sRows } = await client.query('SELECT * FROM player_statistics WHERE player_id = $1', [playerId]);
  const ratingResult = calculatePlayerRating(pRows[0], sRows);
  await client.query(
    `UPDATE players
     SET calculated_rating = $1, rating_confidence = $2, rating_breakdown = $3::jsonb, last_updated = NOW()
     WHERE id = $4`,
    [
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
      playerId,
    ]
  );
  return ratingResult;
}

router.get('/filters', async (_req, res) => {
  try {
    const [countries, roles, statuses] = await Promise.all([
      query('SELECT DISTINCT country FROM players ORDER BY country ASC'),
      query('SELECT DISTINCT primary_role FROM players ORDER BY primary_role ASC'),
      query('SELECT DISTINCT status FROM players ORDER BY status ASC'),
    ]);
    res.json({
      countries: countries.rows.map((r) => r.country),
      roles: roles.rows.map((r) => r.primary_role),
      statuses: statuses.rows.map((r) => r.status),
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/settings/rating-weights', async (_req, res) => {
  try {
    const { rows } = await query(`SELECT value FROM platform_settings WHERE key = 'rating_weights'`);
    res.json({ weights: rows[0]?.value || DEFAULT_WEIGHTS });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.put('/settings/rating-weights', requireAuth, requireAdmin, async (req, res) => {
  try {
    const w = req.body.weights || req.body;
    const keys = ['batting', 'bowling', 'allrounder', 'wicketkeeping', 'balance'];
    const sum = keys.reduce((acc, k) => acc + Number(w[k] || 0), 0);
    if (Math.abs(sum - 1.0) > 0.02) {
      return res.status(400).json({ error: 'Weights must sum to 1.00 (100%)' });
    }
    const clean = {};
    for (const k of keys) clean[k] = Number(w[k]);
    await query(
      `INSERT INTO platform_settings (key, value, updated_at)
       VALUES ('rating_weights', $1::jsonb, NOW())
       ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()`,
      [JSON.stringify(clean)]
    );
    res.json({ weights: clean });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/duplicates', requireAuth, async (_req, res) => {
  try {
    const { rows } = await query(`
      SELECT LOWER(TRIM(name)) AS normalized_name,
             COUNT(*)::int AS count,
             JSON_AGG(JSON_BUILD_OBJECT('id', id, 'external_id', external_id, 'name', name, 'country', country, 'primary_role', primary_role)) AS records
      FROM players
      GROUP BY LOWER(TRIM(name))
      HAVING COUNT(*) > 1
      ORDER BY count DESC, normalized_name ASC
    `);
    res.json({ duplicates: rows });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/', async (req, res) => {
  try {
    const page = Math.max(1, parseInt(req.query.page || '1', 10));
    const limit = Math.min(200, Math.max(1, parseInt(req.query.limit || '24', 10)));
    const offset = (page - 1) * limit;
    const search = (req.query.search || '').trim();
    const country = (req.query.country || '').trim();
    const role = (req.query.role || '').trim();
    const status = (req.query.status || '').trim();
    const legend = (req.query.legend || '').trim();
    const sort = req.query.sort || 'rating_desc';

    const where = [];
    const params = [];
    if (search) {
      params.push(`%${search}%`);
      where.push(`(p.name ILIKE $${params.length} OR p.short_name ILIKE $${params.length} OR p.external_id ILIKE $${params.length})`);
    }
    if (country && country !== 'All') {
      params.push(country);
      where.push(`p.country = $${params.length}`);
    }
    if (role && role !== 'All') {
      if (role === 'Bowler') {
        where.push(`p.primary_role IN ('Bowler', 'Fast Bowler', 'Spin Bowler')`);
      } else {
        params.push(role);
        where.push(`p.primary_role = $${params.length}`);
      }
    }
    if (status && status !== 'All') {
      params.push(status);
      where.push(`p.status = $${params.length}`);
    }
    if (legend === 'true' || legend === 'legends') {
      where.push(`p.is_legend = TRUE`);
    } else if (legend === 'false' || legend === 'stars') {
      where.push(`p.is_legend = FALSE`);
    }

    const whereClause = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const orderMap = {
      rating_desc: 'p.calculated_rating DESC NULLS LAST, p.id ASC',
      rating_asc: 'p.calculated_rating ASC NULLS LAST, p.id ASC',
      base_price_desc: 'p.base_price DESC, p.calculated_rating DESC NULLS LAST',
      name_asc: 'p.name ASC',
    };
    const orderBy = orderMap[sort] || orderMap.rating_desc;

    const countRes = await query(`SELECT COUNT(*)::int AS total FROM players p ${whereClause}`, params);
    const total = countRes.rows[0].total;

    params.push(limit, offset);
    const listRes = await query(
      `SELECT p.*,
              (
                SELECT JSON_AGG(s ORDER BY CASE s.format WHEN 'IPL' THEN 1 WHEN 'T20I' THEN 2 WHEN 'Domestic T20' THEN 3 ELSE 4 END)
                FROM player_statistics s WHERE s.player_id = p.id
              ) AS stats
       FROM players p
       ${whereClause}
       ORDER BY ${orderBy}
       LIMIT $${params.length - 1} OFFSET $${params.length}`,
      params
    );

    res.json({
      players: listRes.rows,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/:id', async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (Number.isNaN(id)) return res.status(400).json({ error: 'Invalid player ID' });
    const { rows } = await query('SELECT * FROM players WHERE id = $1', [id]);
    if (!rows[0]) return res.status(404).json({ error: 'Player not found' });
    const statsRes = await query(
      `SELECT * FROM player_statistics
       WHERE player_id = $1
       ORDER BY CASE format WHEN 'IPL' THEN 1 WHEN 'T20I' THEN 2 WHEN 'Domestic T20' THEN 3 ELSE 4 END`,
      [id]
    );
    res.json({ player: { ...rows[0], stats: statsRes.rows } });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/', requireAuth, async (req, res) => {
  try {
    const b = req.body;
    if (!b.name || !b.country || !b.primary_role) {
      return res.status(400).json({ error: 'Name, country, and primary_role are required' });
    }
    const player = await withTransaction(async (client) => {
      const extId = b.external_id || `CUSTOM-${Date.now()}`;
      const { rows } = await client.query(
        `INSERT INTO players (
          external_id, name, short_name, country, primary_role, secondary_role,
          batting_style, bowling_style, career_start, career_end, status,
          image_url, base_price, data_source
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)
        RETURNING *`,
        [
          extId,
          b.name.trim(),
          b.short_name || b.name.trim(),
          b.country.trim(),
          b.primary_role,
          b.secondary_role || null,
          b.batting_style || null,
          b.bowling_style || null,
          nullableInt(b.career_start),
          nullableInt(b.career_end),
          b.status || 'Active',
          b.image_url || null,
          nullableNum(b.base_price) ?? 0.50,
          b.data_source || 'Manual Entry',
        ]
      );
      const created = rows[0];
      if (Array.isArray(b.stats)) {
        for (const s of b.stats) {
          if (!s.format) continue;
          await client.query(
            `INSERT INTO player_statistics (
              player_id, format, competition, matches, innings, runs, not_outs, balls_faced,
              batting_average, strike_rate, fours, sixes, fifties, hundreds,
              wickets, balls_bowled, runs_conceded, bowling_average, economy,
              bowling_strike_rate, dot_ball_pct, catches, stumpings
            ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23)`,
            [
              created.id,
              s.format,
              s.competition || s.format,
              nullableInt(s.matches),
              nullableInt(s.innings),
              nullableInt(s.runs),
              nullableInt(s.not_outs),
              nullableInt(s.balls_faced),
              nullableNum(s.batting_average),
              nullableNum(s.strike_rate),
              nullableInt(s.fours),
              nullableInt(s.sixes),
              nullableInt(s.fifties),
              nullableInt(s.hundreds),
              nullableInt(s.wickets),
              nullableInt(s.balls_bowled),
              nullableInt(s.runs_conceded),
              nullableNum(s.bowling_average),
              nullableNum(s.economy),
              nullableNum(s.bowling_strike_rate),
              nullableNum(s.dot_ball_pct),
              nullableInt(s.catches),
              nullableInt(s.stumpings),
            ]
          );
        }
      }
      await recomputePlayerRating(client, created.id);
      const updated = await client.query('SELECT * FROM players WHERE id = $1', [created.id]);
      const st = await client.query('SELECT * FROM player_statistics WHERE player_id = $1', [created.id]);
      return { ...updated.rows[0], stats: st.rows };
    });
    res.status(201).json({ player });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.patch('/:id', requireAuth, async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    const b = req.body;
    const player = await withTransaction(async (client) => {
      const existing = await client.query('SELECT * FROM players WHERE id = $1', [id]);
      if (!existing.rows[0]) return null;
      const cur = existing.rows[0];
      await client.query(
        `UPDATE players SET
          name = $1, country = $2, primary_role = $3, secondary_role = $4,
          batting_style = $5, bowling_style = $6, career_start = $7, career_end = $8,
          status = $9, image_url = $10, base_price = $11, data_source = $12, last_updated = NOW()
         WHERE id = $13`,
        [
          b.name !== undefined ? b.name : cur.name,
          b.country !== undefined ? b.country : cur.country,
          b.primary_role !== undefined ? b.primary_role : cur.primary_role,
          b.secondary_role !== undefined ? b.secondary_role : cur.secondary_role,
          b.batting_style !== undefined ? b.batting_style : cur.batting_style,
          b.bowling_style !== undefined ? b.bowling_style : cur.bowling_style,
          b.career_start !== undefined ? nullableInt(b.career_start) : cur.career_start,
          b.career_end !== undefined ? nullableInt(b.career_end) : cur.career_end,
          b.status !== undefined ? b.status : cur.status,
          b.image_url !== undefined ? b.image_url : cur.image_url,
          b.base_price !== undefined ? (nullableNum(b.base_price) ?? cur.base_price) : cur.base_price,
          b.data_source !== undefined ? b.data_source : cur.data_source,
          id,
        ]
      );

      if (Array.isArray(b.stats)) {
        for (const s of b.stats) {
          if (!s.format) continue;
          await client.query(
            `INSERT INTO player_statistics (
              player_id, format, competition, matches, innings, runs, not_outs, balls_faced,
              batting_average, strike_rate, fours, sixes, fifties, hundreds,
              wickets, balls_bowled, runs_conceded, bowling_average, economy,
              bowling_strike_rate, dot_ball_pct, catches, stumpings
            ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23)
            ON CONFLICT (player_id, format, competition) DO UPDATE SET
              matches = EXCLUDED.matches, innings = EXCLUDED.innings, runs = EXCLUDED.runs,
              batting_average = EXCLUDED.batting_average, strike_rate = EXCLUDED.strike_rate,
              wickets = EXCLUDED.wickets, bowling_average = EXCLUDED.bowling_average,
              economy = EXCLUDED.economy, bowling_strike_rate = EXCLUDED.bowling_strike_rate`,
            [
              id,
              s.format,
              s.competition || s.format,
              nullableInt(s.matches),
              nullableInt(s.innings),
              nullableInt(s.runs),
              nullableInt(s.not_outs),
              nullableInt(s.balls_faced),
              nullableNum(s.batting_average),
              nullableNum(s.strike_rate),
              nullableInt(s.fours),
              nullableInt(s.sixes),
              nullableInt(s.fifties),
              nullableInt(s.hundreds),
              nullableInt(s.wickets),
              nullableInt(s.balls_bowled),
              nullableInt(s.runs_conceded),
              nullableNum(s.bowling_average),
              nullableNum(s.economy),
              nullableNum(s.bowling_strike_rate),
              nullableNum(s.dot_ball_pct),
              nullableInt(s.catches),
              nullableInt(s.stumpings),
            ]
          );
        }
      }

      await recomputePlayerRating(client, id);
      const updated = await client.query('SELECT * FROM players WHERE id = $1', [id]);
      const st = await client.query('SELECT * FROM player_statistics WHERE player_id = $1', [id]);
      return { ...updated.rows[0], stats: st.rows };
    });
    if (!player) return res.status(404).json({ error: 'Player not found' });
    res.json({ player });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/:id/image', requireAuth, uploadImg.single('image'), async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    const imageUrl = req.file ? `/uploads/players/${req.file.filename}` : req.body.image_url;
    if (!imageUrl) return res.status(400).json({ error: 'Image file or URL is required' });
    const { rows } = await query(
      'UPDATE players SET image_url = $1, last_updated = NOW() WHERE id = $2 RETURNING *',
      [imageUrl, id]
    );
    if (!rows[0]) return res.status(404).json({ error: 'Player not found' });
    res.json({ player: rows[0] });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/import-csv', requireAuth, uploadCsv.single('file'), async (req, res) => {
  try {
    const csvText = req.file ? req.file.buffer.toString('utf8') : req.body.csv;
    if (!csvText) return res.status(400).json({ error: 'CSV file or content is required' });

    const records = parse(csvText, {
      columns: true,
      skip_empty_lines: true,
      trim: true,
    });

    const summary = await withTransaction(async (client) => {
      let imported = 0;
      let skippedDuplicates = [];
      for (const row of records) {
        const name = row.name || row.full_name;
        if (!name) continue;
        const country = row.country || 'Unknown';

        const dup = await client.query(
          'SELECT id, name FROM players WHERE LOWER(name) = LOWER($1) AND LOWER(country) = LOWER($2)',
          [name, country]
        );
        if (dup.rows.length > 0 && req.body.skipDuplicates !== 'false') {
          skippedDuplicates.push({ name, country, existingId: dup.rows[0].id });
          continue;
        }

        const extId = row.external_id || `CSV-${Date.now()}-${imported}`;
        const { rows } = await client.query(
          `INSERT INTO players (
            external_id, name, short_name, country, primary_role, secondary_role,
            batting_style, bowling_style, career_start, career_end, status,
            image_url, base_price, data_source
          ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)
          ON CONFLICT (external_id) DO UPDATE SET
            name = EXCLUDED.name, country = EXCLUDED.country, primary_role = EXCLUDED.primary_role,
            base_price = EXCLUDED.base_price, last_updated = NOW()
          RETURNING id`,
          [
            extId,
            name,
            row.short_name || name,
            country,
            row.primary_role || row.role || 'Batter',
            row.secondary_role || null,
            row.batting_style || null,
            row.bowling_style || null,
            nullableInt(row.career_start),
            nullableInt(row.career_end),
            row.status === 'Retired' ? 'Retired' : 'Active',
            row.image_url || null,
            nullableNum(row.base_price) ?? 0.50,
            row.data_source || 'CSV Import',
          ]
        );

        const pid = rows[0].id;
        if (row.matches || row.runs || row.wickets) {
          const fmt = row.format || 'IPL';
          await client.query(
            `INSERT INTO player_statistics (
              player_id, format, competition, matches, runs, batting_average, strike_rate,
              wickets, bowling_average, economy, bowling_strike_rate
            ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
            ON CONFLICT (player_id, format, competition) DO UPDATE SET
              matches = EXCLUDED.matches, runs = EXCLUDED.runs,
              batting_average = EXCLUDED.batting_average, strike_rate = EXCLUDED.strike_rate,
              wickets = EXCLUDED.wickets, bowling_average = EXCLUDED.bowling_average,
              economy = EXCLUDED.economy, bowling_strike_rate = EXCLUDED.bowling_strike_rate`,
            [
              pid,
              fmt,
              row.competition || fmt,
              nullableInt(row.matches),
              nullableInt(row.runs),
              nullableNum(row.batting_average),
              nullableNum(row.strike_rate),
              nullableInt(row.wickets),
              nullableNum(row.bowling_average),
              nullableNum(row.economy),
              nullableNum(row.bowling_strike_rate),
            ]
          );
        }
        await recomputePlayerRating(client, pid);
        imported++;
      }
      return { imported, skippedDuplicates };
    });

    res.json(summary);
  } catch (err) {
    res.status(400).json({ error: `CSV import error: ${err.message}` });
  }
});

router.delete('/:id', requireAuth, requireAdmin, async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    await query('DELETE FROM players WHERE id = $1', [id]);
    res.json({ deleted: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;

