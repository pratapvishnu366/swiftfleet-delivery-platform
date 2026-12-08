const mongoose = require('mongoose');
const config = require('./env');

let memoryServer = null;

async function connectDB(customUri) {
  let uri = customUri || config.mongodbUri;

  if (!customUri && config.useInMemoryDb) {
    if (config.isProduction) {
      throw new Error('FATAL: In-memory database is strictly prohibited in production.');
    }
    const { MongoMemoryServer } = require('mongodb-memory-server');
    memoryServer = await MongoMemoryServer.create();
    uri = memoryServer.getUri();
    console.log('[DB] Started development in-memory MongoDB instance');
  }

  mongoose.set('strictQuery', true);

  await mongoose.connect(uri, {
    autoIndex: true,
    serverSelectionTimeoutMS: 10000,
    maxPoolSize: 20,
  });

  console.log(`[DB] Connected to MongoDB (${mongoose.connection.name})`);
  return mongoose.connection;
}

async function disconnectDB() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
  if (memoryServer) {
    await memoryServer.stop();
    memoryServer = null;
  }
}

module.exports = { connectDB, disconnectDB };
