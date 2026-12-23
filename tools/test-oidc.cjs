/* Signing in with OIDC, over HTTP: node tools/test-oidc.cjs <hitsu binary>
   Hitsu and a small provider (provider.cjs) run on 127.0.0.1. Real sign-ins have to work, every forgery has to fail. */
const { spawn } = require("child_process"), fs = require("fs"), os = require("os"), path = require("path"), http = require("http"), provider = require("./provider.cjs");
const bin = process.argv[2], port = 22000 + Math.floor(Math.random() * 900), base = `http://127.0.0.1:${port}`;
let failed = 0; const ok = (what, pass, seen) => { console.log(`${pass ? "ok  " : "FAIL"} ${what}${pass ? "" : " " + JSON.stringify(seen)}`); if (!pass) failed++; };
const ask = (method, url, { body, cookie, headers = {} } = {}) => new Promise((res, rej) => {
  const b = body === undefined ? null : Buffer.from(JSON.stringify(body));
  const r = http.request(new URL(url, base + "/api/v1/"), { method, headers: { ...(method === "GET" ? {} : { "X-Hitsu": "1" }), ...(b ? { "Content-Length": b.length } : {}), ...(cookie ? { Cookie: cookie } : {}), ...headers } }, a => {
    let text = ""; a.on("data", d => text += d); a.on("end", () => { let json = null; try { json = JSON.parse(text); } catch (e) {} res({ status: a.statusCode, text, json, set: a.headers["set-cookie"] || [], to: a.headers.location }); });
  }); r.on("error", rej); r.end(b || undefined);
});
const jar = r => r.set.map(c => c.split(";")[0]).find(c => /^hitsu=./.test(c));
let server, log = "";
const run = async (dir, env) => { log = ""; server = spawn(bin, [], { env: { ...process.env, HITSU_DATA: dir, HITSU_ADDR: `127.0.0.1:${port}`, ...env }, stdio: ["ignore", "ignore", "pipe"] }); await new Promise((res, rej) => { server.stderr.on("data", d => { log += d; if (/on http/.test(log)) res(); }); server.once("exit", c => rej(new Error("hitsu exited " + c))); }); };
// a line of the log can arrive after the answer it belongs to
const logged = async re => { for (let n = 0; n < 60 && !re.test(log); n++) await new Promise(r => setTimeout(r, 50)); return re.test(log); };
const stop = async () => { server.removeAllListeners("exit"); server.kill(); await new Promise(r => server.once("exit", r)); };

(async () => {
  const p = await provider(), data = fs.mkdtempSync(path.join(os.tmpdir(), "hitsu-oidc-")), late = setTimeout(() => server?.kill(), 60000), env = { HITSU_URL: base, ...p.env };
  // start → the provider → back at Hitsu, as a browser would
  const go = async (body = {}, cookie, bend = x => x) => { const s = await ask("POST", "oidc/start", { body, cookie }); if (s.status !== 200) return s; const at = await ask("GET", s.json.url), state = s.set[0].split(";")[0]; return ask("GET", bend(at.to), { cookie: [state, cookie].filter(Boolean).join("; ") }); };
  try {
    fs.writeFileSync(path.join(data, "library.json"), JSON.stringify({ version: 2, games: [{ id: "a", title: "Ico" }] }));
    await run(data, env);
    const s0 = (await ask("GET", "session")).json; ok("the page is told of the provider", s0.oidc.name === "Testhentik" && s0.passwords === true && s0.first === true && !JSON.stringify(s0).includes("s3cret"), s0);
    const a1 = await go(), ann = jar(a1); ok("the first sign-in makes the first account, with the library that is there", a1.status === 302 && a1.to === "/" && (await ask("GET", "library", { cookie: ann })).text.includes("Ico"), a1);
    const q = p.seen[0]; ok("PKCE, state and nonce are sent, and no secret", q.code_challenge_method === "S256" && q.code_challenge.length === 43 && q.state.length > 40 && q.nonce.length > 40 && q.state !== q.nonce && q.redirect_uri === base + "/api/v1/oidc/callback" && !JSON.stringify(q).includes("s3cret"), q);
    const me = (await ask("GET", "session", { cookie: ann })).json.person; ok("the account has the name from the provider", me.name === "ann" && me.admin, me);
    ok("the same login comes back to the same account", (await ask("GET", "session", { cookie: jar(await go()) })).json.person.id === me.id);
    p.who = { sub: "2", preferred_username: "ann" }; const no = await go(); ok("somebody else with the same name gets nothing", no.to === "/#oidc=unknown" && !jar(no), no);

    p.who = { sub: "1", preferred_username: "ann" }; const other = p.pair(), min = 60, now = () => Math.floor(Date.now() / 1000);
    for (const [what, spoil] of Object.entries({
      "changed after signing": { after: { sub: "1", name: "x" } }, "signed with another key": { key: other }, "not signed": { alg: "none" }, "signed with the shared secret": { alg: "HS256" }, "with an unknown key": { kid: "zz", key: other },
      "for another client": { claims: { aud: "other" } }, "for two clients without saying which": { claims: { aud: ["hitsu", "other"] } }, "made for another client": { claims: { azp: "other" } }, "from another issuer": { claims: { iss: "https://evil.example" } },
      "too old": { claims: { exp: now() - 5 * min } }, "without an end": { claims: { exp: undefined } }, "from the future": { claims: { iat: now() + 10 * min } }, "for another sign-in": { claims: { nonce: "x" } }, "without a nonce": { claims: { nonce: undefined } }, "without a subject": { claims: { sub: "" } },
    })) { p.spoil = spoil; const r = await go(); ok(`refused: an ID token ${what}`, r.to === "/#oidc=failed" && !jar(r), [r.status, r.to]); }
    p.spoil = {};
    const s1 = await ask("POST", "oidc/start", { body: {} }), back = (await ask("GET", s1.json.url)).to, state = s1.set[0].split(";")[0];
    ok("the state cookie can't be read by a page", /HttpOnly/.test(s1.set[0]) && /SameSite=Lax/.test(s1.set[0]) && /Max-Age=600/.test(s1.set[0]), s1.set);
    ok("a link into somebody else's sign-in does nothing", (await ask("GET", back)).to === "/#oidc=failed" && (await ask("GET", back, { cookie: "hitsu-oidc=abc" })).to === "/#oidc=failed");
    ok("the browser that began can still finish it", !!jar(await ask("GET", back, { cookie: state }))); ok("and only once", (await ask("GET", back, { cookie: state })).to === "/#oidc=failed");
    ok("an answer from another provider is refused", (await go({}, null, u => u + "&iss=https%3A%2F%2Fevil.example")).to === "/#oidc=failed");
    ok("starting needs the X-Hitsu header", (await ask("POST", "oidc/start", { body: {}, headers: { "X-Hitsu": "0" } })).status === 403);
    p.deny = true; ok("pressing Cancel at the provider says so", (await go()).to === "/#oidc=cancelled"); p.deny = false;
    p.rotate(); ok("new keys at the provider are fetched", !!jar(await go()));

    // invites, and connecting
    const add = (await ask("POST", "people", { cookie: ann, body: { name: "Bob" } })).json;
    ok("a login that has an account can't take an invite", (await go({ for: "invite", code: add.code })).to === "/#oidc=taken");
    ok("a made-up invite is refused", (await ask("POST", "oidc/start", { body: { for: "invite", code: "abc" } })).status === 400);
    p.who = { sub: "3", preferred_username: "robert" }; const bob = jar(await go({ for: "invite", code: add.code })), bs = (await ask("GET", "session", { cookie: bob })).json.person;
    ok("an invite connects the login to that account", bs.name === "Bob" && bs.id === add.id && !bs.admin && (await ask("GET", "library", { cookie: bob })).status === 204, bs);
    ok("the only way in can't be disconnected", (await ask("DELETE", "account/oidc", { cookie: bob })).status === 400);
    ok("a password can be added", (await ask("PUT", "account/password", { cookie: bob, body: { old: "", new: "bobs password" } })).status === 204 && (await ask("GET", "account", { cookie: bob })).json.oidc === true);
    ok("then it can be disconnected", (await ask("DELETE", "account/oidc", { cookie: bob })).status === 204 && (await go()).to === "/#oidc=unknown");
    ok("connecting needs the password", (await ask("POST", "oidc/start", { cookie: bob, body: { for: "link", password: "wrong wrong" } })).status === 400 && (await ask("POST", "oidc/start", { body: { for: "link", password: "bobs password" } })).status === 401);
    const s2 = await ask("POST", "oidc/start", { cookie: bob, body: { for: "link", password: "bobs password" } }), at2 = (await ask("GET", s2.json.url)).to, st2 = s2.set[0].split(";")[0];
    ok("a connection isn't made for somebody else who is signed in", (await ask("GET", at2, { cookie: `${st2}; ${ann}` })).to === "/#oidc=failed");
    ok("connecting works", (await go({ for: "link", password: "bobs password" }, bob)).to === "/#oidc=linked" && !!jar(await go()));
    p.who = { sub: "1" }; ok("one login can't be on two accounts", (await go({ for: "link", password: "bobs password" }, bob)).to === "/#oidc=taken");
    const told = await logged(/has no account here/); ok("nothing secret is in the log", !["s3cret", add.code, bob.split("=")[1], "bobs password", "at-1"].some(x => log.includes(x)) && told, log);
    await stop();

    // provider down, sign-up, passwords off
    p.down = true; await run(data, { ...env, HITSU_OIDC_SIGNUP: "on", HITSU_PASSWORDS: "off" });
    const gone = await ask("POST", "oidc/start", { body: {} }); ok("with the provider down it says so, and Hitsu runs", gone.status === 502 && /Testhentik can't be reached/.test(gone.text) && (await ask("GET", "library", { cookie: ann })).status === 200, gone); await stop();
    p.down = false; p.names = "userinfo"; p.who = { sub: "9", preferred_username: "Ann" }; await run(data, { ...env, HITSU_OIDC_SIGNUP: "on", HITSU_PASSWORDS: "off" });
    const nine = (await ask("GET", "session", { cookie: jar(await go()) })).json; ok("with sign-up on somebody new gets an account of their own, not an admin", nine.person.name === "Ann 2" && !nine.person.admin && nine.person.id !== me.id && nine.passwords === false, nine);
    const code = (await ask("POST", `people/${add.id}/invite`, { cookie: ann })).json.code, shut = [await ask("POST", "session", { body: { name: "bob", password: "bobs password" } }), await ask("POST", "session/first", { body: { name: "eve", password: "eves password" } }), await ask("POST", "session/invite", { body: { code, password: "eves password" } }), await ask("PUT", "account/password", { cookie: ann, body: { old: "", new: "a new password" } })];
    ok("with passwords off none works", shut.every(r => r.status === 403), shut.map(r => r.status)); ok("an invite still opens", (await ask("POST", "session/invite", { body: { code } })).json?.name === "Bob"); await stop();

    // half set up
    await run(data, { HITSU_URL: base, HITSU_OIDC_ISSUER: p.issuer, HITSU_PASSWORDS: "off" }); const half = (await ask("GET", "session")).json;
    ok("half set up: what's missing is named, Hitsu runs and passwords stay on", await logged(/until HITSU_OIDC_CLIENT_ID, HITSU_OIDC_CLIENT_SECRET are set/) && half.oidc === null && half.passwords === true && (await ask("POST", "session", { body: { name: "bob", password: "bobs password" } })).status === 204, log);
    await stop(); await run(data, { ...env, HITSU_OIDC_CLIENT_SECRET: "wrong" }); ok("a wrong secret is refused and named in the log", (await go()).to === "/#oidc=failed" && await logged(/invalid_client/), log);
    ok("HITSU_URL's name is answered to", (await ask("GET", "info", { headers: { Host: "nope.example" } })).status === 421); await stop();
    await run(data, { HITSU_URL: "https://hitsu.example:8443" }); ok("without OIDC too", (await ask("GET", "info", { headers: { Host: "hitsu.example" } })).status === 200 && (await ask("GET", "info", { headers: { Host: "nope.example" } })).status === 421);
  } catch (e) { ok("the test ran to its end", false, String(e.stack)); }
  clearTimeout(late); await stop().catch(() => {}); p.close(); fs.rmSync(data, { recursive: true, force: true });
  console.log(failed ? `${failed} failed` : "all passed"); process.exit(failed ? 1 : 0);
})();
