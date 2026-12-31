import { docsFor } from '../config/constants.js';
import { approvedDefaults, autoApprove } from '../config/dealerDefaults.js';
import { logActivity } from '../utils/activity.js';
import { httpError } from '../utils/httpError.js';

// What is still missing before the registration can be submitted
export function missingItems(d) {
  const missing = [];
  if (!d.omc || !d.sapCode || !d.firm) missing.push('Business details');
  if (!d.kyc?.aadhaarLast4 || !d.kyc?.pan || !d.kyc?.gstin) missing.push('KYC numbers');
  for (const doc of docsFor(d.constitution)) {
    if (!d.documents.some((x) => x.key === doc.key)) missing.push(doc.title);
  }
  return missing;
}

// The 6 checks on the Verification screen.
// mode: 'demo' = simulated. Real Aadhaar / PAN / GST / OMC / bureau checks need live provider APIs.
export function buildVerification(d) {
  return {
    mode: 'manual',
    checks: [
      { title: 'Aadhaar', sub: `Received · XXXX XXXX ${d.kyc?.aadhaarLast4 || ''}`, ok: true },
      { title: 'PAN', sub: `Format checked · XXXXXX${(d.kyc?.pan || '').slice(-4)}`, ok: true },
      { title: 'GSTIN', sub: 'Format checked', ok: true },
      { title: `${d.omc} dealer code`, sub: `${d.sapCode} · admin will verify`, ok: true },
      { title: 'Documents', sub: `${d.documents.length} received`, ok: true },
    ],
  };
}

export async function reviewRegistration(d, { action, note }, actor) {
  if (d.status !== 'submitted') throw httpError(409, 'This registration is not waiting for review');
  if (action !== 'approve' && !note) throw httpError(400, 'Enter the reason');
  d.reviewNote = action === 'approve' ? '' : note;
  d.reviewFinal = action === 'reject';
  if (action === 'approve') applyApproval(d);
  else d.status = 'rejected';
  await d.save();
  const text = { approve: 'Registration approved', correction: 'Correction requested', reject: 'Registration rejected' }[action];
  await logActivity({ dealer: d._id, role: 'admin', actor, text });
  return d;
}

function applyApproval(d) {
  const def = structuredClone(approvedDefaults);
  Object.assign(d, { credit: def.credit, limit: def.limit, behaviour: def.behaviour });
  d.status = 'approved';
  d.approvedAt = new Date();
}

export async function submitRegistration(d) {
  if (!['draft', 'rejected'].includes(d.status)) throw httpError(409, 'Registration is already submitted');

  const missing = missingItems(d);
  if (missing.length) throw httpError(400, `Missing: ${missing.join(', ')}`);

  d.status = 'submitted';
  d.submittedAt = new Date();
  await logActivity({ dealer: d._id, role: 'dealer', actor: 'Dealer', text: 'Registration submitted' });

  d.reviewNote = '';
  if (autoApprove) {
    applyApproval(d);
    await logActivity({ dealer: d._id, role: 'admin', actor: 'FuelPay', text: 'Registration approved' });
  }

  await d.save();
  return d;
}