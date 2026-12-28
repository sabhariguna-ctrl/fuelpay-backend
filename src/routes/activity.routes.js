import { applyViewAs } from '../middleware/viewAs.js';
import { Router } from 'express';
import { z } from 'zod';
import { authenticate } from '../middleware/auth.js';
import { validateQuery } from '../middleware/validate.js';
import { listActivity } from '../services/activity.service.js';

const router = Router();

const query = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(30),
  before: z.coerce.date().optional(), // for the next page: pass the `at` of the last item
});

// GET /api/activity?limit=30
router.get('/', authenticate, applyViewAs, validateQuery(query), async (req, res) => {
  res.json({ activity: await listActivity(req.user, req.validQuery) });
});

export default router;