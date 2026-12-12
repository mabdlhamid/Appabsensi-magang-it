const express = require("express");
const { listUsers, createUser, updateUser } = require("../controllers/users.controller");
const autentikasi = require("../middlewares/auth.middleware");
const izinkanRole = require("../middlewares/role.middleware");

const router = express.Router();
router.use(autentikasi, izinkanRole("ADMIN"));
router.get("/", listUsers);
router.post("/", createUser);
router.patch("/:id", updateUser);

module.exports = router;
