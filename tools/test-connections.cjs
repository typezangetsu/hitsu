/* Hitsu with clients that don't play by the rules: node tools/test-connections.cjs <hitsu binary>
   None of these is signed in. Hitsu keeps running and keeps answering everybody else. */
const { spawn } = require("child_process"), fs = require("fs"), net = require("net"), os = require("os"), path = require("path");
const bin = process.argv[2], data = fs.mkdtempSync(path.join(os.tmpdir(), "hitsu-test-")), port = 19000 + Math.floor(Math.random() * 900);
let bad = 0; const ok = (name, yes, got) => { if (!yes) bad++; console.log(yes ? "ok  " : "FAIL", name, yes ? "" : JSON.stringify(got)); };
const wait = ms => new Promise(r => setTimeout(r, ms));
const head = (method, url, more = "") => `${method} ${url} HTTP/1.1\r\nHost: 127.0.0.1\r\nX-Hitsu: 1\r\n${more}\r\n`;
const open = () => new Promise((res, rej) => { const s = net.connect(port, "127.0.0.1", () => res(s)); s.got = ""; s.once("error", rej); s.on("error", () => {}); });
const hears = s => s.on("data", d => s.got += d.toString("latin1"));
const until = async (f, ms = 5000) => { for (const end = Date.now() + ms; Date.now() < end; await wait(20)) if (f()) return true; return false; };
const answers = async () => { const s = hears(await open()), t = Date.now(); s.write(head("GET", "/api/v1/info", "Connection: close\r\n")); const y = await until(() => /"app":"Hitsu"/.test(s.got)); s.destroy(); return y && Date.now() - t < 3000; };
(async () => {
  const server = spawn(bin, [], { env: { ...process.env, HITSU_DATA: data, HITSU_ADDR: `127.0.0.1:${port}` } }); let log = ""; server.stderr.on("data", d => log += d);
  try {
    await until(() => /on http/.test(log));
    for (const size of ["1000000000000", "4611686018427387904", "18446744073709551615"]) {
      const s = hears(await open()); s.write(head("PUT", "/api/v1/library", `Content-Length: ${size}\r\n`));
      ok(`${size} bytes announced: refused`, await until(() => /^HTTP\/1.1 401/.test(s.got)), s.got.slice(0, 80)); s.destroy(); await wait(100);
      ok("and Hitsu is still there", server.exitCode === null && server.signalCode === null && await answers(), log.slice(-300));
    }
    const slow = []; for (let n = 0; n < 24; n++) { const s = await open(); s.write(head("PUT", "/api/v1/library", "Content-Length: 5000\r\n")); slow.push(s); }
    await wait(300); ok("24 that never send what they announced keep nobody waiting", await answers()); slow.forEach(s => s.destroy());
    const deaf = []; for (let n = 0; n < 12; n++) { const s = await open(); s.pause(); s.write(head("GET", "/app.js").repeat(60)); deaf.push(s); }
    await wait(800); ok("12 that ask for much and take none of it keep nobody waiting", await answers()); deaf.forEach(s => s.destroy());
    const s = hears(await open()), body = "x".repeat(300000);
    s.write(head("PUT", "/api/v1/library", `Content-Length: ${body.length}\r\n`) + body + head("GET", "/api/v1/info"));
    ok("after a refused upload the same connection goes on with the next request", await until(() => /401[^]*"app":"Hitsu"/.test(s.got)), s.got.slice(-200)); s.destroy();
    const c = hears(await open()); let ended = false; c.on("end", () => ended = true);
    c.write(head("PUT", "/api/v1/library", `Connection: close\r\nContent-Length: ${body.length}\r\n`) + body);
    ok("a proxy that closes after each request gets the answer to a refused upload", await until(() => ended) && /^HTTP\/1.1 401/.test(c.got), [ended, c.got.slice(0, 80)]); c.destroy();
  } catch (e) { ok("the test ran to its end", false, String(e.stack)); }
  server.kill(); fs.rmSync(data, { recursive: true, force: true }); console.log(bad ? `${bad} failed` : "all passed"); process.exit(bad ? 1 : 0);
})();
