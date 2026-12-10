const mongoose = require("mongoose");

const MOVEMENT_TYPES = ["opening", "purchase", "sale", "return", "damage", "adjustment"];

const stockMovementSchema = new mongoose.Schema(
  {
    shop: { type: mongoose.Schema.Types.ObjectId, ref: "Shop", required: true },
    product: { type: mongoose.Schema.Types.ObjectId, ref: "Product", required: true },
    productName: { type: String, required: true }, // snapshot, survives renames

    type: { type: String, enum: MOVEMENT_TYPES, required: true },

    // Positive = stock added, negative = stock removed
    quantityChange: { type: Number, required: true },
    stockBefore: { type: Number, required: true },
    stockAfter: { type: Number, required: true },

    unitCost: { type: Number, min: 0 }, // purchases only
    supplier: { type: String, trim: true, maxlength: 80 },
    reference: { type: String, trim: true, maxlength: 60 }, // bill number or invoice number
    note: { type: String, trim: true, maxlength: 200 },

    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    createdByName: { type: String },
  },
  { timestamps: true }
);

stockMovementSchema.index({ shop: 1, createdAt: -1 });
stockMovementSchema.index({ shop: 1, product: 1, createdAt: -1 });

module.exports = mongoose.model("StockMovement", stockMovementSchema);
module.exports.MOVEMENT_TYPES = MOVEMENT_TYPES;