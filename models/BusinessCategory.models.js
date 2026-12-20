import mongoose from 'mongoose';

const businessCategorySchema = new mongoose.Schema({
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
  slug: {
    type: String,
    required: true,
    unique: true,
    lowercase: true,
    trim: true
  },
  icon: {
    type: String,
    default: 'Store'
  },
  description: {
    type: String,
    trim: true,
    maxlength: 500
  },
  descriptionHi: {
    type: String,
    trim: true,
    maxlength: 500
  },
  hasAppointment: {
    type: Boolean,
    default: false
  },
  isActive: {
    type: Boolean,
    default: true
  },
  sortOrder: {
    type: Number,
    default: 0
  },
  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  }
}, {
  timestamps: true
});

export default mongoose.model('BusinessCategory', businessCategorySchema);
