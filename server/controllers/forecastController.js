const {
  generateForecast,
  getLatestForecast,
  getProductForecast,
} = require("../services/forecastService");

// Keeps the HTTP status of errors thrown by the service
const withStatus = async (res, fn) => {
  try {
    return await fn();
  } catch (error) {
    if (error.statusCode) res.status(error.statusCode);
    throw error;
  }
};

// @route  POST /api/forecast/generate   body: { window, horizon, leadTime, serviceLevel }
exports.generate = async (req, res) => {
  const forecast = await withStatus(res, () => generateForecast(req.user, req.body));
  res.status(201).json({ success: true, forecast });
};

// @route  GET /api/forecast/latest
exports.getLatest = async (req, res) => {
  const forecast = await getLatestForecast(req.user.shop._id);
  res.json({ success: true, forecast }); // null when no forecast has been generated yet
};

// @route  GET /api/forecast/product/:id?window=&horizon=&leadTime=&serviceLevel=
exports.getProduct = async (req, res) => {
  const result = await withStatus(res, () =>
    getProductForecast(req.user.shop._id, req.params.id, req.query)
  );
  res.json({ success: true, ...result });
};