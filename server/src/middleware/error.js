// 404 for unknown API routes, and the single place errors become { ok: false, error }.
import mongoose from 'mongoose';
import { HttpError } from '../lib/http.js';

const OUTAGE_ERRORS = ['MongoServerSelectionError', 'MongoNetworkError', 'MongoNotConnectedError', 'MongoNetworkTimeoutError'];
// The database can't be reached (down, restarting, or Mongoose gave up buffering a query).
function isDatabaseOutage(err) {
  return OUTAGE_ERRORS.includes(err?.name) || /buffering timed out/.test(err?.message ?? '');
}

export function notFound(req, _res, next) {
  next(new HttpError(404, 'NOT_FOUND', `No route for ${req.method} ${req.path}`));
}

// eslint-disable-next-line no-unused-vars
export function errorHandler(err, _req, res, _next) {
  let status = 500;
  let error = { code: 'SERVER_ERROR', message: 'Something went wrong. Please try again.' };

  if (err instanceof HttpError) {
    status = err.status;
    error = { code: err.code, message: err.message };
    if (err.fields) error.fields = err.fields;
  } else if (err instanceof mongoose.Error.ValidationError) {
    status = 400;
    const fields = Object.fromEntries(Object.entries(err.errors).map(([k, v]) => [k, v.message]));
    error = { code: 'VALIDATION', message: 'Please fix the highlighted fields.', fields };
  } else if (err instanceof mongoose.Error.CastError) {
    status = 404;
    error = { code: 'NOT_FOUND', message: 'Not found' };
  } else if (err instanceof mongoose.Error.VersionError) {
    // Two saves of the same document raced; the later one lost.
    status = 409;
    error = { code: 'CONFLICT', message: 'This was changed by someone else. Reload and try again.' };
  } else if (err instanceof mongoose.Error.DocumentNotFoundError) {
    // The document was deleted between reading it and saving it.
    status = 404;
    error = { code: 'NOT_FOUND', message: 'Not found' };
  } else if (isDatabaseOutage(err)) {
    status = 503;
    error = { code: 'UNAVAILABLE', message: 'The service is briefly unavailable. Please try again in a minute.' };
  } else if (err?.code === 11000) {
    status = 409;
    error = { code: 'CONFLICT', message: 'That already exists.' };
  } else if (err?.type === 'entity.parse.failed') {
    status = 400;
    error = { code: 'VALIDATION', message: 'Request body is not valid JSON.' };
  } else if (err?.type === 'entity.too.large') {
    status = 413;
    error = { code: 'VALIDATION', message: 'That request is too large.' };
  } else if (err?.status === 404 || err?.statusCode === 404) {
    // e.g. express.static for a missing file under /uploads
    status = 404;
    error = { code: 'NOT_FOUND', message: 'Not found' };
  } else {
    console.error(err);
  }
  res.status(status).json({ ok: false, error });
}
