const { connectDB, disconnectDB } = require('../config/db');
const { seedDatabase } = require('./seedData');

async function main() {
  const force = process.argv.includes('--force');
  try {
    await connectDB();
    await seedDatabase({ force, silent: false });
  } catch (err) {
    console.error('[Seed] Failed:', err);
    process.exitCode = 1;
  } finally {
    await disconnectDB();
  }
}

main();
