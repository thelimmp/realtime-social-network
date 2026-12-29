const express = require('express');

function createPostRouter(store, requireAuth) {
  const router = express.Router();
  router.use(requireAuth);

  router.get('/', async (_req, res, next) => {
    try {
      const posts = await store.listPosts();
      res.json({ success: true, data: posts });
    } catch (err) {
      next(err);
    }
  });

  router.post('/', async (req, res, next) => {
    try {
      const contenido = typeof req.body.contenido === 'string' ? req.body.contenido.trim() : '';
      const imagen = typeof req.body.imagen === 'string' ? req.body.imagen : '';
      if (!contenido) {
        return res.status(400).json({ success: false, message: 'El contenido de la publicación es requerido' });
      }
      if (contenido.length > 1000) {
        return res.status(400).json({ success: false, message: 'Máximo 1000 caracteres' });
      }
      const post = await store.createPost({ userId: req.user.id, contenido, imagen });
      if (req.io) req.io.emit('posts:nuevo', post);
      return res.status(201).json({ success: true, data: post });
    } catch (err) {
      return next(err);
    }
  });

  router.put('/:id', async (req, res, next) => {
    try {
      const contenido = typeof req.body.contenido === 'string' ? req.body.contenido.trim() : '';
      if (!contenido) {
        return res.status(400).json({ success: false, message: 'El contenido no puede estar vacío' });
      }
      const updates = { postId: req.params.id, userId: req.user.id, contenido };
      if (req.body.imagen !== undefined) updates.imagen = req.body.imagen;
      const post = await store.updatePost(updates);
      if (req.io) req.io.emit('posts:actualizado', post);
      return res.json({ success: true, data: post });
    } catch (err) {
      return next(err);
    }
  });

  router.delete('/:id', async (req, res, next) => {
    try {
      const result = await store.deletePost({ postId: req.params.id, userId: req.user.id });
      if (req.io) req.io.emit('posts:eliminado', result.id);
      return res.json({ success: true, data: result });
    } catch (err) {
      return next(err);
    }
  });

  router.post('/:id/like', async (req, res, next) => {
    try {
      const result = await store.toggleLike({ postId: req.params.id, userId: req.user.id });
      if (req.io) req.io.emit('posts:liked', result);
      return res.json({ success: true, data: result });
    } catch (err) {
      return next(err);
    }
  });

  router.post('/:id/comments', async (req, res, next) => {
    try {
      const texto = typeof req.body.texto === 'string' ? req.body.texto.trim() : '';
      if (!texto) {
        return res.status(400).json({ success: false, message: 'El comentario no puede estar vacío' });
      }
      const post = await store.addComment({ postId: req.params.id, userId: req.user.id, texto });
      if (req.io) req.io.emit('posts:commented', post);
      return res.status(201).json({ success: true, data: post });
    } catch (err) {
      return next(err);
    }
  });

  router.delete('/:id/comments/:commentId', async (req, res, next) => {
    try {
      const post = await store.deleteComment({
        postId: req.params.id,
        commentId: req.params.commentId,
        userId: req.user.id,
      });
      if (req.io) req.io.emit('posts:commented', post);
      return res.json({ success: true, data: post });
    } catch (err) {
      return next(err);
    }
  });

  return router;
}

module.exports = { createPostRouter };
