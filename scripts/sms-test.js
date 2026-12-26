// Sends ONE test OTP through the SMS provider set in .env. No database needed.
// Usage:  npm run sms:test -- 9876543210
import crypto from 'crypto';
import { env } from '../src/config/env.js';
import { sendOtpSms } from '../src/services/sms.service.js';
import { normalizeMobile } from '../src/utils/phone.js';

if (env.otpMode !== 'sms') {
  console.error('OTP_MODE is "demo". Set OTP_MODE=sms and the SMS_PROVIDER keys in .env first.');
  process.exit(1);
}

const mobile = normalizeMobile(process.argv[2]);
if (!mobile) {
  console.error('Give a valid 10 digit mobile number:  npm run sms:test -- 9876543210');
  process.exit(1);
}

const code = String(crypto.randomInt(1000, 10000));
console.log(`Provider: ${env.smsProvider}. Sending a test OTP to ******${mobile.slice(-4)} ...`);
try {
  await sendOtpSms(mobile, code);
  console.log(`Sent. Check the phone: the OTP in the message should be ${code}.`);
} catch (err) {
  console.error(`FAILED: ${err.message}`);
  console.error('The exact reason is in the line starting with [SMS] above.');
  process.exit(1);
}
