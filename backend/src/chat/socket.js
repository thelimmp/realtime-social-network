const { Server } = require('socket.io');
const { verifyToken } = require('../middleware/auth');
const { privateRoomKey } = require('../repositories/socialStore');

function attachSocket(httpServer, store) {
  const io = new Server(httpServer, {
    cors: { origin: '*' },
    maxHttpBufferSize: 5e6,
  });

  // Deduplicated online presence across multiple browser tabs: userId -> { userId, nombre, sockets }
  const onlineUsers = new Map();

  function broadcastPresence() {
    const list = Array.from(onlineUsers.values()).map(({ userId, nombre }) => ({ userId, nombre }));
    io.emit('presence:update', list);
  }

  // Authenticate every WebSocket handshake with JWT
  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth?.token || '';
      if (!token) return next(new Error('Autenticación requerida'));
      const payload = verifyToken(token);
      const user = await store.findUserById(payload.sub);
      if (!user) return next(new Error('Usuario no válido'));
      socket.userId = user.id;
      socket.userName = user.nombre;
      return next();
    } catch {
      return next(new Error('Token inválido o expirado'));
    }
  });

  io.on('connection', async (socket) => {
    const { userId, userName } = socket;
    socket.join(`user:${userId}`);

    const entry = onlineUsers.get(userId);
    if (entry) {
      entry.sockets += 1;
      entry.nombre = userName;
    } else {
      onlineUsers.set(userId, { userId, nombre: userName, sockets: 1 });
    }
    broadcastPresence();

    // Send persisted general history immediately
    try {
      const history = await store.getMessages('general', 100);
      socket.emit('chat:history', history);
    } catch {
      socket.emit('chat:history', []);
    }

    socket.on('chat:history', async () => {
      try {
        const history = await store.getMessages('general', 100);
        socket.emit('chat:history', history);
      } catch (err) {
        socket.emit('socket:error', { message: err.message });
      }
    });

    socket.on('chat:send', async (data = {}, ack) => {
      try {
        const texto = typeof data.texto === 'string' ? data.texto.trim() : '';
        const imagen = typeof data.imagen === 'string' ? data.imagen : '';
        if (!texto && !imagen) return;
        const msg = await store.createMessage({
          roomType: 'general',
          roomKey: 'general',
          senderId: userId,
          texto,
          imagen,
        });
        io.emit('chat:new', msg);
        if (typeof ack === 'function') ack({ ok: true, data: msg });
      } catch (err) {
        if (typeof ack === 'function') ack({ ok: false, message: err.message });
      }
    });

    socket.on('chat:edit', async (data = {}, ack) => {
      try {
        const newText = typeof data.texto === 'string' ? data.texto.trim() : '';
        if (!newText) return;
        const updated = await store.editMessage({ msgId: data.id, userId, newText });
        io.emit('chat:updated', updated);
        if (typeof ack === 'function') ack({ ok: true, data: updated });
      } catch (err) {
        if (typeof ack === 'function') ack({ ok: false, message: err.message });
        else socket.emit('socket:error', { message: err.message });
      }
    });

    socket.on('chat:delete', async (data = {}, ack) => {
      try {
        const info = await store.deleteMessage({ msgId: data.id, userId });
        io.emit('chat:deleted', info.id);
        if (typeof ack === 'function') ack({ ok: true, id: info.id });
      } catch (err) {
        if (typeof ack === 'function') ack({ ok: false, message: err.message });
        else socket.emit('socket:error', { message: err.message });
      }
    });

    socket.on('chat:typing', (data = {}) => {
      socket.broadcast.emit('chat:typing', {
        userId,
        nombre: userName,
        isTyping: Boolean(data.isTyping),
      });
    });

    // Private 1-on-1 chat (persisted, verified by userId)
    socket.on('pm:history', async (data = {}) => {
      try {
        if (!data.otherUserId) return;
        const roomKey = privateRoomKey(userId, data.otherUserId);
        const history = await store.getMessages(roomKey, 100);
        socket.emit('pm:history', { otherUserId: String(data.otherUserId), messages: history });
      } catch (err) {
        socket.emit('socket:error', { message: err.message });
      }
    });

    socket.on('pm:send', async (data = {}, ack) => {
      try {
        const recipientId = String(data.recipientId || '');
        const texto = typeof data.texto === 'string' ? data.texto.trim() : '';
        const imagen = typeof data.imagen === 'string' ? data.imagen : '';
        if (!recipientId || (!texto && !imagen)) return;
        const roomKey = privateRoomKey(userId, recipientId);
        const msg = await store.createMessage({
          roomType: 'private',
          roomKey,
          senderId: userId,
          recipientId,
          texto,
          imagen,
        });
        io.to(`user:${recipientId}`).to(`user:${userId}`).emit('pm:new', msg);
        if (typeof ack === 'function') ack({ ok: true, data: msg });
      } catch (err) {
        if (typeof ack === 'function') ack({ ok: false, message: err.message });
      }
    });

    socket.on('pm:edit', async (data = {}, ack) => {
      try {
        const newText = typeof data.texto === 'string' ? data.texto.trim() : '';
        if (!newText) return;
        const updated = await store.editMessage({ msgId: data.id, userId, newText });
        io.to(`user:${updated.recipientId}`).to(`user:${updated.senderId}`).emit('pm:updated', updated);
        if (typeof ack === 'function') ack({ ok: true, data: updated });
      } catch (err) {
        if (typeof ack === 'function') ack({ ok: false, message: err.message });
      }
    });

    socket.on('pm:delete', async (data = {}, ack) => {
      try {
        const info = await store.deleteMessage({ msgId: data.id, userId });
        io.to(`user:${info.recipientId}`).to(`user:${info.senderId}`).emit('pm:deleted', {
          id: info.id,
          roomKey: info.roomKey,
        });
        if (typeof ack === 'function') ack({ ok: true, id: info.id });
      } catch (err) {
        if (typeof ack === 'function') ack({ ok: false, message: err.message });
      }
    });

    socket.on('pm:typing', (data = {}) => {
      const recipientId = String(data.recipientId || '');
      if (!recipientId) return;
      io.to(`user:${recipientId}`).emit('pm:typing', {
        senderId: userId,
        nombre: userName,
        isTyping: Boolean(data.isTyping),
      });
    });

    socket.on('disconnect', () => {
      const cur = onlineUsers.get(userId);
      if (cur) {
        cur.sockets -= 1;
        if (cur.sockets <= 0) onlineUsers.delete(userId);
      }
      broadcastPresence();
    });
  });

  return io;
}

module.exports = { attachSocket };
