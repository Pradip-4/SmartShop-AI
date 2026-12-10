const express = require("express");
const { generate, getLatest, getProduct } = require("../controllers/forecastController");
const { protect } = require("../middleware/authMiddleware");
const { authorizeRoles } = require("../middleware/roleMiddleware");

const router = express.Router();

// Forecasts drive purchasing decisions, so they are for the owner
router.use(protect, authorizeRoles("owner"));

router.post("/generate", generate);
router.get("/latest", getLatest);
router.get("/product/:id", getProduct);

module.exports = router;