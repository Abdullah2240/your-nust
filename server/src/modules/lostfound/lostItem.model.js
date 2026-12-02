import mongoose from 'mongoose';
import { baseSchemaOptions } from '../../lib/schema.js';
import { LOST_CATEGORIES } from '../../lib/constants.js';

const lostItemSchema = new mongoose.Schema(
  {
    type: { type: String, enum: ['Lost', 'Found'], required: true },
    itemName: { type: String, required: true, trim: true, maxlength: 80 },
    description: { type: String, default: '', trim: true, maxlength: 1000 },
    category: { type: String, enum: LOST_CATEGORIES, required: true },
    location: { type: String, required: true, trim: true, maxlength: 120 },
    // When it was lost or found. Never in the future (checked in the validation schema).
    date: { type: Date, required: true },
    imageUrl: { type: String, default: '' },
    // The detail shared with a claimer once the poster accepts. The value itself never leaves the server.
    contactMethod: { type: String, enum: ['email', 'phone'], default: 'email' },
    status: { type: String, enum: ['Open', 'Resolved'], default: 'Open' },
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    isRemoved: { type: Boolean, default: false },
  },
  baseSchemaOptions,
);

// Used by reports, requests and notifications (shared contract 4.4).
lostItemSchema.virtual('displayTitle').get(function displayTitle() {
  return this.itemName;
});

lostItemSchema.index({ isRemoved: 1, status: 1, createdAt: -1 });
lostItemSchema.index({ itemName: 'text', description: 'text' });

export const LostItem = mongoose.models.LostItem || mongoose.model('LostItem', lostItemSchema);
