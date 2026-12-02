import { Router } from 'express';
import rateLimit, { ipKeyGenerator } from 'express-rate-limit';
import { env } from '../../config/env.js';
import { asyncHandler } from '../../lib/http.js';
import { validate } from '../../middleware/validate.js';
import * as c from './auth.controller.js';
import { emailSchema, loginSchema, registerSchema, resetSchema, tokenSchema } from './auth.validation.js';

const limit = (options) =>
  rateLimit({
    windowMs: 15 * 60 * 1000,
    skip: () => env.rateLimitsOff,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: (_req, res) =>
      res.status(429).json({ ok: false, error: { code: 'RATE_LIMITED', message: 'Too many attempts. Try again in 15 minutes.' } }),
    ...options,
  });

const emailOf = (req) => String(req.body?.email ?? '').trim().toLowerCase();

// Sign-in: only wrong passwords count, so many students on one campus connection (or one proxy
// address) can all sign in. A single account is limited tightly, and so is one address overall.
const loginByAccount = limit({ limit: 10, skipSuccessfulRequests: true, keyGenerator: (req) => `${ipKeyGenerator(req.ip)}|${emailOf(req)}` });
const loginByAddress = limit({ limit: 100, skipSuccessfulRequests: true });

// Sign-up and the emails we send: one email address can only be sent a few, from anywhere,
// and one network address cannot trigger a flood either.
const mailByEmail = limit({ limit: 5, keyGenerator: emailOf });
const mailByAddress = limit({ limit: 60 });

const router = Router();
router.post('/register', mailByAddress, mailByEmail, validate(registerSchema), asyncHandler(c.register));
router.post('/verify', validate(tokenSchema), asyncHandler(c.verify));
router.post('/resend-verification', mailByAddress, mailByEmail, validate(emailSchema), asyncHandler(c.resendVerification));
router.post('/login', loginByAddress, loginByAccount, validate(loginSchema), asyncHandler(c.login));
router.post('/logout', asyncHandler(c.logout));
router.get('/me', asyncHandler(c.me));
router.post('/forgot-password', mailByAddress, mailByEmail, validate(emailSchema), asyncHandler(c.forgotPassword));
router.post('/reset-password', validate(resetSchema), asyncHandler(c.resetPassword));

export default router;
