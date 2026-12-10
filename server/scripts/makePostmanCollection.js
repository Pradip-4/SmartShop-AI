// Builds a Postman collection with ready-made tests for every endpoint.
//   npm run postman
// Creates: tests/postman/ShopSmart-AI.postman_collection.json
// Import it in Postman (Import > File), then use Run collection. Run the whole collection in order.
const fs = require("fs");
const path = require("path");

const raw = String.raw;
const PASSWORD = "Test@12345";

// step(name, method, url, { auth, body, status, tests, save, pre })
//   auth:   "owner" | "cashier" | undefined (no token)
//   tests:  [[label, "code using json"]]
//   save:   { variableName: "expression using json" }
const step = (name, method, url, o = {}) => ({ name, method, url, status: 200, ...o });

const folders = [
  {
    name: "1. Authentication",
    steps: [
      step("Health check", "GET", "/", { tests: [["API reports success", "pm.expect(json.success).to.be.true;"]] }),
      step("Register owner and shop", "POST", "/api/auth/register", {
        status: 201,
        pre: ['pm.collectionVariables.set("runId", String(Date.now()));'],
        body: { name: "PM Owner", email: "pm-owner-{{runId}}@shopsmart.test", password: PASSWORD, shopName: "PM Shop {{runId}}" },
        tests: [
          ["Role is owner", 'pm.expect(json.user.role).to.eql("owner");'],
          ["Password is never returned", "pm.expect(json.user.password).to.be.undefined;"],
        ],
        save: { ownerToken: "json.token", ownerId: "json.user.id" },
      }),
      step("Register with the same email is rejected", "POST", "/api/auth/register", {
        status: 409,
        body: { name: "PM Owner", email: "pm-owner-{{runId}}@shopsmart.test", password: PASSWORD, shopName: "Another" },
      }),
      step("Register with an invalid email is rejected", "POST", "/api/auth/register", {
        status: 400,
        body: { name: "X", email: "bad", password: PASSWORD, shopName: "Shop" },
      }),
      step("Login with a wrong password is rejected", "POST", "/api/auth/login", {
        status: 401,
        body: { email: "pm-owner-{{runId}}@shopsmart.test", password: "wrong-password" },
      }),
      step("Login owner", "POST", "/api/auth/login", {
        body: { email: "pm-owner-{{runId}}@shopsmart.test", password: PASSWORD },
        tests: [["A token is returned", "pm.expect(json.token).to.be.a('string');"]],
        save: { ownerToken: "json.token" },
      }),
      step("Get my profile", "GET", "/api/auth/me", {
        auth: "owner",
        tests: [["Profile belongs to the owner", 'pm.expect(json.user.email).to.include("pm-owner-");']],
      }),
      step("Profile without a token is rejected", "GET", "/api/auth/me", { status: 401 }),
    ],
  },
  {
    name: "2. Users and roles",
    steps: [
      step("Owner creates a cashier", "POST", "/api/users", {
        auth: "owner",
        status: 201,
        body: { name: "PM Cashier", email: "pm-cashier-{{runId}}@shopsmart.test", password: PASSWORD },
        tests: [["Role is cashier", 'pm.expect(json.user.role).to.eql("cashier");']],
        save: { cashierId: "json.user.id" },
      }),
      step("Login cashier", "POST", "/api/auth/login", {
        body: { email: "pm-cashier-{{runId}}@shopsmart.test", password: PASSWORD },
        tests: [["Role is cashier", 'pm.expect(json.user.role).to.eql("cashier");']],
        save: { cashierToken: "json.token" },
      }),
      step("Owner lists users", "GET", "/api/users", {
        auth: "owner",
        tests: [["Owner and cashier are listed", "pm.expect(json.count).to.be.at.least(2);"]],
      }),
      step("Cashier cannot create users", "POST", "/api/users", {
        auth: "cashier",
        status: 403,
        body: { name: "X", email: "pm-x-{{runId}}@shopsmart.test", password: PASSWORD },
      }),
      step("Owner cannot deactivate themselves", "PATCH", "/api/users/{{ownerId}}/status", { auth: "owner", status: 400 }),
      step("Owner deactivates the cashier", "PATCH", "/api/users/{{cashierId}}/status", {
        auth: "owner",
        tests: [["Cashier is deactivated", "pm.expect(json.user.isActive).to.be.false;"]],
      }),
      step("Deactivated cashier cannot log in", "POST", "/api/auth/login", {
        status: 403,
        body: { email: "pm-cashier-{{runId}}@shopsmart.test", password: PASSWORD },
      }),
      step("Deactivated cashier's old token stops working", "GET", "/api/auth/me", { auth: "cashier", status: 401 }),
      step("Owner reactivates the cashier", "PATCH", "/api/users/{{cashierId}}/status", {
        auth: "owner",
        tests: [["Cashier is active again", "pm.expect(json.user.isActive).to.be.true;"]],
      }),
    ],
  },
  {
    name: "3. Products",
    steps: [
      step("Create product: Rice", "POST", "/api/products", {
        auth: "owner",
        status: 201,
        body: { name: "PM Rice", sku: "pm-rice-{{runId}}", category: "Grocery", unit: "kg", costPrice: 60, sellingPrice: 64, stock: 100, reorderLevel: 5 },
        tests: [["SKU is stored in capitals", 'pm.expect(json.product.sku).to.include("PM-RICE-");']],
        save: { productId1: "json.product._id" },
      }),
      step("Create product: Dal (low stock)", "POST", "/api/products", {
        auth: "owner",
        status: 201,
        body: { name: "PM Dal", sku: "pm-dal-{{runId}}", category: "Grocery", unit: "pcs", costPrice: 140, sellingPrice: 165, stock: 4, reorderLevel: 6 },
        save: { productId2: "json.product._id" },
      }),
      step("Negative price is rejected", "POST", "/api/products", {
        auth: "owner",
        status: 400,
        body: { name: "Bad", sellingPrice: -5, costPrice: 1, stock: 1, reorderLevel: 1 },
      }),
      step("Duplicate SKU is rejected", "POST", "/api/products", {
        auth: "owner",
        status: 409,
        body: { name: "Copy", sku: "pm-rice-{{runId}}", sellingPrice: 10, costPrice: 5, stock: 1, reorderLevel: 1 },
      }),
      step("Cashier can list products", "GET", "/api/products", {
        auth: "cashier",
        tests: [["Both products are listed", "pm.expect(json.total).to.eql(2);"]],
      }),
      step("Search by name", "GET", "/api/products?search=dal", {
        auth: "owner",
        tests: [["Only Dal is found", "pm.expect(json.total).to.eql(1);"]],
      }),
      step("Low-stock filter", "GET", "/api/products?lowStock=true", {
        auth: "owner",
        tests: [
          ["Every product is at or below its reorder level", "pm.expect(json.products.every(p => p.stock <= p.reorderLevel)).to.be.true;"],
          ["Dal is included", 'pm.expect(json.products.some(p => p._id === pm.collectionVariables.get("productId2"))).to.be.true;'],
        ],
      }),
      step("List categories", "GET", "/api/products/categories", {
        auth: "owner",
        tests: [["Grocery is listed", 'pm.expect(json.categories).to.include("Grocery");']],
      }),
      step("Get one product", "GET", "/api/products/{{productId1}}", {
        auth: "owner",
        tests: [["Name matches", 'pm.expect(json.product.name).to.eql("PM Rice");']],
      }),
      step("Cashier cannot create products", "POST", "/api/products", {
        auth: "cashier",
        status: 403,
        body: { name: "X", sellingPrice: 1, costPrice: 1, stock: 1, reorderLevel: 1 },
      }),
      step("Edit product (stock cannot be changed here)", "PUT", "/api/products/{{productId1}}", {
        auth: "owner",
        body: { name: "PM Rice", category: "Staples", costPrice: 60, sellingPrice: 64, stock: 999, reorderLevel: 5 },
        tests: [
          ["Category changed", 'pm.expect(json.product.category).to.eql("Staples");'],
          ["Stock stayed at 100", "pm.expect(json.product.stock).to.eql(100);"],
        ],
      }),
      step("Deactivate Dal", "PATCH", "/api/products/{{productId2}}/status", {
        auth: "owner",
        tests: [["Dal is deactivated", "pm.expect(json.product.isActive).to.be.false;"]],
      }),
      step("Reactivate Dal", "PATCH", "/api/products/{{productId2}}/status", {
        auth: "owner",
        tests: [["Dal is active", "pm.expect(json.product.isActive).to.be.true;"]],
      }),
    ],
  },
  {
    name: "4. Inventory",
    steps: [
      step("Purchase: add stock to Dal", "POST", "/api/inventory/movements", {
        auth: "owner",
        status: 201,
        body: { productId: "{{productId2}}", type: "purchase", quantity: 10, unitCost: 140, updateCostPrice: true, supplier: "PM Wholesaler" },
        tests: [
          ["Stock went from 4 to 14", "pm.expect(json.movement.stockBefore).to.eql(4); pm.expect(json.movement.stockAfter).to.eql(14);"],
        ],
      }),
      step("Return: customer brings back 2", "POST", "/api/inventory/movements", {
        auth: "owner",
        status: 201,
        body: { productId: "{{productId2}}", type: "return", quantity: 2 },
        tests: [["Stock is 16", "pm.expect(json.movement.stockAfter).to.eql(16);"]],
      }),
      step("Damaged goods without a reason is rejected", "POST", "/api/inventory/movements", {
        auth: "owner",
        status: 400,
        body: { productId: "{{productId2}}", type: "damage", quantity: 1 },
      }),
      step("Damaged goods larger than stock is rejected", "POST", "/api/inventory/movements", {
        auth: "owner",
        status: 400,
        body: { productId: "{{productId2}}", type: "damage", quantity: 1000, note: "test" },
      }),
      step("Stock count correction", "POST", "/api/inventory/movements", {
        auth: "owner",
        status: 201,
        body: { productId: "{{productId2}}", type: "adjustment", newStock: 15, note: "Monthly count" },
        tests: [["Change is -1", "pm.expect(json.movement.quantityChange).to.eql(-1);"]],
      }),
      step("Movement history", "GET", "/api/inventory/movements?productId={{productId2}}", {
        auth: "owner",
        tests: [["Opening, purchase, return and count are recorded", "pm.expect(json.total).to.be.at.least(4);"]],
      }),
      step("Cashier cannot view inventory", "GET", "/api/inventory/movements", { auth: "cashier", status: 403 }),
    ],
  },
  {
    name: "5. Billing",
    steps: [
      step("Cashier makes a sale (2 x 64, 10% off, 5% GST)", "POST", "/api/billing", {
        auth: "cashier",
        status: 201,
        body: { items: [{ productId: "{{productId1}}", quantity: 2 }], discountType: "percent", discountValue: 10, taxRate: 5, paymentMethod: "upi", paymentStatus: "paid" },
        tests: [
          ["Bill number format", raw`pm.expect(json.sale.billNumber).to.match(/^SS-\d{8}-\d{4}$/);`],
          ["Total is 120.96", "pm.expect(json.sale.total).to.be.closeTo(120.96, 0.01);"],
          ["Cashier name is saved", 'pm.expect(json.sale.cashierName).to.eql("PM Cashier");'],
        ],
        save: { saleId: "json.sale._id" },
      }),
      step("Selling more than the stock is rejected", "POST", "/api/billing", {
        auth: "cashier",
        status: 400,
        body: { items: [{ productId: "{{productId1}}", quantity: 100000 }] },
      }),
      step("Empty cart is rejected", "POST", "/api/billing", { auth: "cashier", status: 400, body: { items: [] } }),
      step("Invalid product id is rejected", "POST", "/api/billing", {
        auth: "cashier",
        status: 400,
        body: { items: [{ productId: "abc", quantity: 1 }] },
      }),
      step("Billing without a token is rejected", "POST", "/api/billing", {
        status: 401,
        body: { items: [{ productId: "{{productId1}}", quantity: 1 }] },
      }),
      step("Fetch the bill again", "GET", "/api/billing/{{saleId}}", {
        auth: "cashier",
        tests: [["Same bill", 'pm.expect(json.sale._id).to.eql(pm.collectionVariables.get("saleId"));']],
      }),
      step("Rice stock dropped to 98", "GET", "/api/products/{{productId1}}", {
        auth: "owner",
        tests: [["Stock is 98", "pm.expect(json.product.stock).to.eql(98);"]],
      }),
    ],
  },
  {
    name: "6. Sales history and dashboard",
    steps: [
      step("Owner sees all bills", "GET", "/api/sales", {
        auth: "owner",
        tests: [["At least one bill", "pm.expect(json.total).to.be.at.least(1);"]],
      }),
      step("Cashier sees only their own bills", "GET", "/api/sales", {
        auth: "cashier",
        tests: [["All bills are the cashier's", 'pm.expect(json.sales.every(s => s.cashierName === "PM Cashier")).to.be.true;']],
      }),
      step("Owner dashboard has revenue and chart", "GET", "/api/dashboard/summary", {
        auth: "owner",
        tests: [
          ["Owner stats are present", 'pm.expect(json.ownerStats).to.be.an("object");'],
          ["Chart has 7 days", "pm.expect(json.chart.length).to.eql(7);"],
          ["Today has at least 1 transaction", "pm.expect(json.stats.todayTransactions).to.be.at.least(1);"],
        ],
      }),
      step("Cashier dashboard hides revenue", "GET", "/api/dashboard/summary", {
        auth: "cashier",
        tests: [
          ["No owner stats", "pm.expect(json.ownerStats).to.be.null;"],
          ["No chart", "pm.expect(json.chart).to.be.null;"],
        ],
      }),
    ],
  },
  {
    name: "7. Reports",
    steps: [
      step("Summary (last 30 days)", "GET", "/api/reports/summary", {
        auth: "owner",
        tests: [
          ["At least one bill", "pm.expect(json.summary.bills).to.be.at.least(1);"],
          ["Net sales is billed amount minus GST", "pm.expect(json.summary.netSales + json.summary.gst).to.be.closeTo(json.summary.billed, 0.05);"],
        ],
      }),
      step("Weekly trend", "GET", "/api/reports/trend?period=weekly", {
        auth: "owner",
        tests: [["Period is weekly", 'pm.expect(json.period).to.eql("weekly");']],
      }),
      step("Product-wise sales", "GET", "/api/reports/products", {
        auth: "owner",
        tests: [["Rice appears", 'pm.expect(json.products.some(p => p.name === "PM Rice")).to.be.true;']],
      }),
      step("Cashier cannot open reports", "GET", "/api/reports/summary", { auth: "cashier", status: 403 }),
      step("Invalid date is rejected", "GET", "/api/reports/summary?from=2026-13-45", { auth: "owner", status: 400 }),
    ],
  },
  {
    name: "8. Forecast",
    steps: [
      step("Generate forecast", "POST", "/api/forecast/generate", {
        auth: "owner",
        status: 201,
        body: { window: 14, horizon: 7, leadTime: 3, serviceLevel: 95 },
        tests: [
          ["Both products are analysed", "pm.expect(json.forecast.items.length).to.eql(2);"],
          ["Settings are saved", "pm.expect(json.forecast.params.window).to.eql(14);"],
        ],
      }),
      step("Invalid window is rejected", "POST", "/api/forecast/generate", { auth: "owner", status: 400, body: { window: 5 } }),
      step("Cashier cannot generate forecasts", "POST", "/api/forecast/generate", { auth: "cashier", status: 403, body: {} }),
      step("Latest forecast", "GET", "/api/forecast/latest", {
        auth: "owner",
        tests: [["A forecast exists", "pm.expect(json.forecast).to.not.be.null;"]],
      }),
      step("Chart data for one product", "GET", "/api/forecast/product/{{productId1}}?window=7&horizon=14", {
        auth: "owner",
        tests: [["14 forecast days", "pm.expect(json.chart.filter(r => r.forecast !== null).length).to.eql(14);"]],
      }),
    ],
  },
];

const tokenVar = { owner: "{{ownerToken}}", cashier: "{{cashierToken}}" };

function toItem(s) {
  const exec = [`pm.test("Status is ${s.status}", () => pm.response.to.have.status(${s.status}));`];
  if (s.tests || s.save) exec.push("const json = pm.response.json();");
  (s.tests || []).forEach(([label, code]) => exec.push(`pm.test(${JSON.stringify(label)}, () => { ${code} });`));
  Object.entries(s.save || {}).forEach(([name, expr]) =>
    exec.push(`pm.collectionVariables.set(${JSON.stringify(name)}, String(${expr}));`)
  );

  const header = [];
  if (s.body) header.push({ key: "Content-Type", value: "application/json" });
  if (s.auth) header.push({ key: "Authorization", value: `Bearer ${tokenVar[s.auth]}` });

  const event = [{ listen: "test", script: { type: "text/javascript", exec } }];
  if (s.pre) event.unshift({ listen: "prerequest", script: { type: "text/javascript", exec: s.pre } });

  return {
    name: s.name,
    event,
    request: {
      method: s.method,
      header,
      ...(s.body ? { body: { mode: "raw", raw: JSON.stringify(s.body, null, 2), options: { raw: { language: "json" } } } } : {}),
      url: `{{baseUrl}}${s.url}`,
    },
  };
}

const collection = {
  info: {
    name: "ShopSmart AI API tests",
    description:
      "Start the backend (npm run dev), then run the whole collection in order with Run collection. Each run creates a fresh test shop. Remove test data afterwards with: npm run test:cleanup",
    schema: "https://schema.getpostman.com/json/collection/v2.1.0/collection.json",
  },
  variable: [
    { key: "baseUrl", value: "http://localhost:5000" },
    ...["runId", "ownerToken", "ownerId", "cashierToken", "cashierId", "productId1", "productId2", "saleId"].map((key) => ({ key, value: "" })),
  ],
  item: folders.map((f) => ({ name: f.name, item: f.steps.map(toItem) })),
};

const outDir = path.join(__dirname, "..", "tests", "postman");
fs.mkdirSync(outDir, { recursive: true });
const file = path.join(outDir, "ShopSmart-AI.postman_collection.json");
fs.writeFileSync(file, JSON.stringify(collection, null, 2));

const requests = folders.reduce((n, f) => n + f.steps.length, 0);
console.log(`Created ${file}`);
console.log(`${requests} requests in ${folders.length} folders. Import it in Postman, then click Run collection.`);