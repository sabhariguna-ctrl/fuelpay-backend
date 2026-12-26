import mongoose from 'mongoose';

const productSchema = new mongoose.Schema(
  {
    slug: { type: String, required: true, unique: true }, // 'edfs', 'truck', 'home' ...
    name: { type: String, required: true },
    desc: String,
    category: { type: String, enum: ['outlet', 'business', 'personal'], required: true },
    rate: { type: Number, required: true }, // "from" rate, % p.a.
    upTo: String, // '₹25 L', optional label
    icon: String,
    color: String,
    order: { type: Number, default: 0 },
    terms: {
      min: Number,
      max: Number,
      years: [Number],
      sanctionIn: String,
    },
    active: { type: Boolean, default: true },
  },
  {
    timestamps: true,
    toJSON: {
      transform: (doc, ret) => {
        ret.id = ret.slug;
        delete ret._id;
        delete ret.__v;
        return ret;
      },
    },
  }
);

export default mongoose.model('LoanProduct', productSchema);