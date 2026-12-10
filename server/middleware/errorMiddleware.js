// 404 for any route that did not match
const notFound = (req, res, next) => {
  res.status(404);
  next(new Error(`Route not found: ${req.method} ${req.originalUrl}`));
};

// Central error handler. Express 5 forwards errors thrown inside async
// controllers here automatically, so controllers do not need try/catch.
const errorHandler = (err, req, res, next) => {
  let status = res.statusCode && res.statusCode !== 200 ? res.statusCode : 500;
  let message = err.message || "Server error";

  // Duplicate unique field (e.g. email, or SKU inside a shop)
  if (err.code === 11000) {
    status = 409;
    const field =
      Object.keys(err.keyPattern || {}).filter((k) => k !== "shop")[0] || "value";
    message = `${field.charAt(0).toUpperCase() + field.slice(1)} already exists`;
  }

  // Mongoose schema validation
  if (err.name === "ValidationError") {
    status = 400;
    message = Object.values(err.errors).map((e) => e.message).join(", ");
  }

  // Bad ObjectId in a URL
  if (err.name === "CastError") {
    status = 400;
    message = `Invalid ${err.path}`;
  }

  res.status(status).json({
    success: false,
    message,
    stack: process.env.NODE_ENV === "production" ? undefined : err.stack,
  });
};

module.exports = { notFound, errorHandler };