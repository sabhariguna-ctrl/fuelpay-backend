import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import multer from 'multer';
import './env.js';
import { httpError } from '../utils/httpError.js';

export const UPLOAD_ROOT = path.resolve(process.env.UPLOAD_DIR || 'uploads');
export const MAX_FILE_BYTES = 10 * 1024 * 1024; // 10 MB, same as the app

export const dealerDir = (dealerId) => path.join(UPLOAD_ROOT, String(dealerId));

// Phones are not consistent about the type they send: some say "image/jpg", some say
// "application/octet-stream", some send nothing at all. So the type the phone sends is only a first
// filter. The real file type is always read from the first bytes of the file (sniffType below).
const SENT_OK = new Set([
  'application/pdf',
  'image/jpeg',
  'image/jpg',
  'image/pjpeg',
  'image/png',
  'application/octet-stream',
  'binary/octet-stream',
  '',
]);

const EXT_BY_SENT = { 'application/pdf': '.pdf', 'image/png': '.png' };

export const upload = multer({
  storage: multer.diskStorage({
    destination: (req, file, cb) => {
      const dir = dealerDir(req.dealer.id);
      fs.mkdirSync(dir, { recursive: true });
      cb(null, dir);
    },
    // Stored under a random name, never the name the user sent
    filename: (req, file, cb) => {
      const type = String(file.mimetype || '').toLowerCase();
      const ext = EXT_BY_SENT[type] || (type.includes('jpeg') || type.includes('jpg') ? '.jpg' : '');
      cb(null, `${crypto.randomBytes(16).toString('hex')}${ext}`);
    },
  }),
  limits: { fileSize: MAX_FILE_BYTES, files: 1 },
  fileFilter: (req, file, cb) => {
    const type = String(file.mimetype || '').toLowerCase();
    const sentOk = SENT_OK.has(type);
    // A generic type is fine here. Anything else (webp, heic, gif, zip, video...) is refused.
    // (the real type is checked from the file bytes after the upload, in sniffType)
    if (!sentOk) {
      return cb(httpError(400, 'Only PDF, JPG or PNG files are allowed'));
    }
    cb(null, true);
  },
});

// The real file type from the first bytes (the type a phone sends can be wrong or faked)
export function sniffType(filePath) {
  const fd = fs.openSync(filePath, 'r');
  const buf = Buffer.alloc(1024);
  const n = fs.readSync(fd, buf, 0, 1024, 0);
  fs.closeSync(fd);
  const head = buf.subarray(0, n);

  // A PDF starts with %PDF- (the PDF rules allow it anywhere in the first 1024 bytes)
  if (head.includes('%PDF-')) return 'application/pdf';
  if (head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff) return 'image/jpeg';
  if (head.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47]))) return 'image/png';
  return null;
}
