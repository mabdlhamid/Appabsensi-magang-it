function izinkanRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user || !allowedRoles.includes(req.user.role)) {
      return res.status(403).json({ message: "Role tidak memiliki akses." });
    }
    next();
  };
}

module.exports = izinkanRole;
