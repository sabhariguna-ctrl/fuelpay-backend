import mongoose from 'mongoose';

// Simple auto-increment counters (used for loan numbers)
const counterSchema = new mongoose.Schema({
  key: { type: String, required: true, unique: true },
  seq: { type: Number, default: 0 },
});

export default mongoose.model('Counter', counterSchema);