import './env.js';

// false by default so the dashboard always displays exact live MongoDB records (and mobile app loans appear cleanly).
// Set ADMIN_BASELINE=true in .env only if you want illustrative numbers added on top during demos.
export const useBaseline = process.env.ADMIN_BASELINE === 'true';

if (process.env.NODE_ENV === 'production' && useBaseline) {
  console.error('ADMIN_BASELINE must be false in production (the baseline numbers are illustrative)');
  process.exit(1);
}

// Fresh realistic baseline figures for FY 2026-27 (development mode only).
const illustrative = {
  dealers: 314,
  dealersThisMonth: 19,
  activeAccounts: 242,
  disbursedCr: 184.6,
  disbursedNote: '+24% vs last FY',
  outstandingCr: 46.85,
  outstandingNote: '25.4% of limits',
  stopSupplyActive: 4,
  stopSupplyNote: '1 resolved this week',
  avgApprovalDays: 1.4,
  avgApprovalNote: '−0.4 days faster',
  monthlyCr: { Apr: 17.5, May: 19.2, Jun: 18.1, Jul: 21.8, Aug: 23.4, Sep: 25.1, Oct: 27.6, Nov: 31.9 },
  pipeline: [18, 12, 9, 7, 29, 58],
  omc: {
    HPCL: { amountCr: 74.2, dealers: 128 },
    IOCL: { amountCr: 64.9, dealers: 109 },
    BPCL: { amountCr: 45.5, dealers: 77 },
  },
  lenders: { A: 72.4, B: 61.8, C: 50.4 },
  behaviour: { good: 258, watch: 44, bad: 12 },
};

const empty = {
  dealers: 0,
  dealersThisMonth: 0,
  activeAccounts: 0,
  disbursedCr: 0,
  disbursedNote: '',
  outstandingCr: 0,
  outstandingNote: '',
  stopSupplyActive: 0,
  stopSupplyNote: '',
  avgApprovalDays: 0,
  avgApprovalNote: '',
  monthlyCr: {},
  pipeline: [0, 0, 0, 0, 0, 0],
  omc: { HPCL: { amountCr: 0, dealers: 0 }, IOCL: { amountCr: 0, dealers: 0 }, BPCL: { amountCr: 0, dealers: 0 } },
  lenders: {},
  behaviour: { good: 0, watch: 0, bad: 0 },
};

export const baseline = useBaseline ? illustrative : empty;