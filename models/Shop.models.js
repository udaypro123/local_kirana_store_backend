import mongoose from 'mongoose';

const locationSchema = new mongoose.Schema({
  type: {
    type: String,
    enum: ['Point'],
    required: true
  },
  coordinates: {
    type: [Number],
    required: true,
    validate: {
      validator: (coordinates) => coordinates.length === 2 &&
        Number.isFinite(coordinates[0]) &&
        Number.isFinite(coordinates[1]) &&
        coordinates[0] >= -180 && coordinates[0] <= 180 &&
        coordinates[1] >= -90 && coordinates[1] <= 90,
      message: 'Location must contain valid longitude and latitude coordinates'
    }
  }
}, { _id: false });

const shopSchema = new mongoose.Schema({
  owner: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  blockedUsers: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  }],
  businessCategory: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'BusinessCategory'
  },
  name: {
    type: String,
    required: [true, 'Shop name is required'],
    trim: true,
    maxlength: 200
  },
  logo: String,
  bannerImage: String,
  introVideo: String,
  address: {
    street: String,
    city: String,
    state: String,
    pincode: {
      type: String,
      match: [/^\d{6}$/, 'Please enter a valid 6-digit pincode']
    }
  },
  location: { type: locationSchema, default: undefined },
  phone: {
    type: String,
    match: [/^[6-9]\d{9}$/, 'Please enter a valid phone number']
  },
  gstNumber: {
    type: String,
    match: [/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/, 'Please enter a valid GST number']
  },
  panNumber: String,
  upiId: String,
  bankDetails: {
    bankName: String,
    accountNumber: String,
    ifscCode: String,
    accountHolder: String
  },
  timing: {
    openTime: String,  // "09:00"
    closeTime: String, // "21:00"
    offDays: [String]  // ["Sunday"]
  },
  deliveryRadius: Number, // in km
  services: [{
    name: { type: String, required: true },
    price: { type: Number, default: 0 },
    duration: { type: Number, default: 30 }, // minutes
    isActive: { type: Boolean, default: true }
  }],
  settings: {
    defaultTax: { type: Number, default: 0 },
    currency: { type: String, default: 'INR' },
    language: { type: String, enum: ['hi', 'en'], default: 'en' },
    invoicePrefix: { type: String, default: 'INV' },
    darkMode: { type: Boolean, default: false },
    autoReminder: { type: Boolean, default: true },
    lowStockThreshold: { type: Number, default: 10 }
  },
  subscription: {
    plan: { type: String, enum: ['free', 'basic', 'pro'], default: 'free' },
    expiresAt: Date,
    isActive: { type: Boolean, default: true }
  },
  isActive: {
    type: Boolean,
    default: true
  }
}, {
  timestamps: true
});

shopSchema.index({ location: '2dsphere' });

export default mongoose.model('Shop', shopSchema);
