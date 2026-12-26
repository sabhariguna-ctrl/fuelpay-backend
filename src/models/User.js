import mongoose from 'mongoose';
import { OMCS, ROLES } from '../config/constants.js';

const { Schema } = mongoose;

// One login account. Dealers link to a Dealer profile, bank staff to a Lender, OMC staff to an OMC.
const userSchema = new Schema(
  {
    mobile: { type: String, required: true, unique: true },
    role: { type: String, enum: ROLES, required: true },
    name: String,
    title: String,
    // Bank / OMC / admin staff log in to the web dashboard with email + password
    email: { type: String, lowercase: true, trim: true },
    passwordHash: { type: String, select: false },
    dealer: { type: Schema.Types.ObjectId, ref: 'Dealer' },
    lender: { type: Schema.Types.ObjectId, ref: 'Lender' },
    omc: { type: String, enum: OMCS },
    // Dynamic screen & action permissions controlled by Admin from the web dashboard
    permissions: { type: Schema.Types.Mixed },
    active: { type: Boolean, default: true },
    lastLoginAt: Date,
  },
  { timestamps: true }
);

userSchema.index({ email: 1 }, { unique: true, partialFilterExpression: { email: { $type: 'string' } } });

export default mongoose.model('User', userSchema);