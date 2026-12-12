const jwt = require('jsonwebtoken');
const { JWT_SECRET } = require('../middleware/auth');
const { query } = require('../config/db');
const auctionEngine = require('../services/auctionEngine');

function setupSockets(io) {
  auctionEngine.setIO(io);

  async function broadcastPresence(roomId) {
    try {
      const sockets = await io.in(`room:${roomId}`).fetchSockets();
      const onlineUserIds = Array.from(
        new Set(sockets.filter((s) => s.user?.id).map((s) => s.user.id))
      );
      io.to(`room:${roomId}`).emit('room:presence', {
        roomId,
        viewerCount: sockets.length,
        onlineUserIds,
      });
    } catch {
      // Ignore transient room disconnect races
    }
  }

  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth?.token;
      if (!token) {
        socket.user = null;
        return next();
      }
      const payload = jwt.verify(token, JWT_SECRET);
      const { rows } = await query(
        'SELECT id, username, email, role FROM users WHERE id = $1',
        [payload.id]
      );
      socket.user = rows[0] || null;
      next();
    } catch {
      socket.user = null;
      next();
    }
  });

  io.on('connection', (socket) => {
    socket.roomJoinTimes = new Map();

    socket.on('room:join', async ({ roomId }, cb) => {
      try {
        if (!roomId) return cb?.({ error: 'roomId required' });
        socket.roomJoinTimes.set(roomId, Date.now());
        socket.join(`room:${roomId}`);
        socket.currentRoomId = roomId;
        const state = await auctionEngine.getFullRoomState(roomId);
        if (!state) return cb?.({ error: 'Room not found' });
        socket.emit('auction:state', state);
        await broadcastPresence(roomId);
        cb?.({ ok: true, state });
      } catch (err) {
        cb?.({ error: err.message });
      }
    });

    socket.on('room:leave', async ({ roomId, force }) => {
      if (!roomId) return;
      const joinedAt = socket.roomJoinTimes?.get(roomId) || 0;
      if (!force && Date.now() - joinedAt < 750) {
        return;
      }
      socket.leave(`room:${roomId}`);
      if (socket.currentRoomId === roomId) socket.currentRoomId = null;
      await broadcastPresence(roomId);
    });

    socket.on('disconnect', async () => {
      if (socket.currentRoomId) {
        await broadcastPresence(socket.currentRoomId);
      }
    });

    socket.on('room:chat_send', async ({ roomId, message }, cb) => {
      try {
        if (!socket.user) return cb?.({ error: 'Sign in to chat in this room' });
        const saved = await auctionEngine.postChatMessage({
          roomId,
          userId: socket.user.id,
          username: socket.user.username,
          message,
        });
        cb?.({ ok: true, message: saved });
      } catch (err) {
        cb?.({ error: err.message });
      }
    });

    socket.on('auction:place_bid', async ({ roomId, teamId, amount }, cb) => {
      try {
        if (!socket.user) return cb?.({ error: 'Authentication required to place bids' });
        const result = await auctionEngine.placeBid({
          roomId,
          teamId,
          userId: socket.user.id,
          requestedAmount: amount,
        });
        cb?.({ ok: true, bid: result });
      } catch (err) {
        cb?.({ error: err.message });
      }
    });

    socket.on('auction:pass_lot', async ({ roomId }, cb) => {
      try {
        if (!socket.user) return cb?.({ error: 'Authentication required' });
        await auctionEngine.markTeamPassed(roomId, socket.user.id);
        cb?.({ ok: true });
      } catch (err) {
        cb?.({ error: err.message });
      }
    });

    socket.on('auction:next_lot', async ({ roomId }, cb) => {
      try {
        if (!socket.user) return cb?.({ error: 'Authentication required' });
        const res = await auctionEngine.introduceNextLot(roomId, socket.user.id);
        cb?.({ ok: true, ...res });
      } catch (err) {
        cb?.({ error: err.message });
      }
    });

    socket.on('auction:pause', async ({ roomId }, cb) => {
      try {
        if (!socket.user) return cb?.({ error: 'Authentication required' });
        await auctionEngine.pauseAuction(roomId, socket.user.id);
        cb?.({ ok: true });
      } catch (err) {
        cb?.({ error: err.message });
      }
    });

    socket.on('auction:resume', async ({ roomId }, cb) => {
      try {
        if (!socket.user) return cb?.({ error: 'Authentication required' });
        await auctionEngine.resumeAuction(roomId, socket.user.id);
        cb?.({ ok: true });
      } catch (err) {
        cb?.({ error: err.message });
      }
    });
  });
}

module.exports = { setupSockets };
