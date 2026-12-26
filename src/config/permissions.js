// Dynamic screen & action permissions managed by Admin for every staff account.
export const PERMISSION_KEYS = [
  'viewOverview',
  'viewLoans',
  'viewDefaults',
  'viewDealers',
  'viewActivity',
  'actionSanction',
  'actionDisburse',
  'actionDefault',
  'actionComfortLetter',
  'actionStopSupply',
  'exportCsv',
  'manageStaff',
];

export const DEFAULT_PERMISSIONS = {
  admin: {
    viewOverview: true,
    viewLoans: true,
    viewDefaults: true,
    viewDealers: true,
    viewActivity: true,
    actionSanction: true,
    actionDisburse: true,
    actionDefault: true,
    actionComfortLetter: true,
    actionStopSupply: true,
    exportCsv: true,
    manageStaff: true,
  },
  bank: {
    viewOverview: false,
    viewLoans: true,
    viewDefaults: true,
    viewDealers: false,
    viewActivity: false,
    actionSanction: true,
    actionDisburse: true,
    actionDefault: true,
    actionComfortLetter: false,
    actionStopSupply: false,
    exportCsv: true,
    manageStaff: false,
  },
  omc: {
    viewOverview: false,
    viewLoans: true,
    viewDefaults: true,
    viewDealers: false,
    viewActivity: false,
    actionSanction: false,
    actionDisburse: false,
    actionDefault: false,
    actionComfortLetter: true,
    actionStopSupply: true,
    exportCsv: true,
    manageStaff: false,
  },
  dealer: {},
};

// Always returns a complete, normalized permissions object for a user.
export function resolvePermissions(user) {
  const role = user?.role || 'dealer';
  if (role === 'admin') return { ...DEFAULT_PERMISSIONS.admin };
  const base = { ...(DEFAULT_PERMISSIONS[role] || {}) };
  const raw = user?.permissions;
  if (raw && typeof raw === 'object') {
    for (const k of PERMISSION_KEYS) {
      if (typeof raw[k] === 'boolean') base[k] = raw[k];
    }
  }
  // Never allow non-admins to manage staff or perform another role's restricted action
  base.manageStaff = false;
  if (role === 'bank') {
    base.actionComfortLetter = false;
    base.actionStopSupply = false;
  } else if (role === 'omc') {
    base.actionSanction = false;
    base.actionDisburse = false;
    base.actionDefault = false;
  }
  return base;
}

export function sanitizePermissionsInput(role, input) {
  if (!input || typeof input !== 'object') return undefined;
  const out = {};
  for (const k of PERMISSION_KEYS) {
    if (typeof input[k] === 'boolean') out[k] = input[k];
  }
  return resolvePermissions({ role, permissions: out });
}
