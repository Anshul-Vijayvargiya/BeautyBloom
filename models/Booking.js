const mongoose = require('mongoose');

const bookingSchema = new mongoose.Schema({
  bookingId: { type: String, required: true, unique: true, index: true },
  serviceId: { type: String, required: true, trim: true },
  date: { type: String, required: true, match: /^\\d{4}-\\d{2}-\\d{2}$/ },
  time: { type: String, required: true },
  user: {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    email: { type: String, trim: true, lowercase: true, default: '' },
    phone: { type: String, required: true, trim: true },
    notes: { type: String, trim: true, maxlength: 500, default: '' }
  },
  whatsappOptIn: { type: Boolean, default: false },
  status: { type: String, enum: ['confirmed', 'cancelled'], default: 'confirmed' }
}, { timestamps: true });

bookingSchema.index({ date: 1, time: 1 });
module.exports = mongoose.model('Booking', bookingSchema);
