import dotenv from 'dotenv';

dotenv.config();

const fatal = (msg) => {
  console.error(msg);
  process.exit(1);
};

// The server will not start if a required value is missing
for (const key of ['MONGODB_URI', 'JWT_SECRET']) {
  if (!process.env[key]) fatal(`Missing ${key} in .env`);
}
if (process.env.JWT_SECRET.length < 32) fatal('JWT_SECRET must be at least 32 characters');

const otpMode = (process.env.OTP_MODE || 'demo').toLowerCase();
if (!['demo', 'sms', 'firebase'].includes(otpMode)) fatal('OTP_MODE must be "demo", "sms" or "firebase"');

export const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: Number(process.env.PORT) || 5000,
  mongoUri: process.env.MONGODB_URI,

  jwtSecret: process.env.JWT_SECRET,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',

  // demo     = the OTP is always DEMO_OTP and is returned in the API response (no SMS is sent).
  // sms      = a random OTP is sent to the mobile through the SMS provider set below.
  // firebase = Firebase Phone Auth sends the SMS from the phone (the app). The server only checks the result.
  otpMode,
  demoOtp: process.env.DEMO_OTP || '4826',
  otpTtlMinutes: Number(process.env.OTP_TTL_MINUTES) || 5,
  otpResendSeconds: Number(process.env.OTP_RESEND_SECONDS) || 10,
  otpMaxAttempts: Number(process.env.OTP_MAX_ATTEMPTS) || 5,
  // SMS costs money: one mobile number can ask for this many OTPs per hour (only in sms mode)
  otpMaxSendsPerHour: Number(process.env.OTP_MAX_SENDS_PER_HOUR) || 5,

  // ---- SMS provider (only used when OTP_MODE=sms) ----
  smsProvider: (process.env.SMS_PROVIDER || '').toLowerCase(), // msg91 | twilio
  smsCountryCode: process.env.SMS_COUNTRY_CODE || '91',
  msg91: {
    authKey: process.env.MSG91_AUTH_KEY || '',
    templateId: process.env.MSG91_TEMPLATE_ID || '',
    baseUrl: process.env.MSG91_BASE_URL || 'https://control.msg91.com',
  },
  twilio: {
    accountSid: process.env.TWILIO_ACCOUNT_SID || '',
    authToken: process.env.TWILIO_AUTH_TOKEN || '',
    from: process.env.TWILIO_FROM || '',
    messagingServiceSid: process.env.TWILIO_MESSAGING_SERVICE_SID || '',
    baseUrl: process.env.TWILIO_BASE_URL || 'https://api.twilio.com',
  },

  // ---- Firebase Phone Auth (only used when OTP_MODE=firebase) ----
  // Only the project id is needed. The server checks the Firebase login token with Google's public keys.
  firebase: {
    projectId: (process.env.FIREBASE_PROJECT_ID || '').trim(),
    certsUrl:
      process.env.FIREBASE_CERTS_URL ||
      'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com',
  },

  allowDemoLogin: process.env.ALLOW_DEMO_LOGIN === 'true',
  corsOrigins: (process.env.CORS_ORIGINS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
  trustProxy: Number(process.env.TRUST_PROXY ?? (process.env.RENDER ? 1 : 0)) || 0,
};

if (env.otpMode === 'firebase' && !env.firebase.projectId) {
  fatal('OTP_MODE=firebase needs FIREBASE_PROJECT_ID in .env (Firebase console -> Project settings -> Project ID)');
}

// sms mode needs a provider with all its keys. Better to stop now than to fail when a user asks for an OTP.
if (env.otpMode === 'sms') {
  if (!['msg91', 'twilio'].includes(env.smsProvider)) fatal('OTP_MODE=sms needs SMS_PROVIDER=msg91 or SMS_PROVIDER=twilio');
  if (env.smsProvider === 'msg91' && !(env.msg91.authKey && env.msg91.templateId)) {
    fatal('SMS_PROVIDER=msg91 needs MSG91_AUTH_KEY and MSG91_TEMPLATE_ID in .env');
  }
  if (env.smsProvider === 'twilio') {
    const t = env.twilio;
    if (!(t.accountSid && t.authToken && (t.from || t.messagingServiceSid))) {
      fatal('SMS_PROVIDER=twilio needs TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN and TWILIO_FROM (or TWILIO_MESSAGING_SERVICE_SID)');
    }
  }
}

// Safety: the demo shortcuts must never run in production
if (env.nodeEnv === 'production' && (env.otpMode === 'demo' || env.allowDemoLogin)) {
  fatal('OTP_MODE=demo and ALLOW_DEMO_LOGIN must be off in production');
}
