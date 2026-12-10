const Sale = require("../models/Sale");
const { addDays, isValidDate, istStart } = require("../utils/dateRange");

const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// @route  GET /api/sales?from=&to=&search=&paymentMethod=&paymentStatus=&page=&limit=
// Owners see all bills of the shop. Cashiers see only their own bills.
exports.getSales = async (req, res) => {
  const { from, to, search, paymentMethod, paymentStatus, page, limit } = req.query;

  const filter = { shop: req.user.shop._id };
  if (req.user.role === "cashier") filter.cashier = req.user._id;

  if (from || to) {
    const createdAt = {};
    if (from) {
      if (!isValidDate(from)) {
        res.status(400);
        throw new Error("Invalid 'from' date");
      }
      createdAt.$gte = istStart(from);
    }
    if (to) {
      if (!isValidDate(to)) {
        res.status(400);
        throw new Error("Invalid 'to' date");
      }
      createdAt.$lt = istStart(addDays(to, 1)); // 'to' day is included
    }
    filter.createdAt = createdAt;
  }

  if (paymentMethod) filter.paymentMethod = paymentMethod;
  if (paymentStatus) filter.paymentStatus = paymentStatus;

  if (search && search.trim()) {
    const regex = new RegExp(escapeRegex(search.trim()), "i");
    filter.$or = [{ billNumber: regex }, { customerName: regex }, { customerPhone: regex }];
  }

  const pageNum = Math.max(parseInt(page) || 1, 1);
  const limitNum = Math.min(Math.max(parseInt(limit) || 20, 1), 100);

  const [sales, total, summaryAgg] = await Promise.all([
    Sale.find(filter)
      .sort({ createdAt: -1 })
      .skip((pageNum - 1) * limitNum)
      .limit(limitNum),
    Sale.countDocuments(filter),
    Sale.aggregate([
      { $match: filter },
      { $group: { _id: null, bills: { $sum: 1 }, total: { $sum: "$total" } } },
    ]),
  ]);

  const summary = summaryAgg[0] || { bills: 0, total: 0 };

  res.json({
    success: true,
    total,
    page: pageNum,
    pages: Math.max(Math.ceil(total / limitNum), 1),
    summary: { bills: summary.bills, total: Math.round(summary.total * 100) / 100 },
    sales,
  });
};