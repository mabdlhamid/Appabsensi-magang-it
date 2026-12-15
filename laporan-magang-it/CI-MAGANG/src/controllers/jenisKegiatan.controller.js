const prisma = require("../config/database");
const v = require("../utils/validators");

const jenisResponse = (j) => ({ id: j.id, nama: j.nama, deskripsi: j.deskripsi });

function validateNamaJenis(nama) {
  if (typeof nama !== "string" || !nama.trim() || nama.trim().length > 100) return "Nama jenis kegiatan wajib diisi (maksimal 100 karakter).";
  return null;
}

async function listJenis(_req, res, next) {
  try {
    const jenis = await prisma.jenisKegiatan.findMany({ orderBy: { nama: "asc" } });
    res.json({ jenis: jenis.map(jenisResponse) });
  } catch (error) { next(error); }
}

async function createJenis(req, res, next) {
  try {
    const { nama, deskripsi } = req.body ?? {};
    const error = validateNamaJenis(nama) || v.validateOptionalText(deskripsi, "Deskripsi", 1000);
    if (error) return res.status(400).json({ message: error });
    const jenis = await prisma.jenisKegiatan.create({
      data: { nama: nama.trim(), deskripsi: deskripsi?.trim() || null },
    });
    res.status(201).json({ jenis: jenisResponse(jenis) });
  } catch (error) {
    if (error?.code === "P2002") return res.status(409).json({ message: "Nama jenis kegiatan sudah ada." });
    next(error);
  }
}

async function updateJenis(req, res, next) {
  try {
    const id = v.parseId(req.params.id);
    if (id === null) return res.status(400).json({ message: "ID tidak valid." });
    const { nama, deskripsi } = req.body ?? {};
    if (nama !== undefined && validateNamaJenis(nama)) return res.status(400).json({ message: validateNamaJenis(nama) });
    const errDeskripsi = v.validateOptionalText(deskripsi, "Deskripsi", 1000);
    if (errDeskripsi) return res.status(400).json({ message: errDeskripsi });

    const data = {
      ...(nama !== undefined ? { nama: nama.trim() } : {}),
      ...(deskripsi !== undefined ? { deskripsi: deskripsi?.trim() || null } : {}),
    };
    if (Object.keys(data).length === 0) return res.status(400).json({ message: "Tidak ada data yang diubah." });

    const jenis = await prisma.jenisKegiatan.update({ where: { id }, data });
    res.json({ jenis: jenisResponse(jenis) });
  } catch (error) {
    if (error?.code === "P2002") return res.status(409).json({ message: "Nama jenis kegiatan sudah ada." });
    next(error);
  }
}

module.exports = { listJenis, createJenis, updateJenis };