const http = require('http');
const { Server } = require('socket.io');

const { env } = require('./config/env');
const { pool } = require('./config/db');
const { createApp } = require('./app');
const { setupSockets } = require('./socket');
const { restoreActiveTimers, ensureSchemaExtensions } = require('./services/auctionEngine');

const app = createApp();
const server = http.createServer(app);

const io = new Server(server, {
  cors: {
    origin: env.isProduction ? env.ALLOWED_ORIGINS : '*',
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
  },
});

setupSockets(io);

server.listen(env.PORT, async () => {
  console.log(`All-Time IPL Auction server running on http://localhost:${env.PORT}`);
  try {
    await ensureSchemaExtensions();
    await restoreActiveTimers();
  } catch (err) {
    console.error('Failed to restore timers:', err);
  }
});

let shuttingDown = false;
async function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`\n[server] Received ${signal}, shutting down gracefully...`);
  try {
    io.close();
    await new Promise((resolve) => server.close(resolve));
    await pool.end();
    process.exit(0);
  } catch (err) {
    console.error('[server] Error during shutdown:', err);
    process.exit(1);
  }
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('unhandledRejection', (err) => {
  console.error('[server] Unhandled promise rejection:', err);
});

module.exports = { app, server, io };
