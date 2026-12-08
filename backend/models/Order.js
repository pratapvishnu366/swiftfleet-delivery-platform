const mongoose = require('mongoose');
const { ORDER_STATUS } = require('../utils/orderLifecycle');

const pointSchema = new mongoose.Schema(
  {
    type: {
      type: String,
      enum: ['Point'],
      required: true,
      default: 'Point',
    },
    coordinates: {
      type: [Number], // [lng, lat]
      required: true,
      validate: {
        validator: (arr) => Array.isArray(arr) && arr.length === 2 && arr.every(Number.isFinite),
        message: 'Coordinates must be a valid [longitude, latitude] array',
      },
    },
  },
  { _id: false }
);

const orderSchema = new mongoose.Schema(
  {
    orderCode: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    businessId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Business',
      required: true,
      index: true,
    },
    businessUserId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    assignedPartnerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Partner',
      default: null,
      index: true,
    },
    assignedPartnerUserId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      index: true,
    },
    pickup: {
      address: { type: String, required: true, trim: true },
      landmark: { type: String, trim: true, default: '' },
      contactName: { type: String, trim: true, default: '' },
      contactPhone: { type: String, trim: true, default: '' },
      location: { type: pointSchema, required: true },
    },
    drop: {
      address: { type: String, required: true, trim: true },
      landmark: { type: String, trim: true, default: '' },
      location: { type: pointSchema, required: true },
    },
    recipient: {
      name: { type: String, required: true, trim: true },
      phone: { type: String, required: true, trim: true },
      email: { type: String, trim: true, default: '' },
    },
    packageDetails: {
      description: { type: String, required: true, trim: true, maxlength: 500 },
      category: {
        type: String,
        enum: ['parcel', 'food', 'medicine', 'grocery', 'documents', 'electronics', 'other'],
        default: 'parcel',
      },
      weightKg: { type: Number, default: 1, min: 0.1, max: 50 },
      fragile: { type: Boolean, default: false },
      declaredValue: { type: Number, default: 0, min: 0 },
    },
    deliveryInstructions: {
      type: String,
      trim: true,
      maxlength: 500,
      default: '',
    },
    priority: {
      type: String,
      enum: ['standard', 'express', 'urgent'],
      default: 'standard',
    },
    distanceKm: {
      type: Number,
      required: true,
      min: 0,
    },
    estimatedMinutes: {
      type: Number,
      required: true,
      min: 1,
    },
    deliveryFee: {
      type: Number,
      required: true,
      min: 1,
    },
    platformCommission: {
      type: Number,
      required: true,
      min: 0,
    },
    partnerPayout: {
      type: Number,
      required: true,
      min: 0,
    },
    status: {
      type: String,
      enum: Object.values(ORDER_STATUS),
      default: ORDER_STATUS.CREATED,
      index: true,
    },
    matching: {
      mode: { type: String, enum: ['auto', 'manual'], default: 'auto' },
      searchRadiusKm: { type: Number, default: 15 },
      maxAttempts: { type: Number, default: 5 },
      attempts: { type: Number, default: 0 },
      currentOfferPartnerId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Partner',
        default: null,
        index: true,
      },
      offerSentAt: { type: Date, default: null },
      offerExpiresAt: { type: Date, default: null },
      attemptedPartnerIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Partner' }],
      rejectedPartnerIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Partner' }],
      partnerDistanceToPickupKm: { type: Number, default: null },
    },
    timestampsLog: {
      assignedAt: { type: Date, default: null },
      pickedUpAt: { type: Date, default: null },
      inTransitAt: { type: Date, default: null },
      deliveredAt: { type: Date, default: null },
      cancelledAt: { type: Date, default: null },
    },
    deliveryConfirmation: {
      notes: { type: String, default: '' },
      recipientReceivedBy: { type: String, default: '' },
      confirmedAt: { type: Date, default: null },
    },
    cancellation: {
      reason: { type: String, default: '' },
      cancelledByUserId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
      cancelledByRole: { type: String, default: '' },
    },
    hasReview: {
      type: Boolean,
      default: false,
    },
  },
  {
    timestamps: true,
  }
);

orderSchema.index({ 'pickup.location': '2dsphere' });
orderSchema.index({ 'drop.location': '2dsphere' });
orderSchema.index({ status: 1, createdAt: -1 });
orderSchema.index({ businessId: 1, status: 1, createdAt: -1 });
orderSchema.index({ assignedPartnerId: 1, status: 1, createdAt: -1 });

module.exports = mongoose.model('Order', orderSchema);
