/* Signing in with OIDC, in a browser: node tools/test-oidc-page.cjs <hitsu binary> <playwright> [folder for pictures] */
const { spawn } = require("child_process"), fs = require("fs"), os = require("os"), path = require("path"), provider = require("./provider.cjs");
const bin = process.argv[2], { chromium } = require(process.argv[3]), pics = process.argv[4], port = 23000 + Math.floor(Math.random() * 900), base = `http://127.0.0.1:${port}`;
let failed = 0; const ok = (what, pass, seen) => { console.log(`${pass ? "ok  " : "FAIL"} ${what}${pass ? "" : " " + JSON.stringify(seen)}`); if (!pass) failed++; };
let server; const run = async (dir, env) => { server = spawn(bin, [], { env: { ...process.env, HITSU_DATA: dir, HITSU_ADDR: `127.0.0.1:${port}`, HITSU_URL: base, ...env }, stdio: ["ignore", "ignore", "pipe"] }); await new Promise(r => server.stderr.on("data", d => /on http/.test(d) && r())); };
const stop = async () => { if (server.exitCode === null && !server.killed) { server.kill(); await new Promise(r => server.once("exit", r)); } };
// waits for something in the page. Playwright's own waitForFunction needs eval, which the page's rules (CSP) forbid.
const until = async (pg, f, ms = 12000) => { for (const end = Date.now() + ms; ;) { try { if (await pg.evaluate(f)) return; } catch (e) { if (!/navigation|destroyed|not defined/.test(String(e))) throw e; } if (Date.now() > end) throw new Error("waited in vain for " + f); await new Promise(r => setTimeout(r, 60)); } };
(async () => {
  const p = await provider(), data = fs.mkdtempSync(path.join(os.tmpdir(), "hitsu-oidc-page-")), late = setTimeout(() => server?.kill(), 60000), b = await chromium.launch(), errors = [];
  const open = async (w = 1280, h = 800) => { const c = await b.newContext({ viewport: { width: w, height: h } }); await c.route(/^https:/, r => r.abort()); const g = await c.newPage(); g.on("pageerror", e => errors.push(String(e))); return g; };
  const shot = async (g, n) => { if (pics) { await g.waitForTimeout(300); await g.screenshot({ path: path.join(pics, n + ".png") }); } };
  const inside = g => until(g, () => typeof Sign !== "undefined" && Sign.me && !document.body.classList.contains("unsigned") && !$("sign").open, 12000).then(() => g.waitForTimeout(400));
  try {
    await run(data, p.env); const a = await open(); await a.goto(base); await a.waitForSelector(".sign-or .btn"); await shot(a, "o-first");
    ok("the first page offers both ways", await a.textContent(".sign-or .btn") === "Continue with Testhentik" && await a.isVisible("[name=again]"));
    ok("the provider comes first, and says no password is needed", await a.evaluate(() => { const b = document.querySelector("#welcome .sign-or .btn").getBoundingClientRect(); return b.bottom < document.querySelector("#welcome [name=username]").getBoundingClientRect().top && /No password needed/.test(document.querySelector("#welcome .sign-or").textContent); }));
    await a.fill("[name=username]", "ann"); await a.fill("[name=password]", "test1234"); await a.fill("[name=again]", "test123"); await a.click("#welcome-next"); ok("two different passwords are refused", await a.evaluate(() => /aren't the same/.test(document.querySelector("#welcome .sign-note").textContent) && !Sign.me));
    p.deny = true; await a.click(".sign-or .btn"); await until(a, () => /cancelled/.test(document.querySelector(".sign-note")?.textContent || ""), 8000); ok("Cancel at the provider comes back with a sentence", await a.evaluate(() => !location.hash && $("welcome").open)); p.deny = false;
    await a.click(".sign-or .btn"); await inside(a); ok("through the provider, the welcome page goes on", await a.evaluate(() => Sign.me.name === "ann" && $("welcome").open && $("welcome-title").textContent === "Your collection"));
    await a.evaluate(() => { Welcome.close(); openSettings("account"); }); await a.waitForSelector("#sp-account .rows"); await shot(a, "o-account"); ok("Account says it's connected, without a way to lock oneself out", await a.evaluate(() => /Connected/.test($("sp-account").textContent) && ![...$("sp-account").querySelectorAll("button")].some(x => /Disconnect/.test(x.textContent))));

    // signed out while something is typed: the provider opens next to the page
    await a.evaluate(async () => { settings.close(); lib.games.push({ id: "a", title: "Ico", added: today() }); await persist(); const me = await Hitsu.ask("account"); await fetch("api/v1/account/devices/" + me.browsers.find(x => x.here).id, { method: "DELETE", headers: { "X-Hitsu": "1" } }); lib.games[0].notes = "typed"; await persist(); });
    await a.waitForSelector("#sign[open] .sign-or .btn"); await a.click("#sign .sign-or .btn"); await until(a, () => !$("sign").open && !unsaved, 12000); await a.waitForTimeout(300);
    ok("signed out while typing: what was typed is saved after coming back", JSON.parse(fs.readFileSync(path.join(data, "library.json"), "utf8")).games[0].notes === "typed" && a.context().pages().length === 1, a.context().pages().length);

    const link = await a.evaluate(async () => { const r = await Hitsu.ask("people", { method: "POST", body: '{"name":"Mia"}' }); return Sign.url + "/#invite=" + r.code; });
    p.who = { sub: "2", preferred_username: "someone" }; const n = await open(390, 844); await n.goto(base); await n.waitForSelector("#sign[open] .sign-or .btn"); await shot(n, "o-signin-phone");
    await n.click(".sign-or .btn"); await until(n, () => /no account on this Hitsu/.test(document.querySelector("#sign .sign-note")?.textContent || ""), 8000); await shot(n, "o-unknown-phone"); ok("a login without an account is told so", true);
    await n.goto(link); await n.waitForSelector("#welcome[open] .sign-or .btn"); await n.click(".sign-or .btn"); await inside(n); ok("the invite connects it", await n.evaluate(() => Sign.me.name === "Mia" && !lib.games.length && $("welcome").open));

    // a password account connects, and disconnects
    const link2 = await a.evaluate(async () => Sign.url + "/#invite=" + (await Hitsu.ask("people", { method: "POST", body: '{"name":"Leo"}' })).code), l = await open(); await l.goto(link2); await l.waitForSelector("#welcome[open] [name=password]");
    await l.fill("[name=password]", "leos password"); await l.fill("[name=again]", "leos password"); await l.keyboard.press("Enter"); await until(l, () => Sign.me && $("welcome-title").textContent === "Your collection"); await l.evaluate(() => { Welcome.close(); openSettings("account"); });
    const pw = '[aria-label="Current password, to connect Testhentik"]'; await l.waitForSelector(pw); await shot(l, "o-connect");
    await l.fill('[aria-label="Current password"]', "leos password"); await l.fill('[aria-label="New password"]', "leos password 2"); await l.fill('[aria-label="New password again"]', "leos password 3"); await l.keyboard.press("Enter"); ok("changing it: two different passwords are refused", await l.evaluate(() => /aren't the same/.test($("sp-account").textContent)));
    await l.fill(pw, "wrong wrong"); await l.keyboard.press("Enter"); await until(l, () => /current password is wrong/.test($("sp-account").textContent)); ok("connecting asks for the password", true);
    p.who = { sub: "3" }; await l.fill(pw, "leos password"); await l.keyboard.press("Enter"); await until(l, () => /^Connected/.test($("toast").textContent), 12000); await l.evaluate(() => openSettings("account")); await l.waitForSelector("#sp-account .danger");
    await l.click("#sp-account .me .danger"); await l.click("#sp-account .me .danger"); await l.waitForSelector(pw); ok("connected, and disconnected again", true); await stop();

    // passwords off
    await run(data, { ...p.env, HITSU_PASSWORDS: "off" }); p.who = { sub: "1" }; const o = await open(390, 844); await o.goto(base); await o.waitForSelector("#sign[open] .btn"); await shot(o, "o-only-phone");
    ok("passwords off: only the provider's button", await o.evaluate(() => !$("sign").querySelector("input") && $("sign").querySelectorAll("button").length === 1)); await o.click("#sign .btn"); await inside(o);
    await o.evaluate(() => openSettings("account")); await o.waitForSelector("#sp-account .rows"); ok("and no password in Account", await o.evaluate(() => !$("sp-account").querySelector("[type=password]") && $("settings-body").scrollWidth <= $("settings-body").clientWidth)); await shot(o, "o-account-phone");
    const link3 = await o.evaluate(async () => Sign.url + "/#invite=" + (await Hitsu.ask("people", { method: "POST", body: '{"name":"Zoe"}' })).code), z = await open(); p.who = { sub: "5" }; await z.goto(link3); await z.waitForSelector("#welcome[open]"); await shot(z, "o-only-invite");
    await z.click("#welcome-next"); await inside(z); ok("an invite works without passwords", await z.evaluate(() => Sign.me.name === "Zoe" && $("welcome").open)); ok("no errors in the page", !errors.length, errors);
  } catch (e) { ok("the test ran to its end", false, String(e.stack)); }
  await b.close(); clearTimeout(late); await stop(); p.close(); fs.rmSync(data, { recursive: true, force: true }); console.log(failed ? `${failed} failed` : "all passed"); process.exit(failed ? 1 : 0);
})();
