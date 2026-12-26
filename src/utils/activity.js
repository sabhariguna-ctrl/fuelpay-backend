import ActivityLog from '../models/ActivityLog.js';

// Audit trail entry (the admin activity feed reads these)
export const logActivity = ({ dealer, loan, role, actor, text }) =>
  ActivityLog.create({ dealer, loan, role, actor, text });