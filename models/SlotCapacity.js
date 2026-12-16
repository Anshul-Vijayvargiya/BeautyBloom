const mongoose = require('mongoose');

const slotCapacitySchema = new mongoose.Schema({
  date: { type: String, required: true },
  time: { type: String, required: true },
  bookedCount: { type: Number, required: true, min: 0, default: 0 }
}, { timestamps: true });

slotCapacitySchema.index({ date: 1, time: 1 }, { unique: true });
module.exports = mongoose.model('SlotCapacity', slotCapacitySchema);
