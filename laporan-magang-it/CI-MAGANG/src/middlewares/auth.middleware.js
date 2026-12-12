const prisma = require("../config/database");
const { bacaToken } = require("../utils/token");

async function autentikasi(req, res, next) {
  const match = /^Bearer\s+(.+)$/i.exec(req.get("authorization") ?? "");
  if (!match) return res.status(401).json({ message: "Token autentikasi diperlukan." });
  let claims;
  try {
    claims = bacaToken(match[1]);
  } catch (error) {
    if (error.message === "JWT_SECRET wajib diatur dan minimal 32 karakter.") return next(error);
    return res.status(401).json({ message: "Token tidak valid atau kedaluwarsa." });
  }
  try {
    const user = await prisma.user.findUnique({ where: { id: claims.id }, include: { role: true } });
    if (!user?.aktif) return res.status(401).json({ message: "Akun tidak aktif atau tidak ditemukan." });
    req.user = { id: user.id, role: user.role.kode };
    next();
  } catch (error) { next(error); }
}

module.exports = autentikasi;
