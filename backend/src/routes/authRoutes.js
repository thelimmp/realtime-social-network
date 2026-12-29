const express = require('express');
const bcrypt = require('bcryptjs');
const { signToken } = require('../middleware/auth');

function createAuthRouter(store, requireAuth) {
  const router = express.Router();

  router.post('/register', async (req, res, next) => {
    try {
      const nombre = typeof req.body.nombre === 'string' ? req.body.nombre.trim() : '';
      const apellido = typeof req.body.apellido === 'string' ? req.body.apellido.trim() : '';
      const email = typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : '';
      const password = typeof req.body.password === 'string' ? req.body.password : '';

      if (!nombre || !email || !password) {
        return res.status(400).json({ success: false, message: 'Nombre, correo y contraseña son requeridos' });
      }
      if (!email.includes('@')) {
        return res.status(400).json({ success: false, message: 'Correo electrónico inválido' });
      }
      if (password.length < 6) {
        return res.status(400).json({ success: false, message: 'La contraseña debe tener al menos 6 caracteres' });
      }

      const existing = await store.findUserByEmail(email);
      if (existing) {
        return res.status(400).json({ success: false, message: 'Este correo ya está registrado' });
      }

      const passwordHash = await bcrypt.hash(password, 10);
      const user = await store.createUser({ nombre, apellido, email, passwordHash });
      const token = signToken(user);
      return res.status(201).json({ success: true, token, user });
    } catch (err) {
      return next(err);
    }
  });

  router.post('/login', async (req, res, next) => {
    try {
      const email = typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : '';
      const password = typeof req.body.password === 'string' ? req.body.password : '';

      if (!email || !password) {
        return res.status(400).json({ success: false, message: 'Correo y contraseña son requeridos' });
      }

      const user = await store.findUserByEmail(email);
      if (!user) {
        return res.status(401).json({ success: false, message: 'Credenciales incorrectas' });
      }

      const ok = await bcrypt.compare(password, user.password);
      if (!ok) {
        return res.status(401).json({ success: false, message: 'Credenciales incorrectas' });
      }

      const { password: _pw, ...safeUser } = user;
      const token = signToken(safeUser);
      return res.json({ success: true, token, user: safeUser });
    } catch (err) {
      return next(err);
    }
  });

  router.get('/me', requireAuth, async (req, res, next) => {
    try {
      const user = await store.findUserById(req.user.id);
      if (!user) return res.status(404).json({ success: false, message: 'Usuario no encontrado' });
      return res.json({ success: true, user });
    } catch (err) {
      return next(err);
    }
  });

  return router;
}

module.exports = { createAuthRouter };
