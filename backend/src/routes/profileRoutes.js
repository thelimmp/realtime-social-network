const express = require('express');

function createProfileRouter(store, requireAuth) {
  const router = express.Router();
  router.use(requireAuth);

  router.get('/me', async (req, res, next) => {
    try {
      const user = await store.findUserById(req.user.id);
      res.json({ success: true, data: user });
    } catch (err) {
      next(err);
    }
  });

  router.get('/:userId', async (req, res, next) => {
    try {
      const user = await store.findUserById(req.params.userId);
      if (!user) return res.status(404).json({ success: false, message: 'Usuario no encontrado' });
      return res.json({ success: true, data: user });
    } catch (err) {
      return next(err);
    }
  });

  router.put('/me', async (req, res, next) => {
    try {
      const nombre = typeof req.body.nombre === 'string' ? req.body.nombre.trim() : '';
      if (!nombre) {
        return res.status(400).json({ success: false, message: 'El nombre es requerido' });
      }
      const updates = {
        nombre,
        apellido: typeof req.body.apellido === 'string' ? req.body.apellido.trim() : '',
        bio: typeof req.body.bio === 'string' ? req.body.bio.trim().slice(0, 240) : '',
      };
      if (req.body.edad !== undefined && req.body.edad !== '' && req.body.edad !== null) {
        const edad = Number(req.body.edad);
        if (!Number.isFinite(edad) || edad < 13 || edad > 120) {
          return res.status(400).json({ success: false, message: 'Edad inválida (13-120)' });
        }
        updates.edad = edad;
      }
      if (typeof req.body.fotoPerfil === 'string') {
        updates.fotoPerfil = req.body.fotoPerfil;
      }
      const updated = await store.updateProfile(req.user.id, updates);
      return res.json({ success: true, data: updated });
    } catch (err) {
      return next(err);
    }
  });

  return router;
}

module.exports = { createProfileRouter };
