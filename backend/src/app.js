const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const { createAuthMiddleware } = require('./middleware/auth');
const { createAuthRouter } = require('./routes/authRoutes');
const { createPostRouter } = require('./routes/postRoutes');
const { createProfileRouter } = require('./routes/profileRoutes');
const { createFriendRouter } = require('./routes/friendRoutes');
const { createMessageRouter } = require('./routes/messageRoutes');

function createApp({ store, storageMode = 'memory', demoAccounts = false }) {
  const app = express();
  const startedAt = Date.now();
  const requireAuth = createAuthMiddleware(store);

  app.use(helmet());
  app.use(cors());
  app.use(express.json({ limit: '10mb' }));
  app.use(express.urlencoded({ limit: '10mb', extended: true }));

  app.use((req, _res, next) => {
    req.io = app.get('io') || null;
    next();
  });

  app.get('/api/health', (_req, res) => {
    const dbConnected = store.isHealthy();
    res.status(dbConnected ? 200 : 503).json({
      success: dbConnected,
      status: dbConnected ? 'healthy' : 'degraded',
      storage: storageMode,
      demoAccounts,
      dbConnected,
      uptimeSec: Math.floor((Date.now() - startedAt) / 1000),
      timestamp: new Date().toISOString(),
    });
  });

  app.use('/api/auth', createAuthRouter(store, requireAuth));
  app.use('/api/posts', createPostRouter(store, requireAuth));
  app.use('/api/profile', createProfileRouter(store, requireAuth));
  app.use('/api/friends', createFriendRouter(store, requireAuth));
  app.use('/api/messages', createMessageRouter(store, requireAuth));

  app.use((req, res) => {
    res.status(404).json({
      success: false,
      message: `Ruta no encontrada: ${req.method} ${req.path}`,
    });
  });

  app.use((err, _req, res, _next) => {
    const status = err.status || (err.name === 'ValidationError' ? 400 : 500);
    if (status >= 500) {
      console.error('Error interno:', err);
    }
    res.status(status).json({
      success: false,
      message: status >= 500 ? 'Error interno del servidor' : err.message,
    });
  });

  return app;
}

module.exports = { createApp };
