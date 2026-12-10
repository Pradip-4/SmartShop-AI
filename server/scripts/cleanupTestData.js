// Removes the accounts and shops created by the automated tests and the Postman collection
// (emails like test-...@shopsmart.test and pm-...@shopsmart.test), with all their data.
//   npm run test:cleanup            -> deletes
//   npm run test:cleanup -- --dry   -> only shows what would be deleted
require("dotenv").config();
const mongoose = require("mongoose");
const User = require("../models/User");
const Shop = require("../models/Shop");
const Product = require("../models/Product");
const Sale = require("../models/Sale");
const StockMovement = require("../models/StockMovement");
const Forecast = require("../models/Forecast");
const Counter = require("../models/Counter");

const TEST_EMAIL = /^(test|pm)-.*@shopsmart\.test$/;

(async () => {
  const dry = process.argv.includes("--dry");
  await mongoose.connect(process.env.MONGO_URI);

  const testUsers = await User.find({ email: TEST_EMAIL }).select("shop email");
  const shopIds = [...new Set(testUsers.map((u) => String(u.shop)).filter((id) => id !== "undefined"))];

  // Safety: only delete a shop if every user in it is a test user
  const safeShops = [];
  for (const id of shopIds) {
    const others = await User.countDocuments({ shop: id, email: { $not: TEST_EMAIL } });
    if (others > 0) console.warn(`Skipping shop ${id}: it has non-test users.`);
    else safeShops.push(new mongoose.Types.ObjectId(id));
  }

  const counts = {
    shops: safeShops.length,
    users: await User.countDocuments({ shop: { $in: safeShops } }),
    products: await Product.countDocuments({ shop: { $in: safeShops } }),
    sales: await Sale.countDocuments({ shop: { $in: safeShops } }),
    stockMovements: await StockMovement.countDocuments({ shop: { $in: safeShops } }),
    forecasts: await Forecast.countDocuments({ shop: { $in: safeShops } }),
  };
  console.log(dry ? "Would delete:" : "Deleting:", counts);

  if (!dry && safeShops.length) {
    await Promise.all([
      Product.deleteMany({ shop: { $in: safeShops } }),
      Sale.deleteMany({ shop: { $in: safeShops } }),
      StockMovement.deleteMany({ shop: { $in: safeShops } }),
      Forecast.deleteMany({ shop: { $in: safeShops } }),
      ...safeShops.map((id) => Counter.deleteMany({ _id: new RegExp(`^bill:${id}:`) })),
    ]);
    await User.deleteMany({ shop: { $in: safeShops } });
    await Shop.deleteMany({ _id: { $in: safeShops } });
    console.log("Done.");
  }

  await mongoose.disconnect();
})().catch((err) => {
  console.error(err.message);
  process.exit(1);
});