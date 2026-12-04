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
// address) can all sign in. One account from one address gets 10 wrong guesses. One address
// overall gets 500, high enough that a whole campus behind one NAT address never reaches it
// through typos, but low enough to stop a script trying many accounts. There is no limit on an
// account from every address, because anyone could then lock someone else out of their account.
const loginByAccount = limit({ limit: 10, skipSuccessfulRequests: true, keyGenerator: (req) => `${ipKeyGenerator(req.ip)}|${emailOf(req)}` });
const loginByAddress = limit({ limit: 500, skipSuccessfulRequests: true });

// Sign-up and the emails we send. One address can send one email address only a few, a looser cap
// covers one email address from everywhere, and one address cannot trigger a flood either.
// Password reset has its own counters, so using up the verification emails never blocks a reset,
// and someone else posting your email from their own connection only uses up their own share.
const mailLimits = () => [
  limit({ limit: 60 }),
  limit({ limit: 5, keyGenerator: (req) => `${ipKeyGenerator(req.ip)}|${emailOf(req)}` }),
  limit({ limit: 20, keyGenerator: emailOf }),
];
const signupMail = mailLimits();
const resetMail = mailLimits();

const router = Router();
router.post('/register', ...signupMail, validate(registerSchema), asyncHandler(c.register));
router.post('/verify', validate(tokenSchema), asyncHandler(c.verify));
router.post('/resend-verification', ...signupMail, validate(emailSchema), asyncHandler(c.resendVerification));
router.post('/login', loginByAddress, loginByAccount, validate(loginSchema), asyncHandler(c.login));
router.post('/logout', asyncHandler(c.logout));
router.get('/me', asyncHandler(c.me));
router.post('/forgot-password', ...resetMail, validate(emailSchema), asyncHandler(c.forgotPassword));
router.post('/reset-password', validate(resetSchema), asyncHandler(c.resetPassword));

export default router;
