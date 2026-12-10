const Product = require("../models/Product");
const Sale = require("../models/Sale");

const IST = "Asia/Kolkata";
const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;

// Midnight today in India, as a Date
const startOfTodayIST = () => {
  const ist = new Date(Date.now() + IST_OFFSET_MS);
  ist.setUTCHours(0, 0, 0, 0);
  return new Date(ist.getTime() - IST_OFFSET_MS);
};

// @route  GET /api/dashboard/summary   (owner, cashier)
// Revenue figures and the chart are sent to owners only.
exports.getSummary = async (req, res) => {
  const shop = req.user.shop._id;
  const isOwner = req.user.role === "owner";

  const todayStart = startOfTodayIST();
  const chartStart = new Date(todayStart.getTime() - 6 * DAY_MS);

  const activeProducts = { shop, isActive: true };
  const lowStockFilter = {
    ...activeProducts,
    $expr: { $lte: ["$stock", "$reorderLevel"] },
  };

  const [totalProducts, lowStockCount, lowStock, todayAgg, recentSales, allTimeAgg, chartAgg] =
    await Promise.all([
      Product.countDocuments(activeProducts),
      Product.countDocuments(lowStockFilter),
      Product.find(lowStockFilter)
        .sort({ stock: 1, name: 1 })
        .limit(8)
        .select("name stock unit reorderLevel"),
      Sale.aggregate([
        { $match: { shop, createdAt: { $gte: todayStart } } },
        { $group: { _id: null, bills: { $sum: 1 }, sales: { $sum: "$total" } } },
      ]),
      Sale.find({ shop })
        .sort({ createdAt: -1 })
        .limit(8)
        .select("billNumber total paymentMethod paymentStatus customerName cashierName createdAt"),
      isOwner
        ? Sale.aggregate([
            { $match: { shop } },
            {
              $group: {
                _id: null,
                totalSales: { $sum: "$total" },
                totalBills: { $sum: 1 },
                pendingAmount: {
                  $sum: { $cond: [{ $eq: ["$paymentStatus", "pending"] }, "$total", 0] },
                },
              },
            },
          ])
        : [],
      isOwner
        ? Sale.aggregate([
            { $match: { shop, createdAt: { $gte: chartStart } } },
            {
              $group: {
                _id: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt", timezone: IST } },
                sales: { $sum: "$total" },
                bills: { $sum: 1 },
              },
            },
          ])
        : [],
    ]);

  const today = todayAgg[0] || { bills: 0, sales: 0 };

  const stats = {
    totalProducts,
    lowStockCount,
    todayTransactions: today.bills,
  };

  let ownerStats = null;
  let chart = null;

  if (isOwner) {
    const all = allTimeAgg[0] || { totalSales: 0, totalBills: 0, pendingAmount: 0 };
    ownerStats = {
      totalSales: round2(all.totalSales),
      totalBills: all.totalBills,
      pendingAmount: round2(all.pendingAmount),
      todaySales: round2(today.sales),
    };

    // Last 7 days, with 0 for days that had no sales
    const byDay = new Map(chartAgg.map((d) => [d._id, d]));
    chart = Array.from({ length: 7 }, (_, i) => {
      const date = new Date(Date.now() - (6 - i) * DAY_MS).toLocaleDateString("en-CA", {
        timeZone: IST,
      });
      const row = byDay.get(date);
      return { date, sales: round2(row?.sales || 0), bills: row?.bills || 0 };
    });
  }

  res.json({ success: true, stats, ownerStats, chart, lowStock, recentSales });
};