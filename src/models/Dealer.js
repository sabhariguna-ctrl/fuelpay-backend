import mongoose from 'mongoose';
import { OMCS } from '../config/constants.js';

const { Schema } = mongoose;

const documentSchema = new Schema(
  {
    key: { type: String, required: true }, // aadhaar | pan | gst | agreement | bank
    originalName: String,
    storedName: String,
    mimeType: String,
    size: Number,
    uploadedAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const dealerSchema = new Schema(
  {
    // Register step 1
    sapCode: { type: String, required: true, unique: true, trim: true },
    omc: { type: String, enum: OMCS, required: true },
    region: { type: String, trim: true },
    firm: { type: String, required: true, trim: true },
    constitution: { type: String, trim: true },
    address: { type: String, trim: true },
    mobile: { type: String, required: true, index: true },

    // Register step 2. Only the last 4 digits of Aadhaar are stored, never the full number.
    kyc: {
      aadhaarLast4: String,
      pan: String,
      gstin: String,
    },
    documents: [documentSchema],

    // Register step 3
    status: { type: String, enum: ['draft', 'submitted', 'approved', 'rejected'], default: 'draft' },
    submittedAt: Date,
    reviewNote: String,
    reviewFinal: { type: Boolean, default: false },
    approvedAt: Date,

    // Set when the registration is approved
    credit: {
      score: { type: Number, default: 0 },
      scoreMax: { type: Number, default: 900 },
      label: String,
    },
    limit: {
      sanctioned: { type: Number, default: 0 },
      utilised: { type: Number, default: 0 },
      renewal: String,
    },

    supply: { type: String, enum: ['active', 'stopped'], default: 'active' },
    behaviour: { type: String, enum: ['good', 'watch', 'bad'], default: 'good' },

    // Records the OMC holds about this dealer
    omcRecords: {
      appointedOn: Date,
      chequeReturns: String,
    },

    // Monthly sales in KL (Apr to Mar), one entry per financial year
    monthlySales: [
      {
        _id: false,
        fy: String, // 'FY 25-26'
        ms: [Number],
        hsd: [Number],
      },
    ],
  },
  { timestamps: true }
);

export default mongoose.model('Dealer', dealerSchema);