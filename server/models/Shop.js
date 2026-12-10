const mongoose = require("mongoose");

const shopSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, "Shop name is required"],
      trim: true,
      maxlength: [100, "Shop name cannot exceed 100 characters"],
    },
    // Set right after the owner account is created during registration
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
    },
    phone: { type: String, trim: true },
    address: { type: String, trim: true },
    currency: { type: String, default: "INR" },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

module.exports = mongoose.model("Shop", shopSchema);