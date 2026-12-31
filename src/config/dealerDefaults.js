import './env.js'; // makes sure .env is loaded first

// Only for client demos. By default an admin approves every registration.
export const autoApprove = process.env.AUTO_APPROVE_REGISTRATION === 'true';

// A new dealer has no score and no limit. The limit is set after the bank sanctions it.
export const approvedDefaults = {
  credit: { score: 0, scoreMax: 900, label: 'Not rated yet' },
  limit: { sanctioned: 0, utilised: 0, renewal: '' },
  behaviour: 'good',
};
