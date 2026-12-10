const mongoose = require("mongoose");

// One saved forecast run for a shop (a snapshot of the results at that time)
const forecastSchema = new mongoose.Schema(
  {
    shop: { type: mongoose.Schema.Types.ObjectId, ref: "Shop", required: true },
    generatedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    generatedByName: { type: String },

    params: {
      window: { type: Number, required: true },
      horizon: { type: Number, required: true },
      leadTime: { type: Number, required: true },
      serviceLevel: { type: Number, required: true },
      z: { type: Number, required: true },
    },

    meta: { type: mongoose.Schema.Types.Mixed },
    summary: { type: mongoose.Schema.Types.Mixed },
    items: { type: [mongoose.Schema.Types.Mixed], default: [] },
  },
  { timestamps: true }
);

forecastSchema.index({ shop: 1, createdAt: -1 });

module.exports = mongoose.model("Forecast", forecastSchema);