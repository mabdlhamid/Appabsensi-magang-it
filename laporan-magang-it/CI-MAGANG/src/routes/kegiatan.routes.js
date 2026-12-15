const express = require("express");
const c = require("../controllers/kegiatan.controller");
const autentikasi = require("../middlewares/auth.middleware");
const izinkanRole = require("../middlewares/role.middleware");

const router = express.Router();
router.use(autentikasi);

// Semua role yang login boleh melihat, tetapi datanya dibatasi per role di controller (batasAkses).
router.get("/", c.listKegiatan);
router.get("/:id", c.getKegiatan);

// Peserta mengelola kegiatannya sendiri.
router.post("/", izinkanRole("PESERTA"), c.createKegiatan);
router.patch("/:id", izinkanRole("PESERTA"), c.updateKegiatan);
router.delete("/:id", izinkanRole("PESERTA"), c.deleteKegiatan);

// Mentor (peserta binaan) dan admin meninjau + memberi feedback.
router.patch("/:id/status", izinkanRole("MENTOR_CI", "ADMIN"), c.reviewKegiatan);
router.post("/:id/feedback", izinkanRole("MENTOR_CI", "ADMIN"), c.tambahFeedback);

module.exports = router;