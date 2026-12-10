const test = require("node:test");
const assert = require("node:assert/strict");
const { parseRange, periodKeys, isValidDate, addDays, istStart } = require("../../utils/dateRange");

const fakeRes = () => ({
  statusCode: 200,
  status(code) {
    this.statusCode = code;
    return this;
  },
});

test("valid and invalid calendar dates", () => {
  assert.equal(isValidDate("2026-02-28"), true);
  assert.equal(isValidDate("2026-02-30"), false);
  assert.equal(isValidDate("2026-13-45"), false);
  assert.equal(isValidDate("12/02/2026"), false);
  assert.equal(isValidDate(undefined), false);
});

test("addDays crosses month and year ends", () => {
  assert.equal(addDays("2026-12-31", 1), "2027-01-01");
  assert.equal(addDays("2026-03-01", -1), "2026-02-28");
});

test("parseRange reads dates and makes 'to' inclusive", () => {
  const r = parseRange({ query: { from: "2026-12-01", to: "2026-12-09" } }, fakeRes());
  assert.equal(r.fromStr, "2026-12-01");
  assert.equal(r.toStr, "2026-12-09");
  assert.equal(r.from.getTime(), istStart("2026-12-01").getTime());
  assert.equal(r.to.getTime(), istStart("2026-12-10").getTime());
});

test("parseRange rejects a bad format with status 400", () => {
  const res = fakeRes();
  assert.throws(() => parseRange({ query: { from: "2026-13-45" } }, res), /YYYY-MM-DD/);
  assert.equal(res.statusCode, 400);
});

test("parseRange rejects from after to", () => {
  const res = fakeRes();
  assert.throws(() => parseRange({ query: { from: "2026-12-10", to: "2026-12-01" } }, res));
  assert.equal(res.statusCode, 400);
});

test("parseRange rejects ranges longer than a year", () => {
  const res = fakeRes();
  assert.throws(() => parseRange({ query: { from: "2025-01-01", to: "2026-12-01" } }, res), /1 year/);
  assert.equal(res.statusCode, 400);
});

test("parseRange defaults to the last 30 days ending today", () => {
  const r = parseRange({ query: {} }, fakeRes());
  const days = (Date.parse(`${r.toStr}T00:00:00Z`) - Date.parse(`${r.fromStr}T00:00:00Z`)) / 86400000 + 1;
  assert.equal(days, 30);
});

test("daily period keys cover every day", () => {
  assert.deepEqual(periodKeys("2026-12-01", "2026-12-03", "daily"), [
    "2026-12-01",
    "2026-12-02",
    "2026-12-03",
  ]);
});

test("weekly period keys start on Monday", () => {
  // 9 Dec 2026 is a Wednesday, so its week starts Monday 7 Dec
  assert.deepEqual(periodKeys("2026-12-09", "2026-12-21", "weekly"), [
    "2026-12-07",
    "2026-12-14",
    "2026-12-21",
  ]);
});

test("monthly period keys start on the 1st and cross the year end", () => {
  assert.deepEqual(periodKeys("2026-11-15", "2027-01-10", "monthly"), [
    "2026-11-01",
    "2026-12-01",
    "2027-01-01",
  ]);
});