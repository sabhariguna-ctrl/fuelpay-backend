import { applyViewAs } from '../middleware/viewAs.js';
import { Router } from 'express';
import { z } from 'zod';
import Dealer from '../models/Dealer.js';
import Loan from '../models/Loan.js';
import { CREDIT_DAYS, MIN_LOAN } from '../config/constants.js';
import { authenticate, requirePermission, requireRole } from '../middleware/auth.js';
import { loadDealer } from '../middleware/dealer.js';
import { loadLoan } from '../middleware/loanAccess.js';
import { otpSendLimit } from '../middleware/otpLimit.js';
import { validate, validateQuery } from '../middleware/validate.js';
import * as svc from '../services/loan.service.js';
import { loanJson } from '../utils/serializers.js';

const router = Router();
router.use(authenticate, applyViewAs);

const days = z.coerce.number().refine((d) => CREDIT_DAYS.includes(d), `Credit period must be ${CREDIT_DAYS.join(', ')} days`);
const amount = z.coerce.number().int('Enter a whole rupee amount').min(MIN_LOAN, `Minimum amount is ₹${MIN_LOAN}`).max(1_000_000_000);

const offersQuery = z.object({ amount, days });
const createSchema = z.object({ amount, days, lenderId: z.string().min(1, 'Select a lender') });
const sanctionSchema = z.object({
  amount: z.coerce.number().int().positive('Enter the sanction amount'),
  rate: z.coerce.number().min(0.1, 'Enter a valid rate').max(36, 'Rate is too high'),
  days,
});
const letterSchema = z.object({
  checks: z
    .array(z.boolean())
    .length(6, 'Verify all 6 items')
    .refine((a) => a.every(Boolean), 'Verify all 6 items'),
  undertaking: z.boolean().refine((v) => v === true, 'Accept the undertakings'),
});
const acceptSchema = z.object({
  otp: z.string().regex(/^\d{4}$/, 'Enter the 4-digit OTP').optional(), // demo / sms mode
  idToken: z.string().min(20).max(4096).optional(), // firebase mode
});
const repaySchema = z.object({ mode: z.enum(['upi', 'nach']).default('upi') });

const send = (res, loan) => res.json({ loan: loanJson(loan) });

// GET /api/loans/offers?amount=1500000&days=60   (dealer, Compare offers screen)
router.get('/offers', requireRole('dealer'), loadDealer, validateQuery(offersQuery), async (req, res) => {
  const { amount, days } = req.validQuery;
  const offers = await svc.buildOffers(req.dealer, amount, days);
  res.json({ amount, days, offers });
});

// POST /api/loans   { amount, days, lenderId }   (dealer, Submit application)
router.post('/', requireRole('dealer'), loadDealer, validate(createSchema), async (req, res) => {
  const loan = await svc.createLoan(req.dealer, req.body);
  res.status(201).json({ loan: loanJson(loan) });
});

// GET /api/loans   (each role sees its own loans)
router.get('/', async (req, res) => {
  const u = req.user;
  const filter = {};

  if (u.role === 'dealer') {
    if (!u.dealer) return res.json({ loans: [] });
    filter.dealer = u.dealer;
  } else if (u.role === 'bank') {
    if (!u.lender) return res.json({ loans: [] });
    filter.lender = u.lender;
  } else if (u.role === 'omc') {
    if (!u.omc) return res.json({ loans: [] });
    filter.dealer = { $in: await Dealer.find({ omc: u.omc }).distinct('_id') };
  }

  const loans = await Loan.find(filter).sort('-createdAt').limit(100).populate('dealer').populate('lender');
  res.json({ loans: loans.map(loanJson) });
});

// GET /api/loans/scoped-dealers (role-scoped read-only directory when Admin enables viewDealers)
router.get('/scoped-dealers', requirePermission('viewDealers'), async (req, res) => {
  const u = req.user;
  const dealerFilter = {};
  if (u.role === 'bank') {
    if (!u.lender) return res.json({ dealers: [] });
    const dealerIds = await Loan.find({ lender: u.lender }).distinct('dealer');
    dealerFilter._id = { $in: dealerIds };
  } else if (u.role === 'omc') {
    if (!u.omc) return res.json({ dealers: [] });
    dealerFilter.omc = u.omc;
  } else if (u.role !== 'admin') {
    return res.status(403).json({ error: 'Not allowed for your role' });
  }
  const dealers = await Dealer.find(dealerFilter).sort('-createdAt').limit(100);
  const loanFilter = u.role === 'bank' ? { lender: u.lender } : {};
  const stats = await Loan.aggregate([
    { $match: { dealer: { $in: dealers.map((d) => d._id) }, ...loanFilter } },
    { $group: { _id: '$dealer', count: { $sum: 1 }, outstanding: { $sum: { $cond: [{ $eq: ['$done', 5] }, '$disbursement.amount', 0] } } } },
  ]);
  const byDealer = new Map(stats.map((s) => [String(s._id), s]));
  res.json({
    total: dealers.length,
    page: 1,
    limit: 100,
    dealers: dealers.map((d) => {
      const s = byDealer.get(String(d._id));
      return {
        id: d.id, firm: d.firm, sap: d.sapCode, omc: d.omc, region: d.region, status: d.status,
        supply: d.supply, score: d.credit?.score || 0, limit: d.limit,
        loans: { count: s?.count || 0, outstanding: s?.outstanding || 0 }, registeredAt: d.createdAt,
      };
    }),
  });
});

// GET /api/loans/EDFS-2026-1187
router.get('/:loanNo', loadLoan, (req, res) => send(res, req.loan));

// Bank: sanction decision
router.post('/:loanNo/sanction', requireRole('bank'), requirePermission('actionSanction'), loadLoan, validate(sanctionSchema), async (req, res) => {
  send(res, await svc.sanction(req.loan, req.user, req.body));
});

// OMC: verify and e-sign the comfort letter
router.post('/:loanNo/comfort-letter', requireRole('omc'), requirePermission('actionComfortLetter'), loadLoan, validate(letterSchema), async (req, res) => {
  send(res, await svc.issueComfortLetter(req.loan, req.user));
});

// Dealer: accept the comfort letter (OTP e-sign)
router.post('/:loanNo/accept/request-otp', requireRole('dealer'), loadLoan, otpSendLimit((req) => req.user.mobile), async (req, res) => {
  const extra = await svc.requestAcceptOtp(req.loan, req.user);
  res.json({ ok: true, message: 'OTP sent', ...extra });
});
router.post('/:loanNo/accept', requireRole('dealer'), loadLoan, validate(acceptSchema), async (req, res) => {
  send(res, await svc.acceptLetter(req.loan, req.user, req.body));
});

// Bank: pay the OMC
router.post('/:loanNo/disburse', requireRole('bank'), requirePermission('actionDisburse'), loadLoan, async (req, res) => {
  send(res, await svc.disburse(req.loan));
});

// Dealer: repay
router.post('/:loanNo/repay', requireRole('dealer'), loadLoan, validate(repaySchema), async (req, res) => {
  send(res, await svc.repay(req.loan, req.body.mode));
});

// Bank raises a default, OMC confirms the stop
router.post('/:loanNo/default', requireRole('bank'), requirePermission('actionDefault'), loadLoan, async (req, res) => {
  send(res, await svc.raiseDefault(req.loan));
});
router.post('/:loanNo/stop-supply', requireRole('omc'), requirePermission('actionStopSupply'), loadLoan, async (req, res) => {
  send(res, await svc.stopSupply(req.loan));
});

router.post('/:loanNo/resume-supply', requireRole('omc'), requirePermission('actionStopSupply'), loadLoan, async (req, res) => {
  send(res, await svc.resumeSupply(req.loan));
});

export default router;