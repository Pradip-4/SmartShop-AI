const express = require("express");
const { getSales } = require("../controllers/salesController");
const { protect } = require("../middleware/authMiddleware");
const { authorizeRoles } = require("../middleware/roleMiddleware");

const router = express.Router();

router.use(protect, authorizeRoles("owner", "cashier"));

router.get("/", getSales);

module.exports = router;