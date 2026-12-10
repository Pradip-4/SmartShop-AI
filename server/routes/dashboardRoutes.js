const express = require("express");
const { getSummary } = require("../controllers/dashboardController");
const { protect } = require("../middleware/authMiddleware");
const { authorizeRoles } = require("../middleware/roleMiddleware");

const router = express.Router();

router.use(protect, authorizeRoles("owner", "cashier"));

router.get("/summary", getSummary);

module.exports = router;