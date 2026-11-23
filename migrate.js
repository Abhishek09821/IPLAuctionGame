// db/migrate.js  – run once:  node db/migrate.js
require('dotenv').config();
const pool = require('../src/config/db');

const SCHEMA = `







/* ─────────────────────────────────────────
   AUCTION RESULTS
───────────────────────────────────────── */
CREATE TABLE IF NOT EXISTS auctions (
  id          INT          AUTO_INCREMENT PRIMARY KEY,
  room_id     VARCHAR(40)  NOT NULL,
  player_id   INT          NOT NULL,
  team_id     INT          DEFAULT NULL,   -- NULL = unsold
  sold_price  DECIMAL(6,2) DEFAULT NULL,
  sold_at     TIMESTAMP    DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (player_id) REFERENCES players(id),
  FOREIGN KEY (team_id)   REFERENCES teams(id)   ON DELETE SET NULL,
  INDEX idx_room_auction (room_id)
);

/* ─────────────────────────────────────────
   MATCHES
───────────────────────────────────────── */
CREATE TABLE IF NOT EXISTS matches (
  id          INT          AUTO_INCREMENT PRIMARY KEY,
  room_id     VARCHAR(36)  NOT NULL,
  stage       ENUM('league','qualifier1','eliminator','qualifier2','final')
              NOT NULL DEFAULT 'league',
  team1_id    INT          NOT NULL,
  team2_id    INT          NOT NULL,
  winner_id   INT          DEFAULT NULL,
  score1      SMALLINT     DEFAULT NULL,
  score2      SMALLINT     DEFAULT NULL,
  played_at   TIMESTAMP    DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (team1_id)  REFERENCES teams(id),
  FOREIGN KEY (team2_id)  REFERENCES teams(id),
  FOREIGN KEY (winner_id) REFERENCES teams(id),
  INDEX idx_room_match (room_id)
);

(async () => {
  const conn = await pool.getConnection();
  try {
    for (const stmt of SCHEMA.split(';').map(s => s.trim()).filter(Boolean)) {
      await conn.query(stmt);
    }
    console.log('✅  All tables created / already exist.');
  } catch (e) {
    console.error('Migration error:', e.message);
  } finally {
    conn.release();
    process.exit(0);
  }
})();
