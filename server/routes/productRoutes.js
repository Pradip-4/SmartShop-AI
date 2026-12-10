const express = require("express");
const { body } = require("express-validator");
const {
  getProducts,
  getCategories,
  getProduct,
  createProduct,
  updateProduct,
  toggleProductStatus,
} = require("../controllers/productController");
const { protect } = require("../middleware/authMiddleware");
const { authorizeRoles } = require("../middleware/roleMiddleware");
const validate = require("../middleware/validateMiddleware");

const router = express.Router();

const productRules = [
  body("name").trim().notEmpty().withMessage("Product name is required"),
  body("sellingPrice").isFloat({ min: 0 }).withMessage("Selling price must be 0 or more"),
  body("costPrice").isFloat({ min: 0 }).withMessage("Cost price must be 0 or more"),
  body("stock").isFloat({ min: 0 }).withMessage("Stock must be 0 or more"),
  body("reorderLevel").isFloat({ min: 0 }).withMessage("Reorder level must be 0 or more"),
];

// Owners and cashiers can read; only owners can change
router.use(protect, authorizeRoles("owner", "cashier"));

router.get("/", getProducts);
router.get("/categories", getCategories); // keep above "/:id"
router.get("/:id", getProduct);

router.post("/", authorizeRoles("owner"), productRules, validate, createProduct);
router.put("/:id", authorizeRoles("owner"), productRules, validate, updateProduct);
router.patch("/:id/status", authorizeRoles("owner"), toggleProductStatus);

module.exports = router;