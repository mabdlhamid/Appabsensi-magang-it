const prisma = require("../config/database");
const { verifikasiPassword } = require("../utils/password");
const { buatToken } = require("../utils/token");
const { publicUser } = require("../utils/userResponse");

async function login(req, res, next) {
  try {
    const username = typeof req.body?.username === "string" ? req.body.username.trim() : "";
    const password = req.body?.password;
    if (!username || typeof password !== "string") return res.status(400).json({ message: "Username dan password wajib diisi." });
    const user = await prisma.user.findUnique({ where: { username }, include: { role: true } });
    if (!user || !user.aktif || !(await verifikasiPassword(password, user.passwordHash))) {
      return res.status(401).json({ message: "Username atau password salah." });
    }
    res.json({ token: buatToken(user), user: publicUser(user) });
  } catch (error) { next(error); }
}

async function me(req, res, next) {
  try {
    const user = await prisma.user.findUnique({ where: { id: req.user.id }, include: { role: true } });
    if (!user?.aktif) return res.status(401).json({ message: "Sesi tidak berlaku." });
    res.json({ user: publicUser(user) });
  } catch (error) { next(error); }
}

module.exports = { login, me };
