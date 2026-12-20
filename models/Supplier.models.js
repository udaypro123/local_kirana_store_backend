import mongoose from 'mongoose';

const supplierSchema = new mongoose.Schema({
  shop: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Shop',
    required: true
  },
  name: {
    type: String,
    required: [true, 'Supplier name is required'],
    trim: true,
    maxlength: 200
  },
  phone: {
    type: String,
    match: [/^[6-9]\d{9}$/, 'Please enter a valid phone number']
  },
  email: String,
  address: String,
  gstNumber: String,
  panNumber: String,
  bankDetails: {
    bankName: String,
    accountNumber: String,
    ifscCode: String
  },
  totalOutstanding: {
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

supplierSchema.index({ shop: 1, name: 1 });

export default mongoose.model('Supplier', supplierSchema);
