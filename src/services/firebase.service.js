import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { httpError } from '../utils/httpError.js';

// Firebase Phone Auth: the app asks Firebase to send the SMS and checks the code with Firebase.
// Firebase then gives the app a signed login token (ID token). The app sends that token here.
// This file checks the token is real (signed by Google for OUR project), is for this mobile number,
// and was created a moment ago. No service-account key is needed, only FIREBASE_PROJECT_ID.

const FRESH_SECONDS = 5 * 60; // the OTP must have been entered in the last 5 minutes
const USED_TTL_MS = 60 * 60 * 1000; // a Firebase token lives 1 hour

let certCache = { certs: null, expiresAt: 0 };
const used = new Map(); // sha256(token) -> time it can be forgotten

async function loadCerts(force = false) {
  if (!force && certCache.certs && Date.now() < certCache.expiresAt) return certCache.certs;
  const res = await fetch(env.firebase.certsUrl, { signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const certs = await res.json();
  const maxAge = Number(/max-age=(\d+)/.exec(res.headers.get('cache-control') || '')?.[1]) || 3600;
  certCache = { certs, expiresAt: Date.now() + maxAge * 1000 };
  return certs;
}

const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');
const bad = (msg = 'OTP could not be verified. Ask for a new OTP') => httpError(400, msg);

// idToken = the Firebase login token from the app, mobile = 10 digit number the OTP was asked for
export async function verifyFirebasePhone(idToken, mobile) {
  const decoded = jwt.decode(idToken, { complete: true });
  const kid = decoded?.header?.kid;
  if (!kid || decoded.header.alg !== 'RS256') throw bad();

  let certs;
  try {
    certs = await loadCerts();
    if (!certs[kid]) certs = await loadCerts(true); // Google rotated its keys
  } catch (err) {
    console.error(`[Firebase] could not load Google public keys: ${err.message}`);
    throw httpError(502, 'We could not verify the OTP right now. Please try again in a minute');
  }
  if (!certs[kid]) throw bad();

  const projectId = env.firebase.projectId;
  let claims;
  try {
    claims = jwt.verify(idToken, certs[kid], {
      algorithms: ['RS256'],
      audience: projectId,
      issuer: `https://securetoken.google.com/${projectId}`,
      clockTolerance: 30,
    });
  } catch (err) {
    throw bad(err.name === 'TokenExpiredError' ? 'OTP expired. Ask for a new one' : undefined);
  }

  if (!claims.sub || claims.firebase?.sign_in_provider !== 'phone') throw bad();
  if (claims.phone_number !== `+${env.smsCountryCode}${mobile}`) {
    throw bad('This OTP was verified for a different mobile number');
  }

  const age = Math.floor(Date.now() / 1000) - Number(claims.auth_time || 0);
  if (!(age >= -60 && age <= FRESH_SECONDS)) throw bad('OTP expired. Ask for a new one');

  // One OTP check can be used only once (an old token cannot be replayed)
  const key = sha(idToken);
  const now = Date.now();
  for (const [k, until] of used) if (until < now) used.delete(k);
  if (used.has(key)) throw bad('This OTP was already used. Ask for a new one');
  used.set(key, now + USED_TTL_MS);
}
