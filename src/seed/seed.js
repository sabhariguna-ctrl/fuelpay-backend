import mongoose from 'mongoose';
import { connectDb } from '../config/db.js';
import Lender from '../models/Lender.js';
import LoanProduct from '../models/LoanProduct.js';
import { seedStaff } from './staff.js';

const lenders = [
  { code: 'A', name: 'Partner Bank A', type: 'bank', rate: 9.25, feePct: 0.25, decision: '24 hrs', color: '#0b1a6b' },
  { code: 'B', name: 'Partner Bank B', type: 'bank', rate: 9.6, feePct: 0.15, decision: '2 days', color: '#ff7a00' },
  { code: 'C', name: 'Partner NBFC C', type: 'nbfc', rate: 10.75, feePct: 0.5, decision: '6 hrs', color: '#16a34a' },
];

const T = (min, max) => ({ min, max, years: [3, 4, 5], sanctionIn: '4 days' });

// Edit this list and run `npm run seed` again to update the products
const products = [
  { slug: 'edfs', name: 'eDFS fuel purchase', category: 'outlet', rate: 9.25, upTo: '₹25 L', icon: 'water', color: '#ff7a00',
    desc: 'Pay your OMC for fuel indents, repay in 30–90 days', terms: T(500000, 2500000) },
  { slug: 'wc', name: 'Working capital', category: 'business', rate: 10.5, upTo: '₹50 L', icon: 'cash', color: '#1e3a8a',
    desc: 'Overdraft for salaries, lubes stock and daily running', terms: T(500000, 5000000) },
  { slug: 'truck', name: 'Truck & tanker loan', category: 'business', rate: 9.9, upTo: '₹60 L', icon: 'bus', color: '#16a34a',
    desc: 'New or used trucks and fuel tankers for your own transport', terms: T(500000, 6000000) },
  { slug: 'home', name: 'Home loan', category: 'personal', rate: 8.6, upTo: '₹150 L', icon: 'home', color: '#7c3aed',
    desc: 'Buy, build or renovate your house', terms: T(500000, 15000000) },
  { slug: 'outlet', name: 'Outlet upgrade', category: 'outlet', rate: 10.25, icon: 'construct', color: '#ea580c',
    desc: 'Upgrade your canopy, dispensers and forecourt', terms: T(500000, 5000000) },
  { slug: 'ev', name: 'EV charging', category: 'outlet', rate: 9.5, icon: 'flash', color: '#0891b2',
    desc: 'Set up EV charging points at your outlet', terms: T(500000, 5000000) },
  { slug: 'solar', name: 'Solar rooftop', category: 'outlet', rate: 9.0, icon: 'sunny', color: '#ca8a04',
    desc: 'Rooftop solar to cut your power bill', terms: T(500000, 5000000) },
  { slug: 'cng', name: 'CNG / auto LPG', category: 'outlet', rate: 9.75, icon: 'flame', color: '#0d9488',
    desc: 'Add CNG or auto LPG dispensing at your outlet', terms: T(500000, 5000000) },
  { slug: 'term', name: 'Business term loan', category: 'business', rate: 11.0, icon: 'briefcase', color: '#475569',
    desc: 'Term loan to grow your business', terms: T(500000, 5000000) },
  { slug: 'vehicle', name: 'Vehicle loan', category: 'business', rate: 9.2, icon: 'car', color: '#2563eb',
    desc: 'Finance a car or two-wheeler', terms: T(500000, 5000000) },
  { slug: 'gold', name: 'Gold loan', category: 'personal', rate: 9.0, icon: 'diamond', color: '#b45309',
    desc: 'Quick loan against your gold', terms: T(500000, 5000000) },
  { slug: 'edu', name: 'Education loan', category: 'personal', rate: 9.5, icon: 'school', color: '#be185d',
    desc: 'Fund higher education for your family', terms: T(500000, 5000000) },
].map((p, i) => ({ ...p, order: i + 1 }));

const upsert = (Model, key, rows) =>
  Model.bulkWrite(
    rows.map((r) => ({ updateOne: { filter: { [key]: r[key] }, update: { $set: r }, upsert: true } }))
  );

async function run() {
  await connectDb();
  await upsert(Lender, 'code', lenders);
  await upsert(LoanProduct, 'slug', products);
  await seedStaff();
  console.log(`Seeded: ${await Lender.countDocuments()} lenders, ${await LoanProduct.countDocuments()} loan products`);
  await mongoose.disconnect();
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});