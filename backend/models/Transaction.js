const mongoose = require('mongoose');

const transactionSchema = new mongoose.Schema(
  {
    referenceCode: {
      type: String,
      required: true,
      unique: true,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    partnerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Partner',
      default: null,
      index: true,
    },
    businessId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Business',
      default: null,
      index: true,
    },
    orderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Order',
      required: true,
      index: true,
    },
    earningId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Earnings',
      default: null,
    },
    type: {
      type: String,
      enum: ['partner_earning', 'platform_commission', 'business_charge', 'adjustment'],
      required: true,
    },
    direction: {
      type: String,
      enum: ['credit', 'debit'],
      required: true,
    },
    amount: {
      type: Number,
      required: true,
      min: 0,
    },
    currency: {
      type: String,
      default: 'INR',
    },
    description: {
      type: String,
      required: true,
      trim: true,
    },
    status: {
      type: String,
      enum: ['recorded', 'pending_settlement'],
      default: 'recorded',
    },
  },
  {
    timestamps: true,
  }
);

transactionSchema.index({ partnerId: 1, createdAt: -1 });
transactionSchema.index({ orderId: 1, type: 1 }, { unique: true });

module.exports = mongoose.model('Transaction', transactionSchema);
