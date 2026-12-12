function notFound(_req, res) {
  res.status(404).json({ message: "Endpoint tidak ditemukan." });
}

// eslint-disable-next-line no-unused-vars
function errorHandler(error, _req, res, next) {
  if (res.headersSent) return next(error);

  if (error?.type === "entity.parse.failed") return res.status(400).json({ message: "Body harus berupa JSON yang valid." });
  if (error?.type === "entity.too.large") return res.status(413).json({ message: "Ukuran body terlalu besar." });

  if (error?.code === "P2002") return res.status(409).json({ message: "Username atau email sudah digunakan." });
  if (error?.code === "P2003") return res.status(400).json({ message: "Relasi data tidak valid." });
  if (error?.code === "P2025") return res.status(404).json({ message: "Data tidak ditemukan." });

  console.error(error);
  res.status(500).json({ message: "Terjadi kesalahan pada server." });
}

module.exports = { notFound, errorHandler };