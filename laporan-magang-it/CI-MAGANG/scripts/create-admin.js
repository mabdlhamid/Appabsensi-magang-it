require("dotenv").config();
const readline = require("node:readline/promises");
const { stdin, stdout } = require("node:process");
const prisma = require("../src/config/database");
const { hashPassword } = require("../src/utils/password");
const { ROLE_IDS } = require("../src/utils/roles");
const v = require("../src/utils/validators");

async function main() {
  const rl = readline.createInterface({ input: stdin, output: stdout });
  try {
    const username = (await rl.question("Username admin: ")).trim();
    const nama = (await rl.question("Nama admin: ")).trim();
    const emailInput = (await rl.question("Email (opsional): ")).trim();
    const password = await rl.question("Password (minimal 8 karakter): ");

    const email = v.normalizeEmail(emailInput);
    const error = v.validateUsername(username) || v.validateNama(nama) || email.error || v.validatePassword(password);
    if (error) throw new Error(error);

    if (await prisma.user.findUnique({ where: { username } })) throw new Error("Username sudah terdaftar.");
    const user = await prisma.user.create({
      data: {
        username, nama, email: email.value ?? null,
        passwordHash: await hashPassword(password),
        role: { connect: { id: ROLE_IDS.ADMIN } },
      },
    });
    console.log(`Admin ${user.username} berhasil dibuat.`);
  } finally {
    rl.close();
    await prisma.$disconnect();
  }
}

main().catch((error) => { console.error(error.message); process.exitCode = 1; });