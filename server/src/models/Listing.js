import mongoose from 'mongoose';
import { CLOTHING_TYPES, CONDITIONS, GENDERS, LISTING_STATUSES } from '../utils/constants.js';

const listingSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 100 },
    description: { type: String, default: '', trim: true, maxlength: 1000 },
    clothingType: { type: String, required: true, enum: CLOTHING_TYPES },
    brand: { type: String, required: true, trim: true },
    size: { type: String, required: true, trim: true },
    gender: { type: String, required: true, enum: GENDERS },
    condition: { type: String, required: true, enum: CONDITIONS },
    // Computed server-side by the shared swap value calculator; never trusted from clients.
    estimatedSwapValue: { type: Number, required: true, min: 0 },
    // Cloudinary (or, for seed data, Unsplash) image URLs.
    images: {
      type: [String],
      validate: { validator: (v) => Array.isArray(v) && v.length > 0, message: 'At least one image is required' },
    },
    // Cloudinary public ids, parallel to `images` (null for non-Cloudinary URLs). Internal only.
    imagePublicIds: { type: [String], default: [], select: false },
    city: { type: String, required: true, trim: true },
    area: { type: String, required: true, trim: true },
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    status: { type: String, enum: LISTING_STATUSES, default: 'Available', index: true },
  },
  { timestamps: true }
);

// Supports the common browse query: Available listings filtered by city/type/condition, newest first.
listingSchema.index({ status: 1, city: 1, clothingType: 1, condition: 1, createdAt: -1 });

listingSchema.set('toJSON', {
  transform: (_doc, ret) => {
    delete ret.imagePublicIds;
    delete ret.__v;
    return ret;
  },
});

export const Listing = mongoose.model('Listing', listingSchema);
