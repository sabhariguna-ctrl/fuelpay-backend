import { rateLimit } from 'express-rate-limit';
import { env } from '../config/env.js';
import { normalizeMobile } from '../utils/phone.js';

// SMS costs money and OTP spam annoys people. In sms mode one mobile number gets
// OTP_MAX_SENDS_PER_HOUR messages per hour. In demo mode there is no limit (so testing is easy).
// getMobile(req) says which number the OTP goes to. Put this after the request check (validate).
export const otpSendLimit = (getMobile) =>
  rateLimit({
    windowMs: 60 * 60 * 1000,
    limit: env.otpMode === 'sms' ? env.otpMaxSendsPerHour : 1_000_000,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    keyGenerator: (req) => `otp:${normalizeMobile(getMobile(req)) || 'unknown'}`,
    skip: (req) => !normalizeMobile(getMobile(req)), // a wrong number never reaches the SMS provider
    validate: { keyGeneratorIpFallback: false },
    message: { error: 'Too many OTP requests for this number. Please try again after some time' },
  });
