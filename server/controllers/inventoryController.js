const StockMovement = require("../models/StockMovement");
const { recordMovement } = require("../services/inventoryService");

const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// @route  POST /api/inventory/movements   (owner)
exports.createMovement = async (req, res) => {
  let movement;
  try {
    movement = await recordMovement(req.user, req.body);
  } catch (error) {
    if (error.statusCode) res.status(error.statusCode);
    throw error;
  }
  res.status(201).json({ success: true, movement });
};

// @route  GET /api/inventory/movements?type=&productId=&search=&page=&limit=
exports.getMovements = async (req, res) => {
  const { type, productId, search, page, limit } = req.query;

  const filter = { shop: req.user.shop._id };
  if (type) filter.type = type;
  if (productId) filter.product = productId;
  if (search && search.trim()) {
    filter.productName = new RegExp(escapeRegex(search.trim()), "i");
  }

  const pageNum = Math.max(parseInt(page) || 1, 1);
  const limitNum = Math.min(Math.max(parseInt(limit) || 20, 1), 100);

  const [movements, total] = await Promise.all([
    StockMovement.find(filter)
      .sort({ createdAt: -1 })
      .skip((pageNum - 1) * limitNum)
      .limit(limitNum),
    StockMovement.countDocuments(filter),
  ]);

  res.json({
    success: true,
    total,
    page: pageNum,
    pages: Math.max(Math.ceil(total / limitNum), 1),
    movements,
  });
};