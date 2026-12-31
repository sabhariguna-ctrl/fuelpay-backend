import { Router } from 'express';
import { z } from 'zod';
import path from 'path';
import Dealer from '../models/Dealer.js';
import { dealerDir } from '../config/upload.js';
import { reviewRegistration } from '../services/registration.service.js';
import { OMCS } from '../config/constants.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import { validateQuery } from '../middleware/validate.js';
import * as admin from '../services/admin.service.js';
import * as staff from '../services/staff.service.js';
import { validate } from '../middleware/validate.js';

const router = Router();
router.use(authenticate, requireRole('admin'));

const paging = {
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
};
const dealersQuery = z.object({
  search: z.string().trim().max(60).optional(),
  status: z.enum(['draft', 'submitted', 'approved', 'rejected']).optional(),
  omc: z.enum(OMCS).optional(),
  ...paging,
});
const appsQuery = z.object({ stage: z.coerce.number().int().min(1).max(6).optional(), ...paging });

router.get('/dashboard', async (req, res) => res.json(await admin.dashboard()));

router.get('/dealers', validateQuery(dealersQuery), async (req, res) => res.json(await admin.listDealers(req.validQuery)));
router.get('/dealers/:id', async (req, res) => res.json(await admin.dealerProfile(req.params.id)));

router.post(
  '/dealers/:id/review',
  validate(z.object({ action: z.enum(['approve', 'correction', 'reject']), note: z.string().trim().max(300).default('') })),
  async (req, res) => {
    const d = await Dealer.findById(req.params.id);
    if (!d) return res.status(404).json({ error: 'Dealer not found' });
    await reviewRegistration(d, req.body, req.user.name);
    res.json({ status: d.status });
  }
);
router.post('/dealers/:id/limit', validate(z.object({ sanctioned: z.coerce.number().int().min(100000).max(100000000) })), async (req, res) => {
  const d = await Dealer.findOne({ _id: req.params.id, status: 'approved' });
  if (!d) return res.status(404).json({ error: 'Approved dealer not found' });
  const now = new Date();
  const y = now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1;
  d.limit = { sanctioned: req.body.sanctioned, utilised: d.limit?.utilised || 0, renewal: `${y}-${String(y + 1).slice(-2)}` };
  await d.save();
  res.json({ limit: d.limit });
});
router.get('/reviews', async (req, res) => {
  const list = await Dealer.find({ status: 'submitted' }).sort('submittedAt').lean();
  const pending = await Dealer.find({ status: 'approved', 'limit.sanctioned': { $not: { $gt: 0 } } }).lean();
  res.json({
    pending: pending.map((d) => ({ id: String(d._id), firm: d.firm, omc: d.omc, sap: d.sapCode })),
    dealers: list.map((d) => ({
      id: String(d._id), firm: d.firm, omc: d.omc, sap: d.sapCode, mobile: d.mobile, region: d.region,
      constitution: d.constitution, address: d.address, pan: d.kyc?.pan, gstin: d.kyc?.gstin,
      documents: d.documents.map((x) => ({ key: x.key, name: x.originalName })),
    })),
  });
});
router.get('/dealers/:id/documents/:key/file', async (req, res) => {
  const d = await Dealer.findById(req.params.id);
  const doc = d?.documents.find((x) => x.key === req.params.key);
  if (!doc) return res.status(404).json({ error: 'File not found' });
  res.sendFile(path.join(dealerDir(d.id), doc.storedName), (err) => {
    if (err && !res.headersSent) res.status(404).json({ error: 'File not found on server. Ask the dealer to upload again.' });
  });
});

router.get('/applications', validateQuery(appsQuery), async (req, res) => res.json(await admin.applications(req.validQuery)));
router.get('/stop-supply', async (req, res) => {
  const loans = await admin.stopSupplyList();
  res.json({ count: loans.length, loans });
});

// ---------- Staff users (bank, OMC and admin logins for the web dashboard) ----------
const createStaffSchema = z.object({
  name: z.string().trim().min(2, 'Enter the name').max(60),
  title: z.string().trim().max(80).optional(),
  email: z.string().trim().toLowerCase().email('Enter a valid email'),
  mobile: z.string().min(1, 'Enter the mobile number'),
  password: z.string().min(8, 'Password must have at least 8 characters').max(100),
  role: z.enum(['bank', 'omc', 'admin']),
  lenderId: z.string().optional(),
  omc: z.enum(OMCS).optional(),
  permissions: z.record(z.string(), z.boolean()).optional(),
});
const updateStaffSchema = z.object({
  active: z.boolean().optional(),
  password: z.string().min(8, 'Password must have at least 8 characters').max(100).optional(),
  name: z.string().trim().min(2).max(60).optional(),
  title: z.string().trim().max(80).optional(),
  role: z.enum(['bank', 'omc', 'admin']).optional(),
  lenderId: z.string().optional(),
  omc: z.enum(OMCS).optional(),
  permissions: z.record(z.string(), z.boolean()).optional(),
});
const permissionsSchema = z.object({
  permissions: z.record(z.string(), z.boolean()),
});

router.get('/view-options', async (req, res) => res.json(await admin.viewOptions()));
router.get('/staff', async (req, res) => res.json({ staff: await staff.listStaff() }));
router.post('/staff', validate(createStaffSchema), async (req, res) => res.status(201).json({ user: await staff.createStaff(req.body) }));
router.patch('/staff/:id', validate(updateStaffSchema), async (req, res) =>
  res.json({ user: await staff.updateStaff(req.params.id, req.user, req.body) })
);
router.patch('/staff/:id/permissions', validate(permissionsSchema), async (req, res) =>
  res.json({ user: await staff.updateStaffPermissions(req.params.id, req.body.permissions) })
);

export default router;