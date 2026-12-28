import { applyViewAs } from '../middleware/viewAs.js';
import { Router } from 'express';
import Loan from '../models/Loan.js';
import { authenticate } from '../middleware/auth.js';
import { loadLoan } from '../middleware/loanAccess.js';
import { httpError } from '../utils/httpError.js';
import { comfortLetter, lettersFor, sanctionLetter } from '../utils/letters.js';
import { loanFilterFor } from '../utils/visibility.js';

const router = Router();
router.use(authenticate, applyViewAs);

// GET /api/letters   (the Letters tab)
router.get('/', async (req, res) => {
  const filter = await loanFilterFor(req.user);
  if (!filter) return res.json({ letters: [] });

  const loans = await Loan.find({ ...filter, done: { $gte: 2 } })
    .sort('-updatedAt')
    .limit(50)
    .populate('dealer')
    .populate('lender');
  res.json({ letters: loans.flatMap(lettersFor) });
});

// GET /api/letters/EDFS-2026-1187/sanction   or   /comfort
router.get('/:loanNo/:type', loadLoan, (req, res) => {
  const { loan } = req;
  if (req.params.type === 'sanction') {
    if (loan.done < 2) throw httpError(409, 'The sanction letter is not issued yet');
    return res.json({ letter: sanctionLetter(loan) });
  }
  if (req.params.type === 'comfort') {
    if (loan.done < 3) throw httpError(409, 'The comfort letter is not issued yet');
    return res.json({ letter: comfortLetter(loan) });
  }
  throw httpError(404, 'Unknown letter type');
});

export default router;