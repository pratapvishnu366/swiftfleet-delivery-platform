const mongoose = require('mongoose');

const partnerLocationSchema = new mongoose.Schema(
  {
    partnerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Partner',
      required: true,
      index: true,
    },
    orderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Order',
      default: null,
      index: true,
    },
    location: {
      type: {
        type: String,
        enum: ['Point'],
        required: true,
        default: 'Point',
      },
      coordinates: {
        type: [Number], // [lng, lat]
        required: true,
      },
    },
    heading: {
      type: Number,
      default: 0,
    },
    speedKmh: {
      type: Number,
      default: 0,
    },
    accuracyMeters: {
      type: Number,
      default: 10,
    },
    isActiveDelivery: {
      type: Boolean,
      default: false,
    },
    recordedAt: {
      type: Date,
      default: Date.now,
      index: true,
    },
  },
  {
    timestamps: true,
  }
);

partnerLocationSchema.index({ location: '2dsphere' });
partnerLocationSchema.index({ partnerId: 1, recordedAt: -1 });

module.exports = mongoose.model('PartnerLocation', partnerLocationSchema);
