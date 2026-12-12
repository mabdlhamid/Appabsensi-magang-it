const { createHmac, timingSafeEqual } = require("node:crypto");

class TokenError extends Error {}
class ConfigError extends Error {}

function signingKey() {
  const key = process.env.JWT_SECRET;
  if (!key || key.length < 32) throw new ConfigError("JWT_SECRET wajib diatur dan minimal 32 karakter.");
  return key;
}

function assertTokenConfig() {
  signingKey();
}

function buatToken(user) {
  const now = Math.floor(Date.now() / 1000);
  const encode = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const unsigned = `${encode({ alg: "HS256", typ: "JWT" })}.${encode({ sub: String(user.id), iat: now, exp: now + 8 * 60 * 60 })}`;
  return `${unsigned}.${createHmac("sha256", signingKey()).update(unsigned).digest("base64url")}`;
}

function bacaToken(token) {
  const key = signingKey(); // ConfigError dibiarkan lolos (bukan salah klien)
  try {
    const [header, payload, signature, extra] = token.split(".");
    if (!header || !payload || !signature || extra) throw new TokenError("Token invalid");
    const decodedHeader = JSON.parse(Buffer.from(header, "base64url").toString("utf8"));
    const claims = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    const expected = createHmac("sha256", key).update(`${header}.${payload}`).digest();
    const actual = Buffer.from(signature, "base64url");
    if (decodedHeader?.alg !== "HS256" || actual.length !== expected.length || !timingSafeEqual(actual, expected)) throw new TokenError("Token invalid");
    if (typeof claims?.sub !== "string" || !/^\d+$/.test(claims.sub) || !Number.isSafeInteger(claims.exp) || claims.exp <= Math.floor(Date.now() / 1000)) throw new TokenError("Token invalid");
    return { id: Number(claims.sub) };
  } catch (error) {
    if (error instanceof TokenError) throw error;
    throw new TokenError("Token invalid");
  }
}

module.exports = { buatToken, bacaToken, assertTokenConfig, TokenError, ConfigError };