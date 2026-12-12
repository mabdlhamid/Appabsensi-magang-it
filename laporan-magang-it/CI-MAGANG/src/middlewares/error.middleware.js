function errorHandler(error, _req, res, _next) {
  if (error?.code === "P2002") return res.status(409).json({ message: "Username atau email sudah digunakan." });
  if (error?.code === "P2003" || error?.code === "P2025") return res.status(400).json({ message: "Relasi akun tidak valid." });
  console.error(error);
  res.status(500).json({ message: "Terjadi kesalahan pada server." });
}

module.exports = errorHandler;
