const crypto = require('crypto');
const dotenv = require('dotenv');
const path = require('path');

dotenv.config({ path: path.resolve(__dirname, '../.env') });

const NODE_ENV = process.env.NODE_ENV || 'development';
const isProduction = NODE_ENV === 'production';

if (isProduction) {
  if (!process.env.JWT_SECRET) {
    throw new Error('FATAL: JWT_SECRET must be defined in production environment');
  }
  if (!process.env.JWT_REFRESH_SECRET) {
    throw new Error('FATAL: JWT_REFRESH_SECRET must be defined in production environment');
  }
  if (!process.env.MONGODB_URI || process.env.MONGODB_URI.includes('127.0.0.1')) {
    throw new Error('FATAL: A valid production MONGODB_URI (e.g., MongoDB Atlas) is required in production');
  }
  if (!process.env.CLIENT_URL) {
    throw new Error('FATAL: CLIENT_URL must be defined in production environment');
  }
}

const runtimeAccessSecret =
  process.env.JWT_SECRET || crypto.randomBytes(32).toString('hex');
const runtimeRefreshSecret =
  process.env.JWT_REFRESH_SECRET || crypto.randomBytes(32).toString('hex');

if (!isProduction && NODE_ENV !== 'test' && !process.env.JWT_SECRET) {
  console.warn(
    '[Config] JWT_SECRET not set in backend/.env — using ephemeral development secret (sessions reset on server restart).'
  );
}

const config = {
  port: parseInt(process.env.PORT || '5001', 10),
  nodeEnv: NODE_ENV,
  isProduction,
  mongodbUri: process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/crowdsourced_delivery',
  useInMemoryDb: !isProduction && process.env.USE_IN_MEMORY_DB === 'true',
  autoSeed: !isProduction && process.env.AUTO_SEED === 'true',
  jwtSecret: runtimeAccessSecret,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '1h',
  jwtRefreshSecret: runtimeRefreshSecret,
  jwtRefreshExpiresIn: process.env.JWT_REFRESH_EXPIRES_IN || '7d',
  passwordResetExpiresMinutes: parseInt(process.env.PASSWORD_RESET_EXPIRES_MIN || '30', 10),
  locationUpdateMinIntervalMs: parseInt(
    process.env.LOCATION_UPDATE_MIN_INTERVAL_MS || (NODE_ENV === 'test' ? '0' : '2000'),
    10
  ),
  clientUrls: (process.env.CLIENT_URL || 'http://localhost:5173')
    .split(',')
    .map((u) => u.trim())
    .filter(Boolean),
  matching: {
    searchRadiusKm: parseFloat(process.env.MATCH_SEARCH_RADIUS_KM || '15'),
    offerTimeoutSec: parseInt(process.env.MATCH_OFFER_TIMEOUT_SEC || '45', 10),
    maxAttempts: parseInt(process.env.MATCH_MAX_ATTEMPTS || '5', 10),
  },
  platformCommissionRate: parseFloat(process.env.PLATFORM_COMMISSION_RATE || '0.15'),
  cloudinary: {
    cloudName: process.env.CLOUDINARY_CLOUD_NAME || '',
    apiKey: process.env.CLOUDINARY_API_KEY || '',
    apiSecret: process.env.CLOUDINARY_API_SECRET || '',
  },
  smtp: {
    host: process.env.SMTP_HOST || '',
    port: parseInt(process.env.SMTP_PORT || '587', 10),
    secure: process.env.SMTP_SECURE === 'true',
    user: process.env.SMTP_USER || '',
    pass: process.env.SMTP_PASS || '',
    from: process.env.EMAIL_FROM || 'no-reply@swiftfleet.app',
  },
  googleMapsApiKey: process.env.GOOGLE_MAPS_API_KEY || '',
};

module.exports = config;
