import { Router } from 'express';
import mongoose from 'mongoose';
import { rateLimit } from 'express-rate-limit';
import activityRoutes from './activity.routes.js';
import adminRoutes from './admin.routes.js';
import authRoutes from './auth.routes.js';
import dealersRoutes from './dealers.routes.js';
import lendersRoutes from './lenders.routes.js';
import lettersRoutes from './letters.routes.js';
import loansRoutes from './loans.routes.js';
import productsRoutes from './products.routes.js';

const router = Router();

// Slows down OTP guessing: 100 auth requests per 15 minutes per device
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 100,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Too many requests, please try again later' },
});

router.get('/health', (req, res) => {
  res.json({
    ok: true,
    service: 'fuelpay-backend',
    db: mongoose.connection.readyState === 1 ? 'connected' : 'not connected',
    time: new Date().toISOString(),
  });
});

router.use('/auth', authLimiter, authRoutes);
router.use('/dealers', dealersRoutes);
router.use('/loans', loansRoutes);
router.use('/letters', lettersRoutes);
router.use('/activity', activityRoutes);
router.use('/admin', adminRoutes);
router.use('/products', productsRoutes);
router.use('/lenders', lendersRoutes);

export default router;