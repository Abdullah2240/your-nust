// Auth middleware. loadUser runs on every request; the require* guards protect routes.
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { HttpError } from '../lib/http.js';
import { User } from '../modules/users/user.model.js';

export const AUTH_COOKIE = 'yn_token';

// Sets req.user to the signed-in User document, or null. Never blocks.
export async function loadUser(req, _res, next) {
  req.user = null;
  const token = req.cookies?.[AUTH_COOKIE];
  if (!token) return next();
  let sub;
  try {
    ({ sub } = jwt.verify(token, env.jwtSecret));
  } catch {
    return next(); // a bad or expired token just means a guest
  }
  try {
    req.user = await User.findById(sub);
  } catch (err) {
    return next(err); // the database is down: a 503, not a silent sign-out
  }
  return next();
}

// 401 unless signed in.
export function requireAuth(req, _res, next) {
  if (!req.user) return next(new HttpError(401, 'UNAUTHENTICATED', 'Please sign in first.'));
  next();
}

// 401 unless signed in, 403 NOT_VERIFIED unless the email is verified.
export function requireVerified(req, _res, next) {
  if (!req.user) return next(new HttpError(401, 'UNAUTHENTICATED', 'Please sign in first.'));
  if (!req.user.isVerified && req.user.role !== 'admin') {
    return next(new HttpError(403, 'NOT_VERIFIED', 'Please verify your NUST email first.'));
  }
  next();
}

// requireRole('admin', ...): 401 unless signed in, 403 unless the user has one of the roles.
export function requireRole(...roles) {
  return (req, _res, next) => {
    if (!req.user) return next(new HttpError(401, 'UNAUTHENTICATED', 'Please sign in first.'));
    if (!roles.includes(req.user.role)) return next(new HttpError(403, 'FORBIDDEN', 'You do not have access to this.'));
    next();
  };
}
