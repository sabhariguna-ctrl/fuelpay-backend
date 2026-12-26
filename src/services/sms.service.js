import { env } from '../config/env.js';
import { httpError } from '../utils/httpError.js';

// Sends the OTP text message through the provider chosen in .env (SMS_PROVIDER).
// The OTP code and the full mobile number are never written to the logs.

const TIMEOUT_MS = 10000;
const last4 = (m) => `******${String(m).slice(-4)}`;

async function post(url, options) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(url, { method: 'POST', ...options, signal: controller.signal });
    const text = await res.text();
    let json = null;
    try {
      json = JSON.parse(text);
    } catch {
      // not JSON
    }
    return { ok: res.ok, status: res.status, json, text };
  } finally {
    clearTimeout(timer);
  }
}

// MSG91 OTP API. The template in the MSG91 dashboard must contain ##OTP## and be linked to your DLT template.
async function sendMsg91(mobile, code) {
  const { authKey, templateId, baseUrl } = env.msg91;
  const url = new URL('/api/v5/otp', baseUrl);
  url.searchParams.set('template_id', templateId);
  url.searchParams.set('mobile', `${env.smsCountryCode}${mobile}`);
  url.searchParams.set('authkey', authKey);
  url.searchParams.set('otp', code);

  const r = await post(url, {
    headers: { 'Content-Type': 'application/json', Accept: 'application/json', authkey: authKey },
    body: JSON.stringify({}),
  });
  // MSG91 answers {"type":"success", ...} or {"type":"error","message":"..."} (sometimes with HTTP 200)
  if (!r.ok || r.json?.type !== 'success') {
    throw new Error(`msg91 ${r.status}: ${r.json?.message || r.text.slice(0, 200)}`);
  }
}

// Twilio Messages API (plain text message).
async function sendTwilio(mobile, code) {
  const t = env.twilio;
  const form = new URLSearchParams({
    To: `+${env.smsCountryCode}${mobile}`,
    Body: `Your FuelPay OTP is ${code}. It is valid for ${env.otpTtlMinutes} minutes. Do not share it with anyone.`,
  });
  if (t.messagingServiceSid) form.set('MessagingServiceSid', t.messagingServiceSid);
  else form.set('From', t.from);

  const auth = Buffer.from(`${t.accountSid}:${t.authToken}`).toString('base64');
  const r = await post(`${t.baseUrl}/2010-04-01/Accounts/${t.accountSid}/Messages.json`, {
    headers: { Authorization: `Basic ${auth}`, 'Content-Type': 'application/x-www-form-urlencoded' },
    body: form.toString(),
  });
  if (!r.ok || !r.json?.sid) {
    throw new Error(`twilio ${r.status}: ${r.json?.message || r.text.slice(0, 200)}`);
  }
}

const PROVIDERS = { msg91: sendMsg91, twilio: sendTwilio };

export async function sendOtpSms(mobile, code) {
  try {
    await PROVIDERS[env.smsProvider](mobile, code);
  } catch (err) {
    // The real reason goes to the server log. The user only sees a safe message.
    const reason = err.name === 'AbortError' ? 'timeout' : err.message;
    console.error(`[SMS] ${env.smsProvider} failed for ${last4(mobile)}: ${reason}`);
    throw httpError(502, 'We could not send the OTP right now. Please try again in a minute');
  }
}
