import mongoose from 'mongoose';

const blacklistedTokenSchema = new mongoose.Schema({
  tokenHash: {
    type: String,
    required: true,
    unique: true
  },
  expiresAt: {
    type: Date,
    required: true,
    expires: 0
  }
}, {
  timestamps: true
});

export default mongoose.model('BlacklistedToken', blacklistedTokenSchema);
