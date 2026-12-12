const express = require("express");
const { rateLimit } = require("express-rate-limit");
const { login, me } = require("../controllers/auth.controller");
const autentikasi = require("../middlewares/auth.middleware");

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10, // maks 10 percobaan gagal per IP per 15 menit
  skipSuccessfulRequests: true,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { message: "Terlalu banyak percobaan login. Coba lagi beberapa menit lagi." },
});

const router = express.Router();
router.post("/login", loginLimiter, login);
router.get("/me", autentikasi, me);

module.exports = router;