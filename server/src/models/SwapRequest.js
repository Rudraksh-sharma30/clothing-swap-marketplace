import mongoose from 'mongoose';
import { SWAP_STATUSES } from '../utils/constants.js';

const { ObjectId } = mongoose.Schema.Types;

const swapRequestSchema = new mongoose.Schema(
  {
    fromUser: { type: ObjectId, ref: 'User', required: true, index: true },
    toUser: { type: ObjectId, ref: 'User', required: true, index: true },
    offeredItem: { type: ObjectId, ref: 'Listing', required: true },
    requestedItem: { type: ObjectId, ref: 'Listing', required: true },
    status: { type: String, enum: SWAP_STATUSES, default: 'Pending', index: true },
    // Users who clicked "Confirm Swap Agreement". Completed once BOTH parties are in here.
    confirmedBy: [{ type: ObjectId, ref: 'User' }],
    // Free-text history/notes (seed data narrative, or system notes such as auto-rejection reasons).
    notes: { type: String, default: '', maxlength: 1000 },
    // Dispute handling — either party can flag; an admin resolves.
    dispute: {
      raised: { type: Boolean, default: false },
      raisedBy: { type: ObjectId, ref: 'User' },
      reason: { type: String, default: '', maxlength: 500 },
      raisedAt: Date,
      resolved: { type: Boolean, default: false },
      resolution: { type: String, default: '', maxlength: 500 },
      resolvedAt: Date,
    },
    completedAt: Date,
  },
  { timestamps: true }
);

swapRequestSchema.set('toJSON', {
  transform: (_doc, ret) => {
    delete ret.__v;
    return ret;
  },
});

export const SwapRequest = mongoose.model('SwapRequest', swapRequestSchema);
