const mongoose = require("mongoose");

// One document per shop per day. seq is increased atomically for each bill.
const counterSchema = new mongoose.Schema({
  _id: { type: String },
  seq: { type: Number, default: 0 },
});

module.exports = mongoose.model("Counter", counterSchema);