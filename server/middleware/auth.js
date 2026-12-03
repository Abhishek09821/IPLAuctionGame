const jwt = require('jsonwebtoken');
const { query } = require('../config/db');

const JWT_SECRET = process.env.JWT_SECRET || 'alltime-ipl-auction-dev-secret-change-in-prod';

function signToken(user) {
  return jwt.sign(
    { id: user.id, username: user.username, email: user.email, role: user.role },
    JWT_SECRET,
    { expiresIn: '7d' }
  );
}

async function resolveUserFromHeader(req) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7);
  try {
    const payload = jwt.verify(token, JWT_SECRET);
    const { rows } = await query(
      'SELECT id, username, email, role, profile_image, created_at FROM users WHERE id = $1',
      [payload.id]
    );
    return rows[0] || null;
  } catch {
    return null;
  }
}

async function requireAuth(req, res, next) {
  const user = await resolveUserFromHeader(req);
  if (!user) return res.status(401).json({ error: 'Authentication required' });
  req.user = user;
  next();
}

async function optionalAuth(req, _res, next) {
  req.user = await resolveUserFromHeader(req);
  next();
}

function requireAdmin(req, res, next) {
  if (!req.user || req.user.role !== 'admin') {
    return res.status(403).json({ error: 'Admin privileges required' });
  }
  next();
}

module.exports = {
  JWT_SECRET,
  signToken,
  requireAuth,
  optionalAuth,
  requireAdmin,
};

