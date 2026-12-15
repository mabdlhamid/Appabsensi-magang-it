const express = require("express");
const { listJenis, createJenis, updateJenis } = require("../controllers/jenisKegiatan.controller");
const autentikasi = require("../middlewares/auth.middleware");
const izinkanRole = require("../middlewares/role.middleware");

const router = express.Router();
router.use(autentikasi);

router.get("/", listJenis); // semua role yang login (untuk pilihan dropdown)
router.post("/", izinkanRole("ADMIN"), createJenis);
router.patch("/:id", izinkanRole("ADMIN"), updateJenis);

module.exports = router;
