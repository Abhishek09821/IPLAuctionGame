const express = require('express');
const http = require('http');
const path = require('path');
const fs = require('fs');
const cors = require('cors');
const { Server } = require('socket.io');
require('dotenv').config();

const authRoutes = require('./routes/auth');
const playerRoutes = require('./routes/players');
const roomRoutes = require('./routes/rooms');
const { setupSockets } = require('./socket');
const { restoreActiveTimers, ensureSchemaExtensions } = require('./services/auctionEngine');

const app = express();
const server = http.createServer(app);

const io = new Server(server, {
  cors: {
    origin: process.env.CLIENT_URL || '*',
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
  },
});

app.use(cors());
app.use(express.json({ limit: '6mb' }));
app.use('/uploads', express.static(path.join(__dirname, '..', 'uploads')));

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, timestamp: new Date().toISOString() });
});

app.use('/api/auth', authRoutes);
app.use('/api/players', playerRoutes);
app.use('/api/rooms', roomRoutes);

// Serve built frontend in production if present
const clientDist = path.join(__dirname, '..', 'client', 'dist');
if (fs.existsSync(clientDist)) {
  app.use(express.static(clientDist));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api') || req.path.startsWith('/socket.io')) return next();
    res.sendFile(path.join(clientDist, 'index.html'));
  });
}

setupSockets(io);

const PORT = parseInt(process.env.PORT || '3001', 10);
server.listen(PORT, async () => {
  console.log(`All-Time IPL Auction server running on http://localhost:${PORT}`);
  try {
    await ensureSchemaExtensions();
    await restoreActiveTimers();
  } catch (err) {
    console.error('Failed to restore timers:', err);
  }
});

