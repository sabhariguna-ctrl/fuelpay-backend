// Shared constants. Change here and the whole backend follows.
export const ROLES = ['dealer', 'bank', 'omc', 'admin'];
export const OMCS = ['HPCL', 'IOCL', 'BPCL'];

// The six loan stages, same order as the app. `actor` = who completes the stage.
export const STAGES = [
  { key: 'request', label: 'Loan requested', actor: 'dealer' },
  { key: 'sanction', label: 'Bank sanctioned', actor: 'bank' },
  { key: 'letter', label: 'RM comfort letter', actor: 'omc' },
  { key: 'accept', label: 'Dealer accepted', actor: 'dealer' },
  { key: 'disburse', label: 'Amount disbursed', actor: 'bank' },
  { key: 'repay', label: 'Repaid', actor: 'dealer' },
];

// Loan numbers: EDFS-2026-1187, 1188, ...
export const LOAN_NO_PREFIX = 'EDFS';
export const LOAN_NO_FIRST = 1187;

// The 5 KYC documents (same list as the app)
export const DOC_KEYS = [
  { key: 'aadhaar', title: 'Aadhaar of key person' },
  { key: 'pan', title: 'PAN card of firm' },
  { key: 'gst', title: 'GST certificate' },
  { key: 'agreement', title: 'OMC dealership agreement' },
  { key: 'bank', title: 'Bank statement, 12 months' },
];

export const ACTOR = { dealer: 'Dealer', bank: 'Bank', omc: 'OMC officer', admin: 'Admin' };
export const CREDIT_DAYS = [30, 60, 90];
export const MIN_LOAN = 100000;
const EXTRA_DOCS = {
  Proprietorship: [['addressProof', 'Proprietor address proof']],
  Partnership: [['deed', 'Partnership deed'], ['authority', 'Letter of authority']],
  LLP: [['coi', 'Certificate of incorporation'], ['llpAgreement', 'LLP agreement']],
  'Pvt Ltd': [['coi', 'Certificate of incorporation'], ['moa', 'MOA & AOA'], ['resolution', 'Board resolution']],
};
export const docsFor = (constitution) => [...DOC_KEYS, ...(EXTRA_DOCS[constitution] || []).map(([key, title]) => ({ key, title }))];
