/* A small OIDC provider for the tests, on 127.0.0.1. Whoever visits it is signed in at once as `who`; `spoil` changes
   the ID token before or after it's signed, for the forgeries Hitsu has to refuse. */
const http = require("http"), crypto = require("crypto");
module.exports = async ({ client = "hitsu", secret = "s3cret/+ %" } = {}) => {
  const b64 = x => Buffer.from(x).toString("base64url"), pair = () => crypto.generateKeyPairSync("rsa", { modulusLength: 2048 });
  const self = { who: { sub: "1", preferred_username: "ann" }, spoil: {}, codes: new Map(), seen: [], kid: "k1", key: pair(), names: "token", down: false, deny: false };
  self.rotate = () => { self.key = pair(); self.kid += "x"; };
  const token = c => {
    const s = self.spoil, now = Math.floor(Date.now() / 1000), alg = s.alg || "RS256";
    const claims = { iss: self.issuer, aud: client, iat: now, exp: now + 300, nonce: c.nonce, sub: c.who.sub, ...(self.names === "token" ? c.who : {}), ...s.claims }, head = b64(JSON.stringify({ alg, kid: s.kid || self.kid })), body = b64(JSON.stringify(claims));
    const sig = alg === "none" ? "" : alg === "HS256" ? crypto.createHmac("sha256", secret).update(`${head}.${body}`).digest("base64url") : crypto.sign("sha256", Buffer.from(`${head}.${body}`), (s.key || self.key).privateKey).toString("base64url");
    return `${head}.${s.after ? b64(JSON.stringify({ ...claims, ...s.after })) : body}.${sig}`;
  };
  const server = http.createServer((q, a) => {
    const u = new URL(q.url, self.issuer), json = (v, code = 200) => { a.writeHead(code, { "Content-Type": "application/json" }); a.end(JSON.stringify(v)); };
    if (self.down) return json({ error: "server_error" }, 503);
    if (u.pathname === "/app/.well-known/openid-configuration") return json({ issuer: self.issuer, authorization_endpoint: self.origin + "/authorize", token_endpoint: self.origin + "/token", userinfo_endpoint: self.origin + "/userinfo", jwks_uri: self.origin + "/keys" });
    if (u.pathname === "/keys") return json({ keys: [{ ...self.key.publicKey.export({ format: "jwk" }), kid: self.kid, use: "sig", alg: "RS256" }] });
    if (u.pathname === "/userinfo") return json(self.codes.get(q.headers.authorization)?.who || {});
    if (u.pathname === "/authorize") {
      const p = Object.fromEntries(u.searchParams), code = crypto.randomBytes(9).toString("hex"); self.seen.push(p); self.codes.set(code, { ...p, who: { ...self.who } });
      a.writeHead(302, { Location: `${p.redirect_uri}?state=${encodeURIComponent(p.state)}&` + (self.deny ? "error=access_denied" : "code=" + code) }); return a.end();
    }
    if (u.pathname === "/token") {
      let t = ""; q.on("data", d => t += d); return q.on("end", () => {
        const f = Object.fromEntries(new URLSearchParams(t)), c = self.codes.get(f.code); self.codes.delete(f.code);
        const [id, pw] = Buffer.from((q.headers.authorization || "").slice(6), "base64").toString().split(":").map(x => decodeURIComponent(x));
        if (id !== client || pw !== secret) return json({ error: "invalid_client" }, 401);
        if (!c || c.redirect_uri !== f.redirect_uri || crypto.createHash("sha256").update(f.code_verifier || "").digest("base64url") !== c.code_challenge) return json({ error: "invalid_grant" }, 400);
        self.codes.set("Bearer at-" + c.who.sub, c); json({ access_token: "at-" + c.who.sub, token_type: "Bearer", id_token: token(c) });
      });
    }
    a.writeHead(404); a.end();
  });
  await new Promise(r => server.listen(0, "127.0.0.1", r)); self.origin = "http://127.0.0.1:" + server.address().port; self.issuer = self.origin + "/app/";
  self.pair = pair; self.close = () => { server.closeAllConnections(); server.close(); }; self.env = { HITSU_OIDC_ISSUER: self.issuer, HITSU_OIDC_CLIENT_ID: client, HITSU_OIDC_CLIENT_SECRET: secret, HITSU_OIDC_NAME: "Testhentik" };
  return self;
};
