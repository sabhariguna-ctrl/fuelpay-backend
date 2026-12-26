import Loan from '../models/Loan.js';
import { httpError } from '../utils/httpError.js';

// Loads :loanNo and checks the user may see it. Puts it on req.loan.
// dealer = own loan, bank = loans of their lender, omc = dealers of their OMC, admin = all.
// A loan the user may not see looks like "not found", so loan numbers cannot be guessed.
export async function loadLoan(req, res, next) {
  const loan = await Loan.findOne({ loanNo: req.params.loanNo }).populate('dealer').populate('lender');
  if (!loan) throw httpError(404, 'Loan not found');

  const u = req.user;
  const allowed =
    u.role === 'admin' ||
    (u.role === 'dealer' && String(loan.dealer._id) === String(u.dealer)) ||
    (u.role === 'bank' && String(loan.lender._id) === String(u.lender)) ||
    (u.role === 'omc' && loan.dealer.omc === u.omc);
  if (!allowed) throw httpError(404, 'Loan not found');

  req.loan = loan;
  next();
}