/* Hitsu in a real browser: node tools/test-hitsu.cjs <hitsu binary> [playwright module] [chromium path]
   Starts the server on 127.0.0.1 with an empty data folder of its own, opens the page it serves, and checks that the
   library and covers go to the server and come back after a reload, that a save from a second browser is kept, and
   that the page runs without errors under Hitsu's content policy. Stops the server and removes the folder at the end. */
const { spawn } = require("child_process"), fs = require("fs"), os = require("os"), path = require("path");
const { chromium } = require(process.argv[3] || "playwright");
const bin = process.argv[2], data = fs.mkdtempSync(path.join(os.tmpdir(), "hitsu-test-")), port = 18000 + Math.floor(Math.random() * 1000);
let failed = 0;
const ok = (what, pass, seen) => { console.log(`${pass ? "ok  " : "FAIL"} ${what}${pass ? "" : " " + JSON.stringify(seen)}`); if (!pass) failed++; };

// waits for something in the page. Playwright's own waitForFunction needs eval, which the page's rules (CSP) forbid.
const until = async (pg, f, ms = 12000) => { for (const end = Date.now() + ms; ;) { try { if (await pg.evaluate(f)) return; } catch (e) { if (!/navigation|destroyed|not defined/.test(String(e))) throw e; } if (Date.now() > end) throw new Error("waited in vain for " + f); await new Promise(r => setTimeout(r, 60)); } };
(async () => {
  const server = spawn(bin, [], { env: { ...process.env, HITSU_DATA: data, HITSU_ADDR: `127.0.0.1:${port}` }, stdio: ["ignore", "ignore", "pipe"] });
  const stop = setTimeout(() => server.kill(), 120000);
  await new Promise((res, rej) => { server.stderr.on("data", d => /on http/.test(d) && res()); server.once("exit", c => rej(new Error("hitsu exited " + c))); });
  // connections that arrive at the same moment, as a browser's do, are all answered, on a server that has just started
  for (let round = 0, stuck = 0; round < 12; round++) {
    const d = fs.mkdtempSync(path.join(os.tmpdir(), "hitsu-burst-")), at = port + 1000, s = spawn(bin, [], { env: { ...process.env, HITSU_DATA: d, HITSU_ADDR: `127.0.0.1:${at}` }, stdio: ["ignore", "ignore", "pipe"] });
    await new Promise(r => s.stderr.once("data", r));
    const all = Array.from({ length: 12 }, () => { const c = require("net").connect(at, "127.0.0.1"); c.on("data", () => { c.got = true; }); c.on("error", () => {}); c.write(`GET /api/v1/info HTTP/1.1\r\nHost: 127.0.0.1:${at}\r\n\r\n`); return c; });
    for (let n = 0; n < 80 && all.some(c => !c.got); n++) await new Promise(r => setTimeout(r, 25));
    stuck += all.filter(c => !c.got).length; all.forEach(c => c.destroy()); s.kill(); await new Promise(r => s.once("exit", r)); fs.rmSync(d, { recursive: true, force: true });
    if (round === 11) ok("connections that arrive together are all answered", stuck === 0, stuck);
  }
  const b = await chromium.launch(process.argv[4] ? { executablePath: process.argv[4] } : {});
  const url = `http://127.0.0.1:${port}/`, errors = [], welcomed = [];
  const open = async () => {
    const p = await (await b.newContext({ viewport: { width: 1280, height: 800 } })).newPage();      // a browser of its own each time
    p.on("pageerror", e => errors.push(e.message)); p.on("console", m => { if (m.type() === "error" && !/ERR_|Failed to load/.test(m.text())) errors.push(m.text()); });
    await p.route(/^https:/, r => r.abort());                         // no outside service is asked anything
    await p.goto(url); await p.waitForTimeout(500);
    const first = !welcomed.length; ok(first ? "a new Hitsu asks for the first account" : "another browser has to sign in", await p.evaluate(first => (first ? $("welcome").open && !$("sign").open && $("welcome-skip").hidden && $("welcome-steps").querySelectorAll("button:disabled").length === 5 : $("sign").open) && !lib.games.length && $("main").inert && $(first ? "welcome-title" : "sign-title").textContent, first) === (first ? "Welcome to Hakobune" : "Sign in"));
    await p.fill("[name=username]", "ann"); await p.fill("[name=password]", "anns password"); if (first) await p.fill("[name=again]", "anns password"); await p.keyboard.press("Enter"); await inside(p);
    if (first) ok("the welcome page goes on with the next step", await p.evaluate(() => $("welcome").open && $("welcome-title").textContent === "Your collection" && Sign.me.name === "ann" && !$("welcome-steps").querySelector("button:disabled")));
    welcomed.push(await p.evaluate(() => { const on = $("welcome").open; Welcome.close(); return on; })); return p;
  };
  // signed in and past any reload, however slow the computer is
  const inside = pg => until(pg, () => typeof Sign !== "undefined" && Sign.me && !$("sign").open && !document.querySelector("#welcome[open] form"), 15000).then(() => pg.waitForTimeout(300));
  try {
    const p = await open(), ev = (f, x) => p.evaluate(f, x);
    ok("the page knows it runs on Hitsu", await ev(() => /^\d+\.\d+\.\d+$/.test(H) && Store === Hitsu));
    ok("the page shows the Hakobune version it carries", await ev(() => $("version-t").textContent.startsWith(document.querySelector('meta[name="hakobune"]').content + " ")), await ev(() => $("version-t").textContent));
    ok("the tab has Hitsu's icon", await ev(async () => { const l = document.querySelector('link[rel="icon"]'); if (!l) return "no link"; const i = new Image(); i.src = l.href; await i.decode(); return i.naturalWidth; }) === 128);
    ok("Settings says where the library lives", /^Saved in Hitsu \d+\.\d+\.\d+ \(127\.0\.0\.1:\d+\), in /.test(await ev(() => $("where").textContent)), await ev(() => $("where").textContent));

    // an item with a cover, saved to the server
    await ev(async () => {
      ui.auto = false; const item = { id: "a", title: "Ico", platform: "PlayStation 2", added: today() }; lib.games.push(item);
      const c = document.createElement("canvas"); c.width = 30; c.height = 40; const g = c.getContext("2d"); g.fillStyle = "#c33"; g.fillRect(0, 0, 30, 40);
      const bytes = new Uint8Array(await (await new Promise(r => c.toBlob(r, "image/png"))).arrayBuffer()); bytes.ext = "png";
      await setCover(item, bytes); ui.view = "grid"; render(); await persist();
    });
    const disk = JSON.parse(fs.readFileSync(path.join(data, "library.json"), "utf8")), cover = disk.games[0]?.cover;
    ok("the library is saved in the server's data folder", disk.games.length === 1 && disk.games[0].title === "Ico", disk);
    ok("the cover is saved in the server's covers folder", !!cover && fs.existsSync(path.join(data, "covers", cover)), cover);
    await p.waitForTimeout(1500);
    ok("a small copy of the cover goes to the server", fs.existsSync(path.join(data, "covers", "small", cover)), fs.readdirSync(path.join(data, "covers")));

    // after a reload everything comes from the server
    await p.evaluate(() => localStorage.removeItem("ma-library")); await p.reload(); await p.waitForTimeout(800);
    ok("after a reload the item is there", await ev(() => lib.games.length === 1 && lib.games[0].title === "Ico"));
    const img = await ev(async () => { ui.view = "grid"; render(); await new Promise(r => setTimeout(r, 600)); const i = [...document.querySelectorAll("img")].find(x => x.src.includes("/api/v1/covers/")); return i ? [i.src, i.naturalWidth] : null; });
    ok("the cover is shown from the server", !!img && img[1] > 0, img);

    // a second browser saves in between: both sets of changes stay, and there's nothing to keep in Backups
    const q = await open(), others = () => { try { return fs.readdirSync(path.join(data, "Backups")).filter(f => f.startsWith("library-other-")); } catch (e) { return []; } };
    const onDisk = () => JSON.parse(fs.readFileSync(path.join(data, "library.json"), "utf8"));
    await q.evaluate(async () => { lib.games[0].notes = "from the second browser"; lib.games.push({ id: "b", title: "Rez", added: today() }); await persist(); });
    await ev(async () => { window.mine = lib.games[0]; lib.games[0].rating = 5; await persist(); });
    ok("only a server without a library shows the welcome page", welcomed.join() === "true,false", welcomed);
    ok("changes from two browsers are combined", onDisk().games.length === 2 && onDisk().games[0].notes === "from the second browser" && onDisk().games[0].rating === 5, onDisk().games);
    ok("this page has them too, on the same title", await ev(() => lib.games.length === 2 && lib.games[0] === mine && mine.notes === "from the second browser" && document.querySelectorAll("#grid > *").length === 2));
    ok("nothing was replaced, so nothing is kept", others().length === 0, others());

    // the other browser hears of it by itself, without touching a panel someone is typing in
    await q.evaluate(() => { ui.view = "grid"; openPanel("a"); $("form").elements.notes.focus(); });
    await q.evaluate(() => Others.look()); 
    ok("the other browser takes in the change", await q.evaluate(() => lib.games[0].rating === 5));
    ok("a panel in use isn't redrawn", await q.evaluate(() => document.activeElement === $("form").elements.notes));
    await q.evaluate(() => { window.field = $("form").elements.notes; document.activeElement.blur(); }); await q.waitForTimeout(900);
    ok("and is redrawn once it's left", await q.evaluate(() => $("form").elements.notes !== field && $("form").elements.notes.value === "from the second browser"));
    ok("a look with nothing new changes nothing", await q.evaluate(async () => { const was = JSON.stringify(lib); await Others.look(); return JSON.stringify(lib) === was; }));

    // both change the same field: the later one stays, the other is kept and the page says so
    await q.evaluate(async () => { lib.games[0].rating = 2; await persist(); });
    await ev(async () => { lib.games[0].rating = 4; await persist(); });
    ok("the same field on both: the later one stays", onDisk().games[0].rating === 4, onDisk().games[0]);
    ok("the replaced version is kept in Backups", others().length === 1 && JSON.parse(fs.readFileSync(path.join(data, "Backups", others()[0]), "utf8")).games[0].rating === 2, others());
    ok("the page says so", /also been changed on another device.*Backups\/library-other-/.test(await ev(() => $("toast").textContent)), await ev(() => $("toast").textContent));
    await ev(async () => { lib.games[0].hours = 9; await persist(); });
    ok("a save after that keeps nothing extra", others().length === 1, others());

    // deleted in one browser while its panel is open in the other
    await q.evaluate(async () => { await Others.look(); openPanel("b"); });
    await ev(async () => { Trash.take("games", [lib.games.find(i => i.id === "b")]); await persist(); });
    await q.evaluate(() => Others.look());
    ok("a title deleted elsewhere closes its panel", await q.evaluate(() => lib.games.length === 1 && !ui.sel && !$("panel").classList.contains("open")));
    // edited there and deleted here: it stays, and Undo doesn't add it twice
    await ev(() => Trash.undo()); await q.evaluate(() => Others.look());
    await q.evaluate(async () => { lib.games.find(i => i.id === "b").rating = 3; await persist(); });
    await ev(async () => { Trash.take("games", [lib.games.find(i => i.id === "b")]); await persist(); });
    ok("deleted here but edited there: it stays", onDisk().games.find(i => i.id === "b")?.rating === 3, onDisk().games);
    await ev(() => Trash.undo());
    ok("Undo doesn't add it twice", onDisk().games.filter(i => i.id === "b").length === 1, onDisk().games);

    // typed while a save is on its way: that stays too
    await q.evaluate(async () => { await Others.look(); lib.games[0].developer = "Team Ico"; await persist(); });
    await ev(async () => { lib.games[0].genre = "Adventure"; const p = persist(); await new Promise(r => setTimeout(r, 2)); lib.games[0].year = 2001; await p; await persist(); });
    ok("a change made during a save stays", (g => g.developer === "Team Ico" && g.genre === "Adventure" && g.year === 2001)(onDisk().games[0]), onDisk().games[0]);

    // the server is away: the change waits, and goes out by itself when it's back
    await p.route("**/api/v1/**", r => r.abort()); await ev(async () => { lib.games[0].region = "PAL"; await persist(); });
    ok("a save that can't get through is waiting", await ev(() => unsaved) && !onDisk().games[0].region);
    await p.unroute("**/api/v1/**"); await ev(async () => { await Others.look(); await saving; });
    ok("and goes out when the server is back", onDisk().games[0].region === "PAL" && await ev(() => !unsaved), onDisk().games[0]);

    // the API: a page from before 0.2.0 is told in a sentence, and nothing is lost
    const jar = (await p.context().cookies()).map(c => `${c.name}=${c.value}`).join("; "), put = (headers, body) => fetch(url + "api/v1/library", { method: "PUT", body, headers: { "X-Hitsu": "1", Cookie: jar, ...headers } }), before = fs.readFileSync(path.join(data, "library.json"), "utf8");
    const old = await put({ "X-Hitsu-Seen": "0000000000000001" }, '{"games":[]}'), none = await put({}, '{"games":[]}'), fresh = await put({ "X-Hitsu-Merge": "1" }, '{"games":[]}');
    ok("an outdated save is refused", old.status === 409 && none.status === 409 && /Reload the page/.test(await old.text()), [old.status, none.status]);
    ok("with the library as it is now, for a page that combines", fresh.status === 409 && (await fresh.json()).text === before);
    ok("a refused save changes nothing", fs.readFileSync(path.join(data, "library.json"), "utf8") === before);

    // signed out while something is being typed: it asks, keeps the change, and saves it afterwards
    await ev(async () => { const a = await Hitsu.ask("account"); await fetch("api/v1/account/devices/" + a.browsers.find(x => x.here).id, { method: "DELETE", headers: { "X-Hitsu": "1" } }); lib.games[0].notes = "typed while signed out"; await persist(); });
    ok("signed out elsewhere: the page asks again and keeps what was typed", await ev(() => $("sign").open && unsaved && lib.games[0].notes === "typed while signed out") && !onDisk().games[0].notes.includes("typed while"));
    await p.fill("[name=password]", "anns password"); await p.keyboard.press("Enter"); await inside(p); await ev(() => saving);
    ok("after signing in again it's saved", await ev(() => !$("sign").open && !unsaved && !$("main").inert) && onDisk().games[0].notes === "typed while signed out", onDisk().games[0]);

    // Bob signs in in another tab of the same browser: Ann's open tab must not save into his library
    const code = await ev(async () => { ui.theme = "washi"; keepUi(); return (await Hitsu.ask("people", { method: "POST", body: '{"name":"Bob"}' })).code; }), tab = await p.context().newPage(); await tab.route(/^https:/, r => r.abort());
    await tab.goto(url + "#invite=" + code); await tab.waitForTimeout(600); await tab.fill("[name=password]", "bobs password"); await tab.fill("[name=again]", "bobs password"); await tab.click("#welcome-next"); await inside(tab);
    ok("an invite link leads to an empty library of one's own", await tab.evaluate(() => Sign.me.name === "Bob" && !location.hash && !lib.games.length && $("st-people").hidden && ui.theme !== "washi" && $("welcome").open && $("welcome-title").textContent === "Your collection"));
    await ev(async () => { lib.games[0].notes = "still Ann"; await persist(); });
    ok("the other person's open tab saves nothing into it", await ev(() => $("sign").open && unsaved) && await tab.evaluate(async () => (await Store.load()) === null));
    await tab.evaluate(() => { Sign.out(); }); await tab.waitForTimeout(900); ok("signing out leads back to the sign-in page", await tab.evaluate(() => $("sign").open && $("sign-title").textContent === "Sign in"));
    await p.fill("[name=password]", "anns password"); await p.keyboard.press("Enter"); await inside(p); await ev(() => saving);
    ok("Ann carries on where she was", onDisk().games[0].notes === "still Ann" && await ev(() => ui.theme === "washi"), onDisk().games[0]); await tab.close();

    // a removed cover leaves the server
    await ev(async () => { const i = lib.games[0], old = i.cover; delete i.cover; await Store.delCover(old); await persist(); });
    ok("a removed cover leaves the server", !fs.existsSync(path.join(data, "covers", cover)) && !fs.existsSync(path.join(data, "covers", "small", cover)));

    // exports download in the browser
    const dl = p.waitForEvent("download", { timeout: 5000 }).catch(() => null);
    await ev(() => Store.exportFile("hakobune-test.csv", "title\nIco\n")); const got = await dl;
    ok("a CSV export arrives as a download", got?.suggestedFilename() === "hakobune-test.csv", got?.suggestedFilename());

    // an update from a Hitsu without accounts: after making the first one the library is there, without the welcome page
    server.kill(); await new Promise(r => server.once("exit", r)); fs.rmSync(path.join(data, "accounts.json"));
    const later = spawn(bin, [], { env: { ...process.env, HITSU_DATA: data, HITSU_ADDR: `127.0.0.1:${port}` }, stdio: ["ignore", "ignore", "pipe"] }); await new Promise(r => later.stderr.once("data", r));
    const u = await (await b.newContext()).newPage(); await u.route(/^https:/, r => r.abort()); await u.goto(url); await u.waitForTimeout(500); await u.fill("[name=username]", "ann"); await u.fill("[name=password]", "anns password"); await u.fill("[name=again]", "anns password"); await u.keyboard.press("Enter"); await until(u, () => typeof lib !== "undefined" && lib.games.length > 0, 15000); await u.waitForTimeout(300);
    ok("a library from before accounts belongs to the first one", await u.evaluate(() => lib.games.length > 0 && !$("welcome").open && !$("sign").open && !$("main").inert)); later.kill(); await new Promise(r => later.once("exit", r));

    ok("no errors in the page", errors.length === 0, errors);
  } catch (e) { ok("the test ran to its end", false, String(e)); }
  await b.close(); clearTimeout(stop); server.kill();
  fs.rmSync(data, { recursive: true, force: true });
  console.log(failed ? `${failed} failed` : "all passed"); process.exit(failed ? 1 : 0);
})();
