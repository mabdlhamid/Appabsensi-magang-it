const bcrypt = require("bcrypt");

const SALT_ROUNDS = 12;

// Hash palsu untuk menyamakan waktu respons login saat username tidak ditemukan
// (mencegah user enumeration lewat timing).
const DUMMY_HASH = bcrypt.hashSync("password-palsu-tidak-untuk-login", SALT_ROUNDS);

async function hashPassword(password) {
  if (typeof password !== "string" || Buffer.byteLength(password, "utf8") > 72) {
    throw new Error("Password tidak boleh lebih dari 72 byte.");
  }
  return bcrypt.hash(password, SALT_ROUNDS);
}

async function verifikasiPassword(password, storedHash) {
  if (typeof password !== "string" || typeof storedHash !== "string") return false;
  if (!/^\$2[ab]\$\d{2}\$[./A-Za-z0-9]{53}$/.test(storedHash)) return false;
  if (Buffer.byteLength(password, "utf8") > 72) return false;
  return bcrypt.compare(password, storedHash);
}

module.exports = { hashPassword, verifikasiPassword, DUMMY_HASH };