import { Router } from 'express';
import fs from 'fs';
import path from 'path';
import { z } from 'zod';
import Dealer from '../models/Dealer.js';
import { docsFor, OMCS } from '../config/constants.js';
import { dealerDir, sniffType, upload } from '../config/upload.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import { loadDealer } from '../middleware/dealer.js';
import { validate } from '../middleware/validate.js';
import { buildVerification, submitRegistration } from '../services/registration.service.js';
import { httpError } from '../utils/httpError.js';
import { dealerJson } from '../utils/serializers.js';

const router = Router();

// Everything here is the dealer's own profile
router.use(authenticate, requireRole('dealer'));

const businessSchema = z.object({
  omc: z.string().refine((v) => OMCS.includes(v), 'Select your oil marketing company'),
  sapCode: z.string().trim().regex(/^\d{5,12}$/, 'Enter a valid SAP customer code (digits only)'),
  region: z.string().trim().max(100).optional().default(''),
  firm: z.string().trim().min(2, 'Enter the firm name').max(150),
  constitution: z.string().trim().max(60).optional().default(''),
  address: z.string().trim().max(300).optional().default(''),
});

const kycSchema = z.object({
  aadhaar: z.string().trim().regex(/^\d{12}$/, 'Aadhaar must be 12 digits'),
  pan: z.string().trim().toUpperCase().regex(/^[A-Z]{5}\d{4}[A-Z]$/, 'Enter a valid PAN'),
  gstin: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/, 'Enter a valid GSTIN'),
});

// The app sends the file name percent-encoded ("my%20file.pdf"). Store and show it normally.
const cleanName = (name) => {
  let n = String(name || 'document');
  try {
    n = decodeURIComponent(n);
  } catch {
    // not encoded, keep as it is
  }
  return path.basename(n).slice(0, 120);
};

// A submitted registration cannot be edited
const assertEditable = (d) => {
  if (!['draft', 'rejected'].includes(d.status) || d.reviewFinal) throw httpError(409, 'Registration cannot be edited');
};

function docKey(req, res, next) {
  if (!docsFor('').concat(docsFor('Proprietorship'), docsFor('Partnership'), docsFor('LLP'), docsFor('Pvt Ltd')).some((d) => d.key === req.params.key)) throw httpError(404, 'Unknown document type');
  next();
}

// GET /api/dealers/me  -> { dealer: null } for a dealer who has not started registering
router.get('/me', async (req, res) => {
  const dealer = req.user.dealer ? await Dealer.findById(req.user.dealer) : null;
  res.json({ dealer: dealerJson(dealer) });
});

// PUT /api/dealers/me/business   (Register step 1)
router.put('/me/business', validate(businessSchema), async (req, res) => {
  let dealer = req.user.dealer ? await Dealer.findById(req.user.dealer) : null;
  if (dealer) assertEditable(dealer);

  try {
    if (!dealer) {
      dealer = await Dealer.create({ ...req.body, mobile: req.user.mobile });
      req.user.dealer = dealer._id;
      await req.user.save();
    } else {
      dealer.set(req.body);
      await dealer.save();
    }
  } catch (err) {
    if (err.code === 11000) throw httpError(409, 'This dealer code is already registered');
    throw err;
  }
  res.json({ dealer: dealerJson(dealer) });
});

// PUT /api/dealers/me/kyc   (Register step 2, numbers)
// The full Aadhaar number is never stored, only the last 4 digits.
router.put('/me/kyc', loadDealer, validate(kycSchema), async (req, res) => {
  const d = req.dealer;
  assertEditable(d);
  d.kyc = { aadhaarLast4: req.body.aadhaar.slice(-4), pan: req.body.pan, gstin: req.body.gstin };
  await d.save();
  res.json({ dealer: dealerJson(d) });
});

// POST /api/dealers/me/documents/:key   multipart form, field name "file"
router.post('/me/documents/:key', loadDealer, docKey, upload.single('file'), async (req, res) => {
  const d = req.dealer;
  const file = req.file;
  if (!file) throw httpError(400, 'Choose a file to upload');

  let realType;
  try {
    assertEditable(d);
    realType = sniffType(file.path);
    if (!realType) throw httpError(400, 'File is not a valid PDF, JPG or PNG');
  } catch (err) {
    fs.unlink(file.path, () => {}); // do not keep a rejected file
    throw err;
  }

  // Replace: remove the old file of the same type
  const old = d.documents.find((x) => x.key === req.params.key);
  if (old) fs.unlink(path.join(dealerDir(d.id), old.storedName), () => {});
  d.documents = d.documents.filter((x) => x.key !== req.params.key);
  d.documents.push({
    key: req.params.key,
    originalName: cleanName(file.originalname),
    storedName: file.filename,
    mimeType: realType,
    size: file.size,
  });
  await d.save();

  res.json({ document: { key: req.params.key, name: cleanName(file.originalname), size: file.size }, dealer: dealerJson(d) });
});

// GET /api/dealers/me/documents/:key/file   (view the uploaded file)
router.get('/me/documents/:key/file', loadDealer, docKey, (req, res) => {
  const doc = req.dealer.documents.find((x) => x.key === req.params.key);
  if (!doc) throw httpError(404, 'Document not uploaded');
  res.type(doc.mimeType);
  res.sendFile(path.join(dealerDir(req.dealer.id), doc.storedName), (err) => {
    if (err && !res.headersSent) res.status(404).json({ error: 'File not found' });
  });
});

// POST /api/dealers/me/submit   (Register step 3)
router.post('/me/submit', loadDealer, async (req, res) => {
  await submitRegistration(req.dealer);
  res.json({ dealer: dealerJson(req.dealer), verification: buildVerification(req.dealer) });
});

// GET /api/dealers/me/verification
router.get('/me/verification', loadDealer, (req, res) => {
  if (req.dealer.status === 'draft') {
    throw httpError(409, 'Registration is not submitted yet');
  }
  res.json({ status: req.dealer.status, note: req.dealer.reviewNote, final: req.dealer.reviewFinal, ...buildVerification(req.dealer) });
});

export default router;