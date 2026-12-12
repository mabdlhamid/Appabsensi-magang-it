const prisma = require("../config/database");
const { ROLE_IDS } = require("../utils/roles");
const { hashPassword } = require("../utils/password");
const { publicUser } = require("../utils/userResponse");
const v = require("../utils/validators");

async function mentorAktifAda(id) {
  const mentor = await prisma.user.findFirst({
    where: { id, roleId: ROLE_IDS.MENTOR_CI, aktif: true },
    select: { id: true },
  });
  return Boolean(mentor);
}

async function listUsers(_req, res, next) {
  try {
    const users = await prisma.user.findMany({ include: { role: true }, orderBy: { dibuatPada: "desc" } });
    res.json({ users: users.map(publicUser) });
  } catch (error) { next(error); }
}

async function createUser(req, res, next) {
  try {
    const { username, nama, password, role, institusi, jurusan, ciUserId } = req.body ?? {};
    const email = v.normalizeEmail(req.body?.email);

    const validationError =
      v.validateUsername(username) || v.validateNama(nama) || v.validatePassword(password) ||
      v.validateRole(role) || email.error ||
      v.validateOptionalText(institusi, "Institusi") || v.validateOptionalText(jurusan, "Jurusan");
    if (validationError) return res.status(400).json({ message: validationError });

    let mentorId = null;
    if (role === "PESERTA" && ciUserId !== undefined && ciUserId !== null) {
      mentorId = v.parseId(ciUserId);
      if (mentorId === null) return res.status(400).json({ message: "ciUserId harus berupa ID bilangan bulat positif." });
      if (!(await mentorAktifAda(mentorId))) return res.status(400).json({ message: "ciUserId harus merujuk ke akun MENTOR_CI yang aktif." });
    }

    const user = await prisma.user.create({
      data: {
        username: username.trim(),
        nama: nama.trim(),
        email: email.value ?? null,
        passwordHash: await hashPassword(password),
        roleId: ROLE_IDS[role],
        ...(role === "PESERTA" ? {
          profilPeserta: { create: {
            institusi: institusi?.trim() || null,
            jurusan: jurusan?.trim() || null,
            ciUserId: mentorId,
          } },
        } : {}),
      },
      include: { role: true },
    });
    res.status(201).json({ user: publicUser(user) });
  } catch (error) { next(error); }
}

async function updateUser(req, res, next) {
  try {
    const id = v.parseId(req.params.id);
    if (id === null) return res.status(400).json({ message: "ID user tidak valid." });
    const existing = await prisma.user.findUnique({ where: { id } });
    if (!existing) return res.status(404).json({ message: "User tidak ditemukan." });

    const { nama, password, role, aktif } = req.body ?? {};
    const email = v.normalizeEmail(req.body?.email);

    if (role !== undefined && v.validateRole(role)) return res.status(400).json({ message: v.validateRole(role) });
    if (nama !== undefined && v.validateNama(nama)) return res.status(400).json({ message: v.validateNama(nama) });
    if (email.error) return res.status(400).json({ message: email.error });
    if (password !== undefined && v.validatePassword(password)) return res.status(400).json({ message: v.validatePassword(password) });
    if (aktif !== undefined && typeof aktif !== "boolean") return res.status(400).json({ message: "aktif harus bernilai boolean." });

    const roleBaru = role === undefined ? existing.roleId : ROLE_IDS[role];
    if (id === req.user.id && (aktif === false || roleBaru !== ROLE_IDS.ADMIN)) {
      return res.status(400).json({ message: "Admin tidak dapat menonaktifkan atau menurunkan role akunnya sendiri." });
    }

    const data = {
      ...(nama !== undefined ? { nama: nama.trim() } : {}),
      ...(email.value !== undefined ? { email: email.value } : {}),
      ...(role !== undefined ? { roleId: roleBaru } : {}),
      ...(aktif !== undefined ? { aktif } : {}),
      ...(password !== undefined ? { passwordHash: await hashPassword(password) } : {}),
      // Pastikan akun ber-role PESERTA selalu punya profil peserta.
      ...(role !== undefined && roleBaru === ROLE_IDS.PESERTA ? { profilPeserta: { upsert: { create: {}, update: {} } } } : {}),
    };
    const updateQuery = prisma.user.update({ where: { id }, data, include: { role: true } });

    // Mentor yang diturunkan/dinonaktifkan: lepas dari peserta binaannya agar tidak menggantung.
    const mentorKehilanganAkses =
      existing.roleId === ROLE_IDS.MENTOR_CI && (roleBaru !== ROLE_IDS.MENTOR_CI || aktif === false);

    let user;
    if (mentorKehilanganAkses) {
      [, user] = await prisma.$transaction([
        prisma.peserta.updateMany({ where: { ciUserId: id }, data: { ciUserId: null } }),
        updateQuery,
      ]);
    } else {
      user = await updateQuery;
    }
    res.json({ user: publicUser(user) });
  } catch (error) { next(error); }
}

module.exports = { listUsers, createUser, updateUser };