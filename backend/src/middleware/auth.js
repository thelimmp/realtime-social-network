const jwt = require('jsonwebtoken');

const JWT_EXPIRES_IN = '7d';

function getJwtSecret() {
  return process.env.JWT_SECRET || 'dev_local_jwt_secret_change_me';
}

function signToken(user) {
  return jwt.sign(
    {
      sub: String(user.id || user._id),
      nombre: user.nombre,
      email: user.email,
    },
    getJwtSecret(),
    { expiresIn: JWT_EXPIRES_IN }
  );
}

function verifyToken(token) {
  return jwt.verify(token, getJwtSecret());
}

function createAuthMiddleware(store) {
  return async function requireAuth(req, res, next) {
    try {
      const header = req.headers.authorization || '';
      const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
      if (!token) {
        return res.status(401).json({ success: false, message: 'Token de autenticación requerido' });
      }
      const payload = verifyToken(token);
      const user = await store.findUserById(payload.sub);
      if (!user) {
        return res.status(401).json({ success: false, message: 'Sesión inválida o usuario eliminado' });
      }
      req.user = {
        id: user.id,
        nombre: user.nombre,
        apellido: user.apellido || '',
        email: user.email,
      };
      return next();
    } catch {
      return res.status(401).json({ success: false, message: 'Token inválido o expirado' });
    }
  };
}

module.exports = {
  signToken,
  verifyToken,
  createAuthMiddleware,
};
