require("dotenv").config();

const http = require("http");
const app = require("./src/app");
const db = require("./src/config/database");

const port = Number(process.env.PORT) || 3000;
const host = process.env.HOST || "localhost";

const server = http.createServer(app);

server.listen(port, host, () => {
  console.log(`>> Listening for requests on http://${host}:${port}`);
});

async function shutdown() {
  server.close(async () => {
    await db.$disconnect();
    process.exit(0);
  });
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);