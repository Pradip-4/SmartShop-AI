const test = require("node:test");
const assert = require("node:assert/strict");
const { mean, stdDev, rollingAverages, backtest, evaluate } = require("../../utils/forecastMetrics");

const close = (actual, expected, eps = 1e-6) =>
  assert.ok(Math.abs(actual - expected) < eps, `expected ${expected}, got ${actual}`);

test("mean of numbers, and of an empty list", () => {
  assert.equal(mean([2, 4, 6]), 4);
  assert.equal(mean([]), 0);
});

test("standard deviation uses the sample formula", () => {
  close(stdDev([2, 4, 4, 4, 5, 5, 7, 9]), Math.sqrt(32 / 7));
  assert.equal(stdDev([5]), 0);
  assert.equal(stdDev([]), 0);
});

test("rolling average uses only the previous days", () => {
  assert.deepEqual(rollingAverages([1, 2, 3, 4, 5], 2), [null, null, 1.5, 2.5, 3.5]);
});

test("evaluate: MAE, WAPE and bias with known values", () => {
  // misses: 2, 2, 0  -> total 4 over 3 days; actual total 60; forecast total 60
  const r = evaluate([10, 20, 30], [12, 18, 30]);
  close(r.mae, 4 / 3);
  close(r.wape, (4 / 60) * 100);
  close(r.biasPercent, 0);
});

test("evaluate: a forecast that is always too high has positive bias", () => {
  const r = evaluate([10, 20, 30], [15, 25, 35]);
  close(r.mae, 5);
  close(r.wape, 25);
  close(r.biasPercent, 25);
});

test("evaluate: a forecast that is always too low has negative bias", () => {
  const r = evaluate([10, 20, 30], [5, 15, 25]);
  close(r.biasPercent, -25);
});

test("evaluate: WAPE and bias are null when nothing was sold", () => {
  const r = evaluate([0, 0, 0], [1, 1, 1]);
  assert.equal(r.wape, null);
  assert.equal(r.biasPercent, null);
  close(r.mae, 1);
});

test("backtest forecasts each day from the days before it", () => {
  const bt = backtest([1, 2, 3, 4, 5, 6, 7, 8], 3, 4, 2);
  assert.deepEqual(bt.actual, [5, 6, 7, 8]);
  assert.deepEqual(bt.forecast, [3, 4, 5, 6]);
});

test("backtest never uses the day being forecast (no data leakage)", () => {
  const bt = backtest([1, 1, 1, 1, 1, 1, 100], 3, 1, 1);
  assert.deepEqual(bt.actual, [100]);
  assert.deepEqual(bt.forecast, [1]);
});

test("backtest returns null when there are too few days to test", () => {
  assert.equal(backtest([1, 2, 3, 4], 3, 28, 7), null);
  assert.equal(backtest([], 7, 28, 7), null);
});