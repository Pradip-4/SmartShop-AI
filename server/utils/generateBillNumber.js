const Counter = require("../models/Counter");

// Today's date in India, as YYYYMMDD
const today = () =>
  new Date()
    .toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" })
    .replaceAll("-", "");

// Example result: SS-20261207-0001 (the number restarts each day, per shop)
async function generateBillNumber(shopId, session) {
  const day = today();

  const counter = await Counter.findOneAndUpdate(
    { _id: `bill:${shopId}:${day}` },
    { $inc: { seq: 1 } },
    { upsert: true, returnDocument: "after", session }
  );

  return `SS-${day}-${String(counter.seq).padStart(4, "0")}`;
}

module.exports = generateBillNumber;