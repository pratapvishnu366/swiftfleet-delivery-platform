const mongoose = require('mongoose');

const earningsSchema = new mongoose.Schema(
  {
    partnerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Partner',
      required: true,
      index: true,
    },
    partnerUserId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    orderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Order',
      required: true,
      unique: true, // Guarantees earnings are recorded strictly once per completed order
    },
    orderCode: {
      type: String,
      required: true,
    },
    deliveryFee: {
      type: Number,
      required: true,
      min: 0,
    },
    platformCommission: {
      type: Number,
      required: true,
      min: 0,
    },
    netEarning: {
      type: Number,
      required: true,
      min: 0,
    },
    distanceKm: {
      type: Number,
      default: 0,
    },
    currency: {
      type: String,
      default: 'INR',
    },
    ledgerStatus: {
      type: String,
      enum: ['recorded', 'pending_settlement'],
      default: 'recorded',
    },
    earnedAt: {
      type: Date,
      default: Date.now,
      index: true,
    },
  },
  {
    timestamps: true,
  }
);

earningsSchema.index({ partnerId: 1, earnedAt: -1 });

module.exports = mongoose.model('Earnings', earningsSchema);
