function requireAuth(req, res, next) {
  if (req.session && req.session.user) {
    return next();
  }
  res.status(401).json({ success: false, message: "Authentication required" });
}

function requireAdmin(req, res, next) {
  if (req.session && req.session.user && req.session.user.role === "admin") {
    return next();
  }
  res.status(403).json({ success: false, message: "Admin access required" });
}

function optionalAuth(req, res, next) {
  next();
}

module.exports = { requireAuth, requireAdmin, optionalAuth };
