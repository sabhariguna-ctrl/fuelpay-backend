import Dealer from '../models/Dealer.js';
import { httpError } from '../utils/httpError.js';

// For routes that need the dealer's own profile. Puts it on req.dealer.
export async function loadDealer(req, res, next) {
  const dealer = req.user.dealer ? await Dealer.findById(req.user.dealer) : null;
  if (!dealer) throw httpError(409, 'Complete the business details first');
  req.dealer = dealer;
  next();
}