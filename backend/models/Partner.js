const mongoose = require('mongoose');

const documentSchema = new mongoose.Schema(
  {
    docType: {
      type: String,
      enum: ['government_id', 'driving_license', 'vehicle_rc', 'profile_photo'],
      required: true,
    },
    url: { type: String, required: true },
    publicId: { type: String, required: true },
    storage: { type: String, enum: ['cloudinary', 'local_private'], default: 'local_private' },
    originalName: { type: String, default: '' },
    mimeType: { type: String, default: '' },
    sizeBytes: { type: Number, default: 0 },
    uploadedAt: { type: Date, default: Date.now },
  },
  { _id: true }
);

const partnerSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
    },
    address: {
      type: String,
      required: [true, 'Address is required'],
      trim: true,
      maxlength: 300,
    },
    city: {
      type: String,
      trim: true,
      default: 'Bengaluru',
    },
    dateOfBirth: {
      type: Date,
      required: [true, 'Date of birth is required for adult eligibility verification'],
    },
    vehicleType: {
      type: String,
      enum: ['bike', 'scooter', 'ev_bike', 'van', 'cycle'],
      default: 'bike',
    },
    vehicleNumber: {
      type: String,
      trim: true,
      uppercase: true,
      default: '',
    },
    licenseNumber: {
      type: String,
      trim: true,
      uppercase: true,
      default: '',
    },
    idProofType: {
      type: String,
      enum: ['aadhaar', 'pan', 'passport', 'driving_license', 'voter_id'],
      default: 'driving_license',
    },
    idProofNumber: {
      type: String,
      trim: true,
      default: '',
    },
    documents: [documentSchema],
    verificationStatus: {
      type: String,
      enum: ['pending', 'under_review', 'approved', 'rejected'],
      default: 'pending',
    },
    verificationRejectionReason: {
      type: String,
      default: '',
    },
    verifiedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    verifiedAt: {
      type: Date,
      default: null,
    },
    isOnline: {
      type: Boolean,
      default: false,
    },
    isAvailable: {
      type: Boolean,
      default: false,
    },
    currentOrderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Order',
      default: null,
    },
    lastKnownLocation: {
      type: {
        type: String,
        enum: ['Point'],
      },
      coordinates: {
        type: [Number], // [longitude, latitude]
      },
    },
    locationUpdatedAt: {
      type: Date,
      default: null,
    },
    ratingAverage: {
      type: Number,
      default: 0,
      min: 0,
      max: 5,
    },
    ratingCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    completedDeliveries: {
      type: Number,
      default: 0,
      min: 0,
    },
    cancelledDeliveries: {
      type: Number,
      default: 0,
      min: 0,
    },
    totalEarnings: {
      type: Number,
      default: 0,
      min: 0,
    },
  },
  {
    timestamps: true,
  }
);

partnerSchema.index({ lastKnownLocation: '2dsphere' }, { sparse: true });
partnerSchema.index({ verificationStatus: 1, isOnline: 1, isAvailable: 1, currentOrderId: 1 });

module.exports = mongoose.model('Partner', partnerSchema);
