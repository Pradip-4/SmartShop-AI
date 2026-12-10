const express = require("express");
const { getSummary, getTrend, getProductSales } = require("../controllers/reportController");
const { protect } = require("../middleware/authMiddleware");
const { authorizeRoles } = require("../middleware/roleMiddleware");

const router = express.Router();

// Reports show revenue and profit, so they are for the owner only
router.use(protect, authorizeRoles("owner"));

router.get("/summary", getSummary);
router.get("/trend", getTrend);
router.get("/products", getProductSales);

module.exports = router;