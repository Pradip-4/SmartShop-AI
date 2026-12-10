const express = require("express");
const { body } = require("express-validator");
const {
  getUsers,
  createCashier,
  toggleUserStatus,
} = require("../controllers/userController");
const { protect } = require("../middleware/authMiddleware");
const { authorizeRoles } = require("../middleware/roleMiddleware");
const validate = require("../middleware/validateMiddleware");

const router = express.Router();

router.use(protect);

router.get("/", authorizeRoles("owner", "admin"), getUsers);

router.post(
  "/",
  authorizeRoles("owner"),
  [
    body("name").trim().notEmpty().withMessage("Name is required"),
    body("email").trim().toLowerCase().isEmail().withMessage("Enter a valid email"),
    body("password")
      .isLength({ min: 6 })
      .withMessage("Password must be at least 6 characters"),
  ],
  validate,
  createCashier
);

router.patch("/:id/status", authorizeRoles("owner", "admin"), toggleUserStatus);

module.exports = router;