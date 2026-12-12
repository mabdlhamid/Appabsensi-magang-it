require("dotenv").config();
const readline = require("node:readline/promises");
const { stdin, stdout } = require("node:process");
const prisma = require("../src/config/database");
const { hashPassword } = require("../src/utils/password");

async function main() {
  const rl = readline.createInterface({ input: stdin, output: stdout });
  try {
    const username = (await rl.question("Username admin: ")).trim();
    const nama = (await rl.question("Nama admin: ")).trim();
    const emailInput = (await rl.question("Email (opsional): ")).trim();
    const password = await rl.question("Password (minimal 8 karakter): ");
    if (username.length < 3 ||   username.length > 20 ||
      !nama || password.length < 8 || Buffer.byteLength(password, "utf8") > 72) throw new Error("Username minimal 3 karakter maksimal 20 karakter, nama wajib, dan password 8–72 byte.");
    if (await prisma.user.findUnique({ where: { username } })) throw new Error("Username sudah terdaftar.");
    const user = await prisma.user.create({ data: {
      username, nama, email: emailInput || null,
      passwordHash: await hashPassword(password), role: { connect: { id: 1 } },
    } });
    console.log(`Admin ${user.username} berhasil dibuat.`);
  } finally {
    rl.close();
    await prisma.$disconnect();
  }
}

main().catch((error) => { console.error(error.message); process.exitCode = 1; });
