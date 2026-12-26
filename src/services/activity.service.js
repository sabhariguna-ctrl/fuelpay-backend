import ActivityLog from '../models/ActivityLog.js';
import Dealer from '../models/Dealer.js';
import Loan from '../models/Loan.js';

// Activity feed, newest first. Each role sees only what concerns them.
export async function listActivity(user, { limit, before }) {
  const filter = {};
  if (before) filter.at = { $lt: before };

  if (user.role === 'dealer') {
    if (!user.dealer) return [];
    filter.dealer = user.dealer;
  } else if (user.role === 'bank') {
    if (!user.lender) return [];
    filter.loan = { $in: await Loan.find({ lender: user.lender }).distinct('_id') };
  } else if (user.role === 'omc') {
    if (!user.omc) return [];
    filter.dealer = { $in: await Dealer.find({ omc: user.omc }).distinct('_id') };
  }

  const rows = await ActivityLog.find(filter)
    .sort('-at')
    .limit(limit)
    .populate('dealer', 'firm')
    .populate('loan', 'loanNo')
    .lean();

  return rows.map((r) => ({
    id: String(r._id),
    actor: r.actor,
    role: r.role,
    text: r.text,
    at: new Date(r.at).getTime(),
    firm: r.dealer?.firm,
    loanNo: r.loan?.loanNo,
  }));
}