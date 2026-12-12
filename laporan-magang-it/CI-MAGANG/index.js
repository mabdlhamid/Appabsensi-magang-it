require("dotenv").config();

const http = require("http");
const { assertTokenConfig } = require("./src/utils/token");

// Fail-fast: hentikan server jika konfigurasi wajib belum lengkap.
if (!process.env.DATABASE_URL) {
  console.error("DATABASE_URL wajib diatur di .env");
  process.exit(1);
}
try {
  assertTokenConfig();
} catch (error) {
  console.error(error.message);
  process.exit(1);
}

const app = require("./src/app");
const db = require("./src/config/database");

const port = Number(process.env.PORT) || 3000;
const host = process.env.HOST || "localhost";

const server = http.createServer(app);

server.listen(port, host, () => {
  console.log(`>> Listening for requests on http://${host}:${port}`);
});

let shuttingDown = false;
function shutdown() {
  if (shuttingDown) return;
  shuttingDown = true;
  // Paksa keluar jika koneksi tidak kunjung tertutup.
  setTimeout(() => process.exit(1), 10_000).unref();
  server.close(async () => {
    await db.$disconnect();
    process.exit(0);
  });
  server.closeIdleConnections?.();
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);