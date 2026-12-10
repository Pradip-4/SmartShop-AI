const mongoose = require("mongoose");
const Product = require("../models/Product");
const Sale = require("../models/Sale");
const Forecast = require("../models/Forecast");
const { IST, todayStr, addDays, istStart } = require("../utils/dateRange");
const { mean, stdDev, rollingAverages, backtest, evaluate } = require("../utils/forecastMetrics");

const HISTORY_DAYS = 90; // how far back we look
const MIN_SELLING_DAYS = 3; // fewer selling days in the window = irregular demand
const BACKTEST_DAYS = 28; // days replayed to measure accuracy
const MIN_TEST_DAYS = 7; // fewer test days = accuracy not measured
const MAX_SAVED_RUNS = 20;

const WINDOWS = [7, 14, 28];
const HORIZONS = [7, 14, 30];
const Z_SCORES = { 90: 1.28, 95: 1.65, 99: 2.33 };

const round1 = (n) => Math.round((n + Number.EPSILON) * 10) / 10;
const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;

const fail = (statusCode, message) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

const dayString = (date) => date.toLocaleDateString("en-CA", { timeZone: IST });
const daysBetween = (a, b) =>
  Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86400000);

function parseParams(input = {}) {
  const num = (value, fallback) =>
    value === undefined || value === null || value === "" ? fallback : Number(value);

  const window = num(input.window, 14);
  const horizon = num(input.horizon, 7);
  const leadTime = num(input.leadTime, 3);
  const serviceLevel = num(input.serviceLevel, 95);

  if (!WINDOWS.includes(window)) throw fail(400, "Moving-average window must be 7, 14 or 28 days");
  if (!HORIZONS.includes(horizon)) throw fail(400, "Forecast period must be 7, 14 or 30 days");
  if (!Number.isInteger(leadTime) || leadTime < 1 || leadTime > 30) {
    throw fail(400, "Lead time must be a whole number between 1 and 30 days");
  }
  if (!Z_SCORES[serviceLevel]) throw fail(400, "Service level must be 90, 95 or 99");

  return { window, horizon, leadTime, serviceLevel, z: Z_SCORES[serviceLevel] };
}

// Loads what the forecast needs: daily units sold per product, first-sale dates, products
async function fetchDemand(shopId, productId = null) {
  if (productId && !mongoose.isValidObjectId(productId)) throw fail(400, "Invalid product");

  const today = todayStr();
  // Last 90 completed days: today-90 ... yesterday
  const dayKeys = Array.from({ length: HISTORY_DAYS }, (_, i) => addDays(today, -HISTORY_DAYS + i));
  const itemMatch = productId
    ? [{ $match: { "items.product": new mongoose.Types.ObjectId(productId) } }]
    : [];

  const [rows, firsts, firstSale, products] = await Promise.all([
    Sale.aggregate([
      { $match: { shop: shopId, createdAt: { $gte: istStart(dayKeys[0]), $lt: istStart(today) } } },
      { $unwind: "$items" },
      ...itemMatch,
      {
        $group: {
          _id: {
            product: "$items.product",
            day: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt", timezone: IST } },
          },
          qty: { $sum: "$items.quantity" },
        },
      },
    ]),
    Sale.aggregate([
      { $match: { shop: shopId } },
      { $unwind: "$items" },
      ...itemMatch,
      { $group: { _id: "$items.product", firstSale: { $min: "$createdAt" } } },
    ]),
    Sale.findOne({ shop: shopId }).sort({ createdAt: 1 }).select("createdAt"),
    Product.find({ shop: shopId, ...(productId ? { _id: productId } : { isActive: true }) }),
  ]);

  const qtyByProduct = new Map();
  for (const row of rows) {
    const id = String(row._id.product);
    if (!qtyByProduct.has(id)) qtyByProduct.set(id, new Map());
    qtyByProduct.get(id).set(row._id.day, row.qty);
  }

  return {
    today,
    dayKeys,
    products,
    qtyByProduct,
    firstSaleByProduct: new Map(firsts.map((f) => [String(f._id), dayString(f.firstSale)])),
    shopFirstSale: firstSale ? dayString(firstSale.createdAt) : null,
  };
}

// Daily units sold, oldest to newest, starting from when the product was
// added to the shop or first sold (whichever is earlier). Zero-sale days count as 0.
function buildSeries(product, ctx) {
  const id = String(product._id);
  const qtyMap = ctx.qtyByProduct.get(id) || new Map();
  const createdStr = dayString(product.createdAt);
  const firstSaleStr = ctx.firstSaleByProduct.get(id);
  const startStr = firstSaleStr && firstSaleStr < createdStr ? firstSaleStr : createdStr;

  const historyDays = Math.min(HISTORY_DAYS, Math.max(0, daysBetween(startStr, ctx.today)));
  const dates = ctx.dayKeys.slice(HISTORY_DAYS - historyDays);
  const series = dates.map((d) => qtyMap.get(d) || 0);

  return { series, dates, historyDays };
}

function analyzeProduct(product, ctx, params) {
  const { window: W, horizon: H, leadTime: L, z } = params;
  const { series, historyDays } = buildSeries(product, ctx);

  const windowValues = series.slice(-W);
  const avgDaily = mean(windowValues);
  const sd = stdDev(windowValues);
  const sellingDays = windowValues.filter((v) => v > 0).length;

  // Last 7 days compared with the 7 days before
  let trendPercent = null;
  if (series.length >= 14) {
    const last = mean(series.slice(-7));
    const prev = mean(series.slice(-14, -7));
    if (prev > 0) trendPercent = round1(((last - prev) / prev) * 100);
  }

  const stock = product.stock;
  const safetyStock = z * sd * Math.sqrt(L);
  const reorderPoint = Math.ceil(avgDaily * L + safetyStock);
  const orderUpTo = Math.ceil(avgDaily * (L + H) + safetyStock);

  let status;
  if (avgDaily === 0) status = "no-demand";
  else if (stock < avgDaily * L) status = "urgent"; // will run out before a new order arrives
  else if (stock <= reorderPoint) status = "reorder";
  else status = "ok";

  const suggestedOrder =
    status === "urgent" || status === "reorder" ? Math.max(0, Math.ceil(orderUpTo - stock)) : 0;

  // Accuracy on the most recent days
  const bt = backtest(series, W, BACKTEST_DAYS, MIN_TEST_DAYS);
  const m = bt ? evaluate(bt.actual, bt.forecast) : null;

  // Warnings about data quality
  const warnings = [];
  const sparse = historyDays >= W && sellingDays < MIN_SELLING_DAYS;
  if (historyDays === 0) {
    warnings.push("No sales history yet.");
  } else if (historyDays < W) {
    warnings.push(`Only ${historyDays} day(s) of history; ${W} are needed for a reliable average.`);
  }
  if (sparse) {
    warnings.push(`Sold on only ${sellingDays} of the last ${W} days; demand is irregular.`);
  }
  if (!m && historyDays >= W) {
    warnings.push(`Not enough history to measure accuracy (needs ${W + MIN_TEST_DAYS} days).`);
  }

  let confidence = "medium";
  if (historyDays < W || sparse) confidence = "low";
  else if (historyDays >= 2 * W) confidence = "high";

  return {
    productId: product._id,
    name: product.name,
    sku: product.sku,
    category: product.category,
    unit: product.unit,
    costPrice: product.costPrice,
    stock,
    currentReorderLevel: product.reorderLevel,

    historyDays,
    sellingDays,
    avgDaily: round2(avgDaily),
    stdDaily: round2(sd),
    trendPercent,

    forecastDemand: round1(avgDaily * H),
    safetyStock: round1(safetyStock),
    reorderPoint,
    orderUpTo,
    daysOfCover: avgDaily > 0 ? round1(stock / avgDaily) : null,

    status,
    suggestedOrder,
    orderValue: round2(suggestedOrder * (product.costPrice || 0)),

    confidence,
    warnings,
    metrics: m && {
      testDays: m.testDays,
      mae: m.mae === null ? null : round2(m.mae),
      wape: m.wape === null ? null : round1(m.wape),
      biasPercent: m.biasPercent === null ? null : round1(m.biasPercent),
      absErrorSum: round2(m.absErrorSum),
      forecastSum: round2(m.forecastSum),
      actualSum: round2(m.actualSum),
    },
  };
}

const STATUS_RANK = { urgent: 0, reorder: 1, ok: 2, "no-demand": 3 };

async function buildReport(shopId, params) {
  const ctx = await fetchDemand(shopId);

  const items = ctx.products
    .map((product) => analyzeProduct(product, ctx, params))
    .sort(
      (a, b) =>
        STATUS_RANK[a.status] - STATUS_RANK[b.status] ||
        (a.daysOfCover ?? Infinity) - (b.daysOfCover ?? Infinity) ||
        a.name.localeCompare(b.name)
    );

  // Overall accuracy across all products that could be tested
  const tested = items.filter((i) => i.metrics);
  let accuracy = null;
  if (tested.length) {
    const absSum = tested.reduce((s, i) => s + i.metrics.absErrorSum, 0);
    const actualSum = tested.reduce((s, i) => s + i.metrics.actualSum, 0);
    const forecastSum = tested.reduce((s, i) => s + i.metrics.forecastSum, 0);
    const days = tested.reduce((s, i) => s + i.metrics.testDays, 0);
    accuracy = {
      products: tested.length,
      mae: days ? round2(absSum / days) : null,
      wape: actualSum > 0 ? round1((absSum / actualSum) * 100) : null,
      biasPercent: actualSum > 0 ? round1(((forecastSum - actualSum) / actualSum) * 100) : null,
    };
  }

  const summary = {
    products: items.length,
    urgent: items.filter((i) => i.status === "urgent").length,
    reorder: items.filter((i) => i.status === "reorder").length,
    ok: items.filter((i) => i.status === "ok").length,
    noDemand: items.filter((i) => i.status === "no-demand").length,
    lowData: items.filter((i) => i.historyDays < params.window).length,
    totalOrderValue: round2(items.reduce((s, i) => s + i.orderValue, 0)),
    orderValueMissingCost: items.filter((i) => i.suggestedOrder > 0 && !(i.costPrice > 0)).length,
    accuracy,
  };

  const meta = {
    forecastDate: ctx.today,
    firstSaleDate: ctx.shopFirstSale,
    shopHistoryDays: ctx.shopFirstSale
      ? Math.min(HISTORY_DAYS, Math.max(0, daysBetween(ctx.shopFirstSale, ctx.today)))
      : 0,
  };

  return { meta, summary, items };
}

// Runs a forecast and saves it
async function generateForecast(user, input) {
  const params = parseParams(input);
  const shopId = user.shop._id;
  const report = await buildReport(shopId, params);

  const doc = await Forecast.create({
    shop: shopId,
    generatedBy: user._id,
    generatedByName: user.name,
    params,
    ...report,
  });

  // Keep only the newest runs
  const old = await Forecast.find({ shop: shopId })
    .sort({ createdAt: -1 })
    .skip(MAX_SAVED_RUNS)
    .select("_id");
  if (old.length) await Forecast.deleteMany({ _id: { $in: old.map((o) => o._id) } });

  return doc;
}

const getLatestForecast = (shopId) => Forecast.findOne({ shop: shopId }).sort({ createdAt: -1 });

// One product: its result plus chart data (recent actuals, rolling average, forecast)
async function getProductForecast(shopId, productId, input) {
  const params = parseParams(input);
  const ctx = await fetchDemand(shopId, productId);

  const product = ctx.products[0];
  if (!product) throw fail(404, "Product not found");

  const item = analyzeProduct(product, ctx, params);
  const { series, dates } = buildSeries(product, ctx);
  const rolling = rollingAverages(series, params.window);

  const chart = [];
  for (let i = Math.max(0, series.length - 45); i < series.length; i++) {
    chart.push({
      date: dates[i],
      actual: series[i],
      movingAvg: rolling[i] === null ? null : round2(rolling[i]),
      forecast: null,
    });
  }
  for (let d = 0; d < params.horizon; d++) {
    chart.push({ date: addDays(ctx.today, d), actual: null, movingAvg: null, forecast: item.avgDaily });
  }

  return { params, item, chart };
}

module.exports = {
  generateForecast,
  getLatestForecast,
  getProductForecast,
  fetchDemand,
  buildSeries,
};