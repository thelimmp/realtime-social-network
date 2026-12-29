const express = require('express');

function createFriendRouter(store, requireAuth) {
  const router = express.Router();
  router.use(requireAuth);

  router.get('/', async (req, res, next) => {
    try {
      const data = await store.getFriendsAndRequests(req.user.id);
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  });

  router.post('/request/:targetId', async (req, res, next) => {
    try {
      await store.sendFriendRequest(req.user.id, req.params.targetId);
      if (req.io) {
        req.io.to(`user:${req.params.targetId}`).emit('friends:updated');
        req.io.to(`user:${req.user.id}`).emit('friends:updated');
      }
      res.status(201).json({ success: true, message: 'Solicitud enviada' });
    } catch (err) {
      next(err);
    }
  });

  router.post('/accept/:requesterId', async (req, res, next) => {
    try {
      await store.acceptFriendRequest(req.user.id, req.params.requesterId);
      if (req.io) {
        req.io.to(`user:${req.params.requesterId}`).emit('friends:updated');
        req.io.to(`user:${req.user.id}`).emit('friends:updated');
      }
      res.json({ success: true, message: 'Solicitud aceptada' });
    } catch (err) {
      next(err);
    }
  });

  router.post('/reject/:requesterId', async (req, res, next) => {
    try {
      await store.rejectFriendRequest(req.user.id, req.params.requesterId);
      if (req.io) req.io.to(`user:${req.user.id}`).emit('friends:updated');
      res.json({ success: true, message: 'Solicitud rechazada' });
    } catch (err) {
      next(err);
    }
  });

  router.delete('/:friendId', async (req, res, next) => {
    try {
      await store.removeFriend(req.user.id, req.params.friendId);
      if (req.io) {
        req.io.to(`user:${req.params.friendId}`).emit('friends:updated');
        req.io.to(`user:${req.user.id}`).emit('friends:updated');
      }
      res.json({ success: true, message: 'Amigo eliminado' });
    } catch (err) {
      next(err);
    }
  });

  return router;
}

module.exports = { createFriendRouter };
