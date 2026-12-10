// Integration tests: they call the RUNNING API (npm run dev must be running).
//   npm run test:api
// Optional: API_URL=http://localhost:5000
// Test accounts use emails ending in @shopsmart.test. Remove them afterwards with: npm run test:cleanup
const { describe, it, before } = require("node:test");
const assert = require("node:assert/strict");

const BASE = process.env.API_URL || "http://localhost:5000";
const STAMP = Date.now();
const PASSWORD = "Test@12345";
const TODAY = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });

async function call(method, path, { token, body } = {}) {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  let data = null;
  try {
    data = await res.json();
  } catch {
    // response had no JSON body
  }
  return { status: res.status, data };
}

const near = (actual, expected, label, tolerance = 0.011) =>
  assert.ok(Math.abs(actual - expected) <= tolerance, `${label}: expected ${expected}, got ${actual}`);

// State shared between the tests below (they run in order)
const s = {
  owner: { email: `test-owner-${STAMP}@shopsmart.test` },
  cashier: { email: `test-cashier-${STAMP}@shopsmart.test` },
  ownerB: { email: `test-ownerb-${STAMP}@shopsmart.test` },
  p: {}, // products: rice, dal, butter
};

const stockOf = async (id) => (await call("GET", `/api/products/${id}`, { token: s.owner.token })).data.product.stock;

const sell = (items, extra = {}, token = s.owner.token) =>
  call("POST", "/api/billing", { token, body: { items, ...extra } });

const movementsOf = async (productId) =>
  (await call("GET", `/api/inventory/movements?productId=${productId}&limit=100`, { token: s.owner.token })).data
    .movements;

const move = (body) => call("POST", "/api/inventory/movements", { token: s.owner.token, body });

before(async () => {
  try {
    const res = await call("GET", "/");
    assert.equal(res.status, 200);
  } catch (error) {
    throw new Error(`Cannot reach the API at ${BASE}. Start the backend first (npm run dev). ${error.message}`);
  }
});

describe("1. Authentication", () => {
  it("rejects an invalid email", async () => {
    const r = await call("POST", "/api/auth/register", {
      body: { name: "T", email: "not-an-email", password: PASSWORD, shopName: "Shop" },
    });
    assert.equal(r.status, 400);
  });

  it("rejects a password shorter than 6 characters", async () => {
    const r = await call("POST", "/api/auth/register", {
      body: { name: "T", email: s.owner.email, password: "123", shopName: "Shop" },
    });
    assert.equal(r.status, 400);
  });

  it("registers an owner together with a new shop", async () => {
    const r = await call("POST", "/api/auth/register", {
      body: { name: "Test Owner", email: s.owner.email, password: PASSWORD, shopName: `Test Shop ${STAMP}` },
    });
    assert.equal(r.status, 201);
    assert.ok(r.data.token);
    assert.equal(r.data.user.role, "owner");
    assert.equal(r.data.user.shop.name, `Test Shop ${STAMP}`);
    assert.equal(r.data.user.password, undefined, "password must never be returned");
    s.owner.token = r.data.token;
  });

  it("rejects a duplicate email", async () => {
    const r = await call("POST", "/api/auth/register", {
      body: { name: "Again", email: s.owner.email, password: PASSWORD, shopName: "Other" },
    });
    assert.equal(r.status, 409);
  });

  it("rejects a wrong password", async () => {
    const r = await call("POST", "/api/auth/login", { body: { email: s.owner.email, password: "wrong-password" } });
    assert.equal(r.status, 401);
  });

  it("logs in with the right password", async () => {
    const r = await call("POST", "/api/auth/login", { body: { email: s.owner.email, password: PASSWORD } });
    assert.equal(r.status, 200);
    assert.ok(r.data.token);
    s.owner.token = r.data.token;
  });

  it("returns the profile for a valid token", async () => {
    const r = await call("GET", "/api/auth/me", { token: s.owner.token });
    assert.equal(r.status, 200);
    assert.equal(r.data.user.email, s.owner.email);
  });

  it("rejects a missing or invalid token", async () => {
    assert.equal((await call("GET", "/api/auth/me")).status, 401);
    assert.equal((await call("GET", "/api/auth/me", { token: "garbage" })).status, 401);
    assert.equal((await call("GET", "/api/products")).status, 401);
  });
});

describe("2. Roles and permissions", () => {
  it("owner creates a cashier, who can log in", async () => {
    const created = await call("POST", "/api/users", {
      token: s.owner.token,
      body: { name: "Test Cashier", email: s.cashier.email, password: PASSWORD },
    });
    assert.equal(created.status, 201);
    assert.equal(created.data.user.role, "cashier");
    s.cashier.id = created.data.user.id;

    const login = await call("POST", "/api/auth/login", { body: { email: s.cashier.email, password: PASSWORD } });
    assert.equal(login.status, 200);
    assert.equal(login.data.user.role, "cashier");
    s.cashier.token = login.data.token;
  });

  it("cashier is blocked from owner-only actions", async () => {
    const t = s.cashier.token;
    assert.equal((await call("POST", "/api/users", { token: t, body: { name: "X", email: `x-${STAMP}@shopsmart.test`, password: PASSWORD } })).status, 403);
    assert.equal((await call("POST", "/api/products", { token: t, body: { name: "X", sellingPrice: 1, costPrice: 1, stock: 1, reorderLevel: 1 } })).status, 403);
    assert.equal((await call("GET", "/api/inventory/movements", { token: t })).status, 403);
    assert.equal((await call("GET", "/api/reports/summary", { token: t })).status, 403);
    assert.equal((await call("POST", "/api/forecast/generate", { token: t, body: {} })).status, 403);
  });

  it("cashier can read products", async () => {
    assert.equal((await call("GET", "/api/products", { token: s.cashier.token })).status, 200);
  });

  it("revenue figures and the chart are sent to owners only", async () => {
    const owner = await call("GET", "/api/dashboard/summary", { token: s.owner.token });
    const cashier = await call("GET", "/api/dashboard/summary", { token: s.cashier.token });
    assert.equal(owner.status, 200);
    assert.ok(owner.data.ownerStats);
    assert.ok(owner.data.chart);
    assert.equal(cashier.status, 200);
    assert.equal(cashier.data.ownerStats, null);
    assert.equal(cashier.data.chart, null);
  });

  it("an owner cannot deactivate their own account", async () => {
    const me = await call("GET", "/api/auth/me", { token: s.owner.token });
    const r = await call("PATCH", `/api/users/${me.data.user.id}/status`, { token: s.owner.token });
    assert.equal(r.status, 400);
  });
});

describe("3. Products", () => {
  it("rejects a negative selling price", async () => {
    const r = await call("POST", "/api/products", {
      token: s.owner.token,
      body: { name: "Bad", sellingPrice: -5, costPrice: 1, stock: 1, reorderLevel: 1 },
    });
    assert.equal(r.status, 400);
  });

  it("creates three products", async () => {
    const make = async (body) => {
      const r = await call("POST", "/api/products", { token: s.owner.token, body });
      assert.equal(r.status, 201, JSON.stringify(r.data));
      return r.data.product;
    };
    s.p.rice = await make({ name: "Test Rice", sku: "rice1", category: "Grocery", unit: "kg", costPrice: 60, sellingPrice: 64, stock: 20, reorderLevel: 5 });
    s.p.dal = await make({ name: "Test Dal", sku: "dal1", category: "Grocery", unit: "pcs", costPrice: 140, sellingPrice: 165, stock: 4, reorderLevel: 6 });
    s.p.butter = await make({ name: "Test Butter", sku: "but1", category: "Dairy", unit: "pcs", costPrice: 52, sellingPrice: 58, stock: 30, reorderLevel: 10 });
    assert.equal(s.p.rice.sku, "RICE1", "SKU is stored in capitals");
  });

  it("rejects a duplicate SKU in the same shop", async () => {
    const r = await call("POST", "/api/products", {
      token: s.owner.token,
      body: { name: "Another", sku: "RICE1", sellingPrice: 10, costPrice: 5, stock: 1, reorderLevel: 1 },
    });
    assert.equal(r.status, 409);
  });

  it("searches by name", async () => {
    const r = await call("GET", "/api/products?search=dal", { token: s.owner.token });
    assert.equal(r.data.total, 1);
    assert.equal(r.data.products[0].name, "Test Dal");
  });

  it("filters by category", async () => {
    const r = await call("GET", "/api/products?category=Dairy", { token: s.owner.token });
    assert.equal(r.data.total, 1);
  });

  it("edits a product, but stock cannot be changed this way", async () => {
    const r = await call("PUT", `/api/products/${s.p.rice._id}`, {
      token: s.owner.token,
      body: { name: "Test Rice", category: "Staples", costPrice: 60, sellingPrice: 64, stock: 999, reorderLevel: 5 },
    });
    assert.equal(r.status, 200);
    assert.equal(r.data.product.category, "Staples");
    assert.equal(r.data.product.stock, 20, "stock must only change through inventory movements");
  });

  it("deactivates and reactivates a product", async () => {
    const off = await call("PATCH", `/api/products/${s.p.butter._id}/status`, { token: s.owner.token });
    assert.equal(off.data.product.isActive, false);
    const active = await call("GET", "/api/products", { token: s.owner.token });
    assert.equal(active.data.products.some((p) => p._id === s.p.butter._id), false);
    const inactive = await call("GET", "/api/products?status=inactive", { token: s.owner.token });
    assert.equal(inactive.data.products.some((p) => p._id === s.p.butter._id), true);
    const on = await call("PATCH", `/api/products/${s.p.butter._id}/status`, { token: s.owner.token });
    assert.equal(on.data.product.isActive, true);
  });
});

describe("4. Low-stock alerts", () => {
  it("lists only products at or below their reorder level", async () => {
    const r = await call("GET", "/api/products?lowStock=true", { token: s.owner.token });
    assert.equal(r.data.total, 1);
    assert.equal(r.data.products[0].name, "Test Dal"); // stock 4, reorder level 6
  });

  it("shows the alert on the dashboard", async () => {
    const r = await call("GET", "/api/dashboard/summary", { token: s.owner.token });
    assert.equal(r.data.stats.lowStockCount, 1);
    assert.equal(r.data.lowStock[0].name, "Test Dal");
  });

  it("the alert clears after restocking above the reorder level", async () => {
    const r = await move({ productId: s.p.dal._id, type: "purchase", quantity: 10, unitCost: 140, updateCostPrice: true });
    assert.equal(r.status, 201);
    const low = await call("GET", "/api/products?lowStock=true", { token: s.owner.token });
    assert.equal(low.data.total, 0);
    const dash = await call("GET", "/api/dashboard/summary", { token: s.owner.token });
    assert.equal(dash.data.stats.lowStockCount, 0);
  });
});

describe("5. Billing and stock consistency", () => {
  it("rejects an empty cart, a zero quantity and a bad product id", async () => {
    assert.equal((await sell([])).status, 400);
    assert.equal((await sell([{ productId: s.p.rice._id, quantity: 0 }])).status, 400);
    assert.equal((await sell([{ productId: "not-an-id", quantity: 1 }])).status, 400);
  });

  it("calculates totals correctly and deducts the exact stock", async () => {
    // Rice 3 x 64 = 192, Dal 9 x 165 = 1485 -> subtotal 1677, 10% off = 167.70, GST 12% = 181.12
    const r = await sell(
      [
        { productId: s.p.rice._id, quantity: 3 },
        { productId: s.p.dal._id, quantity: 9 },
      ],
      { discountType: "percent", discountValue: 10, taxRate: 12, paymentMethod: "upi", paymentStatus: "paid" }
    );
    assert.equal(r.status, 201, JSON.stringify(r.data));
    const sale = r.data.sale;
    near(sale.subtotal, 1677, "subtotal");
    near(sale.discountAmount, 167.7, "discount");
    near(sale.taxAmount, 181.12, "GST");
    near(sale.total, 1690.42, "total");
    assert.match(sale.billNumber, /^SS-\d{8}-0001$/);
    assert.equal(sale.cashierName, "Test Owner");

    assert.equal(await stockOf(s.p.rice._id), 17); // 20 - 3
    assert.equal(await stockOf(s.p.dal._id), 5); // 14 - 9
  });

  it("bill numbers go up one at a time", async () => {
    // Also: a client-supplied price is ignored, the database price is used
    const r = await sell([{ productId: s.p.butter._id, quantity: 1, unitPrice: 1, price: 1, costPrice: 999 }]);
    assert.equal(r.status, 201);
    assert.match(r.data.sale.billNumber, /^SS-\d{8}-0002$/);
    assert.equal(r.data.sale.items[0].unitPrice, 58);
    assert.equal(r.data.sale.items[0].costPrice, 52);
    near(r.data.sale.total, 58, "total with no discount or GST");
    assert.equal(await stockOf(s.p.butter._id), 29);
  });

  it("the low-stock alert returns when a sale pushes stock under the reorder level", async () => {
    const r = await call("GET", "/api/products?lowStock=true", { token: s.owner.token });
    assert.equal(r.data.total, 1);
    assert.equal(r.data.products[0].name, "Test Dal"); // 5 left, reorder level 6
  });

  it("refuses to sell more than the stock", async () => {
    const r = await sell([{ productId: s.p.rice._id, quantity: 500 }]);
    assert.equal(r.status, 400);
    assert.match(r.data.message, /Not enough stock/);
    assert.equal(await stockOf(s.p.rice._id), 17);
  });

  it("is all-or-nothing: if one item fails, no stock is taken for the others", async () => {
    const before = (await call("GET", "/api/sales?limit=100", { token: s.owner.token })).data.total;
    const r = await sell([
      { productId: s.p.butter._id, quantity: 1 }, // would succeed on its own
      { productId: s.p.rice._id, quantity: 500 }, // fails
    ]);
    assert.equal(r.status, 400);
    assert.equal(await stockOf(s.p.butter._id), 29, "butter stock must be rolled back");
    const after = (await call("GET", "/api/sales?limit=100", { token: s.owner.token })).data.total;
    assert.equal(after, before, "no bill may be saved");
  });

  it("refuses a deactivated product", async () => {
    await call("PATCH", `/api/products/${s.p.butter._id}/status`, { token: s.owner.token });
    const r = await sell([{ productId: s.p.butter._id, quantity: 1 }]);
    assert.equal(r.status, 400);
    assert.match(r.data.message, /deactivated/);
    await call("PATCH", `/api/products/${s.p.butter._id}/status`, { token: s.owner.token });
  });

  it("two sales at the same moment cannot oversell (17 in stock, two buyers want 10)", async () => {
    const item = [{ productId: s.p.rice._id, quantity: 10 }];
    const [a, b] = await Promise.all([sell(item), sell(item)]);
    assert.deepEqual([a.status, b.status].sort(), [201, 400]);
    assert.equal(await stockOf(s.p.rice._id), 7);
  });

  it("a cashier can bill, and the bill carries their name", async () => {
    const r = await sell([{ productId: s.p.rice._id, quantity: 1 }], {}, s.cashier.token);
    assert.equal(r.status, 201);
    assert.equal(r.data.sale.cashierName, "Test Cashier");
    assert.equal(await stockOf(s.p.rice._id), 6);
  });

  it("a bill can be fetched again for reprinting", async () => {
    const list = await call("GET", "/api/sales?limit=100", { token: s.owner.token });
    const bill = list.data.sales[0];
    const r = await call("GET", `/api/billing/${bill._id}`, { token: s.owner.token });
    assert.equal(r.status, 200);
    assert.equal(r.data.sale.billNumber, bill.billNumber);
  });
});

describe("6. Inventory movements and the stock ledger", () => {
  // Rice stock is 6 at this point
  it("purchase adds stock and can update the cost price", async () => {
    const r = await move({ productId: s.p.rice._id, type: "purchase", quantity: 24, unitCost: 62, updateCostPrice: true, supplier: "Wholesaler", reference: "INV-1" });
    assert.equal(r.status, 201);
    assert.equal(r.data.movement.stockBefore, 6);
    assert.equal(r.data.movement.stockAfter, 30);
    assert.equal(await stockOf(s.p.rice._id), 30);
    const p = await call("GET", `/api/products/${s.p.rice._id}`, { token: s.owner.token });
    assert.equal(p.data.product.costPrice, 62);
  });

  it("a customer return adds stock", async () => {
    const r = await move({ productId: s.p.rice._id, type: "return", quantity: 2, reference: "SS-RETURN" });
    assert.equal(r.status, 201);
    assert.equal(await stockOf(s.p.rice._id), 32);
  });

  it("damaged goods reduce stock and need a reason", async () => {
    assert.equal((await move({ productId: s.p.rice._id, type: "damage", quantity: 3 })).status, 400);
    const r = await move({ productId: s.p.rice._id, type: "damage", quantity: 3, note: "Bags torn" });
    assert.equal(r.status, 201);
    assert.equal(await stockOf(s.p.rice._id), 29);
  });

  it("cannot remove more stock than exists", async () => {
    const r = await move({ productId: s.p.rice._id, type: "damage", quantity: 1000, note: "test" });
    assert.equal(r.status, 400);
    assert.equal(await stockOf(s.p.rice._id), 29);
  });

  it("a stock count sets stock to the counted number", async () => {
    const r = await move({ productId: s.p.rice._id, type: "adjustment", newStock: 25, note: "Monthly count" });
    assert.equal(r.status, 201);
    assert.equal(r.data.movement.quantityChange, -4);
    assert.equal(await stockOf(s.p.rice._id), 25);
    assert.equal((await move({ productId: s.p.rice._id, type: "adjustment", newStock: 25, note: "same" })).status, 400);
  });

  it("history adds up: for every product, the movements explain the current stock", async () => {
    for (const key of ["rice", "dal", "butter"]) {
      const id = s.p[key]._id;
      const stock = await stockOf(id);
      const rows = (await movementsOf(id)).sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));

      const sum = rows.reduce((total, m) => total + m.quantityChange, 0);
      near(sum, stock, `${key}: movements add up to current stock`, 0.0001);
      near(rows[rows.length - 1].stockAfter, stock, `${key}: latest stockAfter`, 0.0001);

      for (let i = 1; i < rows.length; i++) {
        near(rows[i].stockBefore, rows[i - 1].stockAfter, `${key}: movement ${i} starts where the last ended`, 0.0001);
      }
      assert.equal(rows[0].type, "opening", `${key}: history starts with the opening stock`);
    }
  });

  it("every sale left a movement with its bill number", async () => {
    const rice = await movementsOf(s.p.rice._id);
    const sales = rice.filter((m) => m.type === "sale");
    assert.equal(sales.length, 3); // 3 kg, 10 kg and the cashier's 1 kg
    assert.ok(sales.every((m) => /^SS-\d{8}-\d{4}$/.test(m.reference)));
  });
});

describe("7. Sales history and reports", () => {
  it("the cashier sees only their own bills, the owner sees all", async () => {
    const owner = await call("GET", "/api/sales?limit=100", { token: s.owner.token });
    const cashier = await call("GET", "/api/sales?limit=100", { token: s.cashier.token });
    assert.equal(owner.data.total, 4);
    assert.equal(cashier.data.total, 1);
    assert.ok(cashier.data.sales.every((x) => x.cashierName === "Test Cashier"));
  });

  it("filters bills by payment status and by bill number", async () => {
    const paid = await call("GET", "/api/sales?paymentStatus=paid&limit=100", { token: s.owner.token });
    assert.equal(paid.data.total, 4);
    const none = await call("GET", "/api/sales?paymentStatus=pending", { token: s.owner.token });
    assert.equal(none.data.total, 0);
    const one = await call("GET", "/api/sales?search=0001", { token: s.owner.token });
    assert.equal(one.data.total, 1);
  });

  it("report totals match the saved bills", async () => {
    const list = (await call("GET", "/api/sales?limit=100", { token: s.owner.token })).data.sales;
    const sum = (fn) => list.reduce((total, bill) => total + fn(bill), 0);

    const r = await call("GET", "/api/reports/summary", { token: s.owner.token });
    assert.equal(r.status, 200);
    const x = r.data.summary;
    assert.equal(x.bills, 4);
    near(x.billed, sum((b) => b.total), "billed amount", 0.05);
    near(x.netSales, sum((b) => b.subtotal - b.discountAmount), "net sales", 0.05);
    near(x.gst, sum((b) => b.taxAmount), "GST", 0.05);
    near(x.discount, sum((b) => b.discountAmount), "discount", 0.05);

    // Gross profit, worked out again here from the raw bills
    let profit = 0;
    for (const bill of list) {
      const known = bill.items.filter((i) => i.costPrice > 0);
      const revenue = known.reduce((t, i) => t + i.lineTotal, 0);
      const cost = known.reduce((t, i) => t + i.costPrice * i.quantity, 0);
      const discountShare = bill.subtotal > 0 ? bill.discountAmount * (revenue / bill.subtotal) : 0;
      profit += revenue - discountShare - cost;
    }
    near(x.grossProfit, profit, "gross profit", 0.05);
    assert.equal(x.unknownCostLines, 0);
  });

  it("the daily trend adds up to the same billed amount", async () => {
    const r = await call("GET", `/api/reports/trend?from=${TODAY}&to=${TODAY}&period=daily`, { token: s.owner.token });
    assert.equal(r.data.trend.length, 1);
    const summary = await call("GET", `/api/reports/summary?from=${TODAY}&to=${TODAY}`, { token: s.owner.token });
    near(r.data.trend[0].sales, summary.data.summary.billed, "trend vs summary", 0.05);
    assert.equal(r.data.trend[0].bills, 4);
  });

  it("product-wise report shows the quantities sold", async () => {
    const r = await call("GET", `/api/reports/products?from=${TODAY}&to=${TODAY}`, { token: s.owner.token });
    const byName = Object.fromEntries(r.data.products.map((p) => [p.name, p]));
    assert.equal(byName["Test Rice"].quantity, 14); // 3 + 10 + 1
    assert.equal(byName["Test Dal"].quantity, 9);
    assert.equal(byName["Test Butter"].quantity, 1);
    near(byName["Test Rice"].revenue, 14 * 64, "rice revenue");
  });

  it("report dates are validated", async () => {
    assert.equal((await call("GET", "/api/reports/summary?from=2026-13-45", { token: s.owner.token })).status, 400);
    assert.equal((await call("GET", "/api/reports/summary?from=2026-12-10&to=2026-12-01", { token: s.owner.token })).status, 400);
    assert.equal((await call("GET", "/api/reports/trend?period=hourly", { token: s.owner.token })).status, 400);
  });

  it("the dashboard agrees with the reports", async () => {
    const d = await call("GET", "/api/dashboard/summary", { token: s.owner.token });
    assert.equal(d.data.stats.todayTransactions, 4);
    const summary = await call("GET", `/api/reports/summary?from=${TODAY}&to=${TODAY}`, { token: s.owner.token });
    near(d.data.ownerStats.todaySales, summary.data.summary.billed, "dashboard vs report", 0.05);
    assert.equal(d.data.recentSales.length, 4);
  });
});

describe("8. Shops cannot see each other's data", () => {
  it("a second owner starts with an empty shop", async () => {
    const r = await call("POST", "/api/auth/register", {
      body: { name: "Other Owner", email: s.ownerB.email, password: PASSWORD, shopName: `Other Shop ${STAMP}` },
    });
    assert.equal(r.status, 201);
    s.ownerB.token = r.data.token;

    const products = await call("GET", "/api/products", { token: s.ownerB.token });
    assert.equal(products.data.total, 0);
    const sales = await call("GET", "/api/sales", { token: s.ownerB.token });
    assert.equal(sales.data.total, 0);
    const dash = await call("GET", "/api/dashboard/summary", { token: s.ownerB.token });
    assert.equal(dash.data.stats.totalProducts, 0);
  });

  it("cannot read, edit, sell, restock or forecast another shop's product", async () => {
    const t = s.ownerB.token;
    const id = s.p.rice._id;
    assert.equal((await call("GET", `/api/products/${id}`, { token: t })).status, 404);
    assert.equal((await call("PUT", `/api/products/${id}`, { token: t, body: { name: "Hacked", sellingPrice: 1, costPrice: 1, stock: 1, reorderLevel: 1 } })).status, 404);
    assert.equal((await call("PATCH", `/api/products/${id}/status`, { token: t })).status, 404);
    assert.equal((await sell([{ productId: id, quantity: 1 }], {}, t)).status, 404);
    assert.equal((await call("POST", "/api/inventory/movements", { token: t, body: { productId: id, type: "purchase", quantity: 5 } })).status, 404);
    assert.equal((await call("GET", `/api/forecast/product/${id}`, { token: t })).status, 404);
    assert.equal(await stockOf(id), 25, "stock of the first shop is untouched");
  });

  it("cannot see or switch off another shop's users", async () => {
    const list = await call("GET", "/api/users", { token: s.ownerB.token });
    assert.ok(list.data.users.every((u) => u.email === s.ownerB.email));
    assert.equal((await call("PATCH", `/api/users/${s.cashier.id}/status`, { token: s.ownerB.token })).status, 404);
  });
});

describe("9. Demand forecast", () => {
  it("rejects invalid settings", async () => {
    const t = s.owner.token;
    assert.equal((await call("POST", "/api/forecast/generate", { token: t, body: { window: 5 } })).status, 400);
    assert.equal((await call("POST", "/api/forecast/generate", { token: t, body: { horizon: 10 } })).status, 400);
    assert.equal((await call("POST", "/api/forecast/generate", { token: t, body: { leadTime: 0 } })).status, 400);
    assert.equal((await call("POST", "/api/forecast/generate", { token: t, body: { serviceLevel: 80 } })).status, 400);
  });

  it("warns about missing history for a shop whose products were all added today", async () => {
    const r = await call("POST", "/api/forecast/generate", { token: s.owner.token, body: {} });
    assert.equal(r.status, 201);
    const f = r.data.forecast;
    assert.equal(f.params.window, 14);
    assert.equal(f.meta.shopHistoryDays, 0);
    assert.equal(f.items.length, 3);
    assert.equal(f.summary.lowData, 3);
    for (const item of f.items) {
      assert.equal(item.avgDaily, 0, "today's sales are not counted");
      assert.equal(item.status, "no-demand");
      assert.equal(item.confidence, "low");
      assert.ok(item.warnings.some((w) => /No sales history/.test(w)));
    }
    s.forecastId = f._id;
  });

  it("the latest saved forecast can be loaded again", async () => {
    const r = await call("GET", "/api/forecast/latest", { token: s.owner.token });
    assert.equal(r.data.forecast._id, s.forecastId);
  });

  it("the other shop has no forecast", async () => {
    const r = await call("GET", "/api/forecast/latest", { token: s.ownerB.token });
    assert.equal(r.data.forecast, null);
  });

  it("returns chart data for one product", async () => {
    const r = await call("GET", `/api/forecast/product/${s.p.rice._id}?window=7&horizon=14`, { token: s.owner.token });
    assert.equal(r.status, 200);
    assert.equal(r.data.item.name, "Test Rice");
    assert.equal(r.data.chart.filter((row) => row.forecast !== null).length, 14);
  });
});