const mongoose = require("mongoose");
const Product = require("../models/Product");
const Sale = require("../models/Sale");
const StockMovement = require("../models/StockMovement");
const generateBillNumber = require("../utils/generateBillNumber");

const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;
const round3 = (n) => Math.round((n + Number.EPSILON) * 1000) / 1000;

// Error that carries an HTTP status for the controller
const fail = (statusCode, message) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

function calculateTotals(lines, discountType, discountValue, taxRate) {
  const subtotal = round2(lines.reduce((sum, l) => sum + l.lineTotal, 0));

  let discountAmount =
    discountType === "percent" ? (subtotal * discountValue) / 100 : discountValue;
  discountAmount = round2(Math.min(Math.max(discountAmount, 0), subtotal));

  const taxable = subtotal - discountAmount;
  const taxAmount = round2((taxable * taxRate) / 100);
  const total = round2(taxable + taxAmount);

  return { subtotal, discountAmount, taxAmount, total };
}

async function createSale(user, payload) {
  const {
    items,
    discountType = "amount",
    discountValue = 0,
    taxRate = 0,
    paymentMethod = "cash",
    paymentStatus = "paid",
    customerName,
    customerPhone,
  } = payload;

  const discount = Number(discountValue) || 0;
  const tax = Number(taxRate) || 0;

  if (discountType === "percent" && discount > 100) {
    throw fail(400, "Discount percent cannot exceed 100");
  }

  // Merge duplicate products into one line
  const wanted = new Map();
  for (const item of items) {
    const qty = Number(item.quantity);
    if (!Number.isFinite(qty) || qty <= 0) throw fail(400, "Invalid quantity in cart");
    const id = String(item.productId);
    wanted.set(id, (wanted.get(id) || 0) + qty);
  }

  const shopId = user.shop._id;
  const session = await mongoose.startSession();
  let sale;

  try {
    // Everything inside succeeds together or is rolled back together
    await session.withTransaction(async () => {
      const products = await Product.find({
        _id: { $in: [...wanted.keys()] },
        shop: shopId, // a shop can only sell its own products
      }).session(session);

      const byId = new Map(products.map((p) => [p._id.toString(), p]));
      const lines = [];
      const movements = [];

      for (const [id, qty] of wanted) {
        const product = byId.get(id);
        if (!product) throw fail(404, "A product in the cart was not found");
        if (!product.isActive) throw fail(400, `${product.name} is deactivated`);

        // Deduct stock only if enough is left (safe even with two cashiers at once)
        const result = await Product.updateOne(
          { _id: product._id, shop: shopId, stock: { $gte: qty } },
          { $inc: { stock: -qty } },
          { session }
        );
        if (result.modifiedCount === 0) {
          throw fail(400, `Not enough stock for ${product.name}. Available: ${product.stock}`);
        }

        lines.push({
          product: product._id,
          name: product.name,
          sku: product.sku,
          unit: product.unit,
          quantity: qty,
          unitPrice: product.sellingPrice, // price comes from the database
          costPrice: product.costPrice,
          lineTotal: round2(product.sellingPrice * qty),
        });

        movements.push({
          shop: shopId,
          product: product._id,
          productName: product.name,
          type: "sale",
          quantityChange: -qty,
          stockBefore: product.stock,
          stockAfter: round3(product.stock - qty),
          createdBy: user._id,
          createdByName: user.name,
        });
      }

      const totals = calculateTotals(lines, discountType, discount, tax);
      const billNumber = await generateBillNumber(shopId, session);

      const [created] = await Sale.create(
        [
          {
            shop: shopId,
            billNumber,
            items: lines,
            ...totals,
            discountType,
            discountValue: discount,
            taxRate: tax,
            paymentMethod,
            paymentStatus,
            customerName,
            customerPhone,
            cashier: user._id,
            cashierName: user.name,
            shopName: user.shop.name,
          },
        ],
        { session }
      );
      sale = created;

      // Stock history for this bill
      await StockMovement.insertMany(
        movements.map((m) => ({ ...m, reference: billNumber })),
        { session }
      );
    });
  } finally {
    await session.endSession();
  }

  return sale;
}

module.exports = { createSale, calculateTotals };