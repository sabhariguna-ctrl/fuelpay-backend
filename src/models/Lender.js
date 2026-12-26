import mongoose from 'mongoose';
import { OMCS } from '../config/constants.js';

const lenderSchema = new mongoose.Schema(
  {
    code: { type: String, required: true, unique: true }, // 'A', 'B', 'C'
    name: { type: String, required: true }, // 'Partner Bank A'
    type: { type: String, enum: ['bank', 'nbfc'], default: 'bank' },
    rate: { type: Number, required: true }, // % p.a.
    feePct: { type: Number, required: true }, // processing fee, % of the amount
    decision: String, // '24 hrs'
    color: String,
    city: { type: String, default: 'Chennai' },
    omcs: { type: [String], enum: OMCS, default: OMCS }, // OMCs this lender has an eDFS tie-up with
    active: { type: Boolean, default: true },
  },
  {
    timestamps: true,
    toJSON: {
      // The app uses `id` (the short code) instead of Mongo's _id
      transform: (doc, ret) => {
        ret.id = ret.code;
        delete ret._id;
        delete ret.__v;
        return ret;
      },
    },
  }
);

export default mongoose.model('Lender', lenderSchema);