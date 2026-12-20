import mongoose from 'mongoose';
import Shop from './Shop.models.js';

const billItemSchema = new mongoose.Schema({
  product: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Product'
  },
  name: { type: String, required: true },
  quantity: { type: Number, required: true, min: 0.01 },
  unit: { type: String, default: 'piece' },
  price: { type: Number, required: true, min: 0 },
  mrp: { type: Number, default: 0 },
  discount: { type: Number, default: 0 },
  tax: { type: Number, default: 0 },
  total: { type: Number, required: true },
  isCustomItem: { type: Boolean, default: false }
}, { _id: false });

const billSchema = new mongoose.Schema({
  shop: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Shop',
    required: true
  },
  requirement: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Requirement'
  },
  billNumber: {
    type: String,
    required: true
  },
  customer: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Customer'
  },
  customerName: String,
  customerPhone: String,
  items: [billItemSchema],
  subtotal: {
    type: Number,
    required: true,
    default: 0
  },
  discountAmount: {
    type: Number,
    default: 0
  },
  discountPercent: {
    type: Number,
    default: 0
  },
  taxAmount: {
    type: Number,
    default: 0
  },
  totalAmount: {
    type: Number,
    required: true,
    default: 0
  },
  paidAmount: {
    type: Number,
    default: 0
  },
  dueAmount: {
    type: Number,
    default: 0
  },
  paymentMethod: {
    type: String,
    enum: ['cash', 'upi', 'card', 'credit', 'split'],
    default: 'cash'
  },
  splitPayment: {
    cash: { type: Number, default: 0 },
    upi: { type: Number, default: 0 },
    card: { type: Number, default: 0 }
  },
  status: {
    type: String,
    enum: ['completed', 'pending', 'cancelled', 'refunded'],
    default: 'completed'
  },
  isCredit: {
    type: Boolean,
    default: false
  },
  notes: String,
  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },
  refundReason: String,
  returnItems: [{
    product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product' },
    name: String,
    quantity: Number,
    amount: Number,
    returnDate: { type: Date, default: Date.now }
  }]
}, {
  timestamps: true
});

// Auto-generate bill number
billSchema.pre('validate', async function() {
  if (this.isNew) {
    const count = await this.constructor.countDocuments({ shop: this.shop });
    const shop = await Shop.findById(this.shop).select('settings.invoicePrefix');
    const prefix = (shop?.settings?.invoicePrefix || 'INV').trim().toUpperCase();
    this.billNumber = `${prefix}-${String(count + 1).padStart(6, '0')}`;
  }
});

// Indexes
billSchema.index({ shop: 1, billNumber: 1 }, { unique: true });
billSchema.index({ requirement: 1 }, { unique: true, sparse: true });
billSchema.index({ shop: 1, customer: 1 });
billSchema.index({ shop: 1, createdAt: -1 });
billSchema.index({ shop: 1, status: 1 });
billSchema.index({ shop: 1, isCredit: 1 });

export default mongoose.model('Bill', billSchema);
