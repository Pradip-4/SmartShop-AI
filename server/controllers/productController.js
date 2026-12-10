const Product = require("../models/Product");
const StockMovement = require("../models/StockMovement");

const CREATE_FIELDS = [
  "name",
  "sku",
  "category",
  "unit",
  "costPrice",
  "sellingPrice",
  "stock",
  "reorderLevel",
];

// Stock is changed only through Inventory, so it is not editable here
const UPDATE_FIELDS = CREATE_FIELDS.filter((f) => f !== "stock");

// Only copy fields we allow, so users cannot send shop/isActive/etc.
const pickFields = (body, fields) =>
  fields.reduce((obj, key) => {
    if (body[key] !== undefined) obj[key] = body[key];
    return obj;
  }, {});

const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// Every query is limited to the logged-in user's shop
const findInShop = (req) =>
  Product.findOne({ _id: req.params.id, shop: req.user.shop._id });

// @route  GET /api/products?search=&category=&status=active|inactive|all&lowStock=true&page=1&limit=20
exports.getProducts = async (req, res) => {
  const { search, category, status = "active", lowStock, page, limit } = req.query;

  const filter = { shop: req.user.shop._id };

  if (status === "active") filter.isActive = true;
  else if (status === "inactive") filter.isActive = false;

  if (category) filter.category = category;

  if (search && search.trim()) {
    const regex = new RegExp(escapeRegex(search.trim()), "i");
    filter.$or = [{ name: regex }, { sku: regex }];
  }

  if (lowStock === "true") {
    filter.$expr = { $lte: ["$stock", "$reorderLevel"] };
  }

  const pageNum = Math.max(parseInt(page) || 1, 1);
  const limitNum = Math.min(Math.max(parseInt(limit) || 20, 1), 100);

  const [products, total] = await Promise.all([
    Product.find(filter)
      .sort({ name: 1 })
      .skip((pageNum - 1) * limitNum)
      .limit(limitNum),
    Product.countDocuments(filter),
  ]);

  res.json({
    success: true,
    total,
    page: pageNum,
    pages: Math.max(Math.ceil(total / limitNum), 1),
    products,
  });
};

// @route  GET /api/products/categories
exports.getCategories = async (req, res) => {
  const categories = await Product.distinct("category", {
    shop: req.user.shop._id,
  });
  res.json({ success: true, categories: categories.sort() });
};

// @route  GET /api/products/:id
exports.getProduct = async (req, res) => {
  const product = await findInShop(req);
  if (!product) {
    res.status(404);
    throw new Error("Product not found");
  }
  res.json({ success: true, product });
};

// @route  POST /api/products   (owner)
exports.createProduct = async (req, res) => {
  const product = await Product.create({
    ...pickFields(req.body, CREATE_FIELDS),
    shop: req.user.shop._id,
  });

  // Starting stock becomes the first entry in the stock history
  if (product.stock > 0) {
    await StockMovement.create({
      shop: req.user.shop._id,
      product: product._id,
      productName: product.name,
      type: "opening",
      quantityChange: product.stock,
      stockBefore: 0,
      stockAfter: product.stock,
      note: "Opening stock",
      createdBy: req.user._id,
      createdByName: req.user.name,
    });
  }

  res.status(201).json({ success: true, product });
};

// @route  PUT /api/products/:id   (owner)
exports.updateProduct = async (req, res) => {
  const product = await findInShop(req);
  if (!product) {
    res.status(404);
    throw new Error("Product not found");
  }

  product.set(pickFields(req.body, UPDATE_FIELDS));
  await product.save(); // runs schema validation
  res.json({ success: true, product });
};

// @route  PATCH /api/products/:id/status   (owner) - deactivate / reactivate
// Products are never hard-deleted so old sales and stock history stay valid.
exports.toggleProductStatus = async (req, res) => {
  const product = await findInShop(req);
  if (!product) {
    res.status(404);
    throw new Error("Product not found");
  }

  product.isActive = !product.isActive;
  await product.save();
  res.json({ success: true, product });
};