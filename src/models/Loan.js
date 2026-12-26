import mongoose from 'mongoose';

const { Schema } = mongoose;

// One eDFS loan case. `done` = number of finished stages (1 to 6), same as the app.
const loanSchema = new Schema(
  {
    loanNo: { type: String, required: true, unique: true }, // EDFS-2026-1187
    dealer: { type: Schema.Types.ObjectId, ref: 'Dealer', required: true },
    lender: { type: Schema.Types.ObjectId, ref: 'Lender', required: true },
    product: { type: String, default: 'edfs' },

    requested: {
      amount: { type: Number, required: true },
      days: { type: Number, required: true },
    },

    // Snapshot of the offer at request time (a later rate change must not change old loans)
    offer: {
      rate: Number,
      feePct: Number,
      fee: Number,
      interest: Number,
      total: Number,
      apr: Number,
    },

    done: { type: Number, min: 1, max: 6, default: 1 },

    // When each stage finished
    times: {
      request: Date,
      sanction: Date,
      letter: Date,
      accept: Date,
      disburse: Date,
      repay: Date,
    },

    sanction: { amount: Number, rate: Number, days: Number, officer: String, ref: String },
    letter: { officer: String, ref: String },
    accepted: { aadhaarLast4: String },
    disbursement: { utr: String, amount: Number, interest: Number, due: Number, dueAt: Date },
    repayment: { mode: String },

    // Default scenario
    defaultAt: Date,
    supplyStoppedAt: Date,
    supplyResumedAt: Date,
  },
  { timestamps: true }
);

// A dealer can have only one running loan (done < 6). The database itself enforces it.
loanSchema.index({ dealer: 1 }, { unique: true, partialFilterExpression: { done: { $lt: 6 } } });
loanSchema.index({ lender: 1, createdAt: -1 });

export default mongoose.model('Loan', loanSchema);