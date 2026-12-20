import mongoose from 'mongoose';

const categorySchema = new mongoose.Schema({
  shop: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Shop',
    required: true
  },
  name: {
    type: String,
    required: [true, 'Category name is required'],
    trim: true,
    maxlength: 100
  },
  nameHi: {
    type: String,
    trim: true,
    maxlength: 100
  },
  parent: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Category',
    default: null
  },
  image: String,
  isActive: {
    type: Boolean,
    default: true
  },
  sortOrder: {
    type: Number,
    default: 0
  }
}, {
  timestamps: true
});

// Index for fast lookup
categorySchema.index({ shop: 1, name: 1 }, { unique: true });
categorySchema.index({ shop: 1, parent: 1 });

export default mongoose.model('Category', categorySchema);
