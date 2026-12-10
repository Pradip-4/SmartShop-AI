const Sale = require("../models/Sale");
const { IST, parseRange, periodKeys } = require("../utils/dateRange");

const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;

const matchStage = (req, range) => ({
  $match: {
    shop: req.user.shop._id,
    createdAt: { $gte: range.from, $lt: range.to },
  },
});

// Works out, for every bill, the sales and cost of the items that HAVE a cost price.
// Items with no cost price are counted in unknownLines and left out of profit figures.
// The bill-level discount is shared across lines in proportion to their value.
const perSaleStages = [
  {
    $addFields: {
      itemsSold: { $sum: "$items.quantity" },
      knownRevenue: {
        $reduce: {
          input: "$items",
          initialValue: 0,
          in: {
            $add: [
              "$$value",
              { $cond: [{ $gt: ["$$this.costPrice", 0] }, "$$this.lineTotal", 0] },
            ],
          },
        },
      },
      knownCost: {
        $reduce: {
          input: "$items",
          initialValue: 0,
          in: {
            $add: [
              "$$value",
              {
                $cond: [
                  { $gt: ["$$this.costPrice", 0] },
                  { $multiply: ["$$this.costPrice", "$$this.quantity"] },
                  0,
                ],
              },
            ],
          },
        },
      },
      unknownLines: {
        $size: {
          $filter: { input: "$items", as: "item", cond: { $lte: ["$$item.costPrice", 0] } },
        },
      },
    },
  },
  {
    $addFields: {
      knownDiscount: {
        $cond: [
          { $gt: ["$subtotal", 0] },
          { $multiply: ["$discountAmount", { $divide: ["$knownRevenue", "$subtotal"] }] },
          0,
        ],
      },
    },
  },
];

// @route  GET /api/reports/summary?from=&to=
exports.getSummary = async (req, res) => {
  const range = parseRange(req, res);

  const [row] = await Sale.aggregate([
    matchStage(req, range),
    ...perSaleStages,
    {
      $group: {
        _id: null,
        bills: { $sum: 1 },
        billed: { $sum: "$total" },
        subtotal: { $sum: "$subtotal" },
        discount: { $sum: "$discountAmount" },
        tax: { $sum: "$taxAmount" },
        pending: {
          $sum: { $cond: [{ $eq: ["$paymentStatus", "pending"] }, "$total", 0] },
        },
        itemsSold: { $sum: "$itemsSold" },
        knownRevenue: { $sum: "$knownRevenue" },
        knownDiscount: { $sum: "$knownDiscount" },
        knownCost: { $sum: "$knownCost" },
        unknownLines: { $sum: "$unknownLines" },
      },
    },
  ]);

  const r = row || {
    bills: 0, billed: 0, subtotal: 0, discount: 0, tax: 0, pending: 0,
    itemsSold: 0, knownRevenue: 0, knownDiscount: 0, knownCost: 0, unknownLines: 0,
  };

  const profitBase = r.knownRevenue - r.knownDiscount; // net sales of items with a known cost
  const grossProfit = profitBase - r.knownCost;

  res.json({
    success: true,
    summary: {
      from: range.fromStr,
      to: range.toStr,
      bills: r.bills,
      billed: round2(r.billed), // includes GST
      netSales: round2(r.subtotal - r.discount), // excludes GST
      gst: round2(r.tax),
      discount: round2(r.discount),
      avgBill: r.bills ? round2(r.billed / r.bills) : 0,
      itemsSold: round2(r.itemsSold),
      pending: round2(r.pending),
      costOfGoods: round2(r.knownCost),
      grossProfit: round2(grossProfit),
      marginPercent: profitBase > 0 ? round2((grossProfit / profitBase) * 100) : null,
      unknownCostLines: r.unknownLines,
    },
  });
};

// @route  GET /api/reports/trend?from=&to=&period=daily|weekly|monthly
exports.getTrend = async (req, res) => {
  const range = parseRange(req, res);

  const units = { daily: "day", weekly: "week", monthly: "month" };
  const period = req.query.period || "daily";
  if (!units[period]) {
    res.status(400);
    throw new Error("Period must be daily, weekly or monthly");
  }

  const trunc = { date: "$createdAt", unit: units[period], timezone: IST };
  if (period === "weekly") trunc.startOfWeek = "monday";

  const rows = await Sale.aggregate([
    matchStage(req, range),
    ...perSaleStages,
    {
      $group: {
        _id: {
          $dateToString: {
            format: "%Y-%m-%d",
            timezone: IST,
            date: { $dateTrunc: trunc },
          },
        },
        sales: { $sum: "$total" },
        bills: { $sum: 1 },
        knownRevenue: { $sum: "$knownRevenue" },
        knownDiscount: { $sum: "$knownDiscount" },
        knownCost: { $sum: "$knownCost" },
      },
    },
  ]);

  const byKey = new Map(rows.map((row) => [row._id, row]));

  const trend = periodKeys(range.fromStr, range.toStr, period).map((key) => {
    const row = byKey.get(key);
    return {
      period: key,
      sales: round2(row?.sales || 0),
      bills: row?.bills || 0,
      grossProfit: row ? round2(row.knownRevenue - row.knownDiscount - row.knownCost) : 0,
    };
  });

  res.json({ success: true, period, trend });
};

// @route  GET /api/reports/products?from=&to=&sortBy=revenue|quantity|grossProfit
exports.getProductSales = async (req, res) => {
  const range = parseRange(req, res);
  const sortBy = ["revenue", "quantity", "grossProfit"].includes(req.query.sortBy)
    ? req.query.sortBy
    : "revenue";

  const rows = await Sale.aggregate([
    matchStage(req, range),
    { $sort: { createdAt: 1 } }, // so $last gives the most recent product name
    { $unwind: "$items" },
    {
      $group: {
        _id: "$items.product",
        name: { $last: "$items.name" },
        unit: { $last: "$items.unit" },
        quantity: { $sum: "$items.quantity" },
        revenue: { $sum: "$items.lineTotal" },
        bills: { $sum: 1 },
        costKnownRevenue: {
          $sum: { $cond: [{ $gt: ["$items.costPrice", 0] }, "$items.lineTotal", 0] },
        },
        costKnownCost: {
          $sum: {
            $cond: [
              { $gt: ["$items.costPrice", 0] },
              { $multiply: ["$items.costPrice", "$items.quantity"] },
              0,
            ],
          },
        },
        missingCostLines: {
          $sum: { $cond: [{ $gt: ["$items.costPrice", 0] }, 0, 1] },
        },
      },
    },
    { $addFields: { grossProfit: { $subtract: ["$costKnownRevenue", "$costKnownCost"] } } },
    { $sort: { [sortBy]: -1, name: 1 } },
    { $limit: 50 },
  ]);

  const products = rows.map((p) => ({
    productId: p._id,
    name: p.name,
    unit: p.unit,
    quantity: round2(p.quantity),
    revenue: round2(p.revenue), // before bill-level discounts
    bills: p.bills,
    grossProfit: p.costKnownRevenue > 0 ? round2(p.grossProfit) : null,
    marginPercent:
      p.costKnownRevenue > 0 ? round2((p.grossProfit / p.costKnownRevenue) * 100) : null,
    missingCost: p.missingCostLines > 0,
  }));

  res.json({ success: true, sortBy, products });
};