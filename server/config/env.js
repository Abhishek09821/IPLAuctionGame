const crypto = require('crypto');
const path = require('path');
require('dotenv').config();

const NODE_ENV = process.env.NODE_ENV || 'development';
const isProduction = NODE_ENV === 'production';

function requireInProduction(name, devFallback) {
  const value = process.env[name];
  if (value && value.trim()) return value.trim();
  if (isProduction) {
    throw new Error(`Missing required environment variable in production: ${name}`);
  }
  return devFallback;
}

const rootDir = path.resolve(__dirname, '..', '..');

// In dev, generate an ephemeral secret if omitted instead of hardcoding a known string.
// Set JWT_SECRET in .env so tokens remain valid across server restarts.
const devJwtFallback = crypto.randomBytes(32).toString('hex');

const rawOrigins = process.env.CLIENT_URL || 'http://localhost:5173';
const allowedOrigins = rawOrigins
  .split(',')
  .map((o) => o.trim().replace(/\/+$/, ''))
  .filter(Boolean);

const databaseUrl = requireInProduction('DATABASE_URL', 'postgresql://localhost:5432/ipl_auction');
const isLocalDb = /(localhost|127\.0\.0\.1)/i.test(databaseUrl);
const databaseSsl =
  process.env.DATABASE_SSL === 'true'
    ? true
    : process.env.DATABASE_SSL === 'false'
      ? false
      : /sslmode=require/i.test(databaseUrl) || (isProduction && !isLocalDb);

const env = Object.freeze({
  NODE_ENV,
  isProduction,
  PORT: Number.parseInt(process.env.PORT || '3001', 10),
  DATABASE_URL: databaseUrl,
  DATABASE_SSL: databaseSsl,
  JWT_SECRET: requireInProduction('JWT_SECRET', devJwtFallback),
  ALLOWED_ORIGINS: allowedOrigins,
  ROOT_DIR: rootDir,
  UPLOADS_DIR: path.join(rootDir, 'uploads'),
  PLAYER_UPLOADS_DIR: path.join(rootDir, 'uploads', 'players'),
  CLIENT_DIST_DIR: path.join(rootDir, 'client', 'dist'),
});

if (!process.env.JWT_SECRET && !isProduction) {
  console.warn('[env] JWT_SECRET not set — using ephemeral dev secret (tokens reset on restart).');
}

module.exports = { env };

