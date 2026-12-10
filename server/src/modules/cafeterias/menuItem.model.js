import mongoose from 'mongoose';
import { baseSchemaOptions } from '../../lib/schema.js';
import { CAFETERIAS, FOOD_CATEGORIES } from '../../lib/constants.js';

const menuItemSchema = new mongoose.Schema(
  {
    cafeteria: { type: String, enum: CAFETERIAS, required: true },
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 60 },
    // Lowercased copy of the name so "Chai" and "chai" count as the same dish (unique per cafeteria).
    nameKey: { type: String, required: true },
    category: { type: String, enum: FOOD_CATEGORIES, required: true },
    // A market-rate dish (bottled drinks and the like) has no fixed price; every other dish needs one.
    marketRate: { type: Boolean, default: false },
    price: {
      type: Number, default: null, min: 1, max: 100000,
      required: [function needsPrice() { return !this.marketRate; }, 'Enter a price, or mark the dish as market rate'],
    },
    isAvailable: { type: Boolean, default: true },
  },
  baseSchemaOptions,
);

menuItemSchema.pre('validate', function setNameKey() {
  if (this.name) this.nameKey = this.name.toLowerCase().trim();
});

menuItemSchema.index({ cafeteria: 1, nameKey: 1 }, { unique: true });
menuItemSchema.index({ cafeteria: 1, isAvailable: 1, price: 1 });

export const MenuItem = mongoose.models.MenuItem || mongoose.model('MenuItem', menuItemSchema);
