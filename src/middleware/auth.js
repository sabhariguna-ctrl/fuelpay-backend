import User from '../models/User.js';
import { resolvePermissions } from '../config/permissions.js';
import { httpError } from '../utils/httpError.js';
import { verifyToken } from '../utils/token.js';

// Use on any route that needs a logged-in user. Puts the user on req.user.
export async function authenticate(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) throw httpError(401, 'Login required');

  let payload;
  try {
    payload = verifyToken(token);
  } catch {
    throw httpError(401, 'Session expired, please log in again');
  }

  const user = await User.findById(payload.sub);
  if (!user || !user.active) throw httpError(401, 'Account not found');
  req.user = user;
  req.permissions = resolvePermissions(user);
  next();
}

// requireRole('bank', 'admin') -> only those roles get in
export const requireRole =
  (...roles) =>
  (req, res, next) => {
    if (!roles.includes(req.user.role)) throw httpError(403, 'Not allowed for your role');
    next();
  };

// requirePermission('actionSanction') -> checks Admin-managed dynamic permission
export const requirePermission = (key) => (req, res, next) => {
  if (req.user.role === 'admin') return next();
  const perms = req.permissions || resolvePermissions(req.user);
  if (!perms[key]) throw httpError(403, 'This action is restricted by your FuelPay Admin');
  next();
};