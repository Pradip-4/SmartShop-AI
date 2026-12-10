const mongoose = require("mongoose");

// A snapshot of each product at the time of sale, so old bills never
// change when a product's name or price is edited later.
const saleItemSchema = new mongoose.Schema(
  {
    product: { type: mongoose.Schema.Types.ObjectId, ref: "Product", required: true },
    name: { type: String, required: true },
    sku: { type: String },
    unit: { type: String },
    quantity: { type: Number, required: true, min: [0.001, "Quantity must be greater than 0"] },
    unitPrice: { type: Number, required: true, min: 0 },
    costPrice: { type: Number, default: 0, min: 0 }, // used for gross margin in Phase 7
    lineTotal: { type: Number, required: true, min: 0 },
  },
  { _id: false }
);

const saleSchema = new mongoose.Schema(
  {
    shop: { type: mongoose.Schema.Types.ObjectId, ref: "Shop", required: true },
    billNumber: { type: String, required: true },
    items: {
      type: [saleItemSchema],
      validate: [(v) => v.length > 0, "A sale needs at least one item"],
    },

    subtotal: { type: Number, required: true, min: 0 },
    discountType: { type: String, enum: ["amount", "percent"], default: "amount" },
    discountValue: { type: Number, default: 0, min: 0 },
    discountAmount: { type: Number, default: 0, min: 0 },
    taxRate: { type: Number, default: 0, min: 0 },
    taxAmount: { type: Number, default: 0, min: 0 },
    total: { type: Number, required: true, min: 0 },

    paymentMethod: { type: String, enum: ["cash", "upi", "card"], default: "cash" },
    paymentStatus: { type: String, enum: ["paid", "pending"], default: "paid" },

    customerName: { type: String, trim: true, maxlength: 80 },
    customerPhone: { type: String, trim: true, maxlength: 20 },

    cashier: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    cashierName: { type: String },
    shopName: { type: String },
  },
  { timestamps: true }
);

saleSchema.index({ shop: 1, billNumber: 1 }, { unique: true });
saleSchema.index({ shop: 1, createdAt: -1 });

module.exports = mongoose.model("Sale", saleSchema);