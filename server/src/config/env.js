// Loads server/.env (optional) and exposes typed config with safe development defaults.
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import dotenv from 'dotenv';

const serverRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
dotenv.config({ path: path.join(serverRoot, '.env'), quiet: true });

const nodeEnv = process.env.NODE_ENV || 'development';
const isProd = nodeEnv === 'production';

if (isProd && !process.env.JWT_SECRET) {
  throw new Error('JWT_SECRET must be set in production');
}

// With S3_BUCKET set the app stops serving /uploads itself, so image links only work through
// ASSET_BASE_URL, and the S3 client needs AWS_REGION. Refuse to start half configured.
export function checkStorageConfig(vars) {
  if (!vars.S3_BUCKET) return;
  const missing = ['AWS_REGION', 'ASSET_BASE_URL'].filter((name) => !vars[name]);
  if (missing.length) throw new Error(`S3_BUCKET is set, so ${missing.join(' and ')} must be set too`);
}
checkStorageConfig(process.env);

// The app can run as three services from one image. With SERVICE empty, one process runs everything.
export const SERVICES = ['core', 'campus', 'matching'];

// Refuse to start with a misspelled name or without what core and matching need to talk to each other.
export function checkServiceConfig(vars) {
  if (!vars.SERVICE) return;
  if (!SERVICES.includes(vars.SERVICE)) throw new Error(`SERVICE must be one of ${SERVICES.join(', ')}, or empty`);
  const needed = {
    core: ['INTERNAL_TOKEN', 'CAMPUS_URL', 'MATCHING_URL'],
    campus: ['INTERNAL_TOKEN'],
    matching: ['INTERNAL_TOKEN', 'CORE_URL'],
  }[vars.SERVICE];
  const missing = needed.filter((name) => !vars[name]);
  if (missing.length) throw new Error(`SERVICE=${vars.SERVICE} needs ${missing.join(' and ')}`);
}
checkServiceConfig(process.env);

export const env = {
  nodeEnv,
  isProd,
  isTest: nodeEnv === 'test',
  // Tests switch the sign-in and email limits off, except the test file that checks them.
  rateLimitsOff: nodeEnv === 'test' && process.env.ENABLE_RATE_LIMITS !== '1',
  port: Number(process.env.PORT) || 5000,
  service: process.env.SERVICE || '',
  coreUrl: (process.env.CORE_URL || '').replace(/\/+$/, ''),
  // Where core asks the other services for their numbers. Empty in a single process: it counts locally.
  campusUrl: (process.env.CAMPUS_URL || '').replace(/\/+$/, ''),
  matchingUrl: (process.env.MATCHING_URL || '').replace(/\/+$/, ''),
  internalToken: process.env.INTERNAL_TOKEN || '',
  mongoUri: process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/your-nust',
  jwtSecret: process.env.JWT_SECRET || 'dev-only-secret-change-me',
  clientUrl: process.env.CLIENT_URL || 'http://localhost:5173',
  smtp: {
    host: process.env.SMTP_HOST || '',
    port: Number(process.env.SMTP_PORT) || 587,
    user: process.env.SMTP_USER || '',
    pass: process.env.SMTP_PASS || '',
  },
  mailFrom: process.env.MAIL_FROM || 'Your NUST <no-reply@yournust.local>',
  serverRoot,
  uploadsDir: path.join(serverRoot, 'uploads'),
  // Image storage. With S3_BUCKET empty, uploads stay on disk. AWS credentials come from the instance role.
  s3Bucket: process.env.S3_BUCKET || '',
  awsRegion: process.env.AWS_REGION || '',
  assetBaseUrl: (process.env.ASSET_BASE_URL || '').replace(/\/+$/, ''),
};
