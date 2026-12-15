// Jalankan: npm test   (tidak butuh database; Prisma di-mock)
process.env.JWT_SECRET = "x".repeat(40);

const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const bcrypt = require("bcrypt");

// ---------- Helper tanggal ----------
const hariIni = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Jakarta" });
const geser = (hari) => { const d = new Date(`${hariIni}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + hari); return d.toISOString().slice(0, 10); };
const utc = (s) => new Date(`${s}T00:00:00.000Z`);

// ---------- Mock Prisma (in-memory) ----------
const ROLES = { 1: { kode: "ADMIN", nama: "Admin" }, 2: { kode: "MENTOR_CI", nama: "Mentor CI" }, 3: { kode: "PESERTA", nama: "Peserta" } };
const users = [], pesertaRows = [], jenisRows = [], kegiatanRows = [], feedbackRows = [];
let kegiatanId = 1, feedbackId = 1, jenisId = 1;
const err = (code) => Object.assign(new Error(code), { code });

function matches(row, where = {}) {
  return Object.entries(where).every(([key, cond]) => {
    if (key === "peserta") return matches(pesertaRows.find((p) => p.id === row.pesertaId), cond);
    if (cond !== null && typeof cond === "object" && !(cond instanceof Date)) {
      if ("in" in cond) return cond.in.includes(row[key]);
      const t = row[key].getTime();
      return (!cond.gte || t >= cond.gte.getTime()) && (!cond.lte || t <= cond.lte.getTime());
    }
    return row[key] === cond;
  });
}
function hydrate(k, include = {}) {
  const out = { ...k };
  if (include.jenis) out.jenis = jenisRows.find((j) => j.id === k.jenisId);
  if (include.peserta) {
    const p = pesertaRows.find((x) => x.id === k.pesertaId);
    out.peserta = { ...p, user: { nama: users.find((u) => u.id === p.userId).nama } };
  }
  if (include.feedback) {
    out.feedback = feedbackRows.filter((f) => f.kegiatanId === k.id).map((f) => hydrateFeedback(f, { penulis: true }));
  }
  return out;
}
function hydrateFeedback(f, include = {}) {
  const u = users.find((x) => x.id === f.ciUserId);
  return { ...f, ...(include.penulis ? { penulis: u ? { id: u.id, nama: u.nama } : null } : {}) };
}

const mockDb = {
  user: {
    findUnique: async ({ where }) => {
      const u = users.find((x) => (where.id !== undefined ? x.id === where.id : x.username === where.username));
      return u ? { ...u, role: ROLES[u.roleId] } : null;
    },
  },
  peserta: {
    findUnique: async ({ where }) => pesertaRows.find((p) => (where.userId !== undefined ? p.userId === where.userId : p.id === where.id)) ?? null,
  },
  jenisKegiatan: {
    findMany: async () => [...jenisRows].sort((a, b) => a.nama.localeCompare(b.nama)),
    findUnique: async ({ where }) => jenisRows.find((j) => j.id === where.id) ?? null,
    create: async ({ data }) => {
      if (jenisRows.some((j) => j.nama.toLowerCase() === data.nama.toLowerCase())) throw err("P2002");
      const j = { id: jenisId++, deskripsi: null, ...data };
      jenisRows.push(j);
      return j;
    },
    update: async ({ where, data }) => {
      const j = jenisRows.find((x) => x.id === where.id);
      if (!j) throw err("P2025");
      if (data.nama && jenisRows.some((x) => x.id !== j.id && x.nama.toLowerCase() === data.nama.toLowerCase())) throw err("P2002");
      return Object.assign(j, data);
    },
  },
  kegiatan: {
    findMany: async ({ where, include, skip = 0, take = 1000 }) =>
      kegiatanRows.filter((k) => matches(k, where))
        .sort((a, b) => b.tanggal - a.tanggal || b.id - a.id)
        .slice(skip, skip + take).map((k) => hydrate(k, include)),
    count: async ({ where }) => kegiatanRows.filter((k) => matches(k, where)).length,
    findFirst: async ({ where, include }) => { const k = kegiatanRows.find((x) => matches(x, where)); return k ? hydrate(k, include) : null; },
    findUnique: async ({ where, include }) => { const k = kegiatanRows.find((x) => x.id === where.id); return k ? hydrate(k, include) : null; },
    create: async ({ data, include }) => {
      const k = { id: kegiatanId++, status: "MENUNGGU", dibuatPada: new Date(), diperbaruiPada: new Date(), ...data };
      kegiatanRows.push(k);
      return hydrate(k, include);
    },
    updateMany: async ({ where, data }) => {
      const rows = kegiatanRows.filter((k) => matches(k, where));
      rows.forEach((k) => Object.assign(k, data, { diperbaruiPada: new Date() }));
      return { count: rows.length };
    },
    deleteMany: async ({ where }) => {
      const rows = kegiatanRows.filter((k) => matches(k, where));
      rows.forEach((k) => kegiatanRows.splice(kegiatanRows.indexOf(k), 1));
      return { count: rows.length };
    },
  },
  feedback: {
    create: async ({ data, include }) => {
      const f = { id: feedbackId++, dibuatPada: new Date(), ...data };
      feedbackRows.push(f);
      return hydrateFeedback(f, include);
    },
  },
  $transaction: async (arg) => (typeof arg === "function" ? arg(mockDb) : Promise.all(arg)),
  $disconnect: async () => {},
};
const dbPath = require.resolve(path.resolve(__dirname, "../src/config/database.js"));
require.cache[dbPath] = { id: dbPath, filename: dbPath, loaded: true, exports: mockDb };

const app = require("../src/app");
let server, base;
const T = {}; // token per akun

async function call(method, url, { body, token } = {}) {
  const res = await fetch(base + url, {
    method,
    headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  let data = null;
  try { data = await res.json(); } catch { /* 204 / bukan JSON */ }
  return { status: res.status, data };
}
const buat = (token, o = {}) => call("POST", "/api/kegiatan", { token, body: { tanggal: geser(-1), jenisId: 1, judul: "Belajar Express", uraian: "Membuat endpoint login.", ...o } });

before(async () => {
  const hash = await bcrypt.hash("password123", 4);
  const akun = [
    ["admin", 1], ["mentor1", 2], ["mentor2", 2], ["peserta1", 3], ["peserta2", 3], ["peserta3", 3], ["peserta4", 3],
  ];
  akun.forEach(([username, roleId], i) => users.push({ id: i + 1, username, passwordHash: hash, nama: username, email: null, roleId, aktif: true }));
  // id user: admin=1 mentor1=2 mentor2=3 peserta1=4 peserta2=5 peserta3=6 peserta4=7
  pesertaRows.push(
    { id: 1, userId: 4, ciUserId: 2, status: "AKTIF", tanggalMulai: utc(geser(-30)), tanggalSelesai: null },
    { id: 2, userId: 5, ciUserId: 3, status: "AKTIF", tanggalMulai: null, tanggalSelesai: null },
    { id: 3, userId: 6, ciUserId: 2, status: "SELESAI", tanggalMulai: null, tanggalSelesai: null },
    { id: 4, userId: 7, ciUserId: 2, status: "AKTIF", tanggalMulai: utc(geser(-30)), tanggalSelesai: utc(geser(-10)) },
  );
  jenisRows.push({ id: jenisId++, nama: "Meeting", deskripsi: null }, { id: jenisId++, nama: "Coding", deskripsi: null });

  await new Promise((r) => { server = app.listen(0, r); });
  base = `http://localhost:${server.address().port}`;
  for (const [username] of akun) T[username] = (await call("POST", "/api/auth/login", { body: { username, password: "password123" } })).data.token;
});
after(() => server.close());

test("jenis kegiatan: semua role boleh lihat, hanya ADMIN yang mengelola", async () => {
  for (const u of ["admin", "mentor1", "peserta1"]) assert.equal((await call("GET", "/api/jenis-kegiatan", { token: T[u] })).status, 200);
  assert.equal((await call("GET", "/api/jenis-kegiatan")).status, 401);
  assert.equal((await call("POST", "/api/jenis-kegiatan", { token: T.peserta1, body: { nama: "Riset" } })).status, 403);
  assert.equal((await call("POST", "/api/jenis-kegiatan", { token: T.mentor1, body: { nama: "Riset" } })).status, 403);
  assert.equal((await call("POST", "/api/jenis-kegiatan", { token: T.admin, body: { nama: "Riset", deskripsi: "Riset teknologi" } })).status, 201);
  assert.equal((await call("POST", "/api/jenis-kegiatan", { token: T.admin, body: { nama: "riset" } })).status, 409);
  assert.equal((await call("POST", "/api/jenis-kegiatan", { token: T.admin, body: { nama: "  " } })).status, 400);
  assert.equal((await call("PATCH", "/api/jenis-kegiatan/3", { token: T.admin, body: { deskripsi: "Baru" } })).status, 200);
  assert.equal((await call("PATCH", "/api/jenis-kegiatan/3", { token: T.admin, body: {} })).status, 400);
  assert.equal((await call("PATCH", "/api/jenis-kegiatan/999", { token: T.admin, body: { nama: "X" } })).status, 404);
  assert.equal((await call("PATCH", "/api/jenis-kegiatan/abc", { token: T.admin, body: { nama: "X" } })).status, 400);
});

test("buat kegiatan: hanya PESERTA aktif, validasi input", async () => {
  const ok = await buat(T.peserta1);
  assert.equal(ok.status, 201);
  assert.equal(ok.data.kegiatan.status, "MENUNGGU");
  assert.equal(ok.data.kegiatan.tanggal, geser(-1));
  assert.equal(ok.data.kegiatan.peserta.nama, "peserta1");

  assert.equal((await buat(T.admin)).status, 403);
  assert.equal((await buat(T.mentor1)).status, 403);
  assert.equal((await call("POST", "/api/kegiatan", { body: {} })).status, 401);
  assert.equal((await buat(T.peserta3)).status, 403); // status peserta SELESAI

  assert.equal((await buat(T.peserta1, { tanggal: geser(2) })).status, 400); // masa depan
  assert.equal((await buat(T.peserta1, { tanggal: "2026-02-31" })).status, 400); // tanggal tidak ada
  assert.equal((await buat(T.peserta1, { tanggal: "14/12/2026" })).status, 400); // format salah
  assert.equal((await buat(T.peserta1, { tanggal: geser(-60) })).status, 400); // sebelum tanggal mulai
  assert.equal((await buat(T.peserta4, { tanggal: geser(-5) })).status, 400); // setelah tanggal selesai
  assert.equal((await buat(T.peserta4, { tanggal: geser(-15) })).status, 201); // di dalam periode
  assert.equal((await buat(T.peserta1, { judul: " " })).status, 400);
  assert.equal((await buat(T.peserta1, { uraian: 123 })).status, 400);
  assert.equal((await buat(T.peserta1, { uraian: "x".repeat(5001) })).status, 400);
  assert.equal((await buat(T.peserta1, { jenisId: "abc" })).status, 400);
  assert.equal((await buat(T.peserta1, { jenisId: 999 })).status, 400);
});

test("daftar kegiatan: dibatasi per role + filter + pagination", async () => {
  await buat(T.peserta1, { judul: "Meeting mingguan", jenisId: 1, tanggal: geser(-2) });
  await buat(T.peserta2, { judul: "Milik peserta2", jenisId: 2, tanggal: geser(-1) });
  const hitung = async (token, q = "") => (await call("GET", `/api/kegiatan${q}`, { token })).data;

  const p1 = await hitung(T.peserta1);
  assert.ok(p1.data.length >= 2 && p1.data.every((k) => k.peserta.nama === "peserta1")); // hanya miliknya
  const m1 = await hitung(T.mentor1);
  assert.ok(m1.data.every((k) => ["peserta1", "peserta4"].includes(k.peserta.nama))); // hanya binaan mentor1
  assert.ok(!m1.data.some((k) => k.judul === "Milik peserta2"));
  const m2 = await hitung(T.mentor2);
  assert.deepEqual(m2.data.map((k) => k.judul), ["Milik peserta2"]);
  const adm = await hitung(T.admin);
  assert.ok(adm.data.some((k) => k.judul === "Milik peserta2") && adm.data.some((k) => k.peserta.nama === "peserta1"));

  // peserta tidak bisa mengintip milik orang lain lewat filter
  assert.equal((await hitung(T.peserta1, `?pesertaId=2`)).data.length, 0);
  // filter
  assert.ok((await hitung(T.admin, "?jenisId=2")).data.every((k) => k.jenis.id === 2));
  assert.ok((await hitung(T.admin, "?status=MENUNGGU")).data.every((k) => k.status === "MENUNGGU"));
  assert.equal((await hitung(T.admin, `?dari=${geser(-1)}&sampai=${geser(-1)}`)).data.every((k) => k.tanggal === geser(-1)), true);
  // pagination
  const hal = await hitung(T.admin, "?page=1&limit=1");
  assert.equal(hal.data.length, 1);
  assert.equal(hal.meta.limit, 1);
  assert.equal(hal.meta.totalPages, hal.meta.total);
  // input salah
  for (const q of ["?status=ABC", "?page=0", "?limit=1000", "?page=abc", "?jenisId=x", "?dari=kemarin", `?dari=${geser(0)}&sampai=${geser(-3)}`, "?status=A&status=B"]) {
    assert.equal((await call("GET", `/api/kegiatan${q}`, { token: T.admin })).status, 400, q);
  }
  assert.equal((await call("GET", "/api/kegiatan")).status, 401);
});

test("detail kegiatan: pemilik, mentor binaan, admin; selain itu 404", async () => {
  const k = (await buat(T.peserta1, { judul: "Detail" })).data.kegiatan;
  const get = (token) => call("GET", `/api/kegiatan/${k.id}`, { token });
  assert.equal((await get(T.peserta1)).status, 200);
  assert.equal((await get(T.mentor1)).status, 200);
  assert.equal((await get(T.admin)).status, 200);
  assert.deepEqual((await get(T.peserta1)).data.kegiatan.feedback, []);
  assert.equal((await get(T.peserta2)).status, 404); // peserta lain
  assert.equal((await get(T.mentor2)).status, 404); // mentor lain
  assert.equal((await call("GET", "/api/kegiatan/abc", { token: T.admin })).status, 400);
  assert.equal((await call("GET", "/api/kegiatan/99999", { token: T.admin })).status, 404);
});

test("ubah kegiatan: hanya pemilik, hanya saat MENUNGGU / PERLU_REVISI", async () => {
  const k = (await buat(T.peserta1, { judul: "Awal" })).data.kegiatan;
  const patch = (token, body) => call("PATCH", `/api/kegiatan/${k.id}`, { token, body });
  assert.equal((await patch(T.peserta1, { judul: "Diubah" })).data.kegiatan.judul, "Diubah");
  assert.equal((await patch(T.peserta1, {})).status, 400);
  assert.equal((await patch(T.peserta1, { tanggal: geser(3) })).status, 400);
  assert.equal((await patch(T.peserta1, { jenisId: 999 })).status, 400);
  assert.equal((await patch(T.peserta2, { judul: "Curang" })).status, 404); // bukan pemilik
  assert.equal((await patch(T.mentor1, { judul: "Curang" })).status, 403);
  assert.equal((await patch(T.admin, { judul: "Curang" })).status, 403);

  // Revisi -> edit -> kembali MENUNGGU
  assert.equal((await call("PATCH", `/api/kegiatan/${k.id}/status`, { token: T.mentor1, body: { status: "PERLU_REVISI", catatan: "Tambah detail" } })).status, 200);
  const ulang = await patch(T.peserta1, { uraian: "Uraian lebih lengkap" });
  assert.equal(ulang.status, 200);
  assert.equal(ulang.data.kegiatan.status, "MENUNGGU");

  // Disetujui -> terkunci
  await call("PATCH", `/api/kegiatan/${k.id}/status`, { token: T.mentor1, body: { status: "DISETUJUI" } });
  assert.equal((await patch(T.peserta1, { judul: "Setelah disetujui" })).status, 409);
});

test("tinjau kegiatan: mentor binaan / admin, catatan wajib bila tidak disetujui", async () => {
  const k = (await buat(T.peserta1, { judul: "Untuk ditinjau" })).data.kegiatan;
  const review = (token, body) => call("PATCH", `/api/kegiatan/${k.id}/status`, { token, body });
  assert.equal((await review(T.peserta1, { status: "DISETUJUI" })).status, 403);
  assert.equal((await review(T.mentor2, { status: "DISETUJUI" })).status, 404); // bukan binaannya
  assert.equal((await review(T.mentor1, { status: "MENUNGGU" })).status, 400);
  assert.equal((await review(T.mentor1, { status: "ABC" })).status, 400);
  assert.equal((await review(T.mentor1, {})).status, 400);
  assert.equal((await review(T.mentor1, { status: "DITOLAK" })).status, 400); // tanpa catatan
  assert.equal((await review(T.mentor1, { status: "PERLU_REVISI", catatan: " " })).status, 400);

  const ok = await review(T.mentor1, { status: "PERLU_REVISI", catatan: "Tambahkan hasil kerja" });
  assert.equal(ok.status, 200);
  assert.equal(ok.data.kegiatan.status, "PERLU_REVISI");
  assert.equal(ok.data.kegiatan.feedback.length, 1);
  assert.equal(ok.data.kegiatan.feedback[0].penulis.nama, "mentor1");

  // sudah ditinjau -> tidak bisa ditinjau dua kali
  assert.equal((await review(T.mentor1, { status: "DISETUJUI" })).status, 409);

  // admin boleh menyetujui; catatan opsional untuk DISETUJUI
  const k2 = (await buat(T.peserta1, { judul: "Disetujui admin" })).data.kegiatan;
  const adm = await call("PATCH", `/api/kegiatan/${k2.id}/status`, { token: T.admin, body: { status: "DISETUJUI" } });
  assert.equal(adm.status, 200);
  assert.equal(adm.data.kegiatan.feedback.length, 0);
});

test("feedback: mentor binaan / admin, peserta tidak boleh", async () => {
  const k = (await buat(T.peserta1, { judul: "Feedback" })).data.kegiatan;
  const fb = (token, body) => call("POST", `/api/kegiatan/${k.id}/feedback`, { token, body });
  assert.equal((await fb(T.peserta1, { isi: "halo" })).status, 403);
  assert.equal((await fb(T.mentor2, { isi: "halo" })).status, 404);
  assert.equal((await fb(T.mentor1, { isi: "  " })).status, 400);
  assert.equal((await fb(T.mentor1, { isi: "x".repeat(2001) })).status, 400);
  const ok = await fb(T.mentor1, { isi: "Bagus, lanjutkan" });
  assert.equal(ok.status, 201);
  assert.equal(ok.data.feedback.penulis.nama, "mentor1");
  assert.equal((await fb(T.admin, { isi: "Catatan admin" })).status, 201);
  const detail = await call("GET", `/api/kegiatan/${k.id}`, { token: T.peserta1 });
  assert.equal(detail.data.kegiatan.feedback.length, 2); // peserta bisa membaca feedback miliknya
  assert.equal(detail.data.kegiatan.status, "MENUNGGU"); // feedback tidak mengubah status
});

test("hapus kegiatan: pemilik, hanya saat MENUNGGU", async () => {
  const k = (await buat(T.peserta1, { judul: "Hapus aku" })).data.kegiatan;
  const del = (token) => call("DELETE", `/api/kegiatan/${k.id}`, { token });
  assert.equal((await del(T.mentor1)).status, 403);
  assert.equal((await del(T.peserta2)).status, 404);
  assert.equal((await del(T.peserta1)).status, 204);
  assert.equal((await call("GET", `/api/kegiatan/${k.id}`, { token: T.admin })).status, 404);

  const k2 = (await buat(T.peserta1, { judul: "Sudah disetujui" })).data.kegiatan;
  await call("PATCH", `/api/kegiatan/${k2.id}/status`, { token: T.mentor1, body: { status: "DISETUJUI" } });
  assert.equal((await call("DELETE", `/api/kegiatan/${k2.id}`, { token: T.peserta1 })).status, 409);
});