const prisma = require("../config/database");
const { bacaToken, TokenError } = require("../utils/token");
const { ROLE_IDS } = require("../utils/roles");

async function autentikasi(req, res, next) {
  const match = /^Bearer\s+(.+)$/i.exec(req.get("authorization") ?? "");

  if (!match) {
    return res.status(401).json({ message: "Token autentikasi diperlukan." });
  }

  let claims;

  try {
    claims = bacaToken(match[1]);
  } catch (error) {
    if (error instanceof TokenError) {
      return res.status(401).json({ message: "Token tidak valid atau kedaluwarsa." });
    }

    return next(error);
  }

  try {
    const user = await prisma.user.findUnique({
      where: { id: claims.id },
      include: { role: true },
    });

    if (!user?.aktif) {
      return res.status(401).json({ message: "Akun tidak aktif atau tidak ditemukan." });
    }

    const role = Object.keys(ROLE_IDS).find(
      (namaRole) => ROLE_IDS[namaRole] === user.roleId
    );

    if (!role) {
      return res.status(403).json({ message: "Role akun tidak dikenali." });
    }

    req.user = { id: user.id, role };
    next();
  } catch (error) {
    next(error);
  }
}

module.exports = autentikasi;