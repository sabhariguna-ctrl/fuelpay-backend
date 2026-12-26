import Counter from '../models/Counter.js';
import { LOAN_NO_FIRST, LOAN_NO_PREFIX } from '../config/constants.js';

// First call gives EDFS-2026-1187, then 1188, 1189 ...
export async function nextLoanNo(date = new Date()) {
  const c = await Counter.findOneAndUpdate(
    { key: 'loan' },
    { $inc: { seq: 1 } },
    { upsert: true, returnDocument: 'after' }
  );
  return `${LOAN_NO_PREFIX}-${date.getFullYear()}-${LOAN_NO_FIRST - 1 + c.seq}`;
}