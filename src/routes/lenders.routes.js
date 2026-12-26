import { Router } from 'express';
import Lender from '../models/Lender.js';

const router = Router();

// GET /api/lenders?omc=HPCL  (only lenders tied up with that OMC)
router.get('/', async (req, res) => {
  const filter = { active: true };
  if (req.query.omc) filter.omcs = req.query.omc;
  const lenders = await Lender.find(filter).sort('rate');
  res.json({ lenders });
});

export default router;