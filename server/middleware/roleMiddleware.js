// Usage: router.post("/", protect, authorizeRoles("owner", "admin"), handler)
const authorizeRoles =
  (...roles) =>
  (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      res.status(403);
      throw new Error("You do not have permission to perform this action");
    }
    next();
  };

module.exports = { authorizeRoles };