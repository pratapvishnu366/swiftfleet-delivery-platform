const http = require('http');
const app = require('./app');
const config = require('./config/env');
const { connectDB, disconnectDB } = require('./config/db');
const { initSocketServer } = require('./sockets/socketManager');
const { clearAllOfferTimers } = require('./services/matchingService');

async function startServer() {
  try {
    await connectDB();

    if (config.autoSeed) {
      const { seedDatabase } = require('./scripts/seedData');
      await seedDatabase({ silent: false });
    }

    const httpServer = http.createServer(app);
    initSocketServer(httpServer);

    httpServer.listen(config.port, () => {
      console.log(
        `[Server] SwiftFleet API & Socket.IO listening on http://localhost:${config.port} (${config.nodeEnv})`
      );
    });

    const shutdown = async (signal) => {
      console.log(`[Server] Received ${signal}, shutting down gracefully...`);
      clearAllOfferTimers();
      httpServer.close(async () => {
        await disconnectDB();
        process.exit(0);
      });
    };

    process.on('SIGINT', () => shutdown('SIGINT'));
    process.on('SIGTERM', () => shutdown('SIGTERM'));
    process.on('unhandledRejection', (reason) => {
      console.error('[Server] Unhandled Promise Rejection:', reason);
    });
    process.on('uncaughtException', (err) => {
      console.error('[Server] Uncaught Exception:', err);
      shutdown('uncaughtException');
    });
  } catch (err) {
    console.error('[Server] Startup failed:', err);
    process.exit(1);
  }
}

if (require.main === module) {
  startServer();
}

module.exports = { startServer };
