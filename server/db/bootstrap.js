const { pool } = require('../config/db');
const { migrate } = require('./migrate');
const { seed } = require('./seed');

/**
 * Safe startup bootstrap for cloud deployments (Render / Docker):
 * 1. Always runs idempotent schema migrations.
 * 2. Seeds the initial 865 T20 players & default accounts ONLY when players table is empty
 *    (so admin edits made in production are never overwritten on redeploy).
 */
async function bootstrapDb() {
  await migrate();
  const { rows } = await pool.query('SELECT COUNT(*)::int AS count FROM players');
  if ((rows[0]?.count || 0) === 0) {
    console.log('[db:bootstrap] Empty database detected — running initial seed...');
    await seed();
  } else {
    console.log(`[db:bootstrap] Database already has ${rows[0].count} players — skipping seed.`);
  }
}

if (require.main === module) {
  bootstrapDb()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('[db:bootstrap] Failed:', err);
      process.exit(1);
    });
}

module.exports = { bootstrapDb };

