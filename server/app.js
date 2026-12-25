const express = require('express');
const path = require('path');
const fs = require('fs');
const cors = require('cors');

const { env } = require('./config/env');
const { LIMITS, PATHS } = require('./config/constants');
const { notFoundHandler, errorHandler } = require('./middleware/errorHandler');
const authRoutes = require('./routes/auth');
const playerRoutes = require('./routes/players');
const roomRoutes = require('./routes/rooms');

function createApp() {
  const app = express();

  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  app.use(
    cors({
      origin: env.isProduction ? env.ALLOWED_ORIGINS : true,
      credentials: true,
    })
  );
  app.use(express.json({ limit: LIMITS.JSON_BODY }));
  app.use('/uploads', express.static(PATHS.UPLOADS));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, env: env.NODE_ENV, timestamp: new Date().toISOString() });
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/players', playerRoutes);
  app.use('/api/rooms', roomRoutes);

  // Explicit JSON 404 for unknown API paths before SPA fallback
  app.use('/api', notFoundHandler);

  // Serve built frontend in production if present
  if (fs.existsSync(PATHS.CLIENT_DIST)) {
    app.use(express.static(PATHS.CLIENT_DIST));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api') || req.path.startsWith('/socket.io')) return next();
      res.sendFile(path.join(PATHS.CLIENT_DIST, 'index.html'));
    });
  }

  app.use(errorHandler);
  return app;
}

module.exports = { createApp };

