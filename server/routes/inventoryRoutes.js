const express = require("express");
const { body } = require("express-validator");
const { createMovement, getMovements } = require("../controllers/inventoryController");
const { protect } = require("../middleware/authMiddleware");
const { authorizeRoles } = require("../middleware/roleMiddleware");
const validate = require("../middleware/validateMiddleware");

const router = express.Router();

const movementRules = [
  body("productId").isMongoId().withMessage("Select a valid product"),
  body("type")
    .isIn(["purchase", "return", "damage", "adjustment"])
    .withMessage("Invalid movement type"),
  body("quantity")
    .if(body("type").isIn(["purchase", "return", "damage"]))
    .isFloat({ gt: 0 })
    .withMessage("Quantity must be greater than 0"),
  body("newStock")
    .if(body("type").equals("adjustment"))
    .isFloat({ min: 0 })
    .withMessage("Counted stock must be 0 or more"),
  body("unitCost").optional().isFloat({ min: 0 }).withMessage("Unit cost must be 0 or more"),
  body("note").optional().trim().isLength({ max: 200 }).withMessage("Reason is too long"),
  body("reference").optional().trim().isLength({ max: 60 }).withMessage("Reference is too long"),
  body("supplier").optional().trim().isLength({ max: 80 }).withMessage("Supplier name is too long"),
];

// Inventory is managed by the shop owner
router.use(protect, authorizeRoles("owner"));

router.post("/movements", movementRules, validate, createMovement);
router.get("/movements", getMovements);

module.exports = router;