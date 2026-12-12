const express = require("express");
const authRoutes = require("./routes/auth.routes");
const userRoutes = require("./routes/users.routes");
const errorHandler = require("./middlewares/error.middleware");

const app = express();
app.use(express.json({ limit: "1mb" }));
app.get("/", (_req, res) => res.json({ message: "API Magang CI berjalan" }));
app.use("/api/auth", authRoutes);
app.use("/api/users", userRoutes);
app.use(errorHandler);

module.exports = app;
