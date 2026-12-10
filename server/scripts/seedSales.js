// Usage (from the server folder):
//   npm run seed:sales -- owner@email.com          -> 75 days of demo bills
//   npm run seed:sales -- owner@email.com 60       -> 60 days (allowed: 5 to 90)
//   npm run seed:sales -- owner@email.com --clear  -> delete the demo bills
require("dotenv").config();
const mongoose = require("mongoose");
const User = require("../models/User");
const Product = require("../models/Product");
const Sale = require("../models/Sale");
const { calculateTotals } = require("../services/billingService");
const { todayStr, addDays, istStart } = require("../utils/dateRange");

const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;

// Small repeatable random number generator
function hashString(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
function mulberry32(seed) {
  return function () {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
// Random whole number with the given average (demand is naturally lumpy)
function poisson(lambda, rnd) {
  const limit = Math.exp(-lambda);
  let k = 0;
  let p = 1;
  do {
    k++;
    p *= rnd();
  } while (p > limit);
  return k - 1;
}

const pick = (list, rnd) => list[Math.floor(rnd() * list.length)];

(async () => {
  const [email, ...rest] = process.argv.slice(2);
  if (!email) {
    console.error("Usage: npm run seed:sales -- <owner-email> [days] [--clear]");
    process.exit(1);
  }
  const clearOnly = rest.includes("--clear");
  const daysArg = parseInt(rest.find((a) => /^\d+$/.test(a)), 10);
  const days = Math.min(Math.max(Number.isNaN(daysArg) ? 75 : daysArg, 5), 90);

  await mongoose.connect(process.env.MONGO_URI);

  const owner = await User.findOne({ email: email.toLowerCase(), role: "owner" }).populate("shop", "name");
  if (!owner) {
    console.error(`No owner account found for ${email}`);
    process.exit(1);
  }
  const shopId = owner.shop._id;

  const removed = await Sale.deleteMany({ shop: shopId, billNumber: /^DEMO-/ });
  console.log(`Removed ${removed.deletedCount} existing demo bill(s).`);
  if (clearOnly) {
    await mongoose.disconnect();
    return;
  }

  const products = await Product.find({ shop: shopId, isActive: true });
  if (!products.length) {
    console.error("This shop has no active products. Add products first.");
    process.exit(1);
  }

  const rnd = mulberry32(hashString(String(shopId)));
  const today = todayStr();

  // Give each product its own demand pattern
  const profiles = products.map((p) => {
    const pr = mulberry32(hashString(String(p._id)));
    const kind = pr();
    const slow = kind >= 0.45 && kind < 0.6; // sells only now and then
    return {
      product: p,
      base: slow ? 0.4 : 1 + Math.floor(pr() * 7), // average units per day
      slope: kind < 0.25 ? 0.012 : kind < 0.45 ? -0.008 : 0, // rising, falling or steady
      weekendBoost: 0.9 + pr() * 0.6,
      rnd: pr,
    };
  });

  const bills = [];

  for (let i = 0; i < days; i++) {
    const day = addDays(today, -days + i); // oldest day first, up to yesterday
    const dow = new Date(`${day}T00:00:00Z`).getUTCDay();
    const weekend = dow === 0 || dow === 6;

    // What sold today, per product
    const lines = [];
    for (const pf of profiles) {
      const expected = pf.base * (weekend ? pf.weekendBoost : 1) * Math.max(0.1, 1 + pf.slope * i);
      const quantity = poisson(expected, rnd);
      if (quantity > 0) lines.push({ product: pf.product, quantity });
    }

    // Shuffle, then group into bills of 1 to 4 products
    for (let k = lines.length - 1; k > 0; k--) {
      const j = Math.floor(rnd() * (k + 1));
      [lines[k], lines[j]] = [lines[j], lines[k]];
    }
    const dayBills = [];
    while (lines.length) {
      const size = Math.min(lines.length, 1 + Math.floor(rnd() * 4));
      const group = lines.splice(0, size);

      const items = group.map(({ product: p, quantity }) => ({
        product: p._id,
        name: p.name,
        ...(p.sku ? { sku: p.sku } : {}),
        unit: p.unit,
        quantity,
        unitPrice: p.sellingPrice,
        costPrice: p.costPrice,
        lineTotal: round2(p.sellingPrice * quantity),
      }));

      const discountValue = rnd() < 0.15 ? 5 : 0;
      const taxRate = pick([0, 5, 5, 5, 12], rnd);
      const totals = calculateTotals(items, "percent", discountValue, taxRate);
      const minutes = Math.floor(9 * 60 + rnd() * 12 * 60); // between 9am and 9pm
      const createdAt = new Date(istStart(day).getTime() + minutes * 60000);

      dayBills.push({
        _id: new mongoose.Types.ObjectId(),
        shop: shopId,
        items,
        ...totals,
        discountType: "percent",
        discountValue,
        taxRate,
        paymentMethod: pick(["cash", "cash", "cash", "upi", "upi", "card"], rnd),
        paymentStatus: rnd() < 0.95 ? "paid" : "pending",
        cashier: owner._id,
        cashierName: owner.name,
        shopName: owner.shop.name,
        createdAt,
        updatedAt: createdAt,
        __v: 0,
      });
    }

    dayBills
      .sort((a, b) => a.createdAt - b.createdAt)
      .forEach((bill, n) => {
        bill.billNumber = `DEMO-${day.replaceAll("-", "")}-${String(n + 1).padStart(4, "0")}`;
        bills.push(bill);
      });
  }

  for (let i = 0; i < bills.length; i += 500) {
    await Sale.collection.insertMany(bills.slice(i, i + 500));
  }

  const units = bills.reduce((s, b) => s + b.items.reduce((t, it) => t + it.quantity, 0), 0);
  const billed = round2(bills.reduce((s, b) => s + b.total, 0));
  console.log(`Created ${bills.length} demo bills over ${days} days for "${owner.shop.name}".`);
  console.log(`Units sold: ${units} | Billed: ${billed}`);
  console.log("Product stock was not changed. Remove the demo bills with: npm run seed:sales -- " + email + " --clear");

  await mongoose.disconnect();
})().catch((err) => {
  console.error(err.message);
  process.exit(1);
});