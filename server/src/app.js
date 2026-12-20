// Builds the Express app (no DB connection, no listen) so tests can use it directly.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import express from 'express';
import mongoose from 'mongoose';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import { env } from './config/env.js';
import { ok } from './lib/http.js';
import { loadUser } from './middleware/auth.js';
import { sameOrigin } from './middleware/sameOrigin.js';
import { errorHandler, notFound } from './middleware/error.js';
import { registerModules } from './modules/index.js';
import internalRoutes from './modules/notifications/internal.routes.js';
import { campusCounts, matchingCounts } from './modules/internal/counts.routes.js';

// What each service offers the others. Nginx never forwards /internal paths.
const INTERNAL = { core: internalRoutes, campus: campusCounts, matching: matchingCounts };

// `service` limits it to one service's routes; empty means all of them.
export function createApp({ extraRoutes, service = env.service } = {}) {
  const app = express();
  app.set('trust proxy', 1);
  // Shows which service and which copy of it answered, e.g. "matching@3f2a1b".
  const servedBy = `${service || 'app'}@${os.hostname()}`;
  app.use((_req, res, next) => {
    res.set('X-Served-By', servedBy);
    next();
  });
  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'same-site' },
      contentSecurityPolicy: env.isProd
        ? {
            directives: {
              'default-src': ["'self'"],
              'img-src': ["'self'", 'data:', 'blob:', ...(env.assetBaseUrl ? [new URL(env.assetBaseUrl).origin] : [])],
              'style-src': ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
              'font-src': ["'self'", 'https://fonts.gstatic.com'],
              'script-src': ["'self'", "'unsafe-inline'"],
            },
          }
        : false,
    }),
  );
  app.use(express.json({ limit: '100kb' }));
  app.use(express.urlencoded({ extended: false, limit: '100kb' }));
  app.use(cookieParser());
  // With S3_BUCKET set, images are served from the asset host instead of this server.
  if (!env.s3Bucket) app.use('/uploads', express.static(env.uploadsDir, { fallthrough: false, index: false }));
  // Calls from the other services.
  if (INTERNAL[service]) app.use('/internal', INTERNAL[service], notFound);
  app.use('/api', sameOrigin, loadUser);

  // Also used by the Docker HEALTHCHECK: unhealthy while the database is unreachable.
  app.get('/api/health', (_req, res) => {
    if (mongoose.connection.readyState === 1) return ok(res, { status: 'up', db: 'up' });
    return res.status(503).json({ ok: false, error: { code: 'UNAVAILABLE', message: 'Database not connected' } });
  });
  registerModules(app, service);
  if (extraRoutes) extraRoutes(app);
  app.use('/api', notFound);

  // Production: serve the built React app with an SPA fallback. With three services, core does this.
  const dist = path.resolve(env.serverRoot, '../client/dist');
  if (env.isProd && (!service || service === 'core') && fs.existsSync(dist)) {
    // Files in /assets have a content hash in their name, so a browser can keep them for a year.
    // index.html is not cached, so a new release is picked up on the next visit.
    app.use(
      express.static(dist, {
        setHeaders(res, filePath) {
          if (filePath.includes(`${path.sep}assets${path.sep}`)) res.set('Cache-Control', 'public, max-age=31536000, immutable');
          else res.set('Cache-Control', 'no-cache');
        },
      }),
    );
    app.get('/{*splat}', (_req, res) => res.sendFile(path.join(dist, 'index.html')));
  }

  app.use(errorHandler);
  return app;
}
