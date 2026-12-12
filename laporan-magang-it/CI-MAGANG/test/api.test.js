// Jalankan: npm test   (tidak butuh database; Prisma di-mock)
process.env.JWT_SECRET = "x".repeat(40);

const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const bcrypt = require("bcrypt");

// ---------- Mock Prisma (in-memory) ----------
const ROLES = { 1: { kode: "ADMIN", nama: "Admin" }, 2: { kode: "MENTOR_CI", nama: "Mentor CI" }, 3: { kode: "PESERTA", nama: "Peserta" } };
const users = [];
const pesertaList = [];
let nextId = 1;
const withRole = (u) => (u ? { ...u, role: ROLES[u.roleId] } : null);
const dupError = () => Object.assign(new Error("dup"), { code: "P2002" });

const mockDb = {
  user: {
    findUnique: async ({ where }) => withRole(users.find((u) => (where.id !== undefined ? u.id === where.id : u.username === where.username))),
    findFirst: async ({ where }) => withRole(users.find((u) => u.id === where.id && u.roleId === where.roleId && u.aktif === where.aktif)),
    findMany: async () => users.map(withRole),
    create: async ({ data }) => {
      const { profilPeserta, ...d } = data;
      if (users.some((u) => u.username === d.username || (d.email && u.email === d.email))) throw dupError();
      const u = { id: nextId++, aktif: true, email: null, ...d };
      users.push(u);
      if (profilPeserta) pesertaList.push({ userId: u.id, ciUserId: profilPeserta.create.ciUserId });
      return withRole(u);
    },
    update: async ({ where, data }) => {
      const u = users.find((x) => x.id === where.id);
      const { profilPeserta, ...d } = data;
      if (d.email && users.some((x) => x.id !== u.id && x.email === d.email)) throw dupError();
      Object.assign(u, d);
      if (profilPeserta && !pesertaList.some((p) => p.userId === u.id)) pesertaList.push({ userId: u.id, ciUserId: null });
      return withRole(u);
    },
  },
  peserta: {
    updateMany: async ({ where, data }) => { pesertaList.filter((p) => p.ciUserId === where.ciUserId).forEach((p) => Object.assign(p, data)); },
  },
  $transaction: async (ops) => Promise.all(ops),
  $disconnect: async () => {},
};
const dbPath = require.resolve(path.resolve(__dirname, "../src/config/database.js"));
require.cache[dbPath] = { id: dbPath, filename: dbPath, loaded: true, exports: mockDb };

const app = require("../src/app");
let server, base, adminToken, pesertaToken, mentorId;

async function call(method, url, { body, token, raw, json = true } = {}) {
  const res = await fetch(base + url, {
    method,
    headers: { ...(json ? { "content-type": "application/json" } : {}), ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: raw ?? (body ? JSON.stringify(body) : undefined),
  });
  let data = null;
  try { data = await res.json(); } catch { /* bukan JSON */ }
  return { status: res.status, data };
}

before(async () => {
  const hash = await bcrypt.hash("password123", 4);
  users.push({ id: nextId++, username: "admin", passwordHash: hash, nama: "Admin", email: null, roleId: 1, aktif: true });
  users.push({ id: nextId++, username: "peserta1", passwordHash: hash, nama: "Peserta", email: null, roleId: 3, aktif: true });
  users.push({ id: nextId++, username: "mentor1", passwordHash: hash, nama: "Mentor", email: null, roleId: 2, aktif: true });
  mentorId = 3;
  pesertaList.push({ userId: 2, ciUserId: mentorId });
  await new Promise((r) => { server = app.listen(0, r); });
  base = `http://localhost:${server.address().port}`;
  adminToken = (await call("POST", "/api/auth/login", { body: { username: "admin", password: "password123" } })).data.token;
  pesertaToken = (await call("POST", "/api/auth/login", { body: { username: "peserta1", password: "password123" } })).data.token;
});
after(() => server.close());

test("login: sukses, salah password, user tidak ada, input berbahaya", async () => {
  assert.equal((await call("POST", "/api/auth/login", { body: { username: "admin", password: "password123" } })).status, 200);
  assert.equal((await call("POST", "/api/auth/login", { body: { username: "admin", password: "salah" } })).status, 401);
  assert.equal((await call("POST", "/api/auth/login", { body: { username: "tidakada", password: "password123" } })).status, 401);
  assert.equal((await call("POST", "/api/auth/login", { body: { username: { contains: "" }, password: "x" } })).status, 400);
  assert.equal((await call("POST", "/api/auth/login", { body: {} })).status, 400);
});

test("JSON rusak -> 400, body > 1MB -> 413, route tak ada -> 404 JSON", async () => {
  assert.equal((await call("POST", "/api/auth/login", { raw: "{bad" })).status, 400);
  const big = await call("POST", "/api/auth/login", { body: { username: "a", password: "x".repeat(1_100_000) } });
  assert.equal(big.status, 413);
  const nf = await call("GET", "/api/foo");
  assert.equal(nf.status, 404);
  assert.ok(nf.data.message);
});

test("token: tanpa token, alg=none, payload palsu, sampah", async () => {
  assert.equal((await call("GET", "/api/auth/me")).status, 401);
  const [h, p, s] = adminToken.split(".");
  const none = Buffer.from(JSON.stringify({ alg: "none", typ: "JWT" })).toString("base64url");
  assert.equal((await call("GET", "/api/auth/me", { token: `${none}.${p}.` })).status, 401);
  const forged = Buffer.from(JSON.stringify({ sub: "1", iat: 1, exp: 9999999999 })).toString("base64url");
  assert.equal((await call("GET", "/api/auth/me", { token: `${h}.${forged}.${s}` })).status, 401);
  const nullPayload = Buffer.from("null").toString("base64url");
  assert.equal((await call("GET", "/api/auth/me", { token: `${h}.${nullPayload}.${s}` })).status, 401);
  assert.equal((await call("GET", "/api/auth/me", { token: "abc" })).status, 401);
  assert.equal((await call("GET", "/api/auth/me", { token: adminToken })).status, 200);
});

test("RBAC: PESERTA tidak boleh akses /api/users", async () => {
  assert.equal((await call("GET", "/api/users", { token: pesertaToken })).status, 403);
  assert.equal((await call("GET", "/api/users", { token: adminToken })).status, 200);
});

test("create user: validasi username, role, email, password, ciUserId", async () => {
  const mk = (b) => call("POST", "/api/users", { token: adminToken, body: { nama: "Budi", password: "password123", role: "PESERTA", ...b } });
  assert.equal((await mk({ username: "budi", email: "Budi@X.com", ciUserId: mentorId })).status, 201);
  assert.equal(users.find((u) => u.username === "budi").email, "budi@x.com"); // dinormalisasi
  assert.equal((await mk({ username: "budi2", email: "BUDI@x.com" })).status, 409); // email duplikat beda case
  assert.equal((await mk({ username: "a".repeat(21) })).status, 400);
  assert.equal((await mk({ username: "<b>" })).status, 400);
  assert.equal((await mk({ username: "ok1", role: "toString" })).status, 400);
  assert.equal((await mk({ username: "ok2", nama: 123 })).status, 400);
  assert.equal((await mk({ username: "ok3", password: "        " })).status, 400);
  assert.equal((await mk({ username: "ok4", email: "bukan-email" })).status, 400);
  assert.equal((await mk({ username: "ok5", ciUserId: "abc" })).status, 400);
  assert.equal((await mk({ username: "ok6", ciUserId: 1 })).status, 400); // admin bukan MENTOR_CI
  assert.equal((await mk({ username: "ok7", ciUserId: 9999 })).status, 400);
  assert.equal((await call("POST", "/api/users", { token: adminToken })).status, 400);
});

test("update user: validasi, proteksi diri sendiri, konsistensi role", async () => {
  const patch = (id, body) => call("PATCH", `/api/users/${id}`, { token: adminToken, body });
  assert.equal((await patch("abc", { nama: "x" })).status, 400);
  assert.equal((await patch(9999, { nama: "x" })).status, 404);
  assert.equal((await patch(1, { aktif: false })).status, 400);
  assert.equal((await patch(1, { role: "PESERTA" })).status, 400);
  assert.equal((await patch(2, { email: "bukan-email" })).status, 400);
  assert.equal((await patch(2, { password: "123" })).status, 400);
  assert.equal((await patch(2, { username: "hacked" })).status, 200);
  assert.equal(users.find((u) => u.id === 2).username, "peserta1"); // username immutable

  // Mentor diturunkan -> peserta binaan dilepas
  assert.equal(pesertaList.find((p) => p.userId === 2).ciUserId, mentorId);
  assert.equal((await patch(mentorId, { role: "PESERTA" })).status, 200);
  assert.equal(pesertaList.find((p) => p.userId === 2).ciUserId, null);
  assert.ok(pesertaList.some((p) => p.userId === mentorId)); // profil peserta dibuat

  // User nonaktif langsung ditolak walau token masih valid
  assert.equal((await patch(2, { aktif: false })).status, 200);
  assert.equal((await call("GET", "/api/auth/me", { token: pesertaToken })).status, 401);
});

test("rate limit login -> 429 setelah terlalu banyak percobaan gagal", async () => {
  let last;
  for (let i = 0; i < 12; i++) last = await call("POST", "/api/auth/login", { body: { username: "admin", password: "salah" } });
  assert.equal(last.status, 429);
});