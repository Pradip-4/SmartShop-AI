const jwt = require("jsonwebtoken");
const User = require("../models/User");
const Shop = require("../models/Shop");

const signToken = (id) =>
  jwt.sign({ id }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || "7d",
  });

// Safe user object for the frontend (no password)
const userPayload = (user) => ({
  id: user._id,
  name: user.name,
  email: user.email,
  role: user.role,
  shop: user.shop
    ? { id: user.shop._id || user.shop, name: user.shop.name }
    : null,
});

// @route  POST /api/auth/register
// Creates a new shop together with its owner account.
// (Cashiers are added by the owner; admins are created with the seed script.)
exports.register = async (req, res) => {
  const { name, email, password, shopName } = req.body;

  if (await User.findOne({ email })) {
    res.status(409);
    throw new Error("Email is already registered");
  }

  const shop = await Shop.create({ name: shopName });

  let user;
  try {
    user = await User.create({
      name,
      email,
      password,
      role: "owner",
      shop: shop._id,
    });
  } catch (error) {
    await Shop.findByIdAndDelete(shop._id); // do not leave an orphan shop
    throw error;
  }

  shop.owner = user._id;
  await shop.save();
  await user.populate("shop", "name");

  res.status(201).json({
    success: true,
    token: signToken(user._id),
    user: userPayload(user),
  });
};

// @route  POST /api/auth/login
exports.login = async (req, res) => {
  const { email, password } = req.body;

  const user = await User.findOne({ email })
    .select("+password")
    .populate("shop", "name");

  // Same message for wrong email and wrong password
  if (!user || !(await user.matchPassword(password))) {
    res.status(401);
    throw new Error("Invalid email or password");
  }

  if (!user.isActive) {
    res.status(403);
    throw new Error("Your account has been deactivated. Contact the shop owner.");
  }

  res.json({
    success: true,
    token: signToken(user._id),
    user: userPayload(user),
  });
};

// @route  GET /api/auth/me   (protected)
exports.getMe = async (req, res) => {
  res.json({ success: true, user: userPayload(req.user) });
};