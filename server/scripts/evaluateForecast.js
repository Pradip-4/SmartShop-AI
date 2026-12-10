// Measures how accurate the moving-average forecast is, and compares it with a simple
// "same as yesterday" guess, using the shop's own sales history.
//   npm run evaluate:forecast -- owner@email.com
//   npm run evaluate:forecast -- owner@email.com --window=14     (window for the per-product table)
// Needs about 56 days of history per product (run the demo seed with 75 days if needed).
require("dotenv").config();
const mongoose = require("mongoose");
const User = require("../models/User");
const { fetchDemand, buildSeries } = require("../services/forecastService");
const { backtest, evaluate } = require("../utils/forecastMetrics");

const TEST_DAYS = 28; // the last 28 days are used as the exam
const METHODS = [
  { name: "Naive: same as yesterday", window: 1 },
  { name: "Moving average, 7 days", window: 7 },
  { name: "Moving average, 14 days", window: 14 },
  { name: "Moving average, 28 days", window: 28 },
];

const r1 = (n) => (n === null ? "-" : Math.round(n * 10) / 10);
const r2 = (n) => (n === null ? "-" : Math.round(n * 100) / 100);

(async () => {
  const [email, ...rest] = process.argv.slice(2);
  if (!email) {
    console.error("Usage: npm run evaluate:forecast -- <owner-email> [--window=14]");
    process.exit(1);
  }
  const windowArg = parseInt((rest.find((a) => a.startsWith("--window=")) || "").split("=")[1], 10);
  const tableWindow = [7, 14, 28].includes(windowArg) ? windowArg : 14;

  await mongoose.connect(process.env.MONGO_URI);
  const owner = await User.findOne({ email: email.toLowerCase(), role: "owner" });
  if (!owner) {
    console.error(`No owner account found for ${email}`);
    process.exit(1);
  }

  const ctx = await fetchDemand(owner.shop);
  const maxWindow = Math.max(...METHODS.map((m) => m.window));

  // Only products with enough history are used, so every method is tested on the same days
  const eligible = [];
  for (const product of ctx.products) {
    const { series } = buildSeries(product, ctx);
    if (series.length >= TEST_DAYS + maxWindow) eligible.push({ product, series });
  }

  console.log(`\nProducts: ${ctx.products.length} | with enough history: ${eligible.length} | test period: last ${TEST_DAYS} days`);
  if (!eligible.length) {
    console.log(`No product has ${TEST_DAYS + maxWindow} days of history yet. Run: npm run seed:sales -- ${email} 75`);
    await mongoose.disconnect();
    return;
  }

  // Overall comparison of the methods
  const overall = METHODS.map((method) => {
    let absSum = 0, actualSum = 0, forecastSum = 0, days = 0;
    for (const { series } of eligible) {
      const bt = backtest(series, method.window, TEST_DAYS, TEST_DAYS);
      const e = evaluate(bt.actual, bt.forecast);
      absSum += e.absErrorSum;
      actualSum += e.actualSum;
      forecastSum += e.forecastSum;
      days += e.testDays;
    }
    return {
      Method: method.name,
      "MAE (units/day)": r2(absSum / days),
      "WAPE (%)": actualSum > 0 ? r1((absSum / actualSum) * 100) : "-",
      "Bias (%)": actualSum > 0 ? r1(((forecastSum - actualSum) / actualSum) * 100) : "-",
    };
  });
  console.log("\nAll products together:");
  console.table(overall);

  // Per-product results for one window
  const rows = eligible.map(({ product, series }) => {
    const bt = backtest(series, tableWindow, TEST_DAYS, TEST_DAYS);
    const e = evaluate(bt.actual, bt.forecast);
    return {
      Product: product.name,
      "Avg sold/day": r2(e.actualSum / e.testDays),
      "MAE": r2(e.mae),
      "WAPE (%)": r1(e.wape),
      "Bias (%)": r1(e.biasPercent),
      _sort: e.wape ?? -1,
    };
  });
  rows.sort((a, b) => b._sort - a._sort).forEach((row) => delete row._sort);
  console.log(`Per product, ${tableWindow}-day moving average (worst WAPE first):`);
  console.table(rows);

  console.log("How to read this: MAE is the average miss per day in units. WAPE is total miss divided by total sales.");
  console.log("Bias above 0 means the forecast was too high on average; below 0 means too low.");
  console.log("A method is only worth using if it beats the naive guess.");

  await mongoose.disconnect();
})().catch((err) => {
  console.error(err.message);
  process.exit(1);
});