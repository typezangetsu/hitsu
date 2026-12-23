/* Logins, over HTTP: node tools/test-logins.cjs <hitsu binary>
   Starts Hitsu on 127.0.0.1 with a data folder of its own and tries every route in src/main.rs without a login, with a
   made-up one, with a token, and with somebody else's. The routes are read from the source, so a new one is tried too. */
const { spawn, execFileSync } = require("child_process"), fs = require("fs"), os = require("os"), path = require("path"), http = require("http");
const bin = process.argv[2], data = fs.mkdtempSync(path.join(os.tmpdir(), "hitsu-logins-")), port = 21000 + Math.floor(Math.random() * 1000);
let failed = 0; const ok = (what, pass, seen) => { console.log(`${pass ? "ok  " : "FAIL"} ${what}${pass ? "" : " " + JSON.stringify(seen)}`); if (!pass) failed++; };
const ask = (method, p, { body, cookie, token, headers = {} } = {}) => new Promise((res, rej) => {
  const b = body === undefined ? null : Buffer.from(typeof body === "string" ? body : JSON.stringify(body));
  const r = http.request({ host: "127.0.0.1", port, method, path: "/api/v1/" + p, headers: { ...(method === "GET" ? {} : { "X-Hitsu": "1" }), ...(b ? { "Content-Length": b.length } : {}), ...(cookie ? { Cookie: cookie } : {}), ...(token ? { Authorization: "Bearer " + token } : {}), ...headers } }, a => {
    const all = []; a.on("data", d => all.push(d)); a.on("end", () => { const text = Buffer.concat(all).toString(); let json = null; try { json = JSON.parse(text); } catch (e) {} res({ status: a.statusCode, text, json, set: (a.headers["set-cookie"] || [])[0] || "", headers: a.headers }); });
  }); r.on("error", rej); r.end(b || undefined);
});
const jar = r => r.set.split(";")[0];

(async () => {
  // a library from before there were accounts
  fs.writeFileSync(path.join(data, "library.json"), JSON.stringify({ version: 2, games: [{ id: "a", title: "Ico" }] }));
  const server = spawn(bin, [], { env: { ...process.env, HITSU_DATA: data, HITSU_ADDR: `127.0.0.1:${port}`, HITSU_PROXIES: "127.0.0.1" }, stdio: ["ignore", "ignore", "pipe"] });
  const stop = setTimeout(() => server.kill(), 60000); let log = "";
  await new Promise((res, rej) => { server.stderr.on("data", d => { log += d; if (/on http/.test(log)) res(); }); server.on("exit", c => rej(new Error("hitsu exited " + c))); });
  try {
    const src = fs.readFileSync(path.join(__dirname, "../src/main.rs"), "utf8").split("#[cfg(test)]")[0];
    const open = new Set(["GET info", "GET session", "POST session", "POST session/first", "POST session/invite", "POST session/app", "POST oidc/start", "GET oidc/callback"]);
    const routes = [...src.matchAll(/\(Method::(\w+), \[([^\]]+)\]/g)].map(m => [m[1].toUpperCase(), m[2].split(",").map(s => s.trim()).map(s => s.startsWith('"') ? s.slice(1, -1) : "x.png").join("/")]);
    routes.push(["DELETE", "session"]);
    const closed = routes.filter(([m, p]) => !open.has(`${m} ${p}`));
    ok("the routes are found in the source", closed.length >= 25 && routes.length - closed.length >= 5, routes.length);
    const all = async (how, want) => { const bad = []; for (const [m, p] of closed) { const r = await ask(m, p, { ...how, body: m === "GET" || m === "DELETE" ? undefined : {} }); if (r.status !== want || r.text.includes("Ico")) bad.push(`${m} ${p} ${r.status}`); } return bad; };

    ok("before the first account nothing is answered", !(await all({}, 401)).length, await all({}, 401));
    let s = await ask("GET", "session"); ok("a new Hitsu asks for the first account", s.json.first === true && s.json.person === null, s);
    ok("signing in needs the X-Hitsu header", (await ask("POST", "session/first", { body: { name: "ann", password: "anns password" }, headers: { "X-Hitsu": "0" } })).status === 403);
    const two = await Promise.all(["ann", "eve"].map(name => ask("POST", "session/first", { body: { name, password: "a long password" } })));
    ok("of two first accounts at once only one is made", two.filter(r => r.status === 204).length === 1 && two.filter(r => r.status === 400).length === 1, two.map(r => r.status));
    const won = two.find(r => r.status === 204), ann = jar(won), name = two.indexOf(won) ? "eve" : "ann";
    ok("the cookie can't be read by a page", /HttpOnly/.test(won.set) && /SameSite=Lax/.test(won.set) && !/Secure/.test(won.set), won.set);
    ok("the first account has the library that was there", (await ask("GET", "library", { cookie: ann })).text.includes("Ico"));
    for (const [what, how] of [["without a login", {}], ["with a made-up cookie", { cookie: "hitsu=abc" }], ["with a made-up token", { token: "hitsu_abc" }], ["with a made-up token next to a real cookie", { token: "hitsu_abc", cookie: ann }]]) { const bad = await all(how, 401); ok(`every route is closed ${what}`, !bad.length, bad); }
    const i = await ask("GET", "info"); ok("a stranger learns that this is Hitsu, not where its data is", i.json.app === "Hitsu" && !("data" in i.json), i.json);

    const https = await ask("POST", "session", { body: { name, password: "a long password" }, headers: { "X-Forwarded-Proto": "https" } });
    ok("over https the cookie is for https and this name only", /^__Host-hitsu=/.test(https.set) && /; Secure/.test(https.set) && /Path=\//.test(https.set) && !/Domain/.test(https.set), https.set);

    // a second person
    const add = await ask("POST", "people", { cookie: ann, body: { name: "Bob" } }); ok("an admin adds someone and gets an invite", add.status === 200 && add.json.code.length > 40, add);
    ok("the invite says whose it is", (await ask("POST", "session/invite", { body: { code: add.json.code } })).json?.name === "Bob");
    ok("a short password isn't taken", (await ask("POST", "session/invite", { body: { code: add.json.code, password: "short" } })).status === 400);
    const bob = jar(await ask("POST", "session/invite", { body: { code: add.json.code, password: "bobs password" } }));
    ok("the invite signs Bob in and works once", /^hitsu=./.test(bob) && (await ask("POST", "session/invite", { body: { code: add.json.code, password: "eves password" } })).status === 400);
    ok("Bob starts with an empty library", (await ask("GET", "library", { cookie: bob })).status === 204);
    const put = await ask("PUT", "library", { cookie: bob, body: { version: 2, games: [{ id: "b", title: "Rez" }] }, headers: { "X-Hitsu-Date": "2026-12-24" } });
    await ask("PUT", "covers/bob.png", { cookie: bob, body: "bobs picture" });
    ok("his library is saved in his own folder", put.status === 200 && fs.readFileSync(path.join(data, "people", add.json.id, "library.json"), "utf8").includes("Rez") && fs.existsSync(path.join(data, "people", add.json.id, "covers", "bob.png")), put);
    ok("neither sees the other's library or covers", !(await ask("GET", "library", { cookie: ann })).text.includes("Rez") && (await ask("GET", "covers/bob.png", { cookie: ann })).status === 404 && !(await ask("GET", "library", { cookie: bob })).text.includes("Ico") && !(await ask("GET", "covers", { cookie: ann })).json.length);
    ok("a page that holds one person's library can't save into another's", (await ask("PUT", "library", { cookie: ann, body: { version: 2, games: [] }, headers: { "X-Hitsu-Person": add.json.id } })).status === 401 && (await ask("GET", "library", { cookie: ann })).text.includes("Ico"));
    ok("the game list is shared", (await ask("GET", "games/status", { cookie: bob })).text === (await ask("GET", "games/status", { cookie: ann })).text);
    const admin = []; for (const [m, p] of closed.filter(r => r[1].startsWith("people"))) admin.push((await ask(m, p, { cookie: bob, body: m === "GET" || m === "DELETE" ? undefined : {} })).status);
    ok("what admins do is closed to Bob", admin.length >= 5 && admin.every(x => x === 403), admin);

    // tokens
    const tok = (await ask("POST", "account/tokens", { cookie: bob, body: { name: "phone" } })).json.token;
    ok("a token opens the library of the person who made it", (await ask("GET", "library", { token: tok })).text.includes("Rez"));
    const annTok = (await ask("POST", "account/tokens", { cookie: ann, body: { name: "script" } })).json.token, reach = [];
    for (const [m, p] of closed.filter(r => /^(people|account)/.test(r[1]))) reach.push((await ask(m, p, { token: annTok, body: m === "GET" || m === "DELETE" ? undefined : {} })).status);
    ok("no token reaches accounts, not even an admin's", reach.length >= 9 && reach.every(x => x === 403), reach);
    const acc = (await ask("GET", "account", { cookie: bob })).json;
    await ask("DELETE", "account/devices/" + acc.tokens[0].id, { cookie: ann }); ok("nobody signs out somebody else's token", (await ask("GET", "library", { token: tok })).status === 200);
    await ask("DELETE", "account/devices/" + acc.tokens[0].id, { cookie: bob }); ok("a removed token is over at once", (await ask("GET", "library", { token: tok })).status === 401);
    ok("no answer or file holds a password, cookie or token", ![JSON.stringify(acc), fs.readFileSync(path.join(data, "accounts.json"), "utf8")].some(t => ["bobs password", bob.split("=")[1], tok, annTok].some(x => t.includes(x))) && !JSON.stringify(acc).includes("hash"));

    // the desktop app: Allow in the browser, a code, and the secret behind the challenge
    const crypto = require("crypto"), verifier = crypto.randomBytes(48).toString("base64url"), challenge = crypto.createHash("sha256").update(verifier).digest("base64url"), allow = async () => (await ask("POST", "account/apps", { cookie: bob, body: { challenge, name: "desk" } })).json.code;
    let c = await allow(); const stolen = await ask("POST", "session/app", { body: { code: c, verifier: "x".repeat(64) } }), after = await ask("POST", "session/app", { body: { code: c, verifier } });
    ok("a code is worth nothing without the app's secret, and is spent by trying", stolen.status === 400 && after.status === 400, [stolen.status, after.status]);
    c = await allow(); const desk = await ask("POST", "session/app", { body: { code: c, verifier } }); ok("the app gets a token for the person who pressed Allow", desk.json?.person.name === "Bob" && (await ask("GET", "library", { token: desk.json.token })).text.includes("Rez"), desk);
    ok("the code works once", (await ask("POST", "session/app", { body: { code: c, verifier } })).status === 400); ok("the app can sign itself out", (await ask("DELETE", "session", { token: desk.json.token })).status === 204 && (await ask("GET", "library", { token: desk.json.token })).status === 401);

    // guessing
    const guess = async (who, from) => (await ask("POST", "session", { body: { name: who, password: "nope nope" }, headers: { "X-Forwarded-For": from } }));
    const tries = []; for (let n = 0; n < 7; n++) tries.push(await guess(name, "203.0.113.5"));
    ok("guessing has to wait after a few tries", tries.slice(0, 5).every(r => r.status === 400) && tries[6].status === 429 && +tries[6].headers["retry-after"] > 0, tries.map(r => r.status));
    ok("somebody else's guesses don't lock the owner out", (await ask("POST", "session", { body: { name, password: "a long password" }, headers: { "X-Forwarded-For": "203.0.113.9" } })).status === 204);
    const a1 = await guess(name, "203.0.113.20"), a2 = await guess("nobody at all", "203.0.113.21"); ok("a wrong name and a wrong password get the same answer", a1.status === a2.status && a1.text === a2.text, [a1.text, a2.text]);
    ok("the log says where refused sign-ins came from", /sign-in refused, from 203\.0\.113\.5/.test(log) && !log.includes("nope nope"));

    const v6 = []; for (let n = 0; n < 24; n++) v6.push((await guess("user" + n, `2001:db8:1:2::${n + 1}`)).status); ok("a whole IPv6 network counts as one place", v6.slice(0, 20).every(s => s === 400) && v6[23] === 429, v6);
    ok("a stranger can't send much", (await ask("POST", "session", { body: { name: "x".repeat(2000), password: "y" } })).status === 413);

    // from the command line
    const out = execFileSync(bin, ["reset-password", "bob"], { env: { ...process.env, HITSU_DATA: data } }).toString(), code = /#invite=(\S+)/.exec(out)?.[1];
    const back = await ask("POST", "session/invite", { body: { code, password: "a third password" } });
    ok("hitsu reset-password gives a link, and using it signs the old browser out", back.status === 204 && (await ask("GET", "library", { cookie: bob })).status === 401 && (await ask("GET", "library", { cookie: jar(back) })).text.includes("Rez"), out);
    let code2 = 0; try { execFileSync(bin, ["--nonsense"], { env: { ...process.env, HITSU_DATA: data }, timeout: 3000, stdio: "ignore" }); } catch (e) { code2 = e.status; } ok("an unknown command doesn't start a server", code2 === 1, code2);

    // leaving
    const out1 = await ask("DELETE", "session", { cookie: jar(back) }); ok("signing out ends the login on the server", out1.status === 204 && /Max-Age=0/.test(out1.set) && (await ask("GET", "library", { cookie: jar(back) })).status === 401);
    ok("removing Bob sets his library aside", (await ask("DELETE", "people/" + add.json.id, { cookie: ann })).status === 204 && fs.existsSync(path.join(data, "people", "removed-" + add.json.id, "library.json")));
    fs.writeFileSync(path.join(data, "accounts.json"), "{"); const hurt = [await ask("GET", "session"), await ask("GET", "library", { cookie: ann }), await ask("POST", "session/first", { body: { name: "eve", password: "eves password" } })];
    ok("with damaged accounts nobody gets in, and nobody becomes the first", hurt.every(r => r.status === 500), hurt.map(r => r.status));
  } catch (e) { ok("the test ran to its end", false, String(e.stack)); }
  clearTimeout(stop); server.removeAllListeners("exit"); server.kill(); await new Promise(r => server.once("exit", r)); fs.rmSync(data, { recursive: true, force: true });
  console.log(failed ? `${failed} failed` : "all passed"); process.exit(failed ? 1 : 0);
})();
