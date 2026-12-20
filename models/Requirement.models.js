import mongoose from 'mongoose';

const requirementItemSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  quantity: { type: String, default: '1' },
  notes: { type: String, trim: true }
}, { _id: false });

const requirementSchema = new mongoose.Schema({
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  shop: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Shop',
    required: true
  },
  items: {
    type: [requirementItemSchema],
    validate: [arr => arr.length > 0, 'At least one item is required']
  },
  status: {
    type: String,
    enum: ['pending', 'processing', 'ready', 'completed', 'cancelled'],
    default: 'pending'
  },
  userNote: { type: String, trim: true },
  shopNote: { type: String, trim: true }
}, {
  timestamps: true
});

requirementSchema.index({ user: 1, createdAt: -1 });
requirementSchema.index({ shop: 1, status: 1, createdAt: -1 });

export default mongoose.model('Requirement', requirementSchema);
