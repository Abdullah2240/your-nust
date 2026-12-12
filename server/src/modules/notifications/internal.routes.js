// POST /internal/notifications: how the other services ask core to create a notification.
// Registered only in core, and only callers that know INTERNAL_TOKEN get in.
import crypto from 'node:crypto';
import { Router } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { env } from '../../config/env.js';
import { NOTIFICATION_TYPES } from '../../lib/constants.js';
import { asyncHandler, HttpError, ok } from '../../lib/http.js';
import { validate } from '../../middleware/validate.js';
import { createForAdmins, createForUser } from './notification.store.js';

const digest = (value) => crypto.createHash('sha256').update(value).digest();

function requireInternalToken(req, _res, next) {
  const sent = req.get('x-internal-token');
  const allowed = env.internalToken && sent && crypto.timingSafeEqual(digest(sent), digest(env.internalToken));
  next(allowed ? undefined : new HttpError(403, 'FORBIDDEN', 'Internal endpoint'));
}

const content = {
  type: z.enum(NOTIFICATION_TYPES),
  title: z.string().min(1).max(200),
  body: z.string().max(1000).optional(),
  link: z.string().optional(),
};
const notificationSchema = z.discriminatedUnion('to', [
  z.object({ to: z.literal('user'), userId: z.string().refine((id) => mongoose.isValidObjectId(id), 'Invalid user id'), ...content }),
  z.object({ to: z.literal('admins'), ...content }),
]);

const router = Router();
router.use(requireInternalToken);

router.post('/notifications', validate(notificationSchema), asyncHandler(async (req, res) => {
  const { to, ...notification } = req.body;
  if (to === 'admins') await createForAdmins(notification);
  else await createForUser(notification);
  ok(res, { created: true }, 201);
}));

export default router;
