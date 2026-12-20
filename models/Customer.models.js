import mongoose from 'mongoose';

const customerSchema = new mongoose.Schema({
  shop: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Shop',
    required: true
  },
  name: {
    type: String,
    required: [true, 'Customer name is required'],
    trim: true,
    maxlength: 100
  },
  phone: {
    type: String,
    required: [true, 'Phone number is required'],
    match: [/^[6-9]\d{9}$/, 'Please enter a valid phone number']
  },
  address: String,
  notes: String,
  creditLimit: {
    type: Number,
    default: 5000,
    min: 0
  },
  totalCredit: {
    type: Number,
    default: 0,
    min: 0
  },
  loyaltyPoints: {
    type: Number,
    default: 0
  },
  totalPurchases: {
    type: Number,
    default: 0
  },
  isActive: {
    type: Boolean,
    default: true
  }
}, {
  timestamps: true
});

customerSchema.index({ shop: 1, phone: 1 }, { unique: true });
customerSchema.index({ shop: 1, name: 'text' });

export default mongoose.model('Customer', customerSchema);
