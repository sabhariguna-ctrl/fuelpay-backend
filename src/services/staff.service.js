import Lender from '../models/Lender.js';
import User from '../models/User.js';
import { resolvePermissions, sanitizePermissionsInput } from '../config/permissions.js';
import { httpError } from '../utils/httpError.js';
import { hashPassword } from '../utils/password.js';
import { normalizeMobile } from '../utils/phone.js';

const staffJson = (u) => ({
  id: u.id,
  name: u.name,
  title: u.title,
  email: u.email,
  mobile: u.mobile,
  role: u.role,
  omc: u.omc,
  lender: u.lender?.code ? { id: u.lender.code, name: u.lender.name } : null,
  permissions: resolvePermissions(u),
  active: u.active,
  lastLoginAt: u.lastLoginAt,
});

export async function listStaff() {
  const users = await User.find({ role: { $in: ['bank', 'omc', 'admin'] } })
    .sort('role name')
    .populate('lender', 'code name');
  return users.map(staffJson);
}

export async function createStaff({ name, title, email, mobile, password, role, lenderId, omc, permissions }) {
  const m = normalizeMobile(mobile);
  if (!m) throw httpError(400, 'Enter a valid 10-digit mobile number');
  const doc = {
    name,
    title,
    email,
    mobile: m,
    role,
    passwordHash: hashPassword(password),
    permissions: sanitizePermissionsInput(role, permissions),
  };

  if (role === 'bank') {
    const lender = await Lender.findOne({ code: String(lenderId || '') });
    if (!lender) throw httpError(400, 'Select the bank / lender for this user');
    doc.lender = lender._id;
  }
  if (role === 'omc') {
    if (!omc) throw httpError(400, 'Select the OMC for this user');
    doc.omc = omc;
  }

  if (await User.findOne({ email })) throw httpError(409, 'A user with this email already exists');
  if (await User.findOne({ mobile: m })) throw httpError(409, 'A user with this mobile number already exists');

  const user = await User.create(doc);
  await user.populate('lender', 'code name');
  return staffJson(user);
}

// active on/off, role/lender/OMC reassignment, dynamic permissions, profile update and password reset.
export async function updateStaff(id, actor, { active, password, name, title, role, lenderId, omc, permissions }) {
  const user = await User.findOne({ _id: id, role: { $in: ['bank', 'omc', 'admin'] } });
  if (!user) throw httpError(404, 'User not found');
  const isSelf = String(user._id) === String(actor._id);
  if (active === false && isSelf) throw httpError(400, 'You cannot switch off your own account');
  if (role && role !== 'admin' && isSelf) throw httpError(400, 'You cannot change your own admin role');

  const nextRole = role || user.role;
  const roleChanged = !!role && role !== user.role;
  if (role) user.role = role;

  if (nextRole === 'bank') {
    if (lenderId !== undefined || role === 'bank') {
      const code = lenderId ?? (user.lender ? null : undefined);
      if (code !== null) {
        const lender = await Lender.findOne({ code: String(code || '') });
        if (!lender) throw httpError(400, 'Select the bank / lender for this user');
        user.lender = lender._id;
      }
    }
    user.omc = undefined;
  } else if (nextRole === 'omc') {
    const nextOmc = omc || user.omc;
    if (!nextOmc) throw httpError(400, 'Select the OMC for this user');
    user.omc = nextOmc;
    user.lender = undefined;
  } else if (nextRole === 'admin') {
    user.lender = undefined;
    user.omc = undefined;
  }

  if (permissions !== undefined) {
    user.permissions = sanitizePermissionsInput(nextRole, permissions);
    user.markModified('permissions');
  } else if (roleChanged) {
    // Reset custom overrides to the clean defaults of the new role
    user.permissions = resolvePermissions({ role: nextRole });
    user.markModified('permissions');
  }

  if (active !== undefined) user.active = active;
  if (password) user.passwordHash = hashPassword(password);
  if (name) user.name = name;
  if (title !== undefined) user.title = title;
  await user.save();
  await user.populate('lender', 'code name');
  return staffJson(user);
}

export async function updateStaffPermissions(id, permissions) {
  const user = await User.findOne({ _id: id, role: { $in: ['bank', 'omc', 'admin'] } });
  if (!user) throw httpError(404, 'User not found');
  if (user.role === 'admin') throw httpError(400, 'Admin accounts always keep full platform access');
  user.permissions = sanitizePermissionsInput(user.role, { ...resolvePermissions(user), ...permissions });
  user.markModified('permissions');
  await user.save();
  await user.populate('lender', 'code name');
  return staffJson(user);
}
