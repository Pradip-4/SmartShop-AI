require("dotenv").config();

const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const { rateLimit } = require("express-rate-limit");
const connectDB = require("./config/db");
const { notFound, errorHandler } = require("./middleware/errorMiddleware");

const authRoutes = require("./routes/authRoutes");
const userRoutes = require("./routes/userRoutes");
const productRoutes = require("./routes/productRoutes");
const billingRoutes = require("./routes/billingRoutes");
const inventoryRoutes = require("./routes/inventoryRoutes");
const dashboardRoutes = require("./routes/dashboardRoutes");
const salesRoutes = require("./routes/salesRoutes");
const reportRoutes = require("./routes/reportRoutes");
const forecastRoutes = require("./routes/forecastRoutes");

const app = express();

// Website address(es) allowed to call this API. Separate several with commas.
// Example: CLIENT_URL=https://shopsmart-ai.vercel.app
const allowedOrigins = (process.env.CLIENT_URL || "http://localhost:5173")
  .split(",")
  .map((url) => url.trim().replace(/\/+$/, ""))
  .filter(Boolean);

app.use(helmet({ crossOriginResourcePolicy: { policy: "cross-origin" } }));
app.use(cors({ origin: allowedOrigins }));
app.use(express.json());

// Slows down password guessing on the live site:
// 10 failed logins per account per 15 minutes. Successful logins are not counted.
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  skipSuccessfulRequests: true,
  skip: () => process.env.NODE_ENV !== "production",
  keyGenerator: (req) => String(req.body?.email || "anonymous").toLowerCase(),
  standardHeaders: "draft-7",
  legacyHeaders: false,
  validate: false,
  message: { success: false, message: "Too many failed login attempts. Try again in 15 minutes." },
});
app.use("/api/auth/login", loginLimiter);

// Test API route (also used as the health check by the hosting service)
app.get("/", (req, res) => {
  res.status(200).json({
    success: true,
    message: "Welcome to ShopSmart AI API",
    status: "Backend is running",
  });
});

// API routes
app.use("/api/auth", authRoutes);
app.use("/api/users", userRoutes);
app.use("/api/products", productRoutes);
app.use("/api/billing", billingRoutes);
app.use("/api/inventory", inventoryRoutes);
app.use("/api/dashboard", dashboardRoutes);
app.use("/api/sales", salesRoutes);
app.use("/api/reports", reportRoutes);
app.use("/api/forecast", forecastRoutes);

// Must come after all routes
app.use(notFound);
app.use(errorHandler);

// Start server
const startServer = async () => {
  try {
    const missing = ["MONGO_URI", "JWT_SECRET"].filter((name) => !process.env[name]);
    if (missing.length) {
      throw new Error(`Missing environment variable(s): ${missing.join(", ")}`);
    }

    await connectDB();

    const PORT = process.env.PORT || 5000;

    app.listen(PORT, () => {
      console.log(`Server running on port ${PORT}`);
    });
  } catch (error) {
    console.error("Server startup failed:", error.message);
    process.exit(1);
  }
};

startServer();