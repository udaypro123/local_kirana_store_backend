import mongoose from 'mongoose';

const mediaSchema = new mongoose.Schema({
  shop: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Shop',
    default: null
  },
  type: {
    type: String,
    enum: ['image', 'video'],
    required: true
  },
  category: {
    type: String,
    enum: ['product', 'shop_banner', 'shop_logo', 'shop_video', 'general'],
    default: 'general'
  },
  url: {
    type: String,
    required: true
  },
  cloudinaryPublicId: String,
  cloudinaryResourceType: {
    type: String,
    enum: ['image', 'video', 'raw'],
    default: 'image'
  },
  filename: String,
  originalName: String,
  size: Number, // in bytes
  mimeType: String,
  linkedTo: {
    model: { type: String, enum: ['Product', 'Shop'] },
    id: mongoose.Schema.Types.ObjectId
  },
  uploadedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  }
}, {
  timestamps: true
});

mediaSchema.index({ shop: 1, category: 1 });

export default mongoose.model('Media', mediaSchema);
