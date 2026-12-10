const Sale = require("../models/Sale");
const { createSale } = require("../services/billingService");

// @route  POST /api/billing
exports.createSale = async (req, res) => {
  let sale;
  try {
    sale = await createSale(req.user, req.body);
  } catch (error) {
    if (error.statusCode) res.status(error.statusCode);
    throw error;
  }
  res.status(201).json({ success: true, sale });
};

// @route  GET /api/billing/:id   (used to show or reprint a receipt)
exports.getSale = async (req, res) => {
  const sale = await Sale.findOne({
    _id: req.params.id,
    shop: req.user.shop._id,
  });

  if (!sale) {
    res.status(404);
    throw new Error("Bill not found");
  }
  res.json({ success: true, sale });
};