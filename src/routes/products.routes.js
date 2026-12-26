import { Router } from 'express';
import LoanProduct from '../models/LoanProduct.js';

const router = Router();

// GET /api/products?category=outlet
router.get('/', async (req, res) => {
  const filter = { active: true };
  if (req.query.category) filter.category = req.query.category;
  const products = await LoanProduct.find(filter).sort('order');
  res.json({ products });
});

// GET /api/products/truck
router.get('/:slug', async (req, res) => {
  const product = await LoanProduct.findOne({ slug: req.params.slug, active: true });
  if (!product) return res.status(404).json({ error: 'Loan product not found' });
  res.json({ product });
});

export default router;