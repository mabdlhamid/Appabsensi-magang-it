const bcrypt = require("bcrypt");

const SALT_ROUNDS = 12;

async function hashPassword(password) {
  if (typeof password !== "string" || Buffer.byteLength(password, "utf8") > 72) {
    throw new Error("Password tidak boleh lebih dari 72 byte.");
  }

  return bcrypt.hash(password, SALT_ROUNDS);
}

async function verifikasiPassword(password, storedHash) {
  if (typeof password !== "string" || typeof storedHash !== "string") {
    return false;
  }

  if (!/^\$2[ab]\$\d{2}\$[./A-Za-z0-9]{53}$/.test(storedHash)) {
    return false;
  }

  if (Buffer.byteLength(password, "utf8") > 72) {
    return false;
  }

  return bcrypt.compare(password, storedHash);
}

module.exports = { hashPassword, verifikasiPassword };