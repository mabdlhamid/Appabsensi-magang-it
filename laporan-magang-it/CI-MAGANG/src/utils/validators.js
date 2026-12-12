const { ROLE_IDS } = require("./roles");

const USERNAME_RE = /^[A-Za-z0-9._-]{3,20}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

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

module.exports = {
  USERNAME_RE, validateUsername, validateNama, validatePassword, validateRole,
  normalizeEmail, validateOptionalText, parseId,
};