// Calls between the services. Every internal endpoint checks the shared INTERNAL_TOKEN, and Nginx
// never forwards /internal paths from the internet.
import crypto from 'node:crypto';
import { env } from '../config/env.js';
import { HttpError } from './http.js';

const TIMEOUT_MS = 3000;
const digest = (value) => crypto.createHash('sha256').update(value).digest();

// Express middleware for the receiving side.
export function requireInternalToken(req, _res, next) {
  const sent = req.get('x-internal-token');
  const allowed = env.internalToken && sent && crypto.timingSafeEqual(digest(sent), digest(env.internalToken));
  next(allowed ? undefined : new HttpError(403, 'FORBIDDEN', 'Internal endpoint'));
}

// The calling side: asks another service for data and returns its `data`. Throws on any failure,
// so the caller decides what to do when that service is down.
export async function getFromService(baseUrl, path) {
  const res = await fetch(`${baseUrl}${path}`, {
    headers: { 'X-Internal-Token': env.internalToken },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`${path} answered ${res.status}`);
  return (await res.json()).data;
}
