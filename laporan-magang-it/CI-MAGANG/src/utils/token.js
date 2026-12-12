const { createHmac, timingSafeEqual } = require("node:crypto");

function signingKey() {
  const key = process.env.JWT_SECRET;
  if (!key || key.length < 32) throw new Error("JWT_SECRET wajib diatur dan minimal 32 karakter.");
  return key;
}

function buatToken(user) {
  const now = Math.floor(Date.now() / 1000);
  const encode = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const unsigned = `${encode({ alg: "HS256", typ: "JWT" })}.${encode({ sub: String(user.id), iat: now, exp: now + 8 * 60 * 60 })}`;
  return `${unsigned}.${createHmac("sha256", signingKey()).update(unsigned).digest("base64url")}`;
}

function bacaToken(token) {
  const [header, payload, signature, extra] = token.split(".");
  if (!header || !payload || !signature || extra) throw new Error("Token invalid");
  const decodedHeader = JSON.parse(Buffer.from(header, "base64url").toString("utf8"));
  const claims = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
  const expected = createHmac("sha256", signingKey()).update(`${header}.${payload}`).digest();
  const actual = Buffer.from(signature, "base64url");
  if (decodedHeader.alg !== "HS256" || actual.length !== expected.length || !timingSafeEqual(actual, expected)) throw new Error("Token invalid");
  if (!/^\d+$/.test(claims.sub) || !Number.isSafeInteger(claims.exp) || claims.exp <= Math.floor(Date.now() / 1000)) throw new Error("Token invalid");
  return { id: Number(claims.sub) };
}

module.exports = { buatToken, bacaToken };
