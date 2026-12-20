import mongoose from 'mongoose';

const appointmentSchema = new mongoose.Schema({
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
  customerName: {
    type: String,
    required: [true, 'Customer name is required'],
    trim: true
  },
  customerPhone: {
    type: String,
    required: [true, 'Customer phone is required'],
    match: [/^[6-9]\d{9}$/, 'Please enter a valid phone number']
  },
  service: {
    type: String,
    required: [true, 'Service is required'],
    trim: true
  },
  date: {
    type: Date,
    required: [true, 'Appointment date is required']
  },
  timeSlot: {
    type: String,
    required: [true, 'Time slot is required']
  },
  duration: {
    type: Number,
    default: 30 // minutes
  },
  price: {
    type: Number,
    default: 0
  },
  status: {
    type: String,
    enum: ['pending', 'confirmed', 'completed', 'cancelled'],
    default: 'pending'
  },
  notes: {
    type: String,
    trim: true,
    maxlength: 500
  }
}, {
  timestamps: true
});

appointmentSchema.index({ shop: 1, date: 1, timeSlot: 1 });
appointmentSchema.index({ customer: 1 });
appointmentSchema.index({ createdAt: -1, _id: -1 });

export default mongoose.model('Appointment', appointmentSchema);
