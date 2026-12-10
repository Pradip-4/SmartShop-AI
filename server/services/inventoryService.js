const mongoose = require("mongoose");
const Product = require("../models/Product");
const StockMovement = require("../models/StockMovement");

const round3 = (n) => Math.round((n + Number.EPSILON) * 1000) / 1000;

const fail = (statusCode, message) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

// Records one stock movement and updates the product stock in one transaction.
//   purchase   -> adds `quantity`
//   return     -> adds `quantity` (customer return)
//   damage     -> removes `quantity`
//   adjustment -> sets stock to the counted `newStock`
async function recordMovement(user, payload) {
  const {
    productId,
    type,
    quantity,
    newStock,
    note,
    reference,
    supplier,
    unitCost,
    updateCostPrice,
  } = payload;

  const shopId = user.shop._id;
  const session = await mongoose.startSession();
  let movement;

  try {
    await session.withTransaction(async () => {
      const product = await Product.findOne({ _id: productId, shop: shopId }).session(session);
      if (!product) throw fail(404, "Product not found");

      const before = product.stock;
      let change;

      if (type === "purchase" || type === "return") change = round3(Number(quantity));
      else if (type === "damage") change = -round3(Number(quantity));
      else if (type === "adjustment") change = round3(Number(newStock) - before);
      else throw fail(400, "Invalid movement type");

      if ((type === "damage" || type === "adjustment") && !(note && note.trim())) {
        throw fail(400, "Please enter a reason");
      }
      if (change === 0) throw fail(400, "Counted stock is the same as the current stock");

      const after = round3(before + change);
      if (after < 0) throw fail(400, `Not enough stock. Available: ${before} ${product.unit}`);

      const update = { stock: after };
      if (type === "purchase" && unitCost !== undefined && updateCostPrice) {
        update.costPrice = Number(unitCost);
      }
      await Product.updateOne({ _id: product._id, shop: shopId }, { $set: update }, { session });

      const [created] = await StockMovement.create(
        [
          {
            shop: shopId,
            product: product._id,
            productName: product.name,
            type,
            quantityChange: change,
            stockBefore: before,
            stockAfter: after,
            unitCost: type === "purchase" && unitCost !== undefined ? Number(unitCost) : undefined,
            supplier: type === "purchase" ? supplier : undefined,
            reference,
            note,
            createdBy: user._id,
            createdByName: user.name,
          },
        ],
        { session }
      );
      movement = created;
    });
  } finally {
    await session.endSession();
  }

  return movement;
}

module.exports = { recordMovement };