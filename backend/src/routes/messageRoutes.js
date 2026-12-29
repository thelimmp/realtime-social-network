const express = require('express');
const { privateRoomKey } = require('../repositories/socialStore');

function createMessageRouter(store, requireAuth) {
  const router = express.Router();
  router.use(requireAuth);

  router.get('/general', async (_req, res, next) => {
    try {
      const messages = await store.getMessages('general', 100);
      res.json({ success: true, data: messages });
    } catch (err) {
      next(err);
    }
  });

  router.get('/private/:otherUserId', async (req, res, next) => {
    try {
      const roomKey = privateRoomKey(req.user.id, req.params.otherUserId);
      const messages = await store.getMessages(roomKey, 100);
      res.json({ success: true, data: messages });
    } catch (err) {
      next(err);
    }
  });

  return router;
}

module.exports = { createMessageRouter };
