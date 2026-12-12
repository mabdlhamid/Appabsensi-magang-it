const express = require("express");
const { login, me } = require("../controllers/auth.controller");
const autentikasi = require("../middlewares/auth.middleware");

const router = express.Router();
router.post("/login", login);
router.get("/me", autentikasi, me);

module.exports = router;
