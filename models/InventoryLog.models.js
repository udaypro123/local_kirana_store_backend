import mongoose from 'mongoose';

const inventoryLogSchema = new mongoose.Schema({
  shop: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Shop',
    required: true
  },
  product: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Product',
    required: true
  },
  type: {
    type: String,
    enum: ['purchase', 'sale', 'adjustment', 'return', 'damage', 'manual_add', 'manual_reduce'],
    required: true
  },
  previousStock: {
    type: Number,
    required: true
  },
  quantityChanged: {
    type: Number,
    required: true
  },
  newStock: {
    type: Number,
    required: true
  },
  reason: String,
  bill: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Bill'
  },
  supplier: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Supplier'
  },
  purchasePrice: Number,
  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  }
}, {
  timestamps: true
});

inventoryLogSchema.index({ shop: 1, product: 1 });
inventoryLogSchema.index({ shop: 1, createdAt: -1 });
inventoryLogSchema.index({ shop: 1, type: 1 });

export default mongoose.model('InventoryLog', inventoryLogSchema);
