import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import crypto from 'node:crypto';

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

const addressSchema = new mongoose.Schema({
  street: { type: String, trim: true, maxlength: 200 },
  city: { type: String, trim: true, maxlength: 100 },
  state: { type: String, trim: true, maxlength: 100 },
  pincode: {
    type: String,
    trim: true,
    validate: {
      validator: value => !value || /^\d{6}$/.test(value),
      message: 'Pincode must be 6 digits'
    }
  }
}, { _id: false });

const userSchema = new mongoose.Schema({
  name: {
    type: String,
    required: [true, 'Name is required'],
    trim: true,
    maxlength: 100
  },
  phone: {
    type: String,
    required: [true, 'Phone number is required'],
    unique: true,
    match: [/^[6-9]\d{9}$/, 'Please enter a valid 10-digit Indian mobile number']
  },
  email: {
    type: String,
    trim: true,
    lowercase: true,
    sparse: true
  },
  password: {
    type: String,
    required: [true, 'Password is required'],
    minlength: 6,
    select: false
  },
  role: {
    type: String,
    enum: ['admin', 'shopOwner', 'staff', 'customer'],
    default: 'customer'
  },
  permissions: [{
    type: String,
    enum: ['billing', 'inventory', 'reports', 'customers', 'products', 'settings']
  }],
  shop: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Shop'
  },
  location: { type: locationSchema, default: undefined },
  address: { type: addressSchema, default: undefined },
  supplierProfile: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Supplier'
  },
  isActive: {
    type: Boolean,
    default: true
  },
  lastLogin: Date,
  otp: {
    code: String,
    expiresAt: Date,
    attempts: { type: Number, default: 0 }
  },
  refreshToken: String,
  tokenVersion: {
    type: Number,
    default: 0,
    select: false
  }
}, {
  timestamps: true
});

userSchema.index({ role: 1, createdAt: -1, _id: -1 });
userSchema.index({ role: 1, isActive: 1 });
userSchema.index({ role: 1, lastLogin: -1, _id: -1 });

// Hash password before save
userSchema.pre('save', async function(next) {
  if (!this.isModified('password')) return next();
  const salt = await bcrypt.genSalt(12);
  this.password = await bcrypt.hash(this.password, salt);
  next();
});

// Compare password
userSchema.methods.matchPassword = async function(enteredPassword) {
  return await bcrypt.compare(enteredPassword, this.password);
};

// Generate JWT
userSchema.methods.generateToken = function() {
  return jwt.sign(
    {
      id: this._id,
      role: this.role,
      shop: this.shop,
      tokenVersion: this.tokenVersion || 0
    },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRE || '7d' }
  );
};

// Generate OTP
userSchema.methods.generateOTP = function() {
  const otp = crypto.randomInt(100000, 1000000).toString();
  this.otp = {
    code: crypto.createHmac('sha256', process.env.JWT_SECRET).update(otp).digest('hex'),
    expiresAt: new Date(Date.now() + 10 * 60 * 1000),
    attempts: 0
  };
  return otp;
};

userSchema.methods.verifyOTP = function(otp) {
  if (typeof otp !== 'string' || !this.otp?.code) return false;
  const expected = Buffer.from(this.otp.code, 'hex');
  const actual = crypto.createHmac('sha256', process.env.JWT_SECRET).update(otp).digest();
  return expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
};

export default mongoose.model('User', userSchema);
