const prisma = require("../config/database");
const { ROLE_IDS } = require("../utils/roles");
const { hashPassword } = require("../utils/password");
const { publicUser } = require("../utils/userResponse");

async function listUsers(_req, res, next) {
  try {
    const users = await prisma.user.findMany({ include: { role: true }, orderBy: { dibuatPada: "desc" } });
    res.json({ users: users.map(publicUser) });
  } catch (error) { next(error); }
}

async function createUser(req, res, next) {
  try {
    const { username, nama, email, password, role, institusi, jurusan, ciUserId } = req.body ?? {};
    const validationError = validateAccount({ username, nama, password, role, email });
    if (validationError) return res.status(400).json({ message: validationError });
    if (email && await prisma.user.findUnique({ where: { email: email.trim() } })) return res.status(409).json({ message: "Email sudah digunakan." });
    const user = await prisma.user.create({ data: {
      username: username.trim(), nama: nama.trim(), email: email?.trim() || null,
      passwordHash: await hashPassword(password), roleId: ROLE_IDS[role],
      ...(role === "PESERTA" ? { profilPeserta: { create: {
        institusi: institusi?.trim() || null,
        jurusan: jurusan?.trim() || null,
        ciUserId: ciUserId == null ? null : Number(ciUserId),
      } } } : {}),
    }, include: { role: true } });
    res.status(201).json({ user: publicUser(user) });
  } catch (error) { next(error); }
}

async function updateUser(req, res, next) {
  try {
    const id = Number(req.params.id);
    if (!Number.isSafeInteger(id) || id < 1) return res.status(400).json({ message: "ID user tidak valid." });
    const existing = await prisma.user.findUnique({ where: { id } });
    if (!existing) return res.status(404).json({ message: "User tidak ditemukan." });
    const { nama, email, password, role, aktif } = req.body ?? {};
    if (role !== undefined && !Object.hasOwn(ROLE_IDS, role)) return res.status(400).json({ message: "Role harus ADMIN, MENTOR_CI, atau PESERTA." });
    if (nama !== undefined && (typeof nama !== "string" || !nama.trim())) return res.status(400).json({ message: "Nama tidak boleh kosong." });
    if (email !== undefined && email !== null && typeof email !== "string") return res.status(400).json({ message: "Email tidak valid." });
    if (password !== undefined && (typeof password !== "string" || password.length < 8 || Buffer.byteLength(password, "utf8") > 72)) return res.status(400).json({ message: "Password harus 8 karakter atau lebih dan maksimal 72 byte untuk bcrypt." });
    if (aktif !== undefined && typeof aktif !== "boolean") return res.status(400).json({ message: "aktif harus bernilai boolean." });
    if (id === req.user.id && (aktif === false || (role && ROLE_IDS[role] !== ROLE_IDS.ADMIN))) return res.status(400).json({ message: "Admin tidak dapat menonaktifkan atau menurunkan role akunnya sendiri." });
    const cleanEmail = email === undefined ? undefined : (email?.trim() || null);
    if (cleanEmail && await prisma.user.findFirst({ where: { email: cleanEmail, NOT: { id } } })) return res.status(409).json({ message: "Email sudah digunakan." });
    const user = await prisma.user.update({ where: { id }, data: {
      ...(nama !== undefined ? { nama: nama.trim() } : {}),
      ...(email !== undefined ? { email: cleanEmail } : {}),
      ...(role !== undefined ? { roleId: ROLE_IDS[role] } : {}),
      ...(aktif !== undefined ? { aktif } : {}),
      ...(password !== undefined ? { passwordHash: await hashPassword(password) } : {}),
    }, include: { role: true } });
    res.json({ user: publicUser(user) });
  } catch (error) { next(error); }
}

function validateAccount({ username, nama, password, role, email }) {
  if (typeof username !== "string" || username.trim().length < 3 || username.trim().length > 20) return "Username wajib diisi (3–20 karakter).";
  if (typeof nama !== "string" || !nama.trim()) return "Nama wajib diisi.";
  if (typeof password !== "string" || password.length < 8) return "Password minimal 8 karakter.";
  if (Buffer.byteLength(password, "utf8") > 72) return "Password maksimal 72 byte untuk bcrypt.";
  if (!Object.hasOwn(ROLE_IDS, role)) return "Role harus ADMIN, MENTOR_CI, atau PESERTA.";
  if (email !== undefined && email !== null && (typeof email !== "string" || (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)))) return "Format email tidak valid.";
  return null;
}

module.exports = { listUsers, createUser, updateUser };
