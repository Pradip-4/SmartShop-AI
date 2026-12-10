const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");

const ROLES = ["admin", "owner", "cashier"];

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, "Name is required"],
      trim: true,
      maxlength: [80, "Name cannot exceed 80 characters"],
    },
    email: {
      type: String,
      required: [true, "Email is required"],
      unique: true,
      lowercase: true,
      trim: true,
    },
    password: {
      type: String,
      required: [true, "Password is required"],
      minlength: [6, "Password must be at least 6 characters"],
      select: false, // never returned by default
    },
    role: {
      type: String,
      enum: ROLES,
      default: "cashier",
    },
    // Every owner/cashier belongs to one shop. Admin is platform-wide.
    shop: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Shop",
      required: function () {
        return this.role !== "admin";
      },
    },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

// Hash the password only when it is new or changed
userSchema.pre("save", async function () {
  if (!this.isModified("password")) return;
  this.password = await bcrypt.hash(this.password, 10);
});

userSchema.methods.matchPassword = function (enteredPassword) {
  return bcrypt.compare(enteredPassword, this.password);
};

module.exports = mongoose.model("User", userSchema);
module.exports.ROLES = ROLES;