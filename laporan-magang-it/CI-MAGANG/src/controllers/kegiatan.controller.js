const prisma = require("../config/database");
const v = require("../utils/validators");
const { kegiatanResponse, feedbackResponse } = require("../utils/kegiatanResponse");

const EDITABLE = ["MENUNGGU", "PERLU_REVISI"];
const STATUS_REVIEW = ["DISETUJUI", "PERLU_REVISI", "DITOLAK"];

const INCLUDE_LIST = {
  jenis: true,
  peserta: { include: { user: { select: { nama: true } } } },
};
const INCLUDE_DETAIL = {
  ...INCLUDE_LIST,
  feedback: { orderBy: { dibuatPada: "asc" }, include: { penulis: { select: { id: true, nama: true } } } },
};

// Batas data yang boleh dilihat/diubah tiap role.
//  ADMIN  : semua
//  MENTOR : hanya peserta binaannya
//  PESERTA: hanya miliknya sendiri
function batasAkses(user) {
  if (user.role === "ADMIN") return {};
  if (user.role === "MENTOR_CI") return { peserta: { ciUserId: user.id } };
  return { peserta: { userId: user.id } };
}

function cekTanggalKegiatan(tanggal, peserta) {
  const t = v.formatTanggal(tanggal);
  if (t > v.tanggalHariIni()) return "Tanggal kegiatan tidak boleh di masa depan.";
  if (peserta.tanggalMulai && t < v.formatTanggal(peserta.tanggalMulai)) return "Tanggal kegiatan sebelum tanggal mulai magang.";
  if (peserta.tanggalSelesai && t > v.formatTanggal(peserta.tanggalSelesai)) return "Tanggal kegiatan setelah tanggal selesai magang.";
  return null;
}

async function jenisAda(id) {
  return Boolean(await prisma.jenisKegiatan.findUnique({ where: { id } }));
}

const bad = (res, message) => res.status(400).json({ message });

// GET /api/kegiatan?status=&jenisId=&pesertaId=&dari=&sampai=&page=&limit=
async function listKegiatan(req, res, next) {
  try {
    const q = req.query;
    const paging = v.parsePagination(q);
    if (paging.error) return bad(res, paging.error);

    const where = { ...batasAkses(req.user) };

    if (q.status !== undefined) {
      if (typeof q.status !== "string" || !v.STATUS_KEGIATAN.includes(q.status)) return bad(res, `status harus salah satu dari: ${v.STATUS_KEGIATAN.join(", ")}.`);
      where.status = q.status;
    }
    if (q.jenisId !== undefined) {
      const jenisId = v.parseId(q.jenisId);
      if (jenisId === null) return bad(res, "jenisId tidak valid.");
      where.jenisId = jenisId;
    }
    if (q.pesertaId !== undefined) {
      const pesertaId = v.parseId(q.pesertaId);
      if (pesertaId === null) return bad(res, "pesertaId tidak valid.");
      where.pesertaId = pesertaId;
    }
    const dari = q.dari === undefined ? null : v.parseTanggal(q.dari);
    const sampai = q.sampai === undefined ? null : v.parseTanggal(q.sampai);
    if ((q.dari !== undefined && !dari) || (q.sampai !== undefined && !sampai)) return bad(res, "dari dan sampai harus berformat YYYY-MM-DD yang valid.");
    if (dari && sampai && dari > sampai) return bad(res, "dari tidak boleh lebih besar dari sampai.");
    if (dari || sampai) where.tanggal = { ...(dari ? { gte: dari } : {}), ...(sampai ? { lte: sampai } : {}) };

    const { page, limit } = paging;
    const [items, total] = await prisma.$transaction([
      prisma.kegiatan.findMany({
        where, include: INCLUDE_LIST,
        orderBy: [{ tanggal: "desc" }, { id: "desc" }],
        skip: (page - 1) * limit, take: limit,
      }),
      prisma.kegiatan.count({ where }),
    ]);
    res.json({ data: items.map(kegiatanResponse), meta: { page, limit, total, totalPages: Math.ceil(total / limit) } });
  } catch (error) { next(error); }
}

// GET /api/kegiatan/:id
async function getKegiatan(req, res, next) {
  try {
    const id = v.parseId(req.params.id);
    if (id === null) return bad(res, "ID tidak valid.");
    // Di luar hak akses diperlakukan sama seperti tidak ada (404), agar keberadaan data tidak bocor.
    const kegiatan = await prisma.kegiatan.findFirst({ where: { id, ...batasAkses(req.user) }, include: INCLUDE_DETAIL });
    if (!kegiatan) return res.status(404).json({ message: "Kegiatan tidak ditemukan." });
    res.json({ kegiatan: kegiatanResponse(kegiatan) });
  } catch (error) { next(error); }
}

// POST /api/kegiatan  (PESERTA)
async function createKegiatan(req, res, next) {
  try {
    const { judul, uraian } = req.body ?? {};
    const tanggal = v.parseTanggal(req.body?.tanggal);
    const jenisId = v.parseId(req.body?.jenisId);

    const error = v.validateJudul(judul) || v.validateUraian(uraian);
    if (error) return bad(res, error);
    if (!tanggal) return bad(res, "Tanggal harus berformat YYYY-MM-DD dan valid.");
    if (jenisId === null) return bad(res, "jenisId harus berupa ID bilangan bulat positif.");

    const peserta = await prisma.peserta.findUnique({ where: { userId: req.user.id } });
    if (!peserta) return res.status(403).json({ message: "Akun ini belum memiliki profil peserta." });
    if (peserta.status !== "AKTIF") return res.status(403).json({ message: "Hanya peserta berstatus AKTIF yang dapat mengisi kegiatan." });

    const errTanggal = cekTanggalKegiatan(tanggal, peserta);
    if (errTanggal) return bad(res, errTanggal);
    if (!(await jenisAda(jenisId))) return bad(res, "Jenis kegiatan tidak ditemukan.");

    const kegiatan = await prisma.kegiatan.create({
      data: { pesertaId: peserta.id, jenisId, tanggal, judul: judul.trim(), uraian: uraian.trim() },
      include: INCLUDE_LIST,
    });
    res.status(201).json({ kegiatan: kegiatanResponse(kegiatan) });
  } catch (error) { next(error); }
}

// PATCH /api/kegiatan/:id  (PESERTA, hanya status MENUNGGU / PERLU_REVISI)
async function updateKegiatan(req, res, next) {
  try {
    const id = v.parseId(req.params.id);
    if (id === null) return bad(res, "ID tidak valid.");

    const body = req.body ?? {};
    const data = {};
    if (body.judul !== undefined) {
      const e = v.validateJudul(body.judul);
      if (e) return bad(res, e);
      data.judul = body.judul.trim();
    }
    if (body.uraian !== undefined) {
      const e = v.validateUraian(body.uraian);
      if (e) return bad(res, e);
      data.uraian = body.uraian.trim();
    }
    if (body.tanggal !== undefined) {
      const tanggal = v.parseTanggal(body.tanggal);
      if (!tanggal) return bad(res, "Tanggal harus berformat YYYY-MM-DD dan valid.");
      data.tanggal = tanggal;
    }
    if (body.jenisId !== undefined) {
      const jenisId = v.parseId(body.jenisId);
      if (jenisId === null) return bad(res, "jenisId harus berupa ID bilangan bulat positif.");
      if (!(await jenisAda(jenisId))) return bad(res, "Jenis kegiatan tidak ditemukan.");
      data.jenisId = jenisId;
    }
    if (Object.keys(data).length === 0) return bad(res, "Tidak ada data yang diubah.");

    const existing = await prisma.kegiatan.findFirst({ where: { id, ...batasAkses(req.user) }, include: { peserta: true } });
    if (!existing) return res.status(404).json({ message: "Kegiatan tidak ditemukan." });
    if (!EDITABLE.includes(existing.status)) return res.status(409).json({ message: `Kegiatan berstatus ${existing.status} tidak dapat diubah.` });

    if (data.tanggal) {
      const errTanggal = cekTanggalKegiatan(data.tanggal, existing.peserta);
      if (errTanggal) return bad(res, errTanggal);
    }

    // Diedit ulang = diajukan ulang untuk ditinjau.
    data.status = "MENUNGGU";
    // Syarat status ikut di WHERE agar aman jika mentor baru saja menyetujui (race condition).
    const { count } = await prisma.kegiatan.updateMany({ where: { id, status: { in: EDITABLE } }, data });
    if (count === 0) return res.status(409).json({ message: "Status kegiatan baru saja berubah, muat ulang data." });

    const kegiatan = await prisma.kegiatan.findUnique({ where: { id }, include: INCLUDE_DETAIL });
    res.json({ kegiatan: kegiatanResponse(kegiatan) });
  } catch (error) { next(error); }
}

// DELETE /api/kegiatan/:id  (PESERTA, hanya status MENUNGGU)
async function deleteKegiatan(req, res, next) {
  try {
    const id = v.parseId(req.params.id);
    if (id === null) return bad(res, "ID tidak valid.");
    const existing = await prisma.kegiatan.findFirst({ where: { id, ...batasAkses(req.user) } });
    if (!existing) return res.status(404).json({ message: "Kegiatan tidak ditemukan." });

    const { count } = await prisma.kegiatan.deleteMany({ where: { id, status: "MENUNGGU" } });
    if (count === 0) return res.status(409).json({ message: "Hanya kegiatan berstatus MENUNGGU yang dapat dihapus." });
    res.status(204).end();
  } catch (error) { next(error); }
}

// PATCH /api/kegiatan/:id/status  (MENTOR_CI peserta binaan, atau ADMIN)
async function reviewKegiatan(req, res, next) {
  try {
    const id = v.parseId(req.params.id);
    if (id === null) return bad(res, "ID tidak valid.");

    const { status, catatan } = req.body ?? {};
    if (typeof status !== "string" || !STATUS_REVIEW.includes(status)) return bad(res, `status harus salah satu dari: ${STATUS_REVIEW.join(", ")}.`);
    // Catatan wajib bila kegiatan tidak disetujui, agar peserta tahu alasannya.
    const errCatatan = v.validateCatatan(catatan, { wajib: status !== "DISETUJUI" });
    if (errCatatan) return bad(res, errCatatan);

    const existing = await prisma.kegiatan.findFirst({ where: { id, ...batasAkses(req.user) } });
    if (!existing) return res.status(404).json({ message: "Kegiatan tidak ditemukan." });

    const isiCatatan = typeof catatan === "string" && catatan.trim() ? catatan.trim() : null;
    const hasil = await prisma.$transaction(async (tx) => {
      // Hanya kegiatan MENUNGGU yang bisa ditinjau; kondisi di WHERE mencegah dua peninjau menimpa satu sama lain.
      const { count } = await tx.kegiatan.updateMany({ where: { id, status: "MENUNGGU" }, data: { status } });
      if (count === 0) return null;
      if (isiCatatan) await tx.feedback.create({ data: { kegiatanId: id, ciUserId: req.user.id, isi: isiCatatan } });
      return tx.kegiatan.findUnique({ where: { id }, include: INCLUDE_DETAIL });
    });
    if (!hasil) return res.status(409).json({ message: "Hanya kegiatan berstatus MENUNGGU yang dapat ditinjau." });
    res.json({ kegiatan: kegiatanResponse(hasil) });
  } catch (error) { next(error); }
}

// POST /api/kegiatan/:id/feedback  (MENTOR_CI peserta binaan, atau ADMIN)
async function tambahFeedback(req, res, next) {
  try {
    const id = v.parseId(req.params.id);
    if (id === null) return bad(res, "ID tidak valid.");
    const { isi } = req.body ?? {};
    const error = v.validateCatatan(isi, { wajib: true });
    if (error) return bad(res, error);

    const existing = await prisma.kegiatan.findFirst({ where: { id, ...batasAkses(req.user) } });
    if (!existing) return res.status(404).json({ message: "Kegiatan tidak ditemukan." });

    const feedback = await prisma.feedback.create({
      data: { kegiatanId: id, ciUserId: req.user.id, isi: isi.trim() },
      include: { penulis: { select: { id: true, nama: true } } },
    });
    res.status(201).json({ feedback: feedbackResponse(feedback) });
  } catch (error) { next(error); }
}

module.exports = { listKegiatan, getKegiatan, createKegiatan, updateKegiatan, deleteKegiatan, reviewKegiatan, tambahFeedback };