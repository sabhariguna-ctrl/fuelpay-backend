import Lender from '../models/Lender.js';
import { OMCS } from '../config/constants.js';
import { httpError } from '../utils/httpError.js';

// Admin "View as": the dashboard sends  X-View-As: bank:B  or  X-View-As: omc:HPCL.
// The server then treats the admin as an officer of that bank / OMC for this request:
// the lists show exactly what that officer would see, and the officer actions (sanction, comfort letter,
// disburse ...) are allowed. Only a real admin can use it. Everyone else: the header is ignored.
//
// Used on the loan, letter and activity routes only. The /admin routes always run as the real admin.
export async function applyViewAs(req, res, next) {
  const header = String(req.headers['x-view-as'] || '').trim();
  if (!header || header === 'admin' || req.user.role !== 'admin') return next();

  const [kind, value] = header.split(':');
  const admin = req.user;
  const label = `${admin.name || 'Admin'} (admin as`;
  const base = { ...admin.toObject(), id: admin.id, actingAdmin: true, realRole: 'admin', dealer: undefined };

  if (kind === 'bank') {
    const lender = await Lender.findOne({ code: String(value || '') });
    if (!lender) throw httpError(400, 'Unknown bank for View as');
    req.user = { ...base, role: 'bank', lender: lender._id, omc: undefined, name: `${label} ${lender.name})` };
  } else if (kind === 'omc' && OMCS.includes(value)) {
    req.user = { ...base, role: 'omc', omc: value, lender: undefined, name: `${label} ${value})` };
  } else {
    throw httpError(400, 'Unknown View as target');
  }
  next();
}
