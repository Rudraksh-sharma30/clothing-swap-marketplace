import mongoose from 'mongoose';
import { MAX_MESSAGE_LENGTH } from '../utils/constants.js';

const messageSchema = new mongoose.Schema(
  {
    swapRequest: { type: mongoose.Schema.Types.ObjectId, ref: 'SwapRequest', required: true },
    sender: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    text: { type: String, required: true, trim: true, maxlength: MAX_MESSAGE_LENGTH },
  },
  // The creation time is stored as `timestamp` (per the data model); no updatedAt needed.
  { timestamps: { createdAt: 'timestamp', updatedAt: false } }
);

// Chat history is always read per swap request in chronological order.
messageSchema.index({ swapRequest: 1, timestamp: 1 });

messageSchema.set('toJSON', {
  transform: (_doc, ret) => {
    delete ret.__v;
    return ret;
  },
});

export const Message = mongoose.model('Message', messageSchema);
