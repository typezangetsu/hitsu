/* Hitsu in a real browser: node tools/test-hitsu.cjs <hitsu binary> [playwright module] [chromium path]
   Starts the server on 127.0.0.1 with an empty data folder of its own, opens the page it serves, and checks that the
   library and covers go to the server and come back after a reload, that a save from a second browser is kept, and
   that the page runs without errors under Hitsu's content policy. Stops the server and removes the folder at the end. */
const { spawn } = require("child_process"), fs = require("fs"), os = require("os"), path = require("path");
const { chromium } = require(process.argv[3] || "playwright");
const bin = process.argv[2], data = fs.mkdtempSync(path.join(os.tmpdir(), "hitsu-test-")), port = 18000 + Math.floor(Math.random() * 1000);
let failed = 0;
const ok = (what, pass, seen) => { console.log(`${pass ? "ok  " : "FAIL"} ${what}${pass ? "" : " " + JSON.stringify(seen)}`); if (!pass) failed++; };

(async () => {
  const server = spawn(bin, [], { env: { ...process.env, HITSU_DATA: data, HITSU_ADDR: `127.0.0.1:${port}` }, stdio: ["ignore", "ignore", "pipe"] });
  const stop = setTimeout(() => server.kill(), 120000);
  await new Promise((res, rej) => { server.stderr.on("data", d => /on http/.test(d) && res()); server.on("exit", c => rej(new Error("hitsu exited " + c))); });
  const b = await chromium.launch(process.argv[4] ? { executablePath: process.argv[4] } : {});
  const url = `http://127.0.0.1:${port}/`, errors = [];
  const open = async () => {
    const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
    p.on("pageerror", e => errors.push(e.message)); p.on("console", m => { if (m.type() === "error" && !/ERR_|Failed to load/.test(m.text())) errors.push(m.text()); });
    await p.route(/^https:/, r => r.abort());                         // no outside service is asked anything
    await p.goto(url); await p.waitForTimeout(500); return p;
  };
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

    // a second browser saves in between: the first one's next save keeps that version in Backups and says so
    const q = await open();
    await q.evaluate(async () => { lib.games[0].notes = "from the second browser"; await persist(); });
    await ev(async () => { lib.games[0].rating = 5; await persist(); });
    const kept = fs.readdirSync(path.join(data, "Backups")).filter(f => f.startsWith("library-other-"));
    ok("the other browser's version is kept in Backups", kept.length === 1 && JSON.parse(fs.readFileSync(path.join(data, "Backups", kept[0]), "utf8")).games[0].notes === "from the second browser", kept);
    ok("the page says another version was kept", /kept as Backups\/library-other-/.test(await ev(() => $("toast").textContent)), await ev(() => $("toast").textContent));
    // and its own saves after that keep nothing extra
    await ev(async () => { lib.games[0].rating = 4; await persist(); });
    ok("a save after that keeps nothing extra", fs.readdirSync(path.join(data, "Backups")).filter(f => f.startsWith("library-other-")).length === 1);

    // a removed cover leaves the server
    await ev(async () => { const i = lib.games[0], old = i.cover; delete i.cover; await Store.delCover(old); await persist(); });
    ok("a removed cover leaves the server", !fs.existsSync(path.join(data, "covers", cover)) && !fs.existsSync(path.join(data, "covers", "small", cover)));

    // exports download in the browser
    const dl = p.waitForEvent("download", { timeout: 5000 }).catch(() => null);
    await ev(() => Store.exportFile("hakobune-test.csv", "title\nIco\n")); const got = await dl;
    ok("a CSV export arrives as a download", got?.suggestedFilename() === "hakobune-test.csv", got?.suggestedFilename());

    ok("no errors in the page", errors.length === 0, errors);
  } catch (e) { ok("the test ran to its end", false, String(e)); }
  await b.close(); clearTimeout(stop); server.kill();
  fs.rmSync(data, { recursive: true, force: true });
  console.log(failed ? `${failed} failed` : "all passed"); process.exit(failed ? 1 : 0);
})();
