require('dotenv').config();

const http = require('http');
const { createApp } = require('./app');
const { connectDB, disconnectDB } = require('./config/db');
const { attachSocket } = require('./chat/socket');
const { MongoSocialStore, MemorySocialStore } = require('./repositories/socialStore');

const PORT = Number(process.env.PORT) || 4000;

async function bootstrap() {
  const requested = (process.env.STORAGE_MODE || '').toLowerCase();
  const seedDemo = (process.env.SEED_DEMO || 'true').toLowerCase() !== 'false';
  const storageMode =
    requested === 'mongo' || requested === 'memory'
      ? requested
      : process.env.MONGODB_URI
        ? 'mongo'
        : 'memory';

  let store;
  if (storageMode === 'mongo') {
    const uri = process.env.MONGODB_URI || 'mongodb://mongodb:27017/social_network_db';
    await connectDB(uri);
    store = new MongoSocialStore();
    if (seedDemo) {
      await store.seedDemoIfEmpty();
    }
  } else {
    console.log('Modo memoria local activo (cuentas demo: andersson@demo.com / sofia@demo.com | clave: Demo123!)');
    store = new MemorySocialStore({ seed: seedDemo });
  }

  const app = createApp({ store, storageMode, demoAccounts: seedDemo });
  const server = http.createServer(app);
  const io = attachSocket(server, store);
  app.set('io', io);

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`PulseNet API + Socket.IO en http://localhost:${PORT} (storage=${storageMode})`);
    console.log(`Health check: http://localhost:${PORT}/api/health`);
  });

  const shutdown = async (signal) => {
    console.log(`Recibido ${signal}, cerrando servidor...`);
    io.close();
    server.close(async () => {
      await disconnectDB();
      process.exit(0);
    });
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

bootstrap().catch((err) => {
  console.error('Error al iniciar PulseNet:', err.message);
  process.exit(1);
});
