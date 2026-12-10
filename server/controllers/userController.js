const User = require("../models/User");

const publicUser = (u) => ({
  id: u._id,
  name: u.name,
  email: u.email,
  role: u.role,
  isActive: u.isActive,
  createdAt: u.createdAt,
});

// Owners see only their own shop. Admins see everyone.
const scope = (req) =>
  req.user.role === "admin" ? {} : { shop: req.user.shop._id };

// @route  GET /api/users
exports.getUsers = async (req, res) => {
  const users = await User.find(scope(req)).sort({ createdAt: -1 });
  res.json({ success: true, count: users.length, users: users.map(publicUser) });
};

// @route  POST /api/users      (owner only) - creates a cashier in the owner's shop
exports.createCashier = async (req, res) => {
  const { name, email, password } = req.body;

  if (await User.findOne({ email })) {
    res.status(409);
    throw new Error("Email is already registered");
  }

  const cashier = await User.create({
    name,
    email,
    password,
    role: "cashier",
    shop: req.user.shop._id,
  });

  res.status(201).json({ success: true, user: publicUser(cashier) });
};

// @route  PATCH /api/users/:id/status   (owner, admin) - activate / deactivate
exports.toggleUserStatus = async (req, res) => {
  const user = await User.findOne({ _id: req.params.id, ...scope(req) });

  if (!user) {
    res.status(404);
    throw new Error("User not found");
  }
  if (user._id.equals(req.user._id)) {
    res.status(400);
    throw new Error("You cannot deactivate your own account");
  }
  if (user.role !== "cashier" && req.user.role !== "admin") {
    res.status(403);
    throw new Error("Only cashier accounts can be changed here");
  }

  user.isActive = !user.isActive;
  await user.save();

  res.json({ success: true, user: publicUser(user) });
};