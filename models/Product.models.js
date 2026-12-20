import mongoose from 'mongoose';

const productSchema = new mongoose.Schema({
  shop: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Shop',
    required: true
  },
  name: {
    type: String,
    required: [true, 'Product name is required'],
    trim: true,
    maxlength: 200
  },
  nameHi: {
    type: String,
    trim: true,
    maxlength: 200
  },
  subProductNames: [{
    type: String,
    trim: true,
    maxlength: 200
  }],
  category: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Category'
  },
  subcategory: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Category'
  },
  barcode: {
    type: String,
    trim: true,
    sparse: true
  },
  sku: {
    type: String,
    trim: true,
    sparse: true
  },
  hsnCode: String,
  purchasePrice: {
    type: Number,
    default: 0,
    min: 0
  },
  sellingPrice: {
    type: Number,
    required: [true, 'Selling price is required'],
    min: 0
  },
  mrp: {
    type: Number,
    min: 0
  },
  discount: {
    type: Number,
    default: 0,
    min: 0,
    max: 100
  },
  stock: {
    type: Number,
    required: true,
    default: 0,
    min: 0
  },
  minStockAlert: {
    type: Number,
    default: 10
  },
  unit: {
    type: String,
    enum: ['kg', 'g', 'litre', 'ml', 'piece', 'pack', 'dozen', 'box', 'meter'],
    default: 'piece'
  },
  expiryDate: Date,
  supplier: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Supplier'
  },
  tax: {
    type: Number,
    default: 0,
    min: 0
  },
  images: [String],
  video: String,
  description: String,
  isActive: {
    type: Boolean,
    default: true
  },
  totalSold: {
    type: Number,
    default: 0
  }
}, {
  timestamps: true
});

// Indexes for fast search
productSchema.index({ shop: 1, name: 'text', nameHi: 'text' });
productSchema.index({ shop: 1, barcode: 1 });
productSchema.index({ shop: 1, sku: 1 });
productSchema.index({ shop: 1, category: 1 });
productSchema.index({ shop: 1, stock: 1 });
productSchema.index({ shop: 1, expiryDate: 1 });

export default mongoose.model('Product', productSchema);
