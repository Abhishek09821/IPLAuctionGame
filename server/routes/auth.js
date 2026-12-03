const express = require('express');
const bcrypt = require('bcryptjs');
const { query } = require('../config/db');
const { signToken, requireAuth } = require('../middleware/auth');

const router = express.Router();

router.post('/register', async (req, res) => {
  try {
    const { username, email, password, profile_image } = req.body;
    if (!username || !email || !password) {
      return res.status(400).json({ error: 'Username, email, and password are required' });
    }
    if (String(password).length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters' });
    }

    const cleanUsername = String(username).trim();
    const cleanEmail = String(email).trim().toLowerCase();

    const existing = await query(
      'SELECT id FROM users WHERE LOWER(email) = $1 OR LOWER(username) = LOWER($2)',
      [cleanEmail, cleanUsername]
    );
    if (existing.rows.length > 0) {
      return res.status(409).json({ error: 'Username or email is already registered' });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const { rows } = await query(
      `INSERT INTO users (username, email, password_hash, role, profile_image)
       VALUES ($1, $2, $3, 'user', $4)
       RETURNING id, username, email, role, profile_image, created_at`,
      [cleanUsername, cleanEmail, passwordHash, profile_image || null]
    );

    const user = rows[0];
    const token = signToken(user);
    res.status(201).json({ user, token });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/login', async (req, res) => {
  try {
    const { identifier, email, password } = req.body;
    const loginId = (identifier || email || '').trim();
    if (!loginId || !password) {
      return res.status(400).json({ error: 'Email/username and password are required' });
    }

    const { rows } = await query(
      `SELECT id, username, email, password_hash, role, profile_image, created_at
       FROM users
       WHERE LOWER(email) = LOWER($1) OR LOWER(username) = LOWER($1)`,
      [loginId]
    );
    const userRow = rows[0];
    if (!userRow) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    const valid = await bcrypt.compare(password, userRow.password_hash);
    if (!valid) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    const user = {
      id: userRow.id,
      username: userRow.username,
      email: userRow.email,
      role: userRow.role,
      profile_image: userRow.profile_image,
      created_at: userRow.created_at,
    };
    const token = signToken(user);
    res.json({ user, token });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/me', requireAuth, async (req, res) => {
  res.json({ user: req.user });
});

router.patch('/profile', requireAuth, async (req, res) => {
  try {
    const { username, profile_image } = req.body;
    const nextUsername = username ? String(username).trim() : req.user.username;

    if (nextUsername.toLowerCase() !== req.user.username.toLowerCase()) {
      const dup = await query('SELECT id FROM users WHERE LOWER(username) = LOWER($1) AND id <> $2', [
        nextUsername,
        req.user.id,
      ]);
      if (dup.rows.length > 0) {
        return res.status(409).json({ error: 'Username is already taken' });
      }
    }

    const { rows } = await query(
      `UPDATE users SET username = $1, profile_image = $2
       WHERE id = $3
       RETURNING id, username, email, role, profile_image, created_at`,
      [nextUsername, profile_image !== undefined ? profile_image : req.user.profile_image, req.user.id]
    );
    const user = rows[0];
    const token = signToken(user);
    res.json({ user, token });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;

