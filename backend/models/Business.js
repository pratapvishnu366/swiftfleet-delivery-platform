const mongoose = require('mongoose');

const businessSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
    },
    companyName: {
      type: String,
      required: [true, 'Company name is required'],
      trim: true,
      minlength: 2,
      maxlength: 140,
    },
    contactPerson: {
      type: String,
      required: [true, 'Contact person is required'],
      trim: true,
      maxlength: 100,
    },
    businessCategory: {
      type: String,
      enum: ['ecommerce', 'food_beverage', 'pharmacy', 'grocery', 'retail', 'documents', 'logistics', 'other'],
      default: 'retail',
    },
    gstNumber: {
      type: String,
      trim: true,
      uppercase: true,
      default: '',
    },
    address: {
      type: String,
      required: [true, 'Business address is required'],
      trim: true,
      maxlength: 300,
    },
    city: {
      type: String,
      trim: true,
      default: 'Bengaluru',
    },
    defaultPickupLocation: {
      type: {
        type: String,
        enum: ['Point'],
      },
      coordinates: {
        type: [Number], // [longitude, latitude]
      },
    },
    totalOrders: {
      type: Number,
      default: 0,
      min: 0,
    },
    completedOrders: {
      type: Number,
      default: 0,
      min: 0,
    },
  },
  {
    timestamps: true,
  }
);

businessSchema.index({ defaultPickupLocation: '2dsphere' }, { sparse: true });

module.exports = mongoose.model('Business', businessSchema);
