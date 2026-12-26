import Dealer from '../models/Dealer.js';

// The MongoDB filter that says which loans a user may see (null = none).
// dealer = own loans, bank = loans of their lender, omc = dealers of their OMC, admin = all.
export async function loanFilterFor(user) {
  if (user.role === 'admin') return {};
  if (user.role === 'dealer') return user.dealer ? { dealer: user.dealer } : null;
  if (user.role === 'bank') return user.lender ? { lender: user.lender } : null;
  if (user.role === 'omc') {
    return user.omc ? { dealer: { $in: await Dealer.find({ omc: user.omc }).distinct('_id') } } : null;
  }
  return null;
}