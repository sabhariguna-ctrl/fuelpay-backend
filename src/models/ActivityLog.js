import mongoose from 'mongoose';
import { ROLES } from '../config/constants.js';

const { Schema } = mongoose;

// Audit trail: every action by every role
const logSchema = new Schema({
  dealer: { type: Schema.Types.ObjectId, ref: 'Dealer', index: true },
  loan: { type: Schema.Types.ObjectId, ref: 'Loan' },
  role: { type: String, enum: ROLES },
  actor: { type: String, required: true }, // 'Dealer', 'Bank', 'OMC officer'
  text: { type: String, required: true },
  at: { type: Date, default: Date.now, index: true },
});

export default mongoose.model('ActivityLog', logSchema);