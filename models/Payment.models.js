import mongoose from 'mongoose';

const paymentSchema = new mongoose.Schema({
  shop: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Shop',
    required: true
  },
  bill: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Bill'
  },
  customer: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Customer'
  },
  supplier: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Supplier'
  },
  type: {
    type: String,
    enum: ['received', 'paid', 'refund'],
    required: true
  },
  amount: {
    type: Number,
    required: [true, 'Amount is required'],
    min: 0.01
  },
  method: {
    type: String,
    enum: ['cash', 'upi', 'card', 'bank_transfer', 'other'],
    default: 'cash'
  },
  reference: String, // transaction ID
  notes: String,
  isPartial: {
    type: Boolean,
    default: false
  },
  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  }
}, {
  timestamps: true
});

paymentSchema.index({ shop: 1, customer: 1 });
paymentSchema.index({ shop: 1, supplier: 1 });
paymentSchema.index({ shop: 1, createdAt: -1 });

export default mongoose.model('Payment', paymentSchema);
