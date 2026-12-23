/* The desktop app connected to Hitsu: node tools/test-desktop.cjs <hitsu binary> <link example> [playwright module] [chromium path]
   Runs the interface as the desktop app sees it: a stand-in for Tauri keeps its data folder here, and the connection
   itself is the app's own code (hakobune/core/src/hitsu.rs, through its example "link":
   cargo build --example link --manifest-path hakobune/core/Cargo.toml). Everything stays on 127.0.0.1 and is
   removed at the end. */
const { spawn } = require("child_process"), fs = require("fs"), os = require("os"), path = require("path"), http = require("http"), readline = require("readline");
const [, , bin, link, pw, chromePath] = process.argv, { chromium } = require(pw || "playwright");
const root = fs.mkdtempSync(path.join(os.tmpdir(), "hitsu-desk-")), port = 19000 + Math.floor(Math.random() * 900), url = `http://127.0.0.1:${port}`, ui = path.join(__dirname, "../hakobune/ui");
let failed = 0; const ok = (what, pass, seen) => { console.log(`${pass ? "ok  " : "FAIL"} ${what}${pass ? "" : " " + JSON.stringify(seen)?.slice(0, 700)}`); if (!pass) failed++; };
const sleep = ms => new Promise(r => setTimeout(r, ms)), read = f => JSON.parse(fs.readFileSync(f, "utf8")), started = new Set();
const until = async (f, ms = 9000) => { const end = Date.now() + ms; for (;;) { let v; try { v = await f(); } catch (e) { v = false; } if (v || Date.now() > end) return v; await sleep(60); } };

let server = null; const there = path.join(root, "server"), hitsuLib = () => read(path.join(there, "library.json"));
async function up() { const s = server = spawn(bin, [], { env: { ...process.env, HITSU_DATA: there, HITSU_ADDR: `127.0.0.1:${port}` }, stdio: ["ignore", "ignore", "pipe"] }); started.add(s); await new Promise((res, rej) => { s.stderr.on("data", d => /on http/.test(d) && res()); s.on("exit", c => rej(new Error("hitsu exited " + c))); }); }
const down = () => new Promise(r => { const s = server; server = null; if (!s) return r(); s.on("exit", r); s.kill("SIGKILL"); });

// one desktop app: its data folder, and a page that believes it runs in it
async function desktop(b, name, errors) {
  const dir = path.join(root, name); fs.mkdirSync(path.join(dir, "covers/small"), { recursive: true });
  const web = http.createServer((q, a) => { const at = decodeURIComponent(q.url.split("?")[0]), f = at.startsWith("/covers/") ? path.join(dir, at) : path.join(ui, at === "/" ? "index.html" : at); if (!fs.existsSync(f)) { a.writeHead(404); return a.end(); } a.writeHead(200, { "Content-Type": { ".html": "text/html", ".js": "text/javascript", ".css": "text/css" }[path.extname(f)] || "application/octet-stream" }); a.end(fs.readFileSync(f)); });
  await new Promise(r => web.listen(0, "127.0.0.1", r));
  const p = spawn(link, [dir], { stdio: ["pipe", "pipe", "inherit"] }), waiting = []; started.add(p); readline.createInterface({ input: p.stdout }).on("line", l => waiting.shift()(JSON.parse(l)));
  const hitsu = (what, args) => new Promise((res, rej) => { waiting.push(r => "error" in r ? rej(r.error) : res(r.ok)); p.stdin.write(JSON.stringify({ what, with: args }) + "\n"); });
  const lib = path.join(dir, "library.json"), cover = n => path.join(dir, "covers", n);
  const does = {
    info: () => dir, covers_dir: () => "/covers/", small_covers: () => [], put_small: () => null, games_status: () => '{"ready":false}',
    load: () => fs.existsSync(lib) ? [fs.readFileSync(lib, "utf8"), ""] : null, save: a => { fs.writeFileSync(lib, a.text); return ""; },
    put_cover: (a, o) => fs.writeFileSync(cover(o.headers.name), Buffer.from(a)), get_cover: a => [...fs.readFileSync(cover(a.name))], del_cover: a => fs.rmSync(cover(a.name), { force: true }), hitsu: a => hitsu(a.what, a.with),
  };
  const ctx = await b.newContext({ viewport: { width: 1280, height: 800 } });
  await ctx.exposeBinding("desk", async (_, cmd, args, opt) => { try { return { ok: await does[cmd](args, opt) ?? null }; } catch (e) { return { error: String(e.message || e) }; } });
  await ctx.addInitScript(() => { window.__TAURI__ = { app: { getVersion: async () => "0.17.0" }, core: { convertFileSrc: x => x, invoke: async (c, a, o) => { const r = await desk(c, a instanceof Uint8Array ? [...a] : a, o && { headers: o.headers }); if ("error" in r) throw r.error; return r.ok; } } }; });
  await ctx.route(/^https:/, r => r.abort());
  const self = { dir, lib: () => read(lib), cover: n => fs.existsSync(cover(n)), close: async () => { await ctx.close(); web.close(); web.closeAllConnections(); p.stdin.end(); } };
  self.open = async () => { if (self.page) await self.page.close(); const g = self.page = await ctx.newPage(); g.on("pageerror", e => errors.push(name + ": " + e.message)); await g.goto(`http://127.0.0.1:${web.address().port}/`); await g.waitForFunction(() => $("version-t").textContent); await g.evaluate(() => { ui.auto = false; Welcome.close(); }); };
  self.ev = (f, x) => self.page.evaluate(f, x);
  self.add = (id, title, color) => self.ev(async ([id, title, color]) => { const item = { id, title, added: today() }; if (color) { const c = document.createElement("canvas"); c.width = 30; c.height = 40; const g = c.getContext("2d"); g.fillStyle = color; g.fillRect(0, 0, 30, 40); const y = new Uint8Array(await (await new Promise(r => c.toBlob(r, "image/png"))).arrayBuffer()); y.ext = "png"; lib.games.push(item); await setCover(item, y); } else lib.games.push(item); await persist(); render(); return item.cover; }, [id, title, color]);
  self.connect = (how, same) => self.ev(async ([url, how, same]) => { const c = await Sync.check(url); await Sync.connect(c.url, how, await Sync.peek(c.url), same); return [Sync.kind, Sync.text]; }, [url, how, same]);
  self.now = () => self.ev(async () => { await persist(); await Sync.now(); await Sync.now(); return [Sync.kind, Sync.text, Sync.waiting]; });
  await self.open(); return self;
}
const titles = l => l.games.map(i => i.title).sort().join();

(async () => {
  const stop = setTimeout(() => { console.log("FAIL took too long"); for (const s of started) s.kill("SIGKILL"); process.exit(1); }, 100000), errors = [];
  const b = await chromium.launch(chromePath ? { executablePath: chromePath } : {});
  try {
    await up(); const A = await desktop(b, "a", errors), there_ = n => fs.existsSync(path.join(there, "covers", n));
    ok("an address that isn't Hitsu is refused", /isn't an address/.test(await A.ev(() => Sync.check("no way").catch(String))) && /can't be reached/.test(await A.ev(() => Sync.check("127.0.0.1:1").catch(String))));

    // an empty server gets everything
    const c1 = await A.add("ico", "Ico", "#c33"); let s = await A.connect("combine");
    ok("an empty Hitsu gets the library and its cover", s[0] === "ok" && titles(hitsuLib()) === "Ico" && there_(c1), [s, fs.readdirSync(there)]);
    ok("the version before connecting is in Backups", fs.readdirSync(path.join(A.dir, "Backups")).some(f => f.startsWith("library-before-hitsu-")));

    // a second computer with a library of its own combines
    const B = await desktop(b, "b", errors), c2 = await B.add("rez", "Rez", "#36c"); await B.add("ico2", "Ico");
    s = await B.connect("combine", [["ico2", "ico"]]); await A.now();
    ok("two libraries are combined, the double as one", s[0] === "ok" && [A.lib(), B.lib(), hitsuLib()].every(l => titles(l) === "Ico,Rez"), [s, titles(A.lib()), titles(B.lib()), titles(hitsuLib())]);
    ok("each has the other's cover", A.cover(c2) && B.cover(c1) && there_(c2));
    ok("no message about replaced changes on connecting", !/another device/.test(await B.ev(() => $("toast").textContent)), await B.ev(() => $("toast").textContent));

    // an edit goes out by itself
    await A.ev(async () => { lib.games.find(i => i.id === "ico").rating = 5; await persist(); });
    ok("an edit reaches Hitsu by itself", await until(() => hitsuLib().games.find(i => i.id === "ico").rating === 5));
    await B.now(); ok("and the other computer", B.lib().games.find(i => i.id === "ico").rating === 5);

    // the server is away; the app is closed and opened again meanwhile; the change still arrives, next to one made elsewhere
    await B.ev(async () => { lib.games.find(i => i.id === "rez").year = 2001; await persist(); }); await B.now(); await down();
    const c3 = await A.add("okami", "Okami", "#3c6"); await A.ev(async () => { lib.games.find(i => i.id === "rez").rating = 4; await persist(); }); s = await A.now();
    ok("without the server the changes wait", s[0] === "away" && s[2] === 2, s);
    await A.open(); await until(() => A.ev(() => Sync.kind === "away"));
    ok("and still do after the app was closed", await A.ev(() => Sync.waiting) === 2, await A.ev(() => [Sync.kind, Sync.waiting, Sync.text]));
    await up(); s = await A.now(); const rez = hitsuLib().games.find(i => i.id === "rez");
    ok("they go out when it's back, and nothing is overwritten", s[0] === "ok" && titles(hitsuLib()) === "Ico,Okami,Rez" && there_(c3) && rez.year === 2001 && rez.rating === 4, [s, hitsuLib()]);

    // deletions, with their covers
    await B.now(); await A.ev(async () => { Trash.take("games", [lib.games.find(i => i.id === "okami")]); await persist(); }); await A.now();
    ok("while Undo is possible the cover stays on Hitsu", titles(hitsuLib()) === "Ico,Rez" && there_(c3));
    await A.ev(() => Trash.undo()); await A.now(); ok("Undo brings it back everywhere", titles(hitsuLib()) === "Ico,Okami,Rez" && there_(c3));
    await A.ev(async () => { Trash.take("games", [lib.games.find(i => i.id === "okami")]); await persist(); }); await A.open(); await until(async () => !A.cover(c3)); await A.now();
    ok("after that the cover goes, here and on Hitsu", !A.cover(c3) && !there_(c3), [A.cover(c3), there_(c3), await A.ev(() => [Sync.kind, Sync.text])]);
    await B.ev(async () => { lib.games.find(i => i.id === "okami").notes = "mine"; await persist(); }); await B.now(); await A.now();
    ok("edited elsewhere meanwhile: back again, cover included", [A.lib(), B.lib(), hitsuLib()].every(l => titles(l) === "Ico,Okami,Rez") && A.cover(c3) && B.cover(c3) && there_(c3), [titles(A.lib()), titles(hitsuLib()), A.cover(c3), B.cover(c3), there_(c3)]);
    await A.ev(async () => { Trash.take("games", [lib.games.find(i => i.id === "okami")]); await persist(); }); await A.now(); await B.now();
    ok("deleted elsewhere: the copy of its cover here goes too", titles(B.lib()) === "Ico,Rez" && await until(() => !B.cover(c3)));

    // the server's folder was lost: it gets everything again instead of emptying the computers
    await down(); fs.rmSync(there, { recursive: true }); await up(); s = await A.now();
    ok("an emptied Hitsu is filled again", s[0] === "ok" && titles(hitsuLib()) === "Ico,Rez" && there_(c1) && titles(A.lib()) === "Ico,Rez", s);
    await B.now(); ok("the other computer loses nothing by it", titles(B.lib()) === "Ico,Rez", titles(B.lib()));

    // two computers, random edits, and a server that is killed at any moment
    let r = 11; const rnd = n => (r = (r * 1664525 + 1013904223) >>> 0) % n;
    for (let k = 0; k < 24; k++) {
      const X = [A, B][rnd(2)], what = rnd(6);
      if (what < 2) await X.add("n" + k, "New " + k, what ? `hsl(${k * 20} 80% 50%)` : "");
      else await X.ev(async ([what, n, k]) => { const i = lib.games[n % lib.games.length]; if (!i) return; if (what === 2) { Trash.take("games", [i]); } else if (what === 3) { i.notes = "n" + k; } else if (what === 4) { i["f" + k % 3] = k; } else { lib.games.splice(lib.games.indexOf(i), 1); lib.movies.push(i); } await persist(); }, [what, rnd(1000), k]);
      if (rnd(3) === 0) { const p = X.ev(() => { Sync.now(); }); await sleep(rnd(25)); await down(); await p; await sleep(rnd(120)); await up(); }
      if (rnd(3) === 0) await sleep(rnd(500));
    }
    for (let k = 0; k < 3; k++) { await A.now(); await B.now(); } await A.now();
    const flat = l => JSON.stringify(["games", "movies"].map(c => l[c].map(i => Object.fromEntries(Object.entries(i).sort())))), all = [A.lib(), B.lib(), hitsuLib()].map(flat);
    ok("after 24 random edits and lost connections all three are the same", all[0] === all[2] && all[1] === all[2], all);
    const used = [...hitsuLib().games, ...hitsuLib().movies].map(i => i.cover).filter(Boolean);
    ok("and so are the covers in use", used.length > 1 && used.every(n => A.cover(n) && B.cover(n) && there_(n)), used.map(n => [n, A.cover(n), B.cover(n), there_(n)]));

    // disconnecting leaves everything here; connecting again can take either side whole
    await B.ev(() => Sync.disconnect()); const had = titles(B.lib());
    ok("disconnecting keeps the library", !fs.existsSync(path.join(B.dir, "hitsu.json")) && !fs.existsSync(path.join(B.dir, "hitsu-base.json")) && had === titles(A.lib()));
    await B.add("solo", "Only here"); await sleep(600); ok("and sends nothing any more", !titles(hitsuLib()).includes("Only here"));
    s = await B.connect("theirs"); ok("Use Hitsu's: this one is replaced, and kept in Backups", s[0] === "ok" && titles(B.lib()) === titles(hitsuLib()) && !titles(B.lib()).includes("Only here") && fs.readdirSync(path.join(B.dir, "Backups")).some(f => /library-before-hitsu/.test(f) && titles(read(path.join(B.dir, "Backups", f))).includes("Only here")), s);
    await B.ev(() => Sync.disconnect()); await B.ev(async () => { lib.games = lib.games.slice(0, 1); lib.movies = []; await persist(); }); const kept = fs.readdirSync(path.join(there, "Backups")).length;
    s = await B.connect("mine"); ok("Use this computer's: Hitsu's is replaced, and kept in its Backups", s[0] === "ok" && hitsuLib().games.length === 1 && hitsuLib().movies.length === 0 && fs.readdirSync(path.join(there, "Backups")).length > kept, [s, titles(hitsuLib())]);
    await A.now(); ok("the other computer follows", A.lib().games.length === 1, titles(A.lib()));
    ok("no errors in the pages", errors.length === 0, errors);
    await A.close(); await B.close();
  } catch (e) { ok("the test ran to its end", false, String(e.stack || e)); }
  await b.close(); await down(); clearTimeout(stop); for (const p of started) p.kill(); fs.rmSync(root, { recursive: true, force: true });
  console.log(failed ? `${failed} failed` : "all passed"); process.exit(failed ? 1 : 0);
})();
