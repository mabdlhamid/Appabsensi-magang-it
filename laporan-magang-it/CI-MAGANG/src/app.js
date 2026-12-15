const express = require("express");
const helmet = require("helmet");
const authRoutes = require("./routes/auth.routes");
const userRoutes = require("./routes/users.routes");
const jenisKegiatanRoutes = require("./routes/jenisKegiatan.routes");
const kegiatanRoutes = require("./routes/kegiatan.routes");
const { notFound, errorHandler } = require("./middlewares/error.middleware");

const app = express();

if (process.env.TRUST_PROXY) app.set("trust proxy", Number(process.env.TRUST_PROXY));
app.disable("x-powered-by");
app.use(helmet());
app.use(express.json({ limit: "1mb" }));

app.get("/", (_req, res) => res.json({ message: "API Magang CI berjalan" }));
app.use("/api/auth", authRoutes);
app.use("/api/users", userRoutes);
app.use("/api/jenis-kegiatan", jenisKegiatanRoutes);
app.use("/api/kegiatan", kegiatanRoutes);

app.use(notFound);
app.use(errorHandler);

module.exports = app;