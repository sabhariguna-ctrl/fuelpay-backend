import { Router } from 'express';
import { z } from 'zod';
import Dealer from '../models/Dealer.js';
import Lender from '../models/Lender.js';
import User from '../models/User.js';
import { env } from '../config/env.js';
import { resolvePermissions } from '../config/permissions.js';
import { authenticate } from '../middleware/auth.js';
import { otpSendLimit } from '../middleware/otpLimit.js';
import { validate } from '../middleware/validate.js';
import { issueOtp, verifyOtpProof } from '../services/otp.service.js';
import { checkPassword } from '../utils/password.js';
import { httpError } from '../utils/httpError.js';
import { maskMobile, normalizeMobile } from '../utils/phone.js';
import { signToken } from '../utils/token.js';

const router = Router();

const requestSchema = z.object({
  mobile: z.string().min(1, 'Enter your mobile number'),
  sapCode: z.string().trim().optional(),
  purpose: z.enum(['login', 'register']).default('login'),
});
// demo / sms mode sends the 4-digit `otp`. firebase mode sends the Firebase `idToken` instead.
const verifySchema = requestSchema.extend({
  otp: z.string().regex(/^\d{4}$/, 'Enter the 4-digit OTP').optional(),
  idToken: z.string().min(20).max(4096).optional(),
});

async function publicUser(user) {
  await user.populate([{ path: 'dealer' }, { path: 'lender' }]);
  return {
    id: user.id,
    role: user.role,
    name: user.name,
    title: user.title,
    mobile: user.mobile,
    email: user.email,
    omc: user.omc,
    permissions: resolvePermissions(user),
    registered: !!user.dealer, // false = new dealer who has not finished registration
    dealer: user.dealer
      ? {
          id: user.dealer.id,
          sapCode: user.dealer.sapCode,
          firm: user.dealer.firm,
          omc: user.dealer.omc,
          status: user.dealer.status,
          supply: user.dealer.supply,
        }
      : null,
    lender: user.lender ? { id: user.lender.code, name: user.lender.name } : null,
  };
}

// Dealers log in with SAP code + mobile. Bank, OMC and admin staff log in with mobile only.
async function findLoginUser(mobile, sapCode) {
  if (sapCode) {
    const dealer = await Dealer.findOne({ sapCode, mobile });
    const user = dealer && (await User.findOne({ dealer: dealer._id }));
    if (!user) throw httpError(404, 'Dealer code and mobile number do not match');
    return user;
  }
  const user = await User.findOne({ mobile, role: { $in: ['bank', 'omc', 'admin'] } });
  if (!user) throw httpError(404, 'No account found for this mobile number');
  return user;
}

// A mobile that already has an account cannot register again
async function checkCanRegister(mobile) {
  const existing = await User.findOne({ mobile });
  if (existing && (existing.dealer || existing.role !== 'dealer')) {
    throw httpError(409, 'This mobile number is already registered. Please log in');
  }
  return existing; // null, or a dealer who verified the mobile but did not finish registering
}

function mobileOrThrow(raw) {
  const mobile = normalizeMobile(raw);
  if (!mobile) throw httpError(400, 'Enter a valid 10-digit mobile number');
  return mobile;
}

// POST /api/auth/request-otp   { mobile, sapCode?, purpose: 'login' | 'register' }
router.post('/request-otp', validate(requestSchema), otpSendLimit((req) => req.body.mobile), async (req, res) => {
  const { sapCode, purpose } = req.body;
  const mobile = mobileOrThrow(req.body.mobile);

  if (purpose === 'login') await findLoginUser(mobile, sapCode);
  else await checkCanRegister(mobile);

  const extra = await issueOtp(mobile, purpose);
  res.json({ ok: true, message: 'OTP sent', mobileMasked: maskMobile(mobile), ...extra });
});

// POST /api/auth/verify-otp    { mobile, otp, sapCode?, purpose }
router.post('/verify-otp', validate(verifySchema), async (req, res) => {
  const { sapCode, purpose, otp, idToken } = req.body;
  const mobile = mobileOrThrow(req.body.mobile);

  let user = purpose === 'login' ? await findLoginUser(mobile, sapCode) : await checkCanRegister(mobile);
  await verifyOtpProof(mobile, purpose, { otp, idToken });

  if (!user) user = await User.create({ mobile, role: 'dealer' });
  user.lastLoginAt = new Date();
  await user.save();

  res.json({ token: signToken(user), user: await publicUser(user) });
});

// POST /api/auth/demo-login    { role: 'bank' | 'omc' | 'admin', lenderId?, omc? }   (only when ALLOW_DEMO_LOGIN=true)
// lenderId / omc pick the officer of that lender / OMC, so the officer can see the dealer's loan.
router.post('/demo-login', async (req, res) => {
  if (!env.allowDemoLogin) throw httpError(404, 'Not available');

  const { role, lenderId, omc } = req.body || {};
  if (!['bank', 'omc', 'admin'].includes(role)) throw httpError(400, 'role must be bank, omc or admin');

  const filter = { role, active: true };
  if (role === 'bank' && lenderId) {
    const lender = await Lender.findOne({ code: String(lenderId) });
    if (!lender) throw httpError(404, 'Lender not found');
    filter.lender = lender._id;
  }
  if (role === 'omc' && omc) filter.omc = String(omc);

  const user = await User.findOne(filter).sort('createdAt');
  if (!user) throw httpError(404, 'Demo user not found. Run: npm run seed');

  user.lastLoginAt = new Date();
  await user.save();
  res.json({ token: signToken(user), user: await publicUser(user) });
});

// POST /api/auth/staff-login   { email, password }   (web dashboard: bank, OMC and admin staff)
router.post('/staff-login', validate(z.object({ email: z.string().trim().toLowerCase().email('Enter a valid email'), password: z.string().min(1, 'Enter your password') })), async (req, res) => {
  const { email, password } = req.body;
  const user = await User.findOne({ email, role: { $in: ['bank', 'omc', 'admin'] } }).select('+passwordHash');
  // same message for "no such user" and "wrong password"
  if (!user || !user.active || !checkPassword(password, user.passwordHash)) {
    throw httpError(401, 'Wrong email or password');
  }
  user.lastLoginAt = new Date();
  await user.save();
  res.json({ token: signToken(user), user: await publicUser(user) });
});

// GET /api/auth/me
router.get('/me', authenticate, async (req, res) => {
  res.json({ user: await publicUser(req.user) });
});

export default router;