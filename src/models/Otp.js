import mongoose from 'mongoose';

const otpSchema = new mongoose.Schema({
  mobile: { type: String, required: true },
  purpose: { type: String, enum: ['login', 'register', 'esign'], required: true },
  codeHash: { type: String, required: true }, // the OTP itself is never stored
  attempts: { type: Number, default: 0 },
  sentAt: { type: Date, default: Date.now },
  expiresAt: { type: Date, required: true, index: { expireAfterSeconds: 0 } }, // Mongo deletes it when expired
});

otpSchema.index({ mobile: 1, purpose: 1 }, { unique: true });

export default mongoose.model('Otp', otpSchema);