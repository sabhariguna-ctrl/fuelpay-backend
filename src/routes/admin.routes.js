import { Router } from 'express';
import { z } from 'zod';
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