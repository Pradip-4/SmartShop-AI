const mongoose = require("mongoose");

const UNITS = ["pcs", "kg", "g", "l", "ml", "pack", "box", "dozen"];

const productSchema = new mongoose.Schema(
  {
    shop: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Shop",
      required: true,
      index: true,
    },
    name: {
      type: String,
      required: [true, "Product name is required"],
      trim: true,
      maxlength: [120, "Product name cannot exceed 120 characters"],
    },
    // Optional. Empty SKU is stored as "not set" so it never clashes.
    sku: {
      type: String,
      trim: true,
      set: (v) => (v && v.trim() ? v.trim().toUpperCase() : undefined),
    },
    category: {
      type: String,
      trim: true,
      default: "General",
    },
    unit: {
      type: String,
      enum: { values: UNITS, message: "Invalid unit" },
      default: "pcs",
    },
    costPrice: {
      type: Number,
      min: [0, "Cost price cannot be negative"],
      default: 0,
    },
    sellingPrice: {
      type: Number,
      required: [true, "Selling price is required"],
      min: [0, "Selling price cannot be negative"],
    },
    stock: {
      type: Number,
      min: [0, "Stock cannot be negative"],
      default: 0,
    },
    reorderLevel: {
      type: Number,
      min: [0, "Reorder level cannot be negative"],
      default: 5,
    },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

// SKU must be unique inside one shop (only when a SKU is provided)
productSchema.index(
  { shop: 1, sku: 1 },
  { unique: true, partialFilterExpression: { sku: { $type: "string" } } }
);

module.exports = mongoose.model("Product", productSchema);
module.exports.UNITS = UNITS;