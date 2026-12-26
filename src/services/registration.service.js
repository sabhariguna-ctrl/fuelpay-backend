import { DOC_KEYS } from '../config/constants.js';
import { approvedDefaults, autoApprove } from '../config/dealerDefaults.js';
import { logActivity } from '../utils/activity.js';
import { httpError } from '../utils/httpError.js';

// What is still missing before the registration can be submitted
export function missingItems(d) {
  const missing = [];
  if (!d.omc || !d.sapCode || !d.firm) missing.push('Business details');
  if (!d.kyc?.aadhaarLast4 || !d.kyc?.pan || !d.kyc?.gstin) missing.push('KYC numbers');
  for (const doc of DOC_KEYS) {
    if (!d.documents.some((x) => x.key === doc.key)) missing.push(doc.title);
  }
  return missing;
}

// The 6 checks on the Verification screen.
// mode: 'demo' = simulated. Real Aadhaar / PAN / GST / OMC / bureau checks need live provider APIs.
export function buildVerification(d) {
  return {
    mode: 'demo',
    checks: [
      { title: 'Aadhaar eKYC', sub: `OTP verified · XXXX XXXX ${d.kyc?.aadhaarLast4 || ''}`, ok: true },
      { title: 'PAN', sub: `Verified with NSDL · ${d.kyc?.pan || ''}`, ok: true },
      { title: 'GSTIN', sub: `Active on GST portal · ${d.kyc?.gstin || ''}`, ok: true },
      { title: `${d.omc} dealer code`, sub: `${d.sapCode} confirmed by ${d.omc}, ${d.region || ''}`, ok: true },
      { title: 'Bank statement', sub: '12 months analysed', ok: true },
      { title: 'Credit bureau', sub: 'Score checked', ok: true },
    ],
  };
}

export async function submitRegistration(d) {
  if (!['draft', 'rejected'].includes(d.status)) throw httpError(409, 'Registration is already submitted');

  const missing = missingItems(d);
  if (missing.length) throw httpError(400, `Missing: ${missing.join(', ')}`);

  d.status = 'submitted';
  d.submittedAt = new Date();
  await logActivity({ dealer: d._id, role: 'dealer', actor: 'Dealer', text: 'Registration submitted' });

  if (autoApprove) {
    const def = structuredClone(approvedDefaults);
    d.credit = def.credit;
    d.limit = def.limit;
    d.behaviour = def.behaviour;
    d.omcRecords = def.omcRecords;
    d.monthlySales = def.monthlySales;
    d.status = 'approved';
    d.approvedAt = new Date();
    await logActivity({ dealer: d._id, role: 'admin', actor: 'FuelPay', text: 'Registration approved' });
  }

  await d.save();
  return d;
}