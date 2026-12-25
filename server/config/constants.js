const { env } = require('./env');

const LIMITS = Object.freeze({
  JSON_BODY: '6mb',
  UPLOAD_IMAGE_BYTES: 5 * 1024 * 1024,
  UPLOAD_CSV_BYTES: 10 * 1024 * 1024,
});

const DB_POOL = Object.freeze({
  MAX_CONNECTIONS: 25,
  IDLE_TIMEOUT_MS: 30000,
  CONNECTION_TIMEOUT_MS: 5000,
});

const PATHS = Object.freeze({
  ROOT: env.ROOT_DIR,
  UPLOADS: env.UPLOADS_DIR,
  PLAYER_UPLOADS: env.PLAYER_UPLOADS_DIR,
  CLIENT_DIST: env.CLIENT_DIST_DIR,
});

module.exports = { LIMITS, DB_POOL, PATHS };

