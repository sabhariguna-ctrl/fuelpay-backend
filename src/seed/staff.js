import Lender from '../models/Lender.js';
import User from '../models/User.js';
import { hashPassword } from '../utils/password.js';

// Demo staff logins. One officer for every lender and every OMC, so the demo works whichever
// lender or OMC a dealer picks. Change here and run `npm run seed` again.
const staff = [
  { role: 'bank', name: 'K. Priya', title: 'Credit Manager · sample officer', mobile: '9000000001', email: 'bank.a@fuelpay.demo', lenderCode: 'A' },
  { role: 'bank', name: 'Sample Credit Manager', title: 'Partner Bank B · sample officer', mobile: '9000000011', email: 'bank.b@fuelpay.demo', lenderCode: 'B' },
  { role: 'bank', name: 'Sample Credit Manager', title: 'Partner NBFC C · sample officer', mobile: '9000000012', email: 'bank.c@fuelpay.demo', lenderCode: 'C' },
  { role: 'omc', name: 'S. Arun Kumar', title: 'Sales Officer, Villupuram · sample officer', mobile: '9000000002', email: 'hpcl@fuelpay.demo', omc: 'HPCL' },
  { role: 'omc', name: 'Sample Sales Officer', title: 'IOCL · sample officer', mobile: '9000000013', email: 'iocl@fuelpay.demo', omc: 'IOCL' },
  { role: 'omc', name: 'Sample Sales Officer', title: 'BPCL · sample officer', mobile: '9000000014', email: 'bpcl@fuelpay.demo', omc: 'BPCL' },
  { role: 'admin', name: 'Admin', title: 'FuelPay Innovations', mobile: '9000000003', email: 'admin@fuelpay.demo' },
];

export async function seedStaff() {
  for (const s of staff) {
    const { lenderCode, ...doc } = s;
    if (lenderCode) doc.lender = (await Lender.findOne({ code: lenderCode }))._id;
    await User.updateOne({ mobile: s.mobile }, { $set: doc }, { upsert: true });
    // Demo dashboard password (only set once, and never in production). Change it after the first login.
    if (process.env.NODE_ENV !== 'production') {
      const pw = process.env.STAFF_DEMO_PASSWORD || 'Fuel@1234';
      await User.updateOne({ mobile: s.mobile, passwordHash: { $exists: false } }, { $set: { passwordHash: hashPassword(pw) } });
    }
  }
  console.log(`Seeded: ${staff.length} staff users`);
}