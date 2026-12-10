const express = require("express");
const { body } = require("express-validator");
const { createSale, getSale } = require("../controllers/billingController");
const { protect } = require("../middleware/authMiddleware");
const { authorizeRoles } = require("../middleware/roleMiddleware");
const validate = require("../middleware/validateMiddleware");

const router = express.Router();

const saleRules = [
  body("items").isArray({ min: 1 }).withMessage("Add at least one product to the bill"),
  body("items.*.productId").isMongoId().withMessage("Invalid product in cart"),
  body("items.*.quantity").isFloat({ gt: 0 }).withMessage("Quantity must be greater than 0"),
  body("discountType").optional().isIn(["amount", "percent"]).withMessage("Invalid discount type"),
  body("discountValue").optional().isFloat({ min: 0 }).withMessage("Discount cannot be negative"),
  body("taxRate").optional().isFloat({ min: 0, max: 100 }).withMessage("Invalid tax rate"),
  body("paymentMethod").optional().isIn(["cash", "upi", "card"]).withMessage("Invalid payment method"),
  body("paymentStatus").optional().isIn(["paid", "pending"]).withMessage("Invalid payment status"),
  body("customerName").optional().trim().isLength({ max: 80 }).withMessage("Customer name is too long"),
  body("customerPhone").optional().trim().isLength({ max: 20 }).withMessage("Phone number is too long"),
];

router.use(protect, authorizeRoles("owner", "cashier"));

router.post("/", saleRules, validate, createSale);
router.get("/:id", getSale);

module.exports = router;