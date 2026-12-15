const { ROLE_IDS } = require("./roles");

const USERNAME_RE = /^[A-Za-z0-9._-]{3,20}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const TANGGAL_RE = /^\d{4}-\d{2}-\d{2}$/;
const STATUS_KEGIATAN = Object.freeze(["MENUNGGU", "DISETUJUI", "PERLU_REVISI", "DITOLAK"]);

function validateUsername(username) {
  if (typeof username !== "string" || !USERNAME_RE.test(username.trim())) {
    return "Username 3–20 karakter dan hanya boleh huruf, angka, titik, garis bawah, atau strip.";
  }
  return null;
}

function validateNama(nama) {
  if (typeof nama !== "string" || !nama.trim() || nama.trim().length > 191) return "Nama wajib diisi (maksimal 191 karakter).";
  return null;
}

function validatePassword(password) {
  if (typeof password !== "string" || password.trim().length < 8) return "Password minimal 8 karakter (spasi di awal/akhir tidak dihitung).";
  if (Buffer.byteLength(password, "utf8") > 72) return "Password maksimal 72 byte untuk bcrypt.";
  return null;
}

function validateRole(role) {
  if (typeof role !== "string" || !Object.hasOwn(ROLE_IDS, role)) return "Role harus ADMIN, MENTOR_CI, atau PESERTA.";
  return null;
}

// undefined = tidak diubah, null/"" = dikosongkan, string = dinormalisasi (trim + huruf kecil).
function normalizeEmail(email) {
  if (email === undefined) return { value: undefined, error: null };
  if (email === null) return { value: null, error: null };
  if (typeof email !== "string") return { value: undefined, error: "Email tidak valid." };
  const clean = email.trim().toLowerCase();
  if (clean === "") return { value: null, error: null };
  if (clean.length > 191 || !EMAIL_RE.test(clean)) return { value: undefined, error: "Format email tidak valid." };
  return { value: clean, error: null };
}

function validateOptionalText(value, label, max = 191) {
  if (value === undefined || value === null) return null;
  if (typeof value !== "string" || value.trim().length > max) return `${label} harus berupa teks (maksimal ${max} karakter).`;
  return null;
}

// Menerima integer positif (number atau string digit). Selain itu -> null.
function parseId(value) {
  const n = typeof value === "number" ? value : (typeof value === "string" && /^\d+$/.test(value) ? Number(value) : NaN);
  return Number.isSafeInteger(n) && n >= 1 ? n : null;
}

// ---------- Kegiatan ----------

// "YYYY-MM-DD" -> Date (UTC tengah malam), atau null jika format/tanggal tidak valid (mis. 2026-02-31).
function parseTanggal(value) {
  if (typeof value !== "string" || !TANGGAL_RE.test(value)) return null;
  const date = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) return null;
  return date;
}

function formatTanggal(date) {
  return date.toISOString().slice(0, 10);
}

function tanggalHariIni() {
  return new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Makassar" });
}

function validateJudul(judul) {
  if (typeof judul !== "string" || !judul.trim() || judul.trim().length > 191) return "Judul wajib diisi (maksimal 191 karakter).";
  return null;
}

function validateUraian(uraian) {
  if (typeof uraian !== "string" || !uraian.trim() || uraian.trim().length > 5000) return "Uraian wajib diisi (maksimal 5000 karakter).";
  return null;
}

// Catatan/feedback: teks maksimal 2000 karakter; wajib atau opsional.
function validateCatatan(value, { wajib }) {
  const kosong = value === undefined || value === null || (typeof value === "string" && !value.trim());
  if (kosong) return wajib ? "Catatan wajib diisi." : null;
  if (typeof value !== "string" || value.trim().length > 2000) return "Catatan harus berupa teks (maksimal 2000 karakter).";
  return null;
}

// Query ?page=1&limit=20 (limit maksimal 100).
function parsePagination(query) {
  const page = query.page === undefined ? 1 : parseId(query.page);
  const limit = query.limit === undefined ? 20 : parseId(query.limit);
  if (page === null || limit === null || limit > 100) {
    return { error: "page dan limit harus bilangan bulat positif (limit maksimal 100)." };
  }
  return { page, limit };
}

module.exports = {
  USERNAME_RE, STATUS_KEGIATAN,
  validateUsername, validateNama, validatePassword, validateRole,
  normalizeEmail, validateOptionalText, parseId,
  parseTanggal, formatTanggal, tanggalHariIni,
  validateJudul, validateUraian, validateCatatan, parsePagination,
};