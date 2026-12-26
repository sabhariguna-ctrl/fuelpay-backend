import crypto from 'crypto';
import Otp from '../models/Otp.js';
import { env } from '../config/env.js';
import { httpError } from '../utils/httpError.js';
import { verifyFirebasePhone } from './firebase.service.js';
import { sendOtpSms } from './sms.service.js';

const hash = (mobile, code) =>
  crypto.createHmac('sha256', env.jwtSecret).update(`${mobile}:${code}`).digest('hex');

const makeCode = () => (env.otpMode === 'demo' ? env.demoOtp : String(crypto.randomInt(1000, 10000)));

// demo: the OTP is only printed in the server log. sms: a real text message goes to the mobile.
async function deliver(mobile, code) {
  if (env.otpMode === 'demo') {
    console.log(`[OTP demo] ${mobile}: ${code}`);
    return;
  }
  await sendOtpSms(mobile, code);
}

export async function issueOtp(mobile, purpose) {
  // firebase: the app asks Firebase to send the SMS. The server sends nothing and stores nothing.
  if (env.otpMode === 'firebase') return { provider: 'firebase', phone: `+${env.smsCountryCode}${mobile}` };

  const existing = await Otp.findOne({ mobile, purpose });
  if (existing) {
    const wait = Math.ceil(env.otpResendSeconds - (Date.now() - existing.sentAt.getTime()) / 1000);
    if (wait > 0) throw httpError(429, `Please wait ${wait} seconds before asking for another OTP`);
  }

  const code = makeCode();
  await Otp.findOneAndUpdate(
    { mobile, purpose },
    {
      codeHash: hash(mobile, code),
      attempts: 0,
      sentAt: new Date(),
      expiresAt: new Date(Date.now() + env.otpTtlMinutes * 60 * 1000),
    },
    { upsert: true }
  );

  try {
    await deliver(mobile, code);
  } catch (err) {
    // The SMS did not go. Remove the OTP so the user can ask again straight away.
    await Otp.deleteOne({ mobile, purpose });
    throw err;
  }
  return env.otpMode === 'demo' ? { provider: 'demo', demoOtp: code } : { provider: 'sms' };
}

// The proof that the person owns the mobile number.
// demo / sms: { otp } is compared with the OTP the server sent. firebase: { idToken } is checked with Google.
export async function verifyOtpProof(mobile, purpose, { otp, idToken } = {}) {
  if (env.otpMode === 'firebase') {
    if (!idToken) throw httpError(400, 'Enter the OTP sent to your mobile');
    return verifyFirebasePhone(idToken, mobile);
  }
  if (!otp) throw httpError(400, 'Enter the 4-digit OTP');
  return checkOtp(mobile, purpose, otp);
}

export async function checkOtp(mobile, purpose, code) {
  const rec = await Otp.findOne({ mobile, purpose });
  if (!rec || rec.expiresAt < new Date()) throw httpError(400, 'OTP expired. Ask for a new one');
  if (rec.attempts >= env.otpMaxAttempts) throw httpError(429, 'Too many wrong attempts. Ask for a new OTP');

  const ok = crypto.timingSafeEqual(Buffer.from(hash(mobile, code)), Buffer.from(rec.codeHash));
  if (!ok) {
    rec.attempts += 1;
    await rec.save();
    throw httpError(400, 'Wrong OTP');
  }
  await rec.deleteOne(); // an OTP works only once
}
