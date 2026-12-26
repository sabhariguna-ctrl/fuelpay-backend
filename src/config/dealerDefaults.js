import './env.js'; // makes sure .env is loaded first

// true = a submitted registration is approved straight away (demo). false = an admin approves it (later).
export const autoApprove = process.env.AUTO_APPROVE_REGISTRATION !== 'false';
// Auto approval gives every dealer the demo score and limit below, so it can never run in production
if (process.env.NODE_ENV === 'production' && autoApprove) {
  console.error('AUTO_APPROVE_REGISTRATION must be false in production');
  process.exit(1);
}

// Demo values a dealer gets when the registration is approved. Edit here to change them.
export const approvedDefaults = {
  credit: { score: 782, scoreMax: 900, label: 'Strong profile' },
  limit: { sanctioned: 2500000, utilised: 940000, renewal: '2026-27' },
  behaviour: 'good',
  omcRecords: { appointedOn: new Date('2004-08-27'), chequeReturns: 'Nil in last 24 months' },
  monthlySales: [
    {
      fy: 'FY 25-26',
      ms: [32, 44, 28, 34, 33, 33, 28, 32, 24, 30, 25, 16],
      hsd: [44, 36, 44, 42, 37, 37, 32, 76, 64, 37, 37, 40],
    },
    { fy: 'FY 26-27', ms: [24, 16, 32, 25], hsd: [24, 20, 28, 25] },
  ],
};