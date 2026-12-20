import mongoose from 'mongoose';

const communicationMessageSchema = new mongoose.Schema({
  requirement: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Requirement',
    required: true
  },
  shop: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Shop',
    required: true
  },
  customer: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  sender: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  senderName: { type: String, required: true, maxlength: 100 },
  senderRole: {
    type: String,
    enum: ['customer', 'shopOwner'],
    required: true
  },
  message: { type: String, required: true, trim: true, maxlength: 2000 }
}, { timestamps: true });

communicationMessageSchema.index({ requirement: 1, createdAt: -1 });

export default mongoose.model('CommunicationMessage', communicationMessageSchema);
