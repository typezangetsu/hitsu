/* Hakobune: one app, six collections (Games, Consoles, Movies & TV, Music, Books, Graphic novels). All saving goes through Store: in the desktop app that is
   the Rust side (library.json and covers/ in the data folder next to the app); opened as a plain page (layout work) it
   is the browser's own storage. Every edit saves by itself; nothing to remember to press. */
"use strict";

const $ = id => document.getElementById(id);
const h = (tag, props, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) { if (k === "dataset") Object.assign(e.dataset, v); else if (v !== undefined) e[k] = v; }
  e.append(...kids.filter(k => k != null && k !== false)); return e;
};
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };   // local date, not UTC

/* ---------- what each collection holds ---------- */
const CONDITION = ["", "Sealed", "New", "Like new", "Good", "Fair", "Poor"];
const PLATFORMS = ["PlayStation 5", "PlayStation 4", "PlayStation 3", "PlayStation 2", "PlayStation", "PSP", "PS Vita",
  "Nintendo Switch 2", "Nintendo Switch", "Wii U", "Wii", "GameCube", "Nintendo 64", "SNES", "NES", "Nintendo 3DS", "Nintendo DS",
  "Game Boy Advance", "Game Boy Color", "Game Boy", "Xbox Series X|S", "Xbox One", "Xbox 360", "Xbox", "PC",
  "Mega Drive", "Dreamcast", "Saturn", "Master System"];
const KEEP_CUR = { k: "keepCur", label: "Currency", options: ["", "EUR", "USD", "JPY"], labels: { "": "As in Settings", EUR: "Always euro (€)", USD: "Always US dollar ($)", JPY: "Always yen (¥)" } };
const TAGS = { k: "tags", label: "Tags", type: "tags", wide: true };      // kept as one text, "co-op, signed"
const GRADES = ["", "Sealed", "Mint (M)", "Near mint (NM)", "Very good plus (VG+)", "Very good (VG)", "Good (G)", "Fair or poor (F/P)"];   // how records are graded, sleeve and disc apart
const numberText = i => (i.kind === "Single issue" ? "#" : /^\d/.test(i.number) ? "Vol. " : "") + i.number;
const COLLECTIONS = {
  games: {
    label: "Games", one: "game", sub: i => i.platform,
    fields: [
      { k: "title", label: "Title", wide: true, required: true },
      { k: "platform", label: "Platform", list: "platforms" },
      { k: "edition", label: "Edition" },
      { k: "status", label: "Status", options: ["", "Backlog", "Playing", "Paused", "Finished", "Completed 100%", "Dropped"], owned: true },
      { k: "rating", label: "My rating", type: "stars", owned: true },
      { k: "finishedOn", label: "Finished on", type: "date", owned: true },
      { k: "hours", label: "Hours played", type: "number", owned: true },
      { k: "region", label: "Region", options: ["", "PAL", "NTSC-U", "NTSC-J", "Region free"] },
      { k: "condition", label: "Condition", options: CONDITION },
      { k: "completeness", label: "Completeness", options: ["", "Complete in box", "Game and case", "Game only", "Sealed"] },
      { k: "year", label: "Year", type: "number" },
      { k: "developer", label: "Developer" },
      { k: "genre", label: "Genre", wide: true },
      { k: "barcode", label: "Barcode (UPC / EAN)" },
      { k: "boughtFrom", label: "Bought from", owned: true },
      { k: "boughtOn", label: "Bought on", type: "date", owned: true },
      { k: "price", label: "Price", type: "number", owned: true },
      { k: "target", label: "Target price", type: "number", wish: true },
      KEEP_CUR,
      { k: "value", label: "Current value", type: "number" },
      TAGS,
      { k: "notes", label: "Notes", type: "textarea", wide: true },
    ],
    columns: ["title", "platform", "status", "rating", "edition", "region", "condition", "completeness", "price", "value", "profit"],
  },
  consoles: {
    label: "Consoles", one: "console", sub: i => [i.manufacturer, i.edition].filter(Boolean).join(" · "),
    fields: [
      { k: "title", label: "Name", wide: true, required: true },
      { k: "manufacturer", label: "Maker", list: "makers" },
      { k: "model", label: "Model number" },
      { k: "edition", label: "Edition / colour" },
      { k: "region", label: "Region", options: ["", "PAL", "NTSC-U", "NTSC-J", "Region free"] },
      { k: "serial", label: "Serial number" },
      { k: "condition", label: "Condition", options: CONDITION },
      { k: "completeness", label: "Completeness", options: ["", "Complete in box", "Boxed, missing parts", "Console and cables", "Console only"] },
      { k: "modded", label: "Modified", options: ["", "No", "Yes"] },
      { k: "storage", label: "Storage" },
      { k: "year", label: "Year", type: "number" },
      { k: "barcode", label: "Barcode (UPC / EAN)" },
      { k: "boughtFrom", label: "Bought from", owned: true },
      { k: "boughtOn", label: "Bought on", type: "date", owned: true },
      { k: "price", label: "Price", type: "number", owned: true },
      { k: "target", label: "Target price", type: "number", wish: true },
      KEEP_CUR,
      { k: "value", label: "Current value", type: "number" },
      TAGS,
      { k: "notes", label: "Notes", type: "textarea", wide: true },
    ],
    columns: ["title", "manufacturer", "model", "edition", "region", "condition", "completeness", "price", "value", "profit"],
  },
  movies: {
    label: "Movies & TV", one: "title", many: "movies and shows", sub: i => [i.format, i.kind === "Movie" || !i.kind ? i.year : [i.kind, i.season].filter(Boolean).join(" ")].filter(Boolean).join(" · "),
    fields: [
      { k: "title", label: "Title", wide: true, required: true },
      { k: "kind", label: "Type", options: ["", "Movie", "TV series", "Season", "Complete series", "Mini-series", "Collection / box set"] },
      { k: "status", label: "Status", options: ["", "To watch", "Watching", "Watched", "Dropped"], owned: true },
      { k: "rating", label: "My rating", type: "stars", owned: true },
      { k: "finishedOn", label: "Watched on", type: "date", owned: true },
      { k: "imdb", label: "IMDb rating", short: "IMDb", type: "number", fact: true },
      { k: "rt", label: "Rotten Tomatoes (%)", short: "RT", type: "number", fact: true },
      { k: "tmdb", label: "TMDB score (%)", short: "TMDB", type: "number", fact: true },
      { k: "season", label: "Season(s)" },
      { k: "year", label: "Year", type: "number" },
      { k: "format", label: "Format", options: ["", "4K UHD", "4K UHD + Blu-ray", "Blu-ray", "Blu-ray 3D", "DVD", "VHS", "LaserDisc"] },
      { k: "edition", label: "Edition", list: "editions" },
      { k: "region", label: "Region", options: ["", "Region free", "A (Americas, East Asia)", "B (Europe, Africa, Oceania)", "C (Asia)", "DVD 1", "DVD 2", "DVD 3", "DVD 4", "DVD 5", "DVD 6"] },
      { k: "discs", label: "Discs", type: "number" },
      { k: "studio", label: "Studio / distributor" },
      { k: "director", label: "Director / creator" },
      { k: "genre", label: "Genre" },
      { k: "condition", label: "Condition", options: CONDITION },
      { k: "barcode", label: "Barcode (UPC / EAN)" },
      { k: "imdbId", label: "IMDb number" },
      { k: "boughtFrom", label: "Bought from", owned: true },
      { k: "boughtOn", label: "Bought on", type: "date", owned: true },
      { k: "price", label: "Price", type: "number", owned: true },
      { k: "target", label: "Target price", type: "number", wish: true },
      KEEP_CUR,
      TAGS,
      { k: "notes", label: "Notes", type: "textarea", wide: true },
    ],
    columns: ["title", "status", "rating", "imdb", "rt", "tmdb", "kind", "year", "format", "edition", "region", "condition", "price"],
  },
  music: {
    label: "Music", one: "record", many: "records", sub: i => [i.artist, i.format].filter(Boolean).join(" · "),
    fields: [
      { k: "title", label: "Title", wide: true, required: true },
      { k: "artist", label: "Artist", wide: true },
      { k: "format", label: "Format", options: ["", "Vinyl", "CD", "Cassette", "SACD", "MiniDisc", "8-track", "78 rpm", "DVD", "Blu-ray", "Box set"] },
      { k: "size", label: "Vinyl size", options: ["", "12\" LP (33 rpm)", "12\" (45 rpm)", "10\"", "7\" (45 rpm)", "7\" (33 rpm)"] },
      { k: "rating", label: "My rating", type: "stars", owned: true },
      { k: "edition", label: "Edition / colour" },
      { k: "label", label: "Label" },
      { k: "catno", label: "Catalogue number" },
      { k: "country", label: "Country" },
      { k: "year", label: "Year", type: "number" },
      { k: "discs", label: "Discs", type: "number" },
      { k: "genre", label: "Genre" },
      { k: "condition", label: "Condition", options: GRADES },
      { k: "sleeve", label: "Sleeve condition", options: GRADES },
      { k: "barcode", label: "Barcode (UPC / EAN)", wide: true },
      { k: "boughtFrom", label: "Bought from", owned: true },
      { k: "boughtOn", label: "Bought on", type: "date", owned: true },
      { k: "price", label: "Price", type: "number", owned: true },
      { k: "target", label: "Target price", type: "number", wish: true },
      KEEP_CUR,
      { k: "value", label: "Current value", type: "number" },
      TAGS,
      { k: "notes", label: "Notes", type: "textarea", wide: true },
    ],
    columns: ["title", "artist", "format", "year", "rating", "label", "catno", "country", "condition", "sleeve", "price", "value", "profit"],
  },
  books: {
    label: "Books", one: "book", sub: i => i.author,
    fields: [
      { k: "title", label: "Title", wide: true, required: true },
      { k: "author", label: "Author", wide: true },
      { k: "status", label: "Status", options: ["", "To read", "Reading", "Read", "Dropped"], owned: true },
      { k: "rating", label: "My rating", type: "stars", owned: true },
      { k: "finishedOn", label: "Finished on", type: "date", owned: true },
      { k: "series", label: "Series" },
      { k: "format", label: "Format", options: ["", "Hardcover", "Paperback", "Mass market", "Box set", "Comic / manga"] },
      { k: "edition", label: "Edition" },
      { k: "language", label: "Language" },
      { k: "pages", label: "Pages", type: "number" },
      { k: "year", label: "Year", type: "number" },
      { k: "isbn", label: "ISBN" },
      { k: "condition", label: "Condition", options: CONDITION },
      { k: "boughtFrom", label: "Bought from", owned: true },
      { k: "boughtOn", label: "Bought on", type: "date", owned: true },
      { k: "price", label: "Price", type: "number", owned: true },
      { k: "target", label: "Target price", type: "number", wish: true },
      KEEP_CUR,
      TAGS,
      { k: "notes", label: "Notes", type: "textarea", wide: true },
    ],
    columns: ["title", "author", "status", "rating", "series", "format", "language", "condition", "price"],
  },
  comics: {
    label: "Graphic novels", one: "graphic novel", many: "graphic novels", sub: i => [i.number && !new RegExp(`(^|\\D)${String(i.number).replace(/[^\w. -]/g, "").replace(/\./g, "\\.")}(\\D|$)`).test(i.title || "") && numberText(i), i.author || i.publisher].filter(Boolean).join(" · "),
    fields: [
      { k: "title", label: "Title", wide: true, required: true },
      { k: "series", label: "Series" },
      { k: "number", label: "Volume / issue" },
      { k: "kind", label: "Type", options: ["", "Manga volume", "Single issue", "Trade paperback", "Hardcover", "Omnibus", "Graphic novel", "Box set"] },
      { k: "status", label: "Status", options: ["", "To read", "Reading", "Read", "Dropped"], owned: true },
      { k: "rating", label: "My rating", type: "stars", owned: true },
      { k: "finishedOn", label: "Finished on", type: "date", owned: true },
      { k: "author", label: "Writer" },
      { k: "artist", label: "Artist" },
      { k: "publisher", label: "Publisher" },
      { k: "edition", label: "Edition / variant" },
      { k: "language", label: "Language" },
      { k: "year", label: "Year", type: "number" },
      { k: "pages", label: "Pages", type: "number" },
      { k: "condition", label: "Condition", options: CONDITION },
      { k: "grade", label: "Grade (CGC, CBCS)" },
      { k: "isbn", label: "ISBN" },
      { k: "barcode", label: "Barcode (UPC / EAN)" },
      { k: "boughtFrom", label: "Bought from", owned: true },
      { k: "boughtOn", label: "Bought on", type: "date", owned: true },
      { k: "price", label: "Price", type: "number", owned: true },
      { k: "target", label: "Target price", type: "number", wish: true },
      KEEP_CUR,
      { k: "value", label: "Current value", type: "number" },
      TAGS,
      { k: "notes", label: "Notes", type: "textarea", wide: true },
    ],
    columns: ["title", "series", "number", "kind", "author", "status", "rating", "publisher", "year", "condition", "grade", "price", "value", "profit"],
  },
};
// what is known about a sale: the same fields in every tab, only for items marked sold: true
const SALE = [{ k: "soldFor", label: "Sold for", type: "number", sold: true }, { k: "soldCosts", label: "Selling costs", type: "number", sold: true },
  { k: "soldOn", label: "Sold on", type: "date", sold: true }, { k: "soldTo", label: "Sold to", sold: true }];
// lent to someone (lentTo says who; the item is still yours) and borrowed from someone (borrowed: true; not yours, so it counts nowhere else)
const LOAN = [{ k: "lentTo", label: "Lent to", loan: "lent" }, { k: "lentOn", label: "Lent on", type: "date", loan: "lent" },
  { k: "borrowedFrom", label: "Borrowed from", loan: "borrowed" }, { k: "borrowedOn", label: "Borrowed on", type: "date", loan: "borrowed" }, { k: "dueOn", label: "Due back", type: "date", loan: "both" }];
for (const c of Object.values(COLLECTIONS)) c.fields.push(...SALE, ...LOAN);
const EDITIONS = ["Standard", "Steelbook", "Collector's edition", "Limited edition", "Special edition", "Director's cut", "Extended edition", "Criterion Collection", "Arrow Video", "Slipcover"];
const MAKERS = ["Sony", "Nintendo", "Microsoft", "Sega", "Atari", "NEC", "SNK", "Valve", "Panasonic", "Philips", "Bandai", "Analogue"];
const label = (col, k) => (COLLECTIONS[col].fields.find(f => f.k === k) || { label: k === "added" ? "Recently added" : k === "profit" ? "Profit" : k === "made" ? "Profit made" : k === "reached" ? "Price watch" : k === "loan" ? "Who" : k === "loanOn" ? "Since" : k }).label;
const NUMERIC = new Set(["price", "value", "profit", "pages", "year", "discs", "rating", "hours", "imdb", "rt", "tmdb", "soldFor", "soldCosts", "made"]);
// profit: what a copy is worth now against what was paid for it, when both are known
const known = v => v !== "" && v != null && !isNaN(v);
/* Money: every amount is kept in the currency it was entered or imported in (price + priceCur, value + valueCur)
   and shown in the currency chosen in Settings, converted at the European Central Bank's rate of the day. An item
   can keep its own currency instead (keepCur, in its panel); totals are always in the Settings currency. */
const rateOf = cur => cur === "USD" ? 1 : ui.money.rates?.[cur];
const convert = (n, from, to) => from === to ? n : rateOf(from) && rateOf(to) ? n / rateOf(from) * rateOf(to) : undefined;
const roundIn = (n, cur) => n === undefined ? undefined : cur === "JPY" ? Math.round(n) : Math.round(n * 100) / 100;
const shownCur = i => i.keepCur || ui.money.cur;
const amountIn = (i, k, cur) => known(i[k]) ? roundIn(convert(Number(i[k]), i[k + "Cur"] || ui.money.cur, cur), cur) : undefined;
const profitIn = (i, cur) => { const v = amountIn(i, "value", cur), p = amountIn(i, "price", cur); return v !== undefined && p !== undefined ? roundIn(v - p, cur) : undefined; };
// made: what a sale left over: what it sold for, less the costs of selling and what was paid for the item
const madeIn = (i, cur) => { const s = amountIn(i, "soldFor", cur), p = amountIn(i, "price", cur); return i.sold && s !== undefined && p !== undefined ? roundIn(s - (amountIn(i, "soldCosts", cur) || 0) - p, cur) : undefined; };
const profitOf = i => profitIn(i, ui.money.cur);
const MONEY = new Set(["price", "value", "profit", "target", "soldFor", "soldCosts", "made"]);
const valueOf = (i, k, cur = ui.money.cur) => k === "profit" ? profitIn(i, cur) : k === "made" ? madeIn(i, cur) : k === "reached" ? (reached(i) ? "Target reached" : "") : k === "loan" ? loanWho(i) : k === "loanOn" ? (isLent(i) ? i.lentOn : i.borrowedOn) : MONEY.has(k) ? amountIn(i, k, cur) : i[k];
const plain = (n, cur) => cur === "JPY" ? String(Math.round(n)) : n.toFixed(2);
const signed = (n, cur = ui.money.cur) => (n > 0 ? "+" : n < 0 ? "−" : "") + plain(Math.abs(n), cur);
const money = (n, cur) => { try { return new Intl.NumberFormat(undefined, { style: "currency", currency: cur }).format(n); } catch (e) { return `${n.toFixed(2)} ${cur}`; } };
// an import that couldn't tell an item's platform (or a console's maker) marks it, so it can be found and fixed
const CHECK_TEXT = { platform: "Platform unknown: the import couldn't tell which. Choose the right one.", manufacturer: "Maker unknown: the import couldn't tell which. Choose the right one." };

/* ---------- Store ---------- */
// Three places a library can live: the desktop app's data folder (T: Tauri), a Hitsu server that serves this page (H:
// Hitsu's version, from the meta tag it adds; the Hakobune version it carries is in meta "hakobune"), or this browser's
// storage (development preview). Hitsu has its own repository.
const T = window.__TAURI__, H = !T && document.querySelector('meta[name="hitsu"]')?.content || "";
// Hitsu's API, next to the page. Changes carry X-Hitsu, which another site's page can't send. base and seen: the library
// as last read or saved here, and its fingerprint. When someone else saved in between, Hitsu refuses the save and sends
// what it has; both sets of changes are then combined (merge.js) and saved together.
const Hitsu = (() => {
  let seen = "", base = null;
  async function ask(path, { method = "GET", body, headers = {}, as = "json" } = {}) {
    const r = await fetch("api/v1/" + path, { method, body, cache: path === "library" ? "no-store" : "default", headers: { ...(method === "GET" ? {} : { "X-Hitsu": "1" }), ...(Sign.me ? { "X-Hitsu-Person": Sign.me.id } : {}), ...headers } });
    if (r.status === 204) return null;
    if (r.status === 401 && Sign.me) Sign.again();      // signed out elsewhere, or too long ago
    if (r.status === 409 && as === "save") return { stale: await r.json() };
    // a plain sentence, as the desktop app's errors are
    if (!r.ok) throw (await r.text()).slice(0, 300) || `Hitsu answered ${r.status}`;
    return as === "json" || as === "save" ? r.json() : as === "text" ? r.text() : r.arrayBuffer();
  }
  const file = name => encodeURIComponent(name);
  // nothing may wait between reading the library here and changing it, or something typed meanwhile would be lost
  function takeIn(r) { const theirs = JSON.parse(r.text), m = Merge.combine(base, lib, theirs); adopt(m.lib); base = theirs; seen = r.seen; return m.clashes.length > 0; }
  return {
    ask,
    where: async () => { const i = await ask("info"); return `Hitsu ${i.version} (${location.host}), in ${i.data}`; },
    load: async () => { const r = await ask("library"); if (!r) return null; seen = r.seen; base = JSON.parse(r.text); return { lib: JSON.parse(r.text), note: r.note }; },
    // → the name a replaced version is kept under when both sides had changed the same thing, or ""
    save: async () => {
      let clashed = false;
      for (let tries = 0; tries < 6; tries++) {
        const body = JSON.stringify(lib, null, 1);
        const r = await ask("library", { method: "PUT", body, as: "save", headers: { "Content-Type": "application/json", "X-Hitsu-Seen": seen, "X-Hitsu-Date": today(), "X-Hitsu-Merge": "1", ...(clashed ? { "X-Hitsu-Keep": "1" } : {}) } });
        if (!r.stale) { seen = r.seen; base = JSON.parse(body); return r.other; }
        if (takeIn(r.stale)) clashed = true;
      }
      throw "another device keeps saving at the same moment. Your changes are still here and go out with the next save";
    },
    // what other devices saved since; true when something was new
    pull: async () => {
      const now = await ask("library/seen"); if (!now || now.seen === seen) return false;
      const r = await ask("library"); if (!r) return false; takeIn(r); return true;
    },
    putCover: (name, bytes) => ask("covers/" + file(name), { method: "PUT", body: bytes }),
    getCover: name => ask("covers/" + file(name), { as: "bytes" }),
    delCover: name => ask("covers/" + file(name), { method: "DELETE" }),
    smallCovers: () => ask("covers/small"),
    putSmall: (name, bytes) => ask("covers/small/" + file(name), { method: "PUT", body: bytes }),
    // on a server, exports are downloads
    exportFile: async (name, text) => { const a = h("a", { href: URL.createObjectURL(new Blob([text], { type: "text/csv" })), download: name }); a.click(); return name; },
    exportBytes: async (name, bytes) => { const a = h("a", { href: URL.createObjectURL(new Blob([bytes])), download: name }); a.click(); return name; },
    showExports: async () => {},
    fetchImage: url => ask("fetch/image?url=" + encodeURIComponent(url), { as: "bytes" }),
    openImport: async bytes => ask("import", { method: "POST", body: bytes }),
    fetchText: (url, auth, body) => ask("fetch/text", { method: "POST", body: JSON.stringify({ url, auth, body }), headers: { "Content-Type": "application/json" }, as: "text" }),
    gamesStatus: async () => JSON.stringify(await ask("games/status")),
    gamesFetch: date => ask("games/fetch?date=" + encodeURIComponent(date), { method: "POST" }),
    gamesPlatform: async name => JSON.stringify(await ask("games/platform?name=" + encodeURIComponent(name))),
    coverURL: name => "api/v1/covers/" + file(name),
    smallURL: name => "api/v1/covers/small/" + file(name),
  };
})();
const Store = H ? Hitsu : T ? {
  where: () => T.core.invoke("info"),
  load: async () => { const r = await T.core.invoke("load"); return r ? { lib: JSON.parse(r[0]), note: r[1] } : null; },   // note: when an earlier version had to be opened
  save: async lib => { const text = JSON.stringify(lib, null, 1), other = await T.core.invoke("save", { text, date: today() }); Sync.saved(text); return other; },   // → the name of a version something else had saved meanwhile, or ""
  putCover: (name, bytes) => T.core.invoke("put_cover", bytes, { headers: { name } }),
  getCover: name => T.core.invoke("get_cover", { name }),           // → ArrayBuffer
  delCover: name => { Sync.dropped(name); return T.core.invoke("del_cover", { name }); },
  smallCovers: () => T.core.invoke("small_covers"),                   // names that have a small copy on disk
  putSmall: (name, bytes) => T.core.invoke("put_small", bytes, { headers: { name } }),
  exportFile: (name, text) => T.core.invoke("export_file", { name, text }),   // → full path
  exportBytes: (name, bytes) => T.core.invoke("export_bytes", bytes, { headers: { name } }),   // → full path
  showExports: () => T.core.invoke("show_exports"),
  fetchImage: url => T.core.invoke("fetch_image", { url }),          // → ArrayBuffer
  openImport: async bytes => JSON.parse(await T.core.invoke("open_import", bytes)),   // zip or GAMEYE backup → JSON
  fetchText: (url, auth, body) => T.core.invoke("fetch_text", { url, auth, body }),           // lookup, price and barcode services, see lib.rs
  gamesStatus: () => T.core.invoke("games_status"),                 // the game list, see gamesdb.rs
  gamesFetch: date => T.core.invoke("games_fetch", { date }),
  gamesPlatform: name => T.core.invoke("games_platform", { name }),
} : {
  where: async () => "this browser (development)",
  load: async () => { const t = localStorage.getItem("ma-library"); return t ? { lib: JSON.parse(t) } : null; },
  save: async lib => localStorage.setItem("ma-library", JSON.stringify(lib)),
  putCover: async (name, bytes) => localStorage.setItem("ma-cover-" + name, await toDataURL(new Blob([bytes]))),
  getCover: async name => { const d = localStorage.getItem("ma-cover-" + name); return d ? (await fetch(d)).arrayBuffer() : null; },
  delCover: async name => localStorage.removeItem("ma-cover-" + name),
  smallCovers: async () => [], putSmall: async () => {},
  // browser preview: a download instead of the Exports folder
  exportFile: async (name, text) => { const a = h("a", { href: URL.createObjectURL(new Blob([text], { type: "text/csv" })), download: name }); a.click(); return name; },
  exportBytes: async (name, bytes) => { const a = h("a", { href: URL.createObjectURL(new Blob([bytes])), download: name }); a.click(); return name; },
  showExports: async () => {},
  fetchImage: async url => (await fetch(url)).arrayBuffer(),
  openImport: async () => { throw new Error("zips and GAMEYE backups open in the desktop app; in the browser, unzip the CSV first"); },
  gamesStatus: async () => '{"ready":false}',
  gamesFetch: async () => { throw new Error("the game list needs the desktop app"); },
  gamesPlatform: async () => "[]",
  fetchText: async (url, auth, body) => { const r = await fetch(url, { method: body ? "POST" : "GET", body, headers: { ...(auth ? { Authorization: "Bearer " + auth } : {}), ...(body ? { "Content-Type": "application/json" } : {}) } }); if (!r.ok) throw new Error(`${r.status}: ${(await r.text()).slice(0, 200)}`); return r.text(); },
};
const toDataURL = blob => new Promise(res => { const r = new FileReader(); r.onload = () => res(r.result); r.readAsDataURL(blob); });

/* ---------- state ---------- */
let lib = { version: 2, lists: [], games: [], consoles: [], movies: [], music: [], books: [], comics: [] };
const pref = (() => { try { return JSON.parse(localStorage.getItem("ma-ui") || "{}"); } catch (e) { return {}; } })();
const ui = { shelf: ["wish", "loans", "sold"].includes(pref.shelf) ? pref.shelf : "owned", col: pref.col || "games", view: pref.view || "wall", ...Look.prefs(pref), tab: pref.tab || "themes", sort: pref.sort || { games: "title", books: "title" }, dir: pref.dir || {},
             money: { cur: "EUR", rates: {}, ratesOn: "", remind: true, remindDays: 30, remindedOn: "", ...(pref.money || {}) },
             keys: { pricecharting: "", googlebooks: "", upcdatabase: "", goupc: "", barcodelookup: "", tmdb: "", omdb: "", tvdb: "", tvdbPin: "", ...(pref.keys || {}) },
             scan: { region: "", condition: "", completeness: "", sound: true, ...(pref.scan || {}) },
             sources: { musicbrainz: true, openlibrary: true, googlebooks: true, upcitemdb: true, upcdatabase: true, pricecharting: true, goupc: true, barcodelookup: true, ...(pref.sources || {}) },
             vhs: { fx: "full", noise: true, hs: true, scan: true, stamp: false, ...(pref.vhs || {}) }, hiddenCols: pref.hiddenCols || [],
             wallLabel: pref.wallLabel !== false, auto: pref.auto !== false, show: {}, q: "", sel: null, isNew: false, draft: null };
ui.updates = { on: true, checkedOn: "", latest: "", note: "", said: "", ...(pref.updates || {}) };
ui.marks = { imdb: true, rt: true, tmdb: true, mine: true, prog: true, ...(pref.marks || {}) };      // what posters and Backlog show
ui.pickSound = pref.pickSound !== false; ui.welcomed = !!pref.welcomed;
ui.picked = new Set(); ui.list = "all";
const keepUi = () => { try { localStorage.setItem("ma-ui", JSON.stringify({ col: ui.col, view: ui.view, theme: ui.theme, themes: ui.themes, tab: ui.tab, sort: ui.sort, dir: ui.dir, shelf: ui.shelf, money: ui.money, keys: ui.keys, sources: ui.sources, vhs: ui.vhs, hiddenCols: ui.hiddenCols, wallLabel: ui.wallLabel, auto: ui.auto, scan: ui.scan, updates: ui.updates, marks: ui.marks, pickSound: ui.pickSound, welcomed: ui.welcomed })); } catch (e) {} };
// the open collection's items: the ones owned, the wishlist (items marked wish: true) or the ones sold (sold: true)
const isWish = i => !!i.wish, isSold = i => !!i.sold, isBorrowed = i => !!i.borrowed, isOwned = i => !i.wish && !i.sold && !i.borrowed, isLent = i => !!i.lentTo && isOwned(i), onLoan = i => isBorrowed(i) || isLent(i);
const items = () => lib[ui.col].filter(i => ui.shelf === "wish" ? isWish(i) : ui.shelf === "loans" ? onLoan(i) : ui.shelf === "sold" ? isSold(i) : isOwned(i) && inList(i));
const owned0 = c => lib[c].filter(isOwned).length;
const owned = c => lib[c].filter(i => isOwned(i) && inList(i));
const newHere = () => ui.shelf === "wish" ? { wish: true } : ui.shelf === "loans" ? { borrowed: true, borrowedOn: today() } : ui.shelf === "sold" ? { sold: true, soldOn: today() } : putIn({}, intoList());
// "Collection" shows everything owned. The collections the user makes (lib.lists) are categories on top of that: an item
// can be put in one (item.list), from any tab, and still shows in Collection. ui.list is the open one, or "all" for
// everything. The wishlist stands apart.
const listOf = i => lib.lists.some(l => l.id === i.list) ? i.list : "";
const inList = i => ui.list === "all" || listOf(i) === ui.list;
const listName = id => lib.lists.find(l => l.id === id)?.name || "Collection";
const intoList = () => ui.list === "all" ? "" : ui.list;                    // where a new item goes
const putIn = (item, id) => { if (id) item.list = id; else delete item.list; return item; };
// Before version 2 there was a "main" collection that everything sat in. If it was given a name of its own, it stays, as
// a category holding what it held; otherwise it's simply Collection.
function upgradeLists() {
  if (!Array.isArray(lib.lists)) lib.lists = [];
  if (lib.version >= 2) return;
  const all = Object.keys(COLLECTIONS).flatMap(c => lib[c] || []), main = lib.lists.find(l => l.id === "main"), old = new Set(lib.lists.map(l => l.id)), was = i => old.has(i.list || "main") ? i.list || "main" : lib.home;
  const named = main && !/^(my )?collection$/i.test(main.name.trim()), id = named ? uid() : "";
  for (const i of all) { const at = i.wish ? "" : was(i); putIn(i, at === "main" ? id : at); }
  lib.lists = lib.lists.filter(l => l !== main || named).map(l => l === main ? { ...l, id } : l); delete lib.home; lib.version = 2;
}
const inListCount = id => Object.keys(COLLECTIONS).reduce((n, c) => n + lib[c].filter(i => isOwned(i) && (id === "all" || listOf(i) === id)).length, 0);
function addList(name) { const l = { id: uid(), name }; lib.lists.push(l); return l.id; }
const NOT_MINE = new Set(["boughtFrom", "boughtOn", "price", "keepCur", "value"]);      // means nothing for something borrowed
const showsField = (f, i) => f.sold ? i.sold : f.wish ? i.wish : f.loan ? !!(f.loan === "lent" ? isLent(i) : f.loan === "borrowed" ? i.borrowed : onLoan(i)) : i.borrowed ? !NOT_MINE.has(f.k) : !(i.wish && f.owned);
const fieldsFor = (item = {}) => { const first = f => f.k === "title" ? 2 : f.sold || f.loan ? 1 : 0; return COLLECTIONS[ui.col].fields.filter(f => showsField(f, item)).sort((a, b) => first(b) - first(a)); };
const day = d => { const t = new Date(d + "T12:00"); return isNaN(t) ? String(d || "") : t.toLocaleDateString(undefined, { day: "numeric", month: "short", ...(t.getFullYear() !== new Date().getFullYear() ? { year: "numeric" } : {}) }); };
const isLate = i => onLoan(i) && !!i.dueOn && i.dueOn < today();
const loanWho = i => isLent(i) ? `Lent to ${i.lentTo}` : i.borrowed ? (i.borrowedFrom ? `Borrowed from ${i.borrowedFrom}` : "Borrowed") : "";
const loanText = i => onLoan(i) ? loanWho(i) + (i.dueOn ? ` · ${isLate(i) ? "was due" : "due"} ${day(i.dueOn)}` : "") : "";
// List columns: the wishlist swaps what was paid and the profit for the target price and whether it's been reached
const SOLD_COLS = ["title", "platform", "manufacturer", "author", "artist", "number", "format", "edition", "condition"];
const columnsNow = col => (ui.shelf === "sold" ? [...col.columns.filter(c => SOLD_COLS.includes(c)), "price", "soldFor", "soldCosts", "made", "soldOn", "soldTo"] : ui.shelf === "loans" ? ["title", "loan", "loanOn", "dueOn", ...col.columns.filter(c => c !== "title" && !["price", "value", "profit"].includes(c))] : ui.shelf === "wish" ? [...col.columns.filter(c => !["price", "profit", "status", "rating"].includes(c)), "target", "reached"] : col.columns).filter(c => (c !== "imdb" && c !== "rt") || lib[ui.col].some(i => known(i[c])));
const reached = i => { if (!i.wish) return false; const cur = ui.money.cur, v = amountIn(i, "value", cur), t = amountIn(i, "target", cur); return v !== undefined && t !== undefined && v <= t; };

function toast(msg, err, act) {                   // act: { label, run }, a button in the message
  const t = $("toast"); t.replaceChildren(msg, ...(act ? [h("button", { type: "button", textContent: act.label, onclick: () => { t.hidden = true; act.run(); } })] : [])); t.className = "toast" + (err ? " err" : ""); t.hidden = false;
  clearTimeout(toast.t); toast.t = setTimeout(() => (t.hidden = true), Math.max(act ? 10000 : err ? 6000 : 2200, msg.length * 60));
}

const picturesOf = i => [i.cover, ...(Array.isArray(i.photos) ? i.photos : [])].filter(Boolean);      // every file an item has in covers/

let saving = Promise.resolve(), queued = null, unread = "", unsaved = false;      // unread: why the library couldn't be opened; nothing is saved over it then
function persist() {
  // one save at a time; whatever changes while one runs goes out together in the next, so the newest state ends up on disk
  return queued ||= saving = saving.then(async () => {
    queued = null;
    for (const c of Object.keys(FLOW)) for (const i of lib[c]) if (i.next && !waiting(i, c)) delete i.next;      // started, finished or sold: no longer in line
    if (unread) { unsaved = true; toast("Not saved: the library couldn't be opened, and saving would replace it. " + unread, true); return; }
    try {
      const other = await Store.save(lib); $("saved").textContent = "Saved"; unsaved = false;
      if (other && H) toast(`Something you changed had also been changed on another device. Yours is saved; the version it replaced is kept as ${other}.`, true);
      else if (other) toast(`The library was also changed outside this window, by a second window or a synced folder. This window's version is saved; the other one is kept as ${other} in the data folder.`, true);
    } catch (e) { unsaved = true; toast("Couldn't save: " + e, true); }
  });
}
// A combined library takes the place of the open one. Titles keep the objects they have, so an open panel, a running
// look-up and Undo go on working on the right one.
function adopt(next) {
  const open = ui.sel, was = open && JSON.stringify(current()), tab = ui.col, have = new Map(Object.keys(COLLECTIONS).flatMap(c => lib[c].map(i => [i.id, i])));
  const into = (old, now) => { if (!old) return now; for (const k of Object.keys(old)) if (!(k in now)) delete old[k]; return Object.assign(old, now); };
  const lists = new Map(lib.lists.map(l => [l.id, l]));
  for (const [k, v] of Object.entries(next)) lib[k] = k === "lists" ? v.map(l => into(lists.get(l.id), l)) : COLLECTIONS[k] ? v.map(i => into(have.get(i.id), i)) : v;
  for (const c of Object.keys(FLOW)) renumber(queue(c));
  if (ui.list !== "all" && !lib.lists.some(l => l.id === ui.list)) ui.list = "all";
  if (open && ui.sel === open && ui.col === tab) { const i = current(); if (!i) closePanel(); else if (JSON.stringify(i) !== was) freshPanel(open); }
  render();
}
// the open title changed elsewhere: its panel is drawn again, but never under someone's hands
function freshPanel(id) {
  clearTimeout(freshPanel.t); if (ui.sel !== id) return;
  const at = document.activeElement; if (editNow || at && $("panel-body").contains(at) && at.matches("input, textarea, select")) { freshPanel.t = setTimeout(freshPanel, 700, id); return; }
  const i = current(); if (i) refreshPanel(i);
}
// Changes from other devices: asked for every half minute while the page is in view, and when it comes back into view.
// A save that failed goes out again as soon as the server answers.
const Others = (() => {
  let busy = false;
  function look() {
    if (!H || unread || busy || document.hidden) return; busy = true;
    saving = saving.then(async () => { try { await Hitsu.pull(); if (unsaved) persist(); } catch (e) { /* not there now; asked again later */ } finally { busy = false; } });
    return saving;
  }
  return { look, start() { if (!H) return; setInterval(look, 30000); document.addEventListener("visibilitychange", look); } };
})();

/* ---------- the desktop app's connection to a Hitsu server. The library is always saved here first; then, whenever the
   server can be reached, both sides are brought to the same state: what's new there is combined with what's here
   (merge.js), and what's here is sent. base is the library both last agreed on, kept in the data folder, so changes made
   while the server was away, or before the app was closed, are still known as changes. The requests go through the
   app's own side (core/src/hitsu.rs): this page may only reach a few addresses. ---------- */
const Sync = (() => {
  const NEWEST = 2, ask = (what, args = {}) => T.core.invoke("hitsu", { what, with: args });
  const self = { on: false, url: "", who: "", kind: "off", text: "", waiting: 0, last: "" };
  let base = null, seen = "", gone = new Set(), there = null, text = "", keep = false, clashed = false, running = null, again = false, epoch = 0;
  const pictures = l => new Set(Merge.TABS.flatMap(c => (Array.isArray(l?.[c]) ? l[c] : []).flatMap(i => i ? picturesOf(i) : [])).filter(n => typeof n === "string"));
  function say(kind, words = "") { self.kind = kind; self.text = words; self.waiting = self.on && text && (kind === "away" || kind === "problem" || kind === "out") ? Merge.differs(base, JSON.parse(text)) : 0; self.draw?.(); }
  // several at once, in order; stops at the first that fails
  async function each(names, what, words) {
    let k = 0, done = 0; const mine = epoch, lane = async () => { while (k < names.length) { const n = names[k++]; const ok = await ask(what, { name: n }); if (mine !== epoch) throw STOPPED; if (ok && what === "send_cover") there?.add(n); if (++done % 5 === 0 || done === names.length) say("busy", `${words} ${done} of ${names.length}`); } };
    await Promise.all([lane(), lane(), lane()]);
  }
  const STOPPED = new Error("stopped");
  // The library is written here before it counts as agreed on: the other way round, an app closed in between would
  // take what it hadn't written yet for deleted.
  async function keepHere() { await persist(); if (unsaved) throw "the library couldn't be saved on this computer"; }
  async function takeIn(first) {
    const mine = epoch, r = await ask("library"); if (mine !== epoch) throw STOPPED;
    if (!r) { base = null; seen = ""; there = null; return; }      // the server was emptied or replaced: it gets everything again
    const theirs = JSON.parse(r.text); if (theirs.version > NEWEST) throw "the library on Hitsu comes from a newer Hakobune. Update this one first";
    const here = new Set(await ask("mine")), want = [...pictures(theirs)].filter(n => !here.has(n));
    if (want.length) await each(want, "fetch_cover", "Getting covers:");      // before the titles, so none shows without its cover
    if (mine !== epoch) throw STOPPED;
    // from here to adopt() nothing may wait, or something typed meanwhile would be lost
    const before = pictures(lib), m = Merge.combine(base, lib, theirs); if (m.clashes.length && !first) keep = clashed = true;
    adopt(m.lib); base = theirs; seen = r.seen; there = null;
    await keepHere(); if (mine !== epoch) throw STOPPED; await ask("settle", { text: r.text, seen });
    if (!first) { const used = new Set([...pictures(lib), ...Trash.held(), ...(ui.draft ? picturesOf(ui.draft) : [])]); for (const n of before) if (!used.has(n)) { T.core.invoke("del_cover", { name: n }).catch(() => {}); dropCopies(n); } }
  }
  async function send() {
    const mine = epoch, body = text, now = JSON.parse(body), used = pictures(now);
    there ||= new Set(await ask("covers")); const want = [...used].filter(n => !there.has(n));
    if (want.length) await each(want, "send_cover", "Sending covers:");
    const r = await ask("save", { text: body, seen, date: today(), keep }); if (mine !== epoch) throw STOPPED;
    if (r.stale) return false;
    base = now; seen = r.seen; await ask("settle", { text: body, seen });
    if (clashed && r.other) toast(`Something you changed had also been changed on another device. Yours is saved; the version it replaced is kept on Hitsu as ${r.other}.`, true);
    keep = clashed = false; return true;
  }
  async function round(first) {
    for (let tries = 0; tries < 8; tries++) {
      if ((await ask("seen") || "") !== seen) await takeIn(first && !tries);
      if (!text || unsaved) await keepHere();
      if (base && Merge.same(base, JSON.parse(text))) return tidy();
      say("busy", "Sending changes"); if (await send()) return tidy();
    }
    throw "another device keeps saving at the same moment. It's tried again in a moment";
  }
  // covers removed here are removed there too, unless something in the library still shows them
  async function tidy() {
    if (!gone.size) return; const used = new Set([...pictures(lib), ...Trash.held()]);
    for (const n of [...gone]) { if (!used.has(n)) { await ask("drop_cover", { name: n }); there?.delete(n); } if (!Trash.held().includes(n)) gone.delete(n); }
    await ask("gone", { names: [...gone] });
  }
  self.now = first => {
    if (!self.on || unread) return Promise.resolve(); if (running) { again = true; return running; }
    const mine = epoch;
    return running = (async () => {
      try { do { again = false; await round(first); } while (again && mine === epoch); if (mine === epoch) { self.last = new Date().toISOString(); say("ok"); } }
      catch (e) { if (mine === epoch) { const t = String(e?.message || e); say(/^Hitsu can't be reached/.test(t) ? "away" : /^Signed out of Hitsu/.test(t) ? "out" : "problem", t); } }
      finally { running = null; }
      if (again && mine === epoch && self.kind === "ok") return self.now();
    })();
  };
  self.saved = t => { text = t; if (self.on) { clearTimeout(self.t); self.t = setTimeout(self.now, 400); if (["away", "problem", "out"].includes(self.kind)) say(self.kind, self.text); } };
  self.dropped = name => { if (self.on && !gone.has(name)) { gone.add(name); ask("gone", { names: [...gone] }).catch(() => {}); } };
  self.check = url => ask("check", { url });
  // signing in happens in the browser (core/src/signin.rs): signin → the page it opened, signed → who it is, once it's done
  self.signin = url => ask("signin", { url }); self.signed = () => ask("signed"); self.stopSignin = () => ask("signin_stop"); self.signout = url => ask("signout", { url });
  // signed in again. A connection from before Hitsu had accounts becomes this person's: combined afresh, nothing counts as deleted
  self.back = async () => {
    if ((await ask("state"))?.person?.id) return self.now();
    if (running) { epoch++; await running.catch(() => {}); } epoch++;
    await keepHere(); await ask("claim"); base = null; seen = ""; gone = new Set(); there = null; keep = true; clashed = false; self.who = (await ask("state")).person?.name || ""; say("busy", "Connecting"); await self.now(true);
  };
  self.peek = async url => { const r = await ask("library", { url }); return r && { ...r, lib: JSON.parse(r.text) }; };
  // how: "combine" (same: [[id here, id there]…], pairs that are one and the same copy), "mine" or "theirs". The version that
  // gives way is kept in Backups here, and on Hitsu as well.
  self.connect = async (url, how, found, same = []) => {
    if (running) { epoch++; await running.catch(() => {}); } epoch++;
    await keepHere(); await ask("keep", { text }); if (found) await ask("keep", { text: found.text, theirs: true });
    await ask("connect", { url }); base = null; seen = ""; gone = new Set(); there = null; keep = !!found; clashed = false;
    if (found && how === "mine") { base = found.lib; seen = found.seen; await ask("settle", { text: found.text, seen }); }
    else if (found && how === "theirs") { base = JSON.parse(text); keep = false; await ask("settle", { text, seen: "" }); }
    else if (found && same.length) { const to = new Map(same), taken = new Set(Merge.TABS.flatMap(c => lib[c].map(i => i.id))); for (const c of Merge.TABS) for (const i of lib[c]) if (to.has(i.id) && !taken.has(to.get(i.id))) { const id = to.get(i.id); if (ui.sel === i.id) ui.sel = id; i.id = id; } await keepHere(); }
    self.on = true; self.url = url; self.who = (await ask("state")).person?.name || ""; say("busy", "Connecting"); await self.now(true);
  };
  self.disconnect = async () => { epoch++; self.on = false; self.url = ""; clearTimeout(self.t); await ask("disconnect"); base = null; seen = ""; gone.clear(); there = null; keep = false; say("off"); };
  self.start = async () => {
    if (!T) return;
    try { const s = await ask("state"); if (s) { const b = await ask("base"); base = b ? JSON.parse(b) : null; seen = base ? s.seen || "" : ""; gone = new Set(s.gone || []); self.on = true; self.url = s.url; self.who = s.person?.name || ""; text = JSON.stringify(lib, null, 1); say("busy", "Connecting"); self.now(); } } catch (e) { say("problem", String(e)); }
    setInterval(() => document.hidden || self.now(), 30000); for (const on of ["focus", "online"]) addEventListener(on, () => self.now()); document.addEventListener("visibilitychange", () => document.hidden || self.now());
  };
  return self;
})();

/* ---------- covers. In the app the webview reads each cover straight from the covers folder (Tauri's asset
   protocol): nothing is copied into the page's memory and the webview caches and frees pictures itself. A replaced
   cover gets a new file name, so a cached old picture can't show. The browser preview keeps one blob URL per file. */
const urls = new Map();
const coversDir = T ? T.core.invoke("covers_dir").catch(() => null) : Promise.resolve(null);
const newCoverName = (item, bytes) => `${item.id}-${Date.now().toString(36)}.${bytes.ext || "jpg"}`;
async function setCover(item, bytes) {          // store a new picture and drop the one it replaces
  const name = newCoverName(item, bytes), old = item.cover;
  await Store.putCover(name, bytes); item.cover = name; delete item.coverFrom; if (bytes.shape) item.shape = bytes.shape; else delete item.shape;
  if (old && old !== name) { Store.delCover(old).catch(() => {}); dropCopies(old); if (urls.has(old)) { URL.revokeObjectURL(urls.get(old)); urls.delete(old); } }
}
async function coverURL(name) {
  if (!name) return null;
  if (urls.has(name)) return urls.get(name);
  const dir = await coversDir;
  if (dir) { const u = T.core.convertFileSrc(dir + name); urls.set(name, u); return u; }
  if (H) { const u = Hitsu.coverURL(name); urls.set(name, u); return u; }
  try {
    const buf = await Store.getCover(name);
    if (!buf) return null;
    const url = URL.createObjectURL(new Blob([buf]));
    urls.set(name, url); return url;
  } catch (e) { return null; }
}
// Grid, List and the Wall away from its middle show a small copy of each cover (360 px tall), made once and kept on disk
// in covers/small: the full pictures hold six times the pixels, and a screen full of them froze the window while they
// were unpacked. The VHS appearance uses copies with the washed-out colours and the blue and red edges already in the
// picture, made for the session from the small ones: as a CSS filter that look was worked out again on every frame.
// The picture's bytes come through the Store, not from the cover's address: the app serves covers from another origin,
// and a canvas that has drawn one of those can't be read back.
const SMALL_H = 360, copies = new Map(), onDisk = new Set();
const smallReady = T || H ? Store.smallCovers().then(l => l.forEach(n => onDisk.add(n)), () => {}) : Promise.resolve();
// Two lanes for the covers on screen; the rest of the tab is made ready one by one while nothing else is asked for, so
// zooming out finds its covers waiting.
const bakeNow = []; let bakers = 0;
function bake(job) {
  return new Promise((ok, no) => { bakeNow.push(() => job().then(ok, no)); turn(); });
  async function turn() { if (bakers >= 2) return; bakers++; for (let j; (j = bakeNow.shift());) await j(); bakers--; }
}
const vhsLook = () => { const c = document.documentElement.classList; return c.contains("fx-full") ? "full" : c.contains("fx-light") ? "light" : ""; };
// WebKit forgets an unpacked picture soon after it leaves the page, and unpacked about a hundred again, in one go, each
// time a tab was opened. The small covers used last stay in the page here, unseen, so it keeps them (about 100 MB).
const held = new Map(), holder = h("div", { className: "held" }); holder.setAttribute("aria-hidden", "true"); document.body.append(holder);
function hold(url) {
  const had = held.get(url); held.delete(url); held.set(url, had || holder.appendChild(h("img", { alt: "", src: url, onerror: () => letGo(url) })));
  if (held.size > 420) letGo(held.keys().next().value);
}
function letGo(url) { held.get(url)?.remove(); held.delete(url); }
const firstOf = c => { const was = ui.col; ui.col = c; try { return visible().filter(i => i.cover).slice(0, 110); } finally { ui.col = was; } };
let ahead = 0;
async function bakeAhead(list, look) {           // the open tab first, then the small copies of every other tab
  const me = ++ahead; await smallReady; await new Promise(r => setTimeout(r, 600));
  const all = new Set([...list, ...Object.keys(COLLECTIONS).flatMap(c => lib[c])]); let k = 0;
  for (const i of all) {
    const l = k++ < list.length && ui.view === "wall" ? look : ""; if (!i.cover || copies.has(`${i.cover}|s|${l}`) || (!l && onDisk.has(i.cover))) continue;
    while (me === ahead && (bakers || document.hidden)) await new Promise(r => setTimeout(r, 60));
    if (me !== ahead) return;
    await copyURL(i.cover, true, l); await new Promise(r => setTimeout(r, 12));
  }
  // then the covers each tab opens with, the open tab's last so they're the last to go
  for (const c of [...Object.keys(COLLECTIONS).filter(c => c !== ui.col), ui.col]) for (const i of firstOf(c)) {
    if (me !== ahead) return;
    const u = await copyURL(i.cover, true, c === ui.col && ui.view === "wall" ? look : ""); if (u && !held.has(u)) { hold(u); await new Promise(r => setTimeout(r, 12)); } else if (u) hold(u);
  }
}
function wash(g, w, h, full) {                   // the same sums as CSS saturate(), contrast() and brightness()
  const [sat, con, bri] = full ? [.6, .86, 1.06] : [.8, .94, 1.02], d = g.getImageData(0, 0, w, h), p = d.data, add = 127.5 * (1 - con);
  for (let k = 0; k < p.length; k += 4) {
    const l = (.213 * p[k] + .715 * p[k + 1] + .072 * p[k + 2]) * (1 - sat);
    for (let c = 0; c < 3; c++) p[k + c] = ((l + p[k + c] * sat) * con + add) * bri;
  }
  g.putImageData(d, 0, 0);
  if (full) { g.fillStyle = "rgba(40,110,255,.32)"; g.fillRect(0, 0, 2, h); g.fillStyle = "rgba(255,40,60,.32)"; g.fillRect(w - 2, 0, 2, h); }
}
function copyURL(name, small, look) {
  const key = `${name}|${small ? "s" : "l"}|${look}`;
  if (copies.has(key)) return copies.get(key);
  const p = (async () => {
    try {
      await smallReady;
      const dir = await coversDir, kept = small && onDisk.has(name) ? dir ? T.core.convertFileSrc(dir + "small" + dir.slice(-1) + name) : H ? Hitsu.smallURL(name) : "" : "";
      if (kept && !look) return kept;
      const buf = await Store.getCover(name); if (!buf) return null;
      return await bake(async () => {
        const bmp = await createImageBitmap(new Blob([buf]));
        const s = Math.min(1, (small ? SMALL_H : 720) / bmp.height), w = Math.max(1, Math.round(bmp.width * s)), hh = Math.max(1, Math.round(bmp.height * s));
        const c = h("canvas", { width: w, height: hh }), g = c.getContext("2d", { willReadFrequently: !!look });
        g.imageSmoothingQuality = "high"; g.drawImage(bmp, 0, 0, w, hh); bmp.close(); if (look) wash(g, w, hh, look === "full");
        const blob = await new Promise(r => c.toBlob(r, "image/jpeg", .86)); if (!blob) return null;
        if (small && !look) blob.arrayBuffer().then(b => Store.putSmall(name, new Uint8Array(b))).then(() => onDisk.add(name), () => {});
        return URL.createObjectURL(blob);
      }) || coverURL(name);
    } catch (e) { return coverURL(name); }
  })();
  copies.set(key, p); return p;
}
async function dropCopies(name) {                // a replaced or removed cover gives its copies' memory back
  onDisk.delete(name);
  for (const [k, p] of [...copies]) if (k.startsWith(name + "|")) { copies.delete(k); const u = await p; if (u) letGo(u); if (u && u.startsWith("blob:") && u !== urls.get(name)) URL.revokeObjectURL(u); }
}
// Every cover is shown whole, in its own shape: item.shape is its width divided by its height. It's worked out when a
// cover is stored; for covers from before that, once, by learnShapes().
function noteShape(item, name, img) {          // → true when it wasn't known, or wrong
  const a = img.naturalWidth / img.naturalHeight; if (!a || item.cover !== name || Math.abs((item.shape || 0) / a - 1) < .02) return false;
  item.shape = Math.round(a * 1000) / 1000; return true;
}
const noShape = new Set(); let learning = false;
async function learnShapes() {
  const todo = learning ? [] : Object.keys(COLLECTIONS).flatMap(c => lib[c]).filter(i => i.cover && !i.shape && !noShape.has(i.cover)); if (!todo.length) return;
  learning = true;
  const worker = async () => { for (let i; (i = todo.shift());) {
    const name = i.cover, img = new Image();
    try { img.src = await coverURL(name); await new Promise((ok, no) => { img.onload = ok; img.onerror = no; }); noteShape(i, name, img); } catch (e) { noShape.add(name); }
    if (!i.shape) noShape.add(name);
  } };
  await worker();   // one at a time, in the background: four at once held up a big library the first time it opened
  learning = false; persist(); render();
}
// The Grid and List load a cover only when it comes near the window. With every cover asked for at once, each switch of view
// or tab decoded all of them in one go and froze the window for up to a second.
const near = new IntersectionObserver(es => { for (const e of es) if (e.isIntersecting) { near.unobserve(e.target); e.target.load(); } }, { root: null, rootMargin: "500px 0px" });
function coverEl(item, now) {                    // now: load the cover at once (the panel shows one, always in view)
  const box = h("div", { className: "cover" }, h("span", { className: "ph" }, initials(item.title))), name = item.cover;
  if (name && item.shape) box.style.setProperty("--shape", item.shape);
  if (!name) return box;
  box.name = name;
  box.load = () => (now ? coverURL(name) : copyURL(name, true, "")).then(u => {
    if (!u) return;
    if (!now) hold(u);
    const img = h("img", { alt: "", decoding: "async", draggable: false });
    img.onload = () => { if (noteShape(item, name, img)) box.style.setProperty("--shape", item.shape); img.classList.add("ready"); }; img.src = u; box.append(img);
  });
  now ? box.load() : near.observe(box); return box;
}
// A card or a list row is made once per item and kept, its loaded picture with it, so changing view, tab or order only
// puts the same elements back in place. It's made again when something it shows has changed (sig).
const kept = { card: new Map(), row: new Map(), line: new Map() };
function keep(kind, item, sig, make) {
  const had = kept[kind].get(item.id); if (had?.sig === sig) return had.el;
  if (had) { const c = had.el.querySelector(".cover"); if (c) near.unobserve(c); }
  const el = make(had?.el); kept[kind].set(item.id, { el, sig }); return el;
}
// the picture moves along into the new element while it's still the same one
function coverAgain(item, old) {
  const was = old?.querySelector(".cover"); if (!was || !item.cover || was.name !== item.cover || !was.querySelector("img")) return coverEl(item);
  if (item.shape) was.style.setProperty("--shape", item.shape); return was;
}
function dropKept() {                            // items that are gone give their elements back
  const ids = new Set(Object.keys(COLLECTIONS).flatMap(c => lib[c].map(i => i.id)));
  for (const m of Object.values(kept)) for (const id of m.keys()) if (!ids.has(id)) m.delete(id);
}
function place(parent, els) {
  const now = parent.children, same = now.length === els.length, odd = same ? els.flatMap((e, k) => e === now[k] ? [] : [k]) : [];
  if (same && !odd.length) return;
  // after an edit only a card or two is new: swapping just those saves laying out every other one again
  if (same && odd.length <= 20 && odd.every(k => els[k].parentElement !== parent)) { const was = odd.map(k => now[k]); odd.forEach((k, n) => was[n].replaceWith(els[k])); return; }
  parent.replaceChildren(...els);
}
const initials = t => (t || "").trim() ? t.trim().split(/\s+/).slice(0, 3).map(w => w[0]).join("").toUpperCase() : "?";

// photos are scaled down to 900 px on the long side and stored as JPEG, so the folder stays small and quick to copy
/* Delete can be undone (the button in the message, or Ctrl+Z) until something else is deleted or the app closes. The covers
   stay on disk for as long; their names are noted, so the next start clears them if this one didn't get to it. */
const Trash = (() => {
  let last = null;
  const covers = l => l.flatMap(([, i]) => picturesOf(i));
  const note = names => { try { if (names.length) localStorage.setItem("ma-trash", JSON.stringify(names)); else localStorage.removeItem("ma-trash"); } catch (e) {} };
  function empty(names) {
    const used = new Set([...(ui.draft ? picturesOf(ui.draft) : []), ...Object.keys(COLLECTIONS).flatMap(c => lib[c].flatMap(picturesOf))]);
    for (const n of names) if (typeof n === "string" && !used.has(n)) { Store.delCover(n).catch(() => {}); dropCopies(n); }
    note([]);
  }
  function take(col, gone) {                      // out of the library, into the one place Undo looks
    if (last) empty(covers(last.items));
    const at = new Map(lib[col].map((i, k) => [i, k])), out = new Set(gone);
    last = { col, items: gone.map(i => [at.get(i), i]).sort((a, b) => a[0] - b[0]) };
    lib[col] = lib[col].filter(i => !out.has(i)); note(covers(last.items));
  }
  async function undo() {
    if (!last) return; const { col, items: back } = last; last = null;
    for (const [k, i] of back) if (!Object.keys(COLLECTIONS).some(c => lib[c].some(x => x.id === i.id))) lib[col].splice(k, 0, i);      // another device's edit may have brought it back already
    if (FLOW[col]) renumber(queue(col)); note([]);
    await persist(); render(); toast(back.length === 1 ? `${back[0][1].title || "Item"} is back` : `${back.length} items are back`);
  }
  const said = msg => toast(msg, false, { label: "Undo", run: undo });
  return { take, undo, said, held: () => last ? covers(last.items) : [], get full() { return !!last; }, start() { try { const l = JSON.parse(localStorage.getItem("ma-trash") || "[]"); if (Array.isArray(l) && l.length) empty(l); } catch (e) {} } };
})();
async function shrink(file, most = 900) {
  const bmp = await createImageBitmap(file);
  const s = Math.min(1, most / Math.max(bmp.width, bmp.height));
  const c = h("canvas", { width: Math.round(bmp.width * s), height: Math.round(bmp.height * s) });
  c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
  // WebP is about a third smaller than JPEG at the same look; where the webview can't write WebP it hands back
  // another format, and JPEG is used instead
  let blob = await new Promise(r => c.toBlob(r, "image/webp", .82));
  if (!blob || blob.type !== "image/webp") blob = await new Promise(r => c.toBlob(r, "image/jpeg", .86));
  const out = new Uint8Array(await blob.arrayBuffer()); out.ext = blob.type === "image/webp" ? "webp" : "jpg"; out.shape = Math.round(c.width / c.height * 1000) / 1000;
  return out;
}

/* ---------- list of what's shown ---------- */
const statusField = colKey => COLLECTIONS[colKey].fields.find(f => f.k === "status");
/* Filters: per tab, what's ticked for each field, the lowest rating and the years. Ticks in one field widen it (PS2 or PS3),
   fields narrow each other (and Backlog). Kept until the app closes. */
const hasRating = colKey => COLLECTIONS[colKey].fields.some(f => f.k === "rating");
const FACETS = ["status", "platform", "manufacturer", "kind", "format", "size", "genre", "tags", "artist", "label", "series", "publisher", "language", "country", "region", "condition", "sleeve", "completeness", "edition", "modded"];
const facetsOf = colKey => COLLECTIONS[colKey].fields.filter(f => FACETS.includes(f.k) && (ui.shelf === "owned" || !f.owned)).sort((a, b) => FACETS.indexOf(a.k) - FACETS.indexOf(b.k)).concat(lib[colKey].some(i => i.photoKinds) ? [{ k: "photoKinds", label: "Photos of" }] : []);
const filterNow = () => ui.show[ui.col] ||= { ticks: {}, rating: 0, from: "", to: "" };
const facetValues = (i, k) => { const v = k === "genre" ? String(i.genre || "").split(/\s*[,;/|]\s*/).filter(Boolean) : k === "tags" ? tagsOf(i) : k === "photoKinds" ? [...new Set(Object.values(i.photoKinds || {}))] : i[k] ? [String(i[k])] : []; return v.length ? v : [""]; };   // "": not set
function filterCount() { const f = filterNow(); return facetsOf(ui.col).filter(x => f.ticks[x.k]?.length).length + (f.rating && ui.shelf === "owned" && hasRating(ui.col) ? 1 : 0) + (f.from || f.to ? 1 : 0); }
function passes(i, skip) {                       // skip: the field whose own ticks don't count, for the numbers next to its values
  const f = filterNow();
  if (f.rating && skip !== "rating" && ui.shelf === "owned" && hasRating(ui.col) && !(i.rating >= f.rating)) return false;
  if ((f.from && !(i.year >= f.from)) || (f.to && !(i.year <= f.to))) return false;
  return facetsOf(ui.col).every(({ k }) => k === skip || !f.ticks[k]?.length || facetValues(i, k).some(v => f.ticks[k].includes(v)));
}
const matchesSearch = i => { const q = ui.q.trim().toLowerCase(); return !q || COLLECTIONS[ui.col].fields.some(f => String(i[f.k] ?? "").toLowerCase().includes(q)) || Object.values(i.photoKinds || {}).some(k => k.toLowerCase().includes(q)); };
const sortId = () => ui.col + (["sold", "loans"].includes(ui.shelf) ? "-" + ui.shelf : ""), sortKey = () => ui.sort[sortId()] || (ui.shelf === "sold" ? "soldOn" : ui.shelf === "loans" ? "dueOn" : "title");   // sold: the latest sale first; loans: what is due first
const dirOf = k => ui.dir[sortId()] || (["added", "soldOn", "soldFor", "made", "rating", "hours", "imdb", "rt", "tmdb"].includes(k) ? -1 : 1);          // newest and best first
/* Scores of others (IMDb, Rotten Tomatoes, TMDB) come from a lookup and are never typed: shown as they are, with a small mark
   of whose they are. On a poster they sit along its bottom, with your own rating and how far you got along its top. */
const SCORES = ["imdb", "rt", "tmdb"];
const scoreText = (k, v) => k === "imdb" ? Number(v).toFixed(1) : `${v}%`;
const marksOn = () => Object.keys(ui.marks).filter(k => ui.marks[k]);
const scoreEls = (i, ks = SCORES) => ks.filter(k => known(i[k])).map(k => {
  const name = { imdb: "IMDb", rt: "Rotten Tomatoes", tmdb: "TMDB" }[k], e = h("span", { className: "score", title: `${name}: ${scoreText(k, i[k])}` }), mark = h("b", { className: `mk mk-${k}` + (k === "rt" && i.rt < 60 ? " low" : "") });
  if (k === "rt") { mark.append(icon("tomato")); mark.role = "img"; mark.ariaLabel = name; } else mark.textContent = name;
  e.append(mark, scoreText(k, i[k])); return e;
});
function progressEl(i, colKey) {                 // done, under way, stopped or still to do; nothing without a status
  const F = FLOW[colKey]; if (!F || !i.status || !isOwned(i)) return null;
  const full = i.status === "Completed 100%", k = full || i.status === F.done ? "done" : i.status === F.now ? "now" : i.status === F.paused ? "paused" : i.status === F.wait ? "todo" : "dropped";
  return h("span", { className: `prog ${k}`, title: i.status, role: "img", ariaLabel: i.status }, { done: full ? "✓ 100%" : "✓", now: "▶", paused: "❚❚", todo: "", dropped: "✕" }[k]);
}
function withMarks(cover, i, colKey) {           // the same cover element moves along between redraws, so its marks are renewed
  cover.querySelector(".marks")?.remove(); const stars = ui.marks.mine && known(i.rating) && !i.sold && h("span", { className: "mine", title: `My rating: ${i.rating} of 5`, textContent: starsText(i.rating) }), prog = ui.marks.prog && !i.sold && progressEl(i, colKey), scores = scoreEls(i, SCORES.filter(k => ui.marks[k]));
  if (stars || prog || scores.length) cover.append(h("span", { className: "marks" }, h("span", { className: "marks-t" }, stars, prog), scores.length > 0 && h("span", { className: "marks-b" }, ...scores)));
  return cover;
}
const starsText = n => known(n) ? `★ ${n}` : "";
const collator = new Intl.Collator(undefined, { sensitivity: "base", numeric: true }), byName = (a, b) => collator.compare(a, b);      // one for all: localeCompare sets itself up again on every call
function visible() {
  const some = filterCount() > 0, out = items().filter(i => matchesSearch(i) && (!some || passes(i)));
  const k = sortKey(), dir = dirOf(k), vals = new Map(out.map(i => [i, valueOf(i, k)]));
  out.sort((a, b) => {
    const x = vals.get(a), y = vals.get(b);
    if (x === y || (x == null && y == null)) return byName(a.title || "", b.title || "") || byName(String(a.number ?? ""), String(b.number ?? ""));      // volumes of one title in order
    if (x == null || x === "") return 1; if (y == null || y === "") return -1;
    return (NUMERIC.has(k) ? x - y : byName(String(x), String(y))) * dir;
  });
  return out;
}

/* The road through a collection: waiting, under way, done. Only tabs with a status have one, and only for what's owned. */
const FLOW = {
  games: { wait: "Backlog", now: "Playing", paused: "Paused", done: "Finished", start: "Start playing", nowT: "Playing now" },
  movies: { wait: "To watch", now: "Watching", done: "Watched", start: "Start watching", nowT: "Watching now" },
  books: { wait: "To read", now: "Reading", done: "Read", start: "Start reading", nowT: "Reading now" },
  comics: { wait: "To read", now: "Reading", done: "Read", start: "Start reading", nowT: "Reading now" },
};
const hasBoard = () => ui.shelf === "owned" && !!FLOW[ui.col], viewNow = () => ui.view === "board" && !hasBoard() ? "grid" : ui.view;
const waiting = (i, c = ui.col) => isOwned(i) && !!FLOW[c] && i.status === FLOW[c].wait;
// Up next: the waiting items with a place in line (item.next: 1 is first)
const queue = (c = ui.col) => lib[c].filter(i => i.next && waiting(i, c)).sort((a, b) => a.next - b.next);
const renumber = l => l.forEach((i, k) => { i.next = k + 1; });
function enqueue(list, c = ui.col) { const l = queue(c); for (const i of list) { i.status = FLOW[c].wait; if (!l.includes(i)) l.push(i); } renumber(l); }
function setStatus(i, status, c = ui.col) { i.status = status; delete i.next; if (status === FLOW[c].done) i.finishedOn = today(); }

const STAGE = "pre-alpha";                    // shown with the version; see tools/version.py

/* ---------- render ---------- */
function render() {
  const col = COLLECTIONS[ui.col], list = visible(), shown = columnsNow(col), view = viewNow();
  document.body.className = ui.col + (ui.sel || ui.isNew ? " panel-open" : "");
  for (const b of document.querySelectorAll(".tabs button")) { b.setAttribute("aria-selected", String(b.dataset.col === ui.col)); b.hidden = ui.hiddenCols.includes(b.dataset.col); }
  for (const b of document.querySelectorAll(".seg button[data-view]")) b.setAttribute("aria-checked", String(b.dataset.view === view));
  document.querySelector('.seg [data-view="board"]').hidden = !hasBoard();
  for (const c of Object.keys(COLLECTIONS)) $("n-" + c).textContent = owned(c).length || "";
  for (const b of document.querySelectorAll(".shelf [data-shelf]")) b.setAttribute("aria-checked", String(b.dataset.shelf === (ui.shelf || "owned")));
  $("list-name").textContent = listName(ui.list);
  const wishN = lib[ui.col].filter(isWish).length, hits = lib[ui.col].filter(reached).length;
  document.querySelector('[data-shelf="wish"]').title = wishN ? `${wishN} on the wishlist${hits ? `, ${hits} at or below target` : ""}` : "";
  // Sold shows once something has been sold, in any tab
  const soldN = lib[ui.col].filter(isSold).length; $("shelf-sold").title = soldN ? `${soldN} sold` : "";$("shelf-sold").hidden = ui.shelf !== "sold" && !Object.keys(COLLECTIONS).some(c => lib[c].some(isSold));
  const away = lib[ui.col].filter(onLoan), late = away.filter(isLate).length; document.querySelector('[data-shelf="loans"]').title = "Lent out and borrowed" + (away.length ? `: ${away.length}${late ? `, ${late} late` : ""}` : "");
  $("stats").hidden = view !== "stats";
  $("q").placeholder = "Search " + (col.many || col.label.toLowerCase());

  const sortKeys = ["title", ...shown.filter(k => k !== "title"), "added"];
  Sort.keys = sortKeys; { const s = `Sort: ${label(ui.col, sortKey())}, ${dirOf(sortKey()) < 0 ? "descending" : "ascending"}`; $("sort").title = s; $("sort").ariaLabel = s; }

  const on = filterCount(); $("show").classList.toggle("on", on > 0); $("show-n").textContent = on || ""; $("show").ariaLabel = $("show").title = on ? `Filter (${on} on)` : "Filter";
  const empty = !items().length, none = !empty && !list.length;
  $("empty").hidden = !(empty || none);
  const wishing = ui.shelf === "wish";
  $("empty-title").textContent = empty ? (wishing ? "Your wishlist is empty" : `No ${col.many || col.label.toLowerCase()} yet`) : "Nothing matches";
  $("empty-text").textContent = empty ? (wishing ? `Add a ${col.one} you're looking for, with the price you'd pay for it. When its current value drops to that price, it's marked ✓.` : `Add your first ${col.one}: a ${col.fields[0].label.toLowerCase()} is enough, the rest can wait.`) : `No ${col.many || col.label.toLowerCase()}${ui.q ? ` match “${ui.q}”` : ""}${on ? " with these filters" : ""}.`;
  if (empty && ui.shelf === "sold") {
    $("empty-title").textContent = `No ${col.many || col.label.toLowerCase()} sold yet`;
    $("empty-text").textContent = `Open a ${col.one} in Collection and press “Mark as sold”. It moves here with its price and date. A ${col.one} sold earlier can be added here directly.`;
  } else if (empty && ui.shelf === "loans") {
    $("empty-title").textContent = "Nothing lent or borrowed";
    $("empty-text").textContent = `To lend a ${col.one}, open it in Collection and press “Lend…”. One you've borrowed is added here, and doesn't count as yours.`;
  } else if (empty && !wishing && ui.list !== "all") {
    $("empty-title").textContent = `No ${col.many || col.label.toLowerCase()} in ${listName(ui.list)}`;
    $("empty-text").textContent = owned0(ui.col) ? `To put some here: choose ${listName(ui.list)} under Collection in an item's panel, or select several in the List view.` : `Add a ${col.one} and it goes here, and into Collection.`;
  }
  const strays = empty && ui.col === "comics" && ui.shelf === "owned" ? lib.books.filter(isComic) : []; $("empty-move").hidden = !strays.length;
  $("empty-move").textContent = `Move ${strays.length} here from Books`;
  $("empty-add").textContent = empty ? `Add a ${ui.shelf === "loans" ? "borrowed " : ""}${col.one}` : "Show all"; $("empty-add").dataset.act = empty ? "add" : "clear";

  const grid = view === "grid", wall = view === "wall", stats = view === "stats";
  if (stats) { $("empty").hidden = true; renderStats(); }
  $("grid").hidden = !grid || !list.length; $("list").hidden = view !== "list" || !list.length; $("wall").hidden = !wall || !list.length; $("board").hidden = view !== "board"; if (view === "board") { $("empty").hidden = !empty; $("board").hidden = empty; }   // nothing to line up yet: only the invitation to add something
  // the Wall fills the page edge to edge, but only when it's showing: an empty collection keeps the normal page, so
  // the "No games yet" message sits in the same place in every view
  document.body.classList.toggle("view-wall", !$("wall").hidden);
  bakeAhead(list, vhsLook());
  if (wall) Wall.set(list);
  else if (view === "board") Board.draw(list);
  else if (grid) {
    place($("grid"), list.map(i => {
      const t = i.title || "Untitled", sub = (i.check ? "⚠ " : "") + (reached(i) ? "✓ Target reached · " : "") + (col.sub(i) || "");
      const sold = i.sold && known(i.soldFor) ? "Sold for " + money(amountIn(i, "soldFor", shownCur(i)) ?? i.soldFor, shownCur(i)) : "";
      const loan = loanText(i);
      return keep("card", i, [t, sub, sold, loan, isLate(i), i.rating, i.status, ...SCORES.map(k => i[k]), marksOn(), i.cover, i.check, !!i.sold].join("\n"), old => h("button", { type: "button", className: "card", dataset: { id: i.id } },
        h("span", { className: "stand" }, withMarks(coverAgain(i, old), i, ui.col)), h("span", { className: "t", textContent: t }), h("span", { className: "s", textContent: sub, title: i.check ? CHECK_TEXT[i.check] : "" }),
        sold && h("span", { className: "s r", textContent: sold }), loan && h("span", { className: "s r loan" + (isLate(i) ? " late" : ""), textContent: loan, title: loan })));
    }));
  } else if (view === "list") {
    const k = sortKey(), dir = dirOf(k);
    const allOn = list.length && list.every(i => ui.picked.has(i.id));
    $("list-head").replaceChildren(h("th", { className: "pick" }, h("input", { type: "checkbox", className: "pick-all", checked: !!allOn, ariaLabel: "Select all shown" })), h("th", { className: "thumb" }), ...shown.map(c => h("th", {
      textContent: col.fields.find(f => f.k === c)?.short || label(ui.col, c), title: label(ui.col, c), className: NUMERIC.has(c) ? "num" : "", dataset: { k: c },
      ariaSort: c === k ? (dir > 0 ? "ascending" : "descending") : "none" })));
    place($("list-body"), list.map(i => {
      const cells = shown.map(c => {
        const cur = shownCur(i), v = valueOf(i, c, cur), cash = MONEY.has(c);
        let text = cash && known(v) ? (c === "profit" || c === "made" ? signed(v, cur) : plain(v, cur)) + (i.keepCur ? " " + cur : "") : c === "rating" ? starsText(v) : known(v) && SCORES.includes(c) ? scoreText(c, v) : (v ?? "");
        if (c === i.check) text = "⚠ " + text;
        return { textContent: String(text), title: c === i.check ? CHECK_TEXT[i.check] : String(text),
          className: [NUMERIC.has(c) ? "num" : "", (c === "profit" || c === "made") && v ? (v > 0 ? "gain" : "loss") : "", c === "reached" && v ? "gain" : "", c === "dueOn" && isLate(i) ? "loss" : "", c === i.check ? "check" : ""].join(" ").trim() };
      });
      const on = ui.picked.has(i.id), el = keep("row", i, [i.title, i.cover, ...cells.map(c => c.className + "|" + c.textContent)].join("\n"), old => h("tr", { dataset: { id: i.id }, tabIndex: 0 },
        h("td", { className: "pick" }, h("input", { type: "checkbox", className: "pick-one", ariaLabel: "Select " + (i.title || "item") })),
        h("td", { className: "thumb" }, coverAgain(i, old)), ...cells.map(c => h("td", c))));
      el.classList.toggle("picked", on); el.querySelector(".pick-one").checked = on; return el;
    }));
  }
  dropKept(); markCurrent(); renderBulk(); learnShapes();
  if (ui.shelf === "wish") {
    const n = items().length, hit = items().filter(reached).length, cur = ui.money.cur, want = items().reduce((s, i) => s + (amountIn(i, "target", cur) || 0), 0);
    $("count").textContent = n ? [`${n} on the wishlist`, want && `${money(want, cur)} in target prices`, hit && `✓ ${hit} at or below target`].filter(Boolean).join(" · ") : "";
    return;
  }
  if (ui.shelf === "sold") {
    const list = items(), cur = ui.money.cur, sales = list.reduce((s, i) => s + (amountIn(i, "soldFor", cur) || 0), 0), both = list.map(i => madeIn(i, cur)).filter(v => v !== undefined), made = both.reduce((a, b) => a + b, 0);
    $("count").textContent = list.length ? [`${list.length} sold`, sales && `${money(sales, cur)} in sales`, both.length && `${made >= 0 ? "profit" : "loss"} ${money(Math.abs(made), cur)}`].filter(Boolean).join(" · ") : "";
    return;
  }
  if (ui.shelf === "loans") {
    const l = items(), lent = l.filter(isLent).length, late = l.filter(isLate).length;
    $("count").textContent = [lent && `${lent} lent out`, l.length - lent && `${l.length - lent} borrowed`, late && `⚠ ${late} late`].filter(Boolean).join(" · "); return;
  }
  const all = items(), total = all.length, cur = ui.money.cur, sum = f => all.reduce((s, i) => s + (Number(f(i)) || 0), 0);
  const spent = sum(i => amountIn(i, "price", cur)), worth = sum(i => amountIn(i, "value", cur)), both = all.map(profitOf).filter(v => v !== undefined), profit = both.reduce((s, v) => s + v, 0);
  const unsure = all.filter(i => i.check).length;
  $("count").textContent = total ? [`${total} ${total === 1 ? col.one : col.many || col.label.toLowerCase()}`, spent && `${money(spent, cur)} spent`, worth && `worth ${money(worth, cur)} now`,
    both.length && `${profit >= 0 ? "profit" : "loss"} ${money(Math.abs(profit), cur)}`, unsure && `⚠ ${unsure} to check`].filter(Boolean).join(" · ") : "";
}
function markCurrent() {
  for (const e of document.querySelectorAll("[data-id]")) e.setAttribute("aria-current", String(e.dataset.id === ui.sel));
}

/* ---------- Wall ----------
   The collection on an endless honeycomb (odd rows shifted half a cover), wrapped both ways, so it can be dragged or
   scrolled any direction forever. One cover always rests in the middle at full size; the rest shrink and fade with
   their distance from it, and the smaller ones are packed closer (like the Apple Watch home screen), so the edges stay
   full. A drag follows the pointer 1:1; on release the Wall projects where the flick was heading, picks the cover
   nearest that point and springs there carrying the release speed. A press while it's moving only stops it. Only the
   covers on screen exist as elements, and each stays tied to its spot on the Wall while that spot is on screen
   (so a moving, zooming or spinning Wall never swaps titles between elements or reloads their pictures). Reduced motion: no distortion, and it jumps instead of gliding. */
// a faint film grain over the Wall's light and shadow: dark radial gradients have too few shades of near-black and show
// rings (banding); random +-1 shade noise breaks them up
(() => {
  const c = document.createElement("canvas"); c.width = c.height = 160; const g = c.getContext("2d"), d = g.createImageData(160, 160);
  for (let k = 0; k < d.data.length; k += 4) { const v = Math.random() < .5 ? 0 : 255; d.data[k] = d.data[k + 1] = d.data[k + 2] = v; d.data[k + 3] = 2 + Math.random() * 4; }
  g.putImageData(d, 0, 0); document.documentElement.style.setProperty("--grain", `url(${c.toDataURL()})`);
})();
const Wall = (() => {
  const root = $("wall"), label = $("wall-label");
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  const K = .34;                 // how fast covers shrink with distance (in covers from the middle)
  const DECEL = .998;            // scroll-view deceleration per ms, used to project a flick
  const RESPONSE = 640;          // spring response (ms), critically damped: no overshoot; slow enough to glide into place
  const ZMIN = .16;              // zoomed all the way out: the Wall curves into a globe
  let list = [], ratio = .75, TW = 300, th = 400, px = 340, py = 440, C = 1, R = 1, vw = 0, vh = 0;
  let z = 1, zt = 1, ZMAX = 1.7; // zoom (1 = the normal Wall); all the way in, one cover fills the view
  let cam = { x: 0, y: 0 }, vel = { x: 0, y: 0 }, target = null, raf = 0, last = 0, wheelT = 0;
  let live = new Map(), spare = [], drag = null, centerEl = null, pressEl = null, placed = false, key = "", picked = null, stay = null;
  const mod = (a, n) => ((a % n) + n) % n;

  function geometry() {
    // a spot on the Wall has the shape most covers here have; each cover sits whole in the middle of its spot
    const shapes = lib[ui.col].filter(i => i.cover && i.shape).map(i => i.shape).sort((a, b) => a - b);
    ratio = shapes.length ? Math.max(.6, Math.min(1.2, Math.round(shapes[shapes.length >> 1] * 20) / 20)) : posterRatio(ui.col);
    th = Math.round(Math.max(240, Math.min(640, vh * .52))); TW = Math.round(th * ratio);
    root.style.setProperty("--tw", TW + "px");       // titles on covers without a picture scale with the cover
    const gap = Math.max(6, Math.round(TW * .035)); px = TW + gap; py = th + gap;
    ZMAX = Math.max(1.05, vh * .9 / th); zt = Math.min(zt, ZMAX); z = Math.min(z, ZMAX);
    const n = Math.max(1, list.length);
    // a fixed wide shape, so resizing the window or opening the panel never re-arranges the covers
    C = Math.max(1, Math.round(Math.sqrt(n * 1.8 * py / px)));
    R = Math.max(1, Math.ceil(n / C));
  }
  // centre of cell (i, j) in world coordinates; odd rows sit half a cover to the right
  const cellXY = (i, j) => ({ x: i * px + (mod(j, 2) ? px / 2 : 0) + TW / 2, y: j * py + th / 2 });
  const camFor = p => ({ x: p.x - vw / 2, y: p.y - vh / 2 });
  // the cell whose centre is nearest a world point
  function nearest(wx, wy) {
    const j0 = Math.round((wy - th / 2) / py); let best = null, bd = Infinity;
    for (const j of [j0 - 1, j0, j0 + 1]) {
      const i = Math.round((wx - TW / 2 - (mod(j, 2) ? px / 2 : 0)) / px), c = cellXY(i, j);
      const d = Math.hypot(c.x - wx, c.y - wy); if (d < bd) { bd = d; best = c; }
    }
    return best;
  }
  const snapTarget = (from) => camFor(nearest(from.x + vw / 2, from.y + vh / 2));

  function moveTo(t, keepVel) {
    if (still.matches) { cam = t; target = null; vel = { x: 0, y: 0 }; draw(); return; }
    target = t; if (!keepVel) vel = { x: 0, y: 0 }; kick();
  }
  function centerOn(k, animate) {
    const i = k % C, j = Math.floor(k / C), c = cellXY(i, j), W = C * px, H = R * py;
    const want = camFor(c);
    // of all the wrapped copies of that cover, go to the one nearest the current view (rows wrap in pairs: keep the
    // half-cover shift the same)
    const H2 = R % 2 ? 2 * H : H;
    want.x += Math.round((cam.x - want.x) / W) * W; want.y += Math.round((cam.y - want.y) / H2) * H2;
    if (animate) moveTo(want); else { cam = want; target = null; vel = { x: 0, y: 0 }; draw(); }
  }

  function measure() { vw = root.clientWidth; vh = root.clientHeight; }
  function set(items) {
    list = items;
    const k2 = ui.col + "|" + items.map(i => i.id).join(",");
    const same = k2 === key; key = k2;
    const ow = TW; measure(); geometry();
    // a new list (other collection, search, re-sort after an edit) or a new cover size: the open item, or else the
    // first, goes in the middle
    if (!placed || !same || ow !== TW) { placed = true; if (list.length) centerOn(Math.max(0, list.findIndex(i => i.id === (ui.sel || stay || (same && centerEl?.dataset.id)))), false); }
    stay = null;
    draw();
  }

  function newTile() {
    const t = h("div", { className: "tile" }, h("span", { className: "ph" })); t.img = null; t.cover = null; root.append(t); return t;
  }
  function fill(t, item, small) {                // small: "s" or "", plus the VHS look the picture should carry
    if (t.itemId === item.id && t.cover === (item.cover || null) && t.small === small && t.title === item.title) return;
    const same = t.itemId === item.id && t.cover === (item.cover || null) && t.small === small;
    t.small = small; t.title = item.title; t.classList.toggle("bare", !item.cover);
    t.querySelector(".ph").textContent = item.title || "Untitled";
    if (same) return;                            // only the title changed
    t.itemId = item.id; t.dataset.id = item.id; t.cover = item.cover || null;
    if (!item.cover) { t.img?.remove(); t.img = null; t.classList.remove("wait"); return; }
    // keep the old picture until the new one is decoded, so a cover never shows blank for a frame; a brand-new tile
    // stays invisible until then (its light placeholder flashed white as covers came round the globe)
    const want = item.cover;
    if (!t.img) t.classList.add("wait");
    const drop = () => { if (t.cover !== want) return; t.img?.remove(); t.img = null; t.classList.remove("wait"); t.classList.add("bare"); };   // no picture: show the title, never the last cover
    const look = small.slice(1);
    (small === "-" ? coverURL(want) : copyURL(want, small[0] === "s", look)).then(async u => {
      if (t.cover !== want || t.small !== small) return;
      if (!u) return drop();
      const img = h("img", { alt: "", draggable: false, src: u, className: look && u !== urls.get(want) ? "baked" : "" });
      try { await img.decode(); } catch (_) { return drop(); }
      if (t.cover !== want || t.small !== small) return;
      t.img?.remove(); t.img = img; t.append(img); t.classList.remove("wait"); photoSoon();
      if (noteShape(item, want, img)) kick();
    });
  }
  // CSS 4x4 matrices, column-major as matrix3d() takes them
  const M = {
    mul(a, b) { const r = new Array(16); for (let c = 0; c < 4; c++) for (let w = 0; w < 4; w++) { let v = 0; for (let k = 0; k < 4; k++) v += a[k * 4 + w] * b[c * 4 + k]; r[c * 4 + w] = v; } return r; },
    t: (x, y, zz) => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, zz, 1],
    s: k => [k, 0, 0, 0, 0, k, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1],
    rx: a => { const c = Math.cos(a), n = Math.sin(a); return [1, 0, 0, 0, 0, c, n, 0, 0, -n, c, 0, 0, 0, 0, 1]; },
    ry: a => { const c = Math.cos(a), n = Math.sin(a); return [c, 0, -n, 0, 0, 1, 0, 0, n, 0, c, 0, 0, 0, 0, 1]; },
    p: d => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, -1 / d, 0, 0, 0, 1],
  };

  function draw() {
    unphoto();
    if (root.hidden || !list.length) { for (const t of live.values()) { t.style.display = "none"; spare.push(t); } live.clear(); label.hidden = true; return; }
    const n = list.length, cx = vw / 2, cy = vh / 2, flat = still.matches;
    // zooming in flattens the Wall (one cover, no shrinking); zooming out wraps it round a real sphere: every cover
    // sits on the surface and turns away from you toward the edge, the far side is hidden, and dragging spins it
    const zin = z > 1 ? Math.min(1, (z - 1) / (ZMAX - 1)) : 0;
    const Kz = flat ? 0 : K * (1 - zin);
    const g0 = z < 1 && !flat ? (1 - z) / (1 - ZMIN) : 0, g = g0 * g0 * (3 - 2 * g0);   // how much globe (eased)
    // globe radius on screen: huge (so, flat) as the zoom-out starts, a ball filling most of the height at the end
    const Rg = g > 0 ? Math.min(4e4, Math.min(vw, vh) * .44 / Math.pow(g, 1.5)) : Infinity, P = Rg * 2.6;  // P: camera distance
    const reach = u => Kz < 1e-3 ? u + 1 : (Math.exp(Kz * (u + 1)) - 1) / Kz + 1;
    const arc = half => Rg * Math.asin(Math.min(1, (half + TW * z) / Rg)) / z;            // world px to the visible edge
    let rx = reach(vw / 2 / (px * z)) + 1, ry = reach(vh / 2 / (py * z)) + 1;
    if (g > 0) { rx = Math.min(80, Math.max(rx * (1 - g), arc(vw / 2) / px / (g > .5 ? .5 : 1)) + 2); ry = Math.min(60, Math.max(ry * (1 - g), arc(vh / 2) / py) + 2); }
    // the full picture only for the covers around the middle while the Wall rests; the rest small copies, in VHS washed out (see copyURL)
    const look = vhsLook(), rest = !drag && !pinch && !target && z === zt && z > .95;
    const sizeOf = (t, c) => (rest && c.d < 1.6 ? "-" : t.itemId === c.item.id && t.small?.slice(1) === look ? t.small[0] : "s") + look;
    const wc = { x: cam.x + cx, y: cam.y + cy };
    const j0 = Math.floor((wc.y - th / 2) / py - ry), j1 = Math.ceil((wc.y - th / 2) / py + ry);
    const i0 = Math.floor((wc.x - TW / 2) / px - rx - 1), i1 = Math.ceil((wc.x - TW / 2) / px + rx);
    const shown = [];
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const c = cellXY(i, j), dx = (c.x - wc.x) * z, dy = (c.y - wc.y) * z;   // flat offset on screen
      const d = Math.hypot(dx / (px * z), dy / (py * z));                     // distance from the middle, in covers
      // the Wall: smaller with distance, positions packed to follow the sizes (Apple Watch home screen)
      const s1 = 1 / (1 + Kz * d), pack = Kz < 1e-3 || d < 1e-4 ? 1 : Math.log(1 + Kz * d) / (Kz * d);
      let sx, sy, s, o = Math.max(.14, 1 / (1 + .95 * Math.pow(d, 1.35)) + zin * .5), tf = "", sbase = 1, zi = Math.round(1000 - d * 10);
      if (g > 0) {
        // on the sphere: rows are latitudes; along a row the spacing stays even, so rows near the poles hold fewer
        // covers (lon is divided by cos(lat)), just like tiles on a real ball
        const bx = dx * (pack + (1 - pack) * g), by = dy * (pack + (1 - pack) * g), sb = (s1 + (1 - s1) * g) * z;
        const lat = by / Rg; if (Math.abs(lat) > Math.PI / 2 - .05) continue;
        const cl = Math.cos(lat), lon = bx / (Rg * cl); if (Math.abs(lon) > Math.PI / 2) continue;   // far side
        const facing = cl * Math.cos(lon);
        const X = Rg * cl * Math.sin(lon), Y = Rg * Math.sin(lat), Zr = Rg * (facing - 1), f = P / (P - Zr);
        sx = cx + X * f; sy = cy + Y * f; s = sb * f;
        o += (.12 + .88 * Math.pow(facing, .8) - o) * g;
        zi = Math.round(1000 * facing);
        // the camera's perspective is part of each cover's own matrix, not a property on the Wall that changes every
        // frame: the covers keep their layers while the globe forms, zooms and spins
        tf = [M.t(cx, cy, 0), M.p(P), M.t(0, 0, -Rg), M.ry(lon), M.rx(-lat), M.t(0, 0, Rg)].reduce(M.mul);
        sbase = sb;
      } else {
        sx = cx + dx * pack; sy = cy + dy * pack; s = s1 * z;
      }
      o = Math.min(1, o);
      const hw = TW * s / 2, hh = th * s / 2;
      if (s < .02 || o < .03 || sx + hw < 0 || sx - hw > vw || sy + hh < 0 || sy - hh > vh) continue;
      const k = mod(mod(j, R) * C + mod(i, C), C * R);
      shown.push({ key: i + "," + j, item: list[k % n], i, j, sx, sy, s, o, zi, tf, sbase, d });
    }
    // each spot keeps its element while it stays on screen; spots that left hand theirs to the new ones
    const next = new Map();
    for (const c of shown) { const t = live.get(c.key); if (t) { live.delete(c.key); next.set(c.key, t); c.t = t; } }
    for (const t of live.values()) spare.push(t);
    let best = null, bestD = Infinity;
    for (const c of shown) {
      const t = c.t || spare.pop() || newTile(); next.set(c.key, t); fill(t, c.item, sizeOf(t, c));
      const w = wave ? waveAt(c.sx, c.sy) : 1, press = (t === pressEl ? .95 : 1) * (wave ? .7 + .3 * w + .22 * Math.sin(Math.PI * w) : 1);                            // pressed: shrinks the moment it's touched
      if (t.style.display) t.style.display = "";
      const a = c.item.cover && c.item.shape || ratio, tw = a > ratio ? TW : Math.round(th * a), hh = a > ratio ? Math.round(TW / a) : th;
      t.style.width = tw + "px"; t.style.height = hh + "px"; t.h = hh;
      t.style.transform = c.tf
        ? `matrix3d(${M.mul(c.tf, M.mul(M.s(c.sbase * press), M.t(-tw / 2, -hh / 2, 0))).join(",")})`
        : `translate3d(${c.sx - tw * c.s * press / 2}px, ${c.sy - hh * c.s * press / 2}px, 0) scale(${c.s * press})`;
      t.style.opacity = c.o * w; t.style.zIndex = c.zi;
      t.sx = c.sx; t.sy = c.sy; t.sc = c.s; t.ci = c.i; t.cj = c.j;
      if (c.d < bestD) { bestD = c.d; best = t; }
    }
    for (const t of spare) if (t.style.display !== "none") t.style.display = "none";
    live = next;
    if (centerEl !== best) { centerEl?.classList.remove("center"); best?.classList.add("center"); centerEl = best; }
    // the light on the spotlight cover only while the Wall rests flat: during a spin or as a globe the middle cover
    // changes every few frames, and its fading sheen showed as white flicker
    root.classList.toggle("moving", !!(drag || pinch || target || z !== zt));
    root.classList.toggle("globe", g > .02);
    showLabel(); photoSoon();
  }

  function showLabel() {
    // the title shows only for the cover resting in the spotlight: not on hover, not while the Wall moves or zooms,
    // and not while the side panel already shows it
    const t = !ui.wallLabel || drag || pinch || target || z !== zt || z < .95 || ui.sel || ui.isNew ? null : centerEl;   // none on the globe
    if (!t) { label.hidden = true; return; }
    const item = list.find(i => i.id === t.dataset.id); if (!item) { label.hidden = true; return; }
    label.querySelector("b").textContent = item.title || "Untitled";
    label.querySelector("span").textContent = [COLLECTIONS[ui.col].sub(item), loanText(item)].filter(Boolean).join(" · ");
    label.hidden = false;
    const lw = label.offsetWidth, y = t.sy + (t.h / 2) * t.sc + 10;
    label.style.transform = `translate(${Math.round(Math.max(8, Math.min(vw - lw - 8, t.sx - lw / 2)))}px, ${Math.round(Math.min(y, vh - label.offsetHeight - 8))}px)`;
  }

  function frame(now) {
    raf = 0; Footage.hold();
    const dt = Math.min(48, now - (last || now)); last = now;
    if (target) {
      // critically damped spring toward the target, starting with whatever speed the flick had
      const w = 2 * Math.PI / RESPONSE;
      for (let left = dt; left > 0; left -= 8) {
        const h2 = Math.min(8, left);
        for (const a of ["x", "y"]) { vel[a] += (-w * w * (cam[a] - target[a]) - 2 * w * vel[a]) * h2; cam[a] += vel[a] * h2; }
      }
      if (Math.hypot(cam.x - target.x, cam.y - target.y) < .3 && Math.hypot(vel.x, vel.y) < .01) { cam = target; target = null; vel = { x: 0, y: 0 }; }
    }
    if (z !== zt) { z += (zt - z) * (1 - Math.exp(-dt / 90)); if (Math.abs(zt - z) < .001) z = zt; }
    draw();
    if (target || z !== zt || wave) kick(); else last = 0;
  }
  /* After the welcome page: the covers appear as a globe, from the middle outward behind a ring of light, with a short glitch as it
     passes. The wave is part of draw(), so the globe can be turned or zoomed at any moment. */
  let wave = 0;
  const waveAt = (x, y) => Math.max(0, Math.min(1, (performance.now() - wave - Math.hypot(x - vw / 2, y - vh / 2) / Math.min(vw, vh) * 1500) / 420));
  async function reveal() {
    if (root.hidden || !list.length) return;
    if (still.matches) { root.animate([{ opacity: 0 }, { opacity: 1 }], 300); return; }
    z = zt = ZMIN; wave = Infinity; draw();
    for (let n = 0; n < 12 && [...live.values()].some(t => t.classList.contains("wait")); n++) await new Promise(ok => setTimeout(ok, 75));   // so it isn't a wave of empty plates
    const ring = h("div", { className: "wave" }, h("i"), h("i"), h("i")); ring.setAttribute("aria-hidden", "true"); root.append(ring); root.classList.add("waving");
    wave = performance.now(); kick(); setTimeout(() => { ring.remove(); root.classList.remove("waving"); wave = 0; draw(); }, 1700);
  }
  const kick = () => { if (!raf) raf = requestAnimationFrame(frame); };
  const moving = () => !!target;

  // A browser forgets the drawn covers of a hidden tab and on the way back puts them in one by one, before the page can
  // do anything: the globe, with a few hundred, flickered. So a globe at rest is also drawn into one picture that lies
  // over the covers, looks the same, and comes back whole. It goes the moment anything moves.
  const photo = h("canvas", { className: "photo", hidden: true }); photo.setAttribute("aria-hidden", "true"); root.append(photo);
  let photoT = 0;
  const unphoto = () => { clearTimeout(photoT); if (!photo.hidden) { photo.hidden = true; root.classList.remove("still"); } };
  const photoSoon = () => { unphoto(); if (z < .6 && !wave && zt === z && !target && !drag && !pinch && !still.matches && !root.hidden) photoT = setTimeout(takePhoto, 350); };
  function takePhoto() {
    if (root.hidden || document.hidden || !live.size) return;
    const tiles = [...live.values()].filter(t => !t.classList.contains("bare")), k = Math.min(3, devicePixelRatio || 1), g = photo.getContext("2d"), W = Math.round(vw * k), H2 = Math.round(vh * k);
    if (!tiles.length) return;
    if (tiles.some(t => !t.img)) return void (photoT = setTimeout(takePhoto, 350));     // covers still on their way
    if (photo.width !== W || photo.height !== H2) { photo.width = W; photo.height = H2; } else { g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, W, H2); }
    const css = getComputedStyle(tiles[0]), corner = parseFloat(css.borderTopLeftRadius) || 0;
    g.imageSmoothingQuality = "medium";
    for (const t of tiles.sort((a, b) => a.style.zIndex - b.style.zIndex)) {
      const w = parseFloat(t.style.width), hh = parseFloat(t.style.height), m = new DOMMatrix(t.style.transform);
      const at = (x, y) => { const p = m.transformPoint(new DOMPoint(x, y)); return { x: p.x / p.w, y: p.y / p.w }; };
      const o = at(0, 0), a = at(w, 0), b = at(0, hh), c = at(w, hh);  // small enough for slant alone; the middle of both ways
      const ax = (a.x - o.x + c.x - b.x) / 2, ay = (a.y - o.y + c.y - b.y) / 2, bx = (b.x - o.x + c.x - a.x) / 2, by = (b.y - o.y + c.y - a.y) / 2;
      const ox = (o.x + a.x + b.x + c.x) / 4 - (ax + bx) / 2, oy = (o.y + a.y + b.y + c.y) / 4 - (ay + by) / 2;
      g.setTransform(k * ax / w, k * ay / w, k * bx / hh, k * by / hh, k * ox, k * oy);
      g.globalAlpha = +t.style.opacity; g.save(); g.beginPath(); if (corner && g.roundRect) g.roundRect(0, 0, w, hh, corner); else g.rect(0, 0, w, hh); g.clip();
      const i = t.img, s = Math.max(w / i.naturalWidth, hh / i.naturalHeight), sw = w / s, sh = hh / s;
      g.drawImage(i, (i.naturalWidth - sw) / 2, (i.naturalHeight - sh) / 2, sw, sh, 0, 0, w, hh);
      g.restore();
    }
    photo.hidden = false; root.classList.add("still");                 // a cover that is only its title lies above it (app.css)
  }

  // two fingers zoom, as the wheel does: apart toward one cover, together out to the globe. They also move the Wall along
  const fingers = new Map(); let pinch = null;
  const spread = () => { const [a, b] = [...fingers.values()]; return { d: Math.max(20, Math.hypot(a.x - b.x, a.y - b.y)), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; };
  root.addEventListener("pointerdown", e => {
    if (e.button !== 0) return;
    if (e.pointerType === "touch") {
      if (e.isPrimary) { fingers.clear(); pinch = null; }              // a finger whose end was never told doesn't stay
      if (fingers.size === 2) return;                                   // a third finger changes nothing
      fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (fingers.size === 2) {
        target = null; vel = { x: 0, y: 0 }; clearTimeout(wheelT); drag = null; pressEl = null; label.hidden = true; root.classList.add("dragging");
        try { root.setPointerCapture(e.pointerId); } catch (_) {}
        zt = z; pinch = { ...spread(), z }; draw(); return;
      }
    }
    const wasMoving = moving();
    target = null; vel = { x: 0, y: 0 }; clearTimeout(wheelT);
    try { root.setPointerCapture(e.pointerId); } catch (_) {}
    root.focus({ preventScroll: true }); root.classList.remove("kbd");
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, cam: { ...cam }, moved: false, stop: wasMoving, touch: e.pointerType !== "mouse",
             hist: [{ x: e.clientX, y: e.clientY, t: e.timeStamp }] };
    // feedback on the press itself; a touch has no hover, so the press also shows the title
    if (!wasMoving) pressEl = e.target.closest(".tile");
    draw();
  });
  root.addEventListener("pointermove", e => {
    if (fingers.has(e.pointerId)) fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pinch) {
      if (!fingers.has(e.pointerId)) return;
      const s = spread(), was = z; z = zt = Math.max(ZMIN, Math.min(ZMAX, pinch.z * s.d / pinch.d));
      cam.x -= (s.x - pinch.x) / was; cam.y -= (s.y - pinch.y) / was; pinch.x = s.x; pinch.y = s.y; Footage.hold(); draw(); return;
    }
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) < (drag.touch ? 10 : 6)) return;   // hysteresis before it counts as a drag
    if (!drag.moved) { drag.moved = true; root.classList.add("dragging"); label.hidden = true; pressEl = null; }
    cam.x = drag.cam.x - dx / z; cam.y = drag.cam.y - dy / z; Footage.hold();
    drag.hist.push({ x: e.clientX, y: e.clientY, t: e.timeStamp }); if (drag.hist.length > 6) drag.hist.shift();
    draw();
  });
  const end = e => {
    const mine = fingers.delete(e.pointerId);
    if (pinch) {
      if (!mine) return;
      // the finger that stays drags on from where it is
      const [[id, at]] = fingers; pinch = null; drag = { id, ...at, cam: { ...cam }, moved: true, stop: false, touch: true, hist: [{ ...at, t: e.timeStamp }] }; draw(); return;
    }
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag, pressed = pressEl; drag = null; pressEl = null; root.classList.remove("dragging");
    if (d.moved) {
      // release speed over the last ~80 ms; project where it would coast to, settle on the cover nearest that point
      const now = e.timeStamp, hs = d.hist.filter(p => now - p.t < 80), a = hs[0], b = hs[hs.length - 1];
      const v = a && b && b.t > a.t ? { x: -(b.x - a.x) / (b.t - a.t) / z, y: -(b.y - a.y) / (b.t - a.t) / z } : { x: 0, y: 0 };
      const f = DECEL / (1 - DECEL);
      vel = v; moveTo(snapTarget({ x: cam.x + v.x * f, y: cam.y + v.y * f }), true);
    } else if (d.stop) {
      moveTo(snapTarget(cam));                                      // stopped mid-glide: settle where it is
    } else if (e.type === "pointerup") {
      const t = document.elementFromPoint(e.clientX, e.clientY)?.closest(".tile") || pressed;
      // a cover can show up more than once (the wrap repeats the list); glide to the one that was clicked
      if (t) { picked = { id: t.dataset.id, i: t.ci, j: t.cj }; openPanel(t.dataset.id); }
    }
    draw();
  };
  root.addEventListener("pointerup", end);
  root.addEventListener("pointercancel", end);
  // scrolling zooms (in toward one cover, out to the globe); sideways scrolling and Shift+scroll still pan
  function zoomTo(v) {
    zt = Math.max(ZMIN, Math.min(ZMAX, v));
    if (still.matches) { z = zt; draw(); } else kick();
  }
  for (const k of ["gesturestart", "gesturechange"]) root.addEventListener(k, e => e.preventDefault());      // Safari would zoom the page as well
  root.addEventListener("wheel", e => {
    e.preventDefault();
    const k = e.deltaMode === 1 ? 32 : e.deltaMode === 2 ? vh : 1;
    if (e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) {
      target = null; vel = { x: 0, y: 0 };
      cam.x += (e.deltaX || e.deltaY) * k / z; draw();
      clearTimeout(wheelT); wheelT = setTimeout(() => moveTo(snapTarget(cam)), 140);
      return;
    }
    zoomTo(zt * Math.exp(-e.deltaY * k * (e.ctrlKey ? .01 : .0015)));   // ctrlKey = trackpad pinch
  }, { passive: false });
  root.addEventListener("keydown", e => {
    if (typing(e.target) && e.target !== root) return;
    const step = { ArrowLeft: [-px, 0], ArrowRight: [px, 0], ArrowUp: [-px / 2, -py], ArrowDown: [px / 2, py] }[e.key];
    if (step && !(ui.sel || ui.isNew)) {
      e.preventDefault(); root.classList.add("kbd"); const from = target || cam;
      moveTo(snapTarget({ x: from.x + step[0], y: from.y + step[1] }), true);
    } else if (e.key === "Enter" && centerEl) { e.preventDefault(); openPanel(centerEl.dataset.id); }
    else if ((e.key === "+" || e.key === "=") && !e.ctrlKey && !e.metaKey) { e.preventDefault(); zoomTo(zt * 1.25); }
    else if (e.key === "-" && !e.ctrlKey && !e.metaKey) { e.preventDefault(); zoomTo(zt / 1.25); }
    else if (e.key === "0" && !e.ctrlKey && !e.metaKey) { e.preventDefault(); zoomTo(1); }
  });
  new ResizeObserver(() => {
    const ow = vw, oh = vh, otw = TW; measure();
    if (!ow) return;
    geometry();
    if (TW !== otw) { if (list.length) centerOn(Math.max(0, list.findIndex(i => i.id === (ui.sel || centerEl?.dataset.id))), false); return; }
    cam.x -= (vw - ow) / 2; cam.y -= (vh - oh) / 2;              // keep the same cover in the middle
    if (target) { target.x -= (vw - ow) / 2; target.y -= (vh - oh) / 2; }
    draw();
  }).observe(root);
  still.addEventListener("change", draw);

  function focus(id) {
    const p = picked; picked = null;
    if (p && p.id === id) { moveTo(camFor(cellXY(p.i, p.j))); return; }
    const k = list.findIndex(i => i.id === id); if (k >= 0) centerOn(k, true);
  }
  return { set, draw, focus, reveal,
           stayAt: id => { stay = id; },         // the next list (after a delete) opens here, not back at the first cover
           reset: () => { placed = false; } };
})();

/* ---------- side panel ---------- */
// five stars in halves: click, or arrow keys; clicking the same rating again (or Delete) takes it away
function starsEl(item, f) {
  const fillEl = h("i", { textContent: "★★★★★" }), text = h("small"), box = h("span", { className: "stars-in" }, "★★★★★", fillEl), el = h("div", { className: "stars", tabIndex: 0, role: "slider", ariaLabel: f.label, ariaValueMin: "0", ariaValueMax: "5" }, box, text);
  const draw = v => { fillEl.style.width = (v || 0) * 20 + "%"; };
  const set = v => {
    v = Math.max(0, Math.min(5, v)); if (v) item[f.k] = v; else delete item[f.k];
    show(); if (!ui.isNew) { persist(); render(); }
  };
  const show = () => { const v = item[f.k] || 0; draw(v); text.textContent = v ? `${v} of 5` : "Not rated"; el.ariaValueNow = String(v); el.ariaValueText = text.textContent; };
  const at = e => { const r = box.getBoundingClientRect(); return Math.max(.5, Math.min(5, Math.ceil((e.clientX - r.left) / r.width * 10) / 2)); };
  box.addEventListener("pointermove", e => { if (e.pointerType === "mouse") draw(at(e)); });
  box.addEventListener("pointerleave", () => draw(item[f.k]));
  box.addEventListener("click", e => { const v = at(e); set(v === item[f.k] ? 0 : v); });
  el.addEventListener("keydown", e => {
    const v = item[f.k] || 0, to = { ArrowRight: v + .5, ArrowUp: v + .5, ArrowLeft: v - .5, ArrowDown: v - .5, Home: .5, End: 5, Delete: 0, Backspace: 0 }[e.key];
    if (to !== undefined) { e.preventDefault(); e.stopPropagation(); set(to); }
  });
  show(); return el;
}
/* Tags: the same word in another case is the same tag, written the way it was first. */
const tagsOf = i => String(i.tags || "").split(/\s*[,;]\s*/).filter(Boolean);
const allTags = () => [...new Set(Object.keys(COLLECTIONS).flatMap(c => lib[c].flatMap(tagsOf)))].sort(byName);
function setTags(item, list, known = allTags()) {
  const was = new Map(known.map(t => [t.toLowerCase(), t])), out = new Map();
  for (const t of list.flatMap(t => String(t).split(/[,;\n]/)).map(t => t.trim().replace(/\s+/g, " ").slice(0, 40)).filter(Boolean)) { const k = t.toLowerCase(); if (!out.has(k)) out.set(k, was.get(k) || t); }
  if (out.size) item.tags = [...out.values()].join(", "); else delete item.tags;
}
const drawTagList = () => $("tag-list").replaceChildren(...allTags().map(t => h("option", { value: t })));
// Enter or a comma adds what's typed, Backspace in the empty box takes the last one off
function tagsEl(item, f) {
  const box = h("div", { className: "tags" }), input = h("input", { placeholder: "Add a tag", maxLength: 200, autocomplete: "off" });
  input.setAttribute("aria-label", "Add a tag"); input.setAttribute("list", "tag-list"); drawTagList();
  const change = list => { setTags(item, list); draw(); drawTagList(); if (lib[ui.col].includes(item)) { persist(); render(); } };
  const draw = () => { for (const e of box.querySelectorAll(".tag-chip")) e.remove(); box.prepend(...tagsOf(item).map(t => {
    const x = h("button", { type: "button", textContent: "×", onclick: () => { change(tagsOf(item).filter(o => o !== t)); input.focus(); } }); x.setAttribute("aria-label", `Remove the tag ${t}`);
    return h("span", { className: "tag-chip" }, h("span", { textContent: t }), x); })); };
  const add = () => { const v = input.value; if (!v.trim()) { input.value = ""; return; } input.value = ""; change([...tagsOf(item), v]); };
  input.addEventListener("keydown", e => {
    if (e.isComposing) return;
    if (e.key === "Enter" && input.value.trim()) { e.preventDefault(); add(); }
    else if (e.key === "Backspace" && !input.value && tagsOf(item).length) { e.preventDefault(); change(tagsOf(item).slice(0, -1)); }
  });
  input.addEventListener("input", () => { if (/[,;]/.test(input.value)) add(); });
  input.addEventListener("blur", add);
  box.append(input); draw();
  return h("div", { className: "field wide" }, h("span", { textContent: f.label }), box);
}
function fieldEl(f, item) {
  const cur = shownCur(item), v = (MONEY.has(f.k) ? amountIn(item, f.k, cur) : item[f.k]) ?? (known(item[f.k]) ? item[f.k] : "") ?? "";
  let input;
  if (f.options) input = h("select", { name: f.k }, ...[...f.options, ...(v && !f.options.includes(v) ? [v] : [])].map(o => h("option", { value: o, textContent: f.labels?.[o] ?? (o || "—"), selected: o === v })));
  else if (f.type === "stars") return h("div", { className: "field" }, h("span", { textContent: f.label }), starsEl(item, f));
  else if (f.type === "tags") return tagsEl(item, f);
  else if (f.type === "textarea") input = h("textarea", { name: f.k, value: v, rows: 4 });
  else input = h("input", { name: f.k, value: v, type: f.type || "text", max: f.max, step: f.step ? f.step : MONEY.has(f.k) ? (cur === "JPY" ? "1" : "0.01") : undefined, min: f.type === "number" ? "0" : undefined });
  if (f.list) input.setAttribute("list", f.list);
  if (f.k === "title") input.placeholder = "Required";
  const extra = [];
  if (f.k === "target" && reached(item)) extra.push(h("small", { className: "note good", textContent: `✓ The current value (${money(amountIn(item, "value", ui.money.cur), ui.money.cur)}) is at or below your target.` }));
  if (f.k === "target" && !known(item.value) && (ui.col === "games" || ui.col === "consoles")) extra.push(h("small", { className: "note", textContent: "Needs a current value to watch: from a PriceCharting export, a barcode lookup with a PriceCharting token, or typed in." }));
  if (f.k === "soldFor") extra.push(h("small", { className: "note made", textContent: madeText(item) }));
  if (f.k === item.check) { input.classList.add("check"); extra.push(h("small", { className: "note warn", textContent: "⚠ " + CHECK_TEXT[item.check] })); }
  return h("label", { className: "field" + (f.wide ? " wide" : "") }, h("span", { textContent: f.label + (MONEY.has(f.k) ? ` (${cur})` : "") }), input, ...extra);
}

const madeText = i => { const cur = shownCur(i), m = madeIn(i, cur); return m !== undefined ? `${m < 0 ? "Loss" : "Profit"} ${money(Math.abs(m), cur)}${known(i.soldCosts) ? " after costs" : ""}` : known(i.soldFor) ? "Enter what you paid to see the profit" : ""; };
// the item's fields, and with more than one collection, which one it's in
function panelFields(item) {
  const all = fieldsFor(item), out = all.filter(f => !f.fact).map(f => fieldEl(f, item)), facts = scoreEls(item);
  $("panel-scores").replaceChildren(...facts); $("panel-scores").hidden = !facts.length;       // right under the title
  if (lib.lists.length && isOwned(item)) out.splice(1, 0, h("label", { className: "field wide" }, h("span", { textContent: "Collection" }),
    h("select", { name: "in-list" }, h("option", { value: "", textContent: "None" }), ...lib.lists.map(l => h("option", { value: l.id, textContent: l.name, selected: l.id === listOf(item) })))));
  if (ui.isNew) out.splice(1, 0, h("div", { id: "twin", className: "twin", hidden: true, role: "status" }));
  return out;
}
/* While something new is typed in: what's here already by that name (or barcode). same: as far as both say, the very same
   copy; otherwise another version of it. Adding it anyway is fine, so this only says so. */
const plainTitle = t => fold(t).replace(/[^\p{L}\p{N}]+/gu, " ").trim().split(" ").filter(w => w && w !== "version").map(w => ROMAN[w] || w).join("");
function twinsOf(colKey, item) {
  const name = plainTitle(item.title), code = i => cleanCode(i.barcode || i.isbn || ""), mine = code(item), k = { games: "platform", consoles: "manufacturer", movies: "format", music: "artist", books: "author", comics: "author" }[colKey], vol = i => String(i.number ?? "").trim().toLowerCase();
  const agree = (a, b) => !a || !b || fold(a) === fold(b);
  return lib[colKey].flatMap(i => {
    if (i === item || i.sold) return [];
    if (mine && code(i) === mine) return [{ i, same: true }];
    if (!name || plainTitle(i.title) !== name) return [];
    if (["consoles", "books", "music", "comics"].includes(colKey) && !agree(i[k], item[k])) return [];             // another book by that name
    if (colKey === "comics" && vol(i) !== vol(item)) return vol(i) && vol(item) ? [] : [{ i, same: false }];        // another volume is another comic
    if (colKey === "movies" && i.year && item.year && Math.abs(i.year - item.year) > 1) return [];                 // a remake
    return [{ i, same: agree(i[k], item[k]) && agree(i.season, item.season) && (colKey !== "music" || agree(i.format, item.format) && agree(i.catno, item.catno)) && sameEdition(i, item) && sameRegion(i, item) }];
  }).sort((a, b) => b.same - a.same);
}
function drawTwin() {
  const box = $("twin"), item = ui.draft; if (!ui.isNew || !item) return;
  const all = twinsOf(ui.col, item), same = all.filter(t => t.same), l = same.length ? same : all, wish = l.length && l.every(t => t.i.wish), one = COLLECTIONS[ui.col].one;
  const plainAdd = item.wish ? "Add to wishlist" : item.borrowed ? "Add to Loans" : item.sold ? "Add to Sold" : `Add ${one}`;
  $("create").textContent = same.length ? (item.wish ? "Add to wishlist anyway" : item.sold || item.borrowed ? plainAdd : wish ? `Add ${one} anyway` : "Add another copy") : plainAdd;
  if (!box) return; box.hidden = !l.length; if (!l.length) { box.replaceChildren(); return; }
  const what = i => [i.number && numberText(i), i.platform || i.format || i.manufacturer || i.author, i.catno, i.season && `season ${i.season}`, i.edition, i.region, i.condition].filter(Boolean).join(" · ") || i.title;
  const say = l.length && l.every(t => t.i.borrowed) ? "You've borrowed this" : wish ? (same.length ? "On your wishlist already" : "Another version is on your wishlist") : same.length ? "You already have this" : "You have another version of this";
  box.replaceChildren(h("span", { textContent: say + ":" }), ...l.slice(0, 3).map(({ i }) => h("button", { type: "button", className: "link", textContent: what(i), title: "Open it", onclick: () => { const shelf = i.wish ? "wish" : i.borrowed ? "loans" : "owned"; if (ui.shelf !== shelf || !inList(i)) showShelf(shelf, "all"); openPanel(i.id); } })),
    l.length > 3 ? `and ${l.length - 3} more` : "", wish && !item.wish && same.length ? h("small", { textContent: "“I bought it” moves it to your collection." }) : "");
}
function openPanel(id, isNew) {
  if (Themes.draft !== undefined) return;      // the theme sheet has that side of the window
  const col = COLLECTIONS[ui.col]; flushEdit(); dropDraft();
  ui.sel = isNew ? null : id; ui.isNew = !!isNew;
  ui.draft = isNew ? { id: uid(), title: "", added: today(), ...newHere() } : null;
  const item = isNew ? ui.draft : items().find(i => i.id === id);
  if (!item) return closePanel();
  $("panel-title").textContent = isNew ? `New ${col.one}` : item.title || "Untitled";
  $("fields").replaceChildren(...panelFields(item));
  footButtons(item);
  drawCover(item);
  $("photo-clear").hidden = !item.cover; Photos.draw();
  $("add-many").hidden = $("scan-many-btn").hidden = !isNew;
  for (const [site, cols] of [["bluray", ["movies"]], ["hltb", ["games"]], ["discogs", ["music"]], ["pricecharting", ["games", "consoles", "comics"]]]) $("search-on").querySelector(`[data-site="${site}"]`).hidden = !cols.includes(ui.col);
  $("delete").hidden = isNew; $("delete").classList.remove("armed"); $("delete").textContent = "Delete";
  $("create").hidden = !isNew; drawTwin();
  $("saved").textContent = "";
  if (isNew || id !== openPanel.last) { $("panel-body").scrollTop = 0; $("lookup-results").replaceChildren(); $("lookup-note").textContent = ""; }   // each item starts at the top (title first)
  openPanel.last = isNew ? null : id;
  const p = $("panel"); p.inert = false; p.classList.add("open");
  render();
  if (isNew) setTimeout(() => $("form").elements.title.focus(), 60);
  else if (ui.view === "wall") Wall.focus(id);
  else document.querySelector(`[data-id="${CSS.escape(id)}"]`)?.scrollIntoView({ block: "nearest", behavior: "smooth" });
}
function footButtons(item) {
  const on = (id, yes) => { $(id).hidden = ui.isNew || !yes; };
  on("got-it", item.wish || item.borrowed); on("sell", isOwned(item)); on("unsell", item.sold); on("lend", isOwned(item) && !isLent(item)); on("returned", onLoan(item)); queueButton(item);
  $("returned").textContent = item.borrowed ? "I gave it back" : "It's back"; $("returned").title = item.borrowed ? "Takes it out of Hakobune" : "";
}
function queueButton(item) {
  $("queue").hidden = ui.isNew || !isOwned(item) || !FLOW[ui.col] || !!item.status && !waiting(item); $("queue").textContent = item.next ? "Remove from Up next" : "Add to Up next";
}
function dropDraft() {                            // a new item that was never added: its picture goes too
  if (ui.isNew && ui.draft) dropFiles(picturesOf(ui.draft));
}
function dropFiles(names) { for (const n of names) { Store.delCover(n).catch(() => {}); dropCopies(n); } }
function closePanel() {
  const back = ui.sel; flushEdit(); dropDraft();
  ui.sel = null; ui.isNew = false; ui.draft = null;
  const p = $("panel"); p.classList.remove("open"); p.inert = true;
  render();
  if (back && ui.view === "wall") $("wall").focus({ preventScroll: true });
  else if (back) document.querySelector(`[data-id="${CSS.escape(back)}"]`)?.focus({ preventScroll: true });
}
const current = () => ui.isNew ? ui.draft : lib[ui.col].find(i => i.id === ui.sel);   // not items(): it may just have moved to another collection

function readField(f, el) {
  const raw = el.value.trim();
  if (raw === "") return undefined;
  return f.type === "number" ? Number(raw) : raw;
}

let editTimer = 0, editNow = null;
// typing is saved a moment after the last key; leaving the panel or the window saves it at once
function flushEdit() { if (!editNow) return; clearTimeout(editTimer); const run = editNow; editNow = null; run(); }
addEventListener("blur", flushEdit); addEventListener("pagehide", flushEdit);
$("form").addEventListener("input", e => {
  if (e.target.name === "in-list") {
    const item = current(); if (!item) return;
    const from = listName(listOf(item)); putIn(item, e.target.value); if (ui.isNew) return;
    persist(); render(); toast(e.target.value ? `${item.title} is now in ${listName(e.target.value)}` : `${item.title} is out of ${from}, and still in Collection`); return;
  }
  const f = COLLECTIONS[ui.col].fields.find(x => x.k === e.target.name), item = current();
  if (!f || !item) return;
  const v = readField(f, e.target);
  if (v === undefined) delete item[f.k]; else item[f.k] = v;
  if (f.k === "title") delete item.example;                          // renamed: it's yours now, so exports include it and "Remove examples" leaves it
  if (MONEY.has(f.k)) { if (v === undefined) delete item[f.k + "Cur"]; else item[f.k + "Cur"] = shownCur(item); }   // typed in the currency shown
  if (item.sold && MONEY.has(f.k)) { const m = $("fields").querySelector(".made"); if (m) m.textContent = madeText(item); }
  if (f.k === "value") item.valueAuto = false;                       // typed by hand: an import won't overwrite it
  if (f.k === "keepCur") { if (ui.isNew) { refreshPanel(item); return; } clearTimeout(editTimer); editNow = null; persist(); openPanel(item.id); return; }
  if (f.k === item.check && v && v !== "Unknown") { delete item.check; e.target.classList.remove("check"); e.target.closest(".field").querySelector(".warn")?.remove(); }
  e.target.closest(".field").classList.toggle("invalid", f.required && !v);
  if (f.k === "title") $("panel-title").textContent = v || (ui.isNew ? `New ${COLLECTIONS[ui.col].one}` : "Untitled");
  if (ui.isNew) { drawTwin(); return; }      // a new item is kept only once it's added
  if (!item.title) { $("saved").textContent = "A title is needed"; return; }
  $("saved").textContent = "Saving…";
  clearTimeout(editTimer); const title = f.k === "title" || editNow?.title;
  editNow = async () => { persist(); queueButton(item); if (title && hasPoster(item)) { await redrawPoster(item); persist(); } render(); }; editNow.title = title;
  editTimer = setTimeout(flushEdit, 350);
});

// another film's number: the ratings go with it, and those of the right one are fetched
$("form").addEventListener("change", async e => {
  const item = current(); if (e.target.name !== "imdbId" || !item) return;
  const id = item.imdbId; for (const k of SCORES) { delete item[k]; if (item.filled) delete item.filled[k]; }
  const r = /^tt\d+$/.test(id || "") ? await askRatings(item) : null; if (item.imdbId !== id) return;
  putRatings(item, r); if (current() === item) refreshPanel(item); if (lib.movies.includes(item)) { persist(); render(); }
});

$("form").addEventListener("submit", e => {
  e.preventDefault();
  if (!ui.isNew) return;
  const item = ui.draft;
  if (!item.title) { const t = $("form").elements.title; t.closest(".field").classList.add("invalid"); t.focus(); return; }
  lib[ui.col].push(item);
  persist(); toast(item.wish ? `Added ${item.title} to the wishlist` : item.sold ? `Added ${item.title} to Sold` : item.borrowed ? `Added ${item.title} to Loans` : `Added ${item.title}`);
  ui.isNew = false; openPanel.last = item.id; openPanel(item.id);
  // the cover and details, unless a lookup or a photo already brought them
  if (ui.auto && !item.cover && !item.filled) lookupItem(item, ui.col, true);
});

$("photo").addEventListener("change", async e => {
  const file = e.target.files[0], item = current(); e.target.value = "";
  if (!file || !item) return;
  try {
    await setCover(item, await shrink(file)); delete item.example; delete item.foundCover; $("photo-clear").hidden = false;
    drawCover(item);
    if (!ui.isNew) { await persist(); render(); }
  } catch (err) { toast("Couldn't use that picture: " + err, true); }
});
$("photo-clear").addEventListener("click", async () => {
  const item = current(); if (!item || !item.cover) return;
  const name = item.cover; delete item.cover; delete item.shape; delete item.foundCover; delete item.coverFrom; $("photo-clear").hidden = true;
  drawCover(item);
  if (!ui.isNew) { await persist(); render(); await Store.delCover(name).catch(() => {}); dropCopies(name); }
});

/* Photos of the item itself, next to its cover: the back, the disc, a torn corner. Files in covers/ like the covers, named
   in item.photos, in the order they were added. A click opens one large; from there it can become the cover (a copy of
   it: the photo stays, and a cover of your own that it replaces joins the photos). */
const PHOTO_KINDS = { games: ["Box", "Disc or cartridge", "Manual", "Poster", "Map", "Inserts", "Damage"], consoles: ["Console", "Box", "Controllers", "Cables", "Manual", "Serial number", "Damage"], movies: ["Case", "Slipcover", "Disc", "Booklet", "Poster", "Art cards", "Damage"],
  music: ["Sleeve", "Inner sleeve", "Disc", "Booklet", "Poster", "Inserts", "Damage"], books: ["Cover", "Dust jacket", "Spine", "Signature", "Map", "Poster", "Damage"], comics: ["Cover", "Back", "Spine", "Obi", "Signature", "Poster", "Art cards", "Damage"] };
const kindOf = (i, name) => i?.photoKinds?.[name] || "";       // item.photoKinds: { file name: what it's a photo of }
const kindsOf = i => { const l = [...new Set((Array.isArray(i?.photos) ? i.photos : []).map(n => kindOf(i, n)).filter(Boolean))], at = k => { const n = PHOTO_KINDS[ui.col].indexOf(k); return n < 0 ? 99 : n; }; return l.sort((a, b) => at(a) - at(b) || byName(a, b)); };
function setKind(i, name, kind) { const k = { ...i.photoKinds }; kind = String(kind || "").replace(/[:;\s]+/g, " ").trim().slice(0, 30); if (kind) k[name] = kind; else delete k[name]; if (Object.keys(k).length) i.photoKinds = k; else delete i.photoKinds; }
const Photos = (() => {
  const dlg = $("shot"), strip = $("shots"), pic = $("shot-img"); let item = null, at = 0, n = 0;
  // in the order they're shown: by what they're of, then as added
  const inOrder = i => { const l = i && Array.isArray(i.photos) ? i.photos : [], ks = kindsOf(i); return ks.length ? [...l].sort((a, b) => rank(ks, kindOf(i, a)) - rank(ks, kindOf(i, b))) : l; };
  const rank = (ks, k) => k ? ks.indexOf(k) : 999, all = () => inOrder(item);
  const inLib = i => Object.keys(COLLECTIONS).some(c => lib[c].includes(i)), kept = i => i === ui.draft || inLib(i);
  async function keepIt(i) { if (inLib(i)) { await persist(); render(); } if (current() === i) draw(); }
  function draw() {
    const i = current(), list = inOrder(i), sig = (i?.id || "") + list.map(n => n + kindOf(i, n)).join("|"); $("shots-n").textContent = list.length ? ` (${list.length})` : "";
    if (strip.dataset.sig === sig) return; strip.dataset.sig = sig; strip.hidden = !list.length;
    const ks = kindsOf(i), groups = [...ks, ""].map(kind => [kind, list.filter(n => kindOf(i, n) === kind)]).filter(g => g[1].length);
    strip.replaceChildren(...groups.map(([kind, names]) => h("div", { className: "shot-group" }, ks.length ? h("span", { textContent: kind || "Other" }) : "", h("div", {}, ...names.map(name => {
      const b = h("button", { type: "button", title: kind || "Open", onclick: () => open(i, name) }); b.setAttribute("aria-label", `${kind || "Photo"}, ${list.indexOf(name) + 1} of ${list.length}`);
      copyURL(name, true, "").then(u => { if (u) b.append(h("img", { src: u, alt: "", draggable: false })); }); return b;
    })))));
  }
  async function add(files) {
    const i = current(); if (!i || !files.length) return; let bad = 0, done = 0, first = "";
    for (const f of files) {
      if (files.length > 1) toast(`Adding photo ${done + bad + 1} of ${files.length}…`);
      try {
        const bytes = await shrink(f, 1800), name = `${i.id}-p${Date.now().toString(36)}${(n++ % 1296).toString(36)}.${bytes.ext}`;
        await Store.putCover(name, bytes); if (!kept(i)) { dropFiles([name]); return; }                       // deleted or left meanwhile
        i.photos = [...(Array.isArray(i.photos) ? i.photos : []), name]; delete i.example; first ||= name; done++; if (current() === i) draw();
      } catch (e) { bad++; }
    }
    await keepIt(i); toast([done && `Added ${done} photo${done === 1 ? "" : "s"}`, bad && `${bad} couldn't be read as a picture`].filter(Boolean).join(" · "), bad > 0, done ? { label: "Say what's on " + (done === 1 ? "it" : "them"), run: () => { if (current() === i && i.photos?.includes(first)) open(i, first); } } : undefined);
  }
  function open(i, name) { item = i; at = Math.max(0, all().indexOf(name)); if (!dlg.open) dlg.showModal(); show(); }
  function disarm() { const b = $("shot-remove"); clearTimeout(b.t); b.classList.remove("armed"); b.textContent = "Remove"; }
  async function show() {
    const list = all(); if (!list.length) { dlg.close(); return; }
    at = (at + list.length) % list.length; disarm(); $("shot-title").textContent = item.title || "Photo"; $("shot-n").textContent = list.length > 1 ? `${at + 1} of ${list.length}` : "";
    $("shot-prev").hidden = $("shot-next").hidden = list.length < 2; $("shot-cover").disabled = item.coverFrom === list[at] && !!item.cover; $("shot-cover").textContent = $("shot-cover").disabled ? "This is the cover" : "Use as cover";
    const name = list[at], kind = kindOf(item, name), own = PHOTO_KINDS[ui.col], used = Object.keys(COLLECTIONS).flatMap(c => lib[c].flatMap(i => Object.values(i.photoKinds || {}))), more = [...new Set([...used, kind])].filter(k => k && !own.includes(k)).sort(byName).slice(0, 12);
    const focus = $("shot-kinds").contains(document.activeElement);
    $("shot-kinds").replaceChildren(...[...own, ...more].map(k => h("button", { type: "button", className: "btn small quiet", textContent: k, ariaPressed: String(k === kind), onclick: () => label(k === kind ? "" : k) })));
    if (focus) ($("shot-kinds").querySelector(`[aria-pressed="true"]`) || $("shot-kinds").firstChild).focus();
    const u = await coverURL(name); if (all()[at] === name) { pic.alt = `Photo ${at + 1} of ${item.title || "this item"}`; if (u) pic.src = u; else pic.removeAttribute("src"); }
  }
  const step = by => { at += by; show(); };
  async function label(kind) { const i = item, name = all()[at]; if (!name) return; setKind(i, name, kind); at = all().indexOf(name); show(); await keepIt(i); }
  async function asCover() {
    const i = item, name = all()[at], buf = await Store.getCover(name).catch(() => null); if (!buf) { toast("Couldn't read that photo", true); return; }
    try {
      const bytes = await shrink(new Blob([buf])), old = i.cover, own = old && !i.foundCover && !i.coverFrom && !hasPoster(i);
      if (own) delete i.cover;                                            // setCover deletes the file it replaces: not this one
      try { await setCover(i, bytes); } catch (e) { if (own) i.cover = old; throw e; }
      if (own) i.photos = [...i.photos, old]; i.coverFrom = name; delete i.foundCover; delete i.example;
    } catch (e) { toast("Couldn't use that photo: " + (e.message || e), true); return; }
    if (current() === i) { drawCover(i); $("photo-clear").hidden = false; } await keepIt(i); if (dlg.open) show();
  }
  async function remove() {
    const b = $("shot-remove"); if (!b.classList.contains("armed")) { b.classList.add("armed"); b.textContent = "Click again to remove"; b.t = setTimeout(disarm, 3000); return; }
    const i = item, name = all()[at]; i.photos = i.photos.filter(x => x !== name); if (!i.photos.length) delete i.photos; if (i.coverFrom === name) delete i.coverFrom; setKind(i, name, "");
    await keepIt(i); dropFiles([name]); show();
  }
  $("shots-add").addEventListener("change", e => { const f = [...e.target.files]; e.target.value = ""; add(f); });
  $("shot-prev").addEventListener("click", () => step(-1)); $("shot-next").addEventListener("click", () => step(1)); $("shot-cover").addEventListener("click", asCover); $("shot-remove").addEventListener("click", remove);
  $("shot-kind-form").addEventListener("submit", e => { e.preventDefault(); const t = $("shot-kind").value.trim(); if (!t) return; $("shot-kind").value = ""; label(PHOTO_KINDS[ui.col].find(k => k.toLowerCase() === t.toLowerCase()) || t); });
  dlg.addEventListener("keydown", e => { if (e.target.matches("input")) return; const by = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (by && all().length > 1) { e.preventDefault(); step(by); } });
  dlg.addEventListener("close", () => { disarm(); $("shot-kind").value = ""; pic.removeAttribute("src"); item = null; });
  return { draw, add };
})();
const drawCover = item => $("cover-preview").replaceWith(Object.assign(coverEl(item, true), { id: "cover-preview", className: "cover big" }));

// Delete asks twice by itself (the button turns red for 3 s) instead of a dialog
$("delete").addEventListener("click", async () => {
  const b = $("delete"), item = current(); if (!item) return;
  if (!b.classList.contains("armed")) {
    b.classList.add("armed"); b.textContent = "Click again to delete";
    clearTimeout(b.t); b.t = setTimeout(() => { b.classList.remove("armed"); b.textContent = "Delete"; }, 3000); return;
  }
  const shown = visible(), at = shown.findIndex(i => i.id === item.id);
  Wall.stayAt((shown[at + 1] || shown[at - 1])?.id);
  flushEdit(); Trash.take(ui.col, [item]);
  closePanel(); await persist();
  Trash.said(`Deleted ${item.title || "item"}`);
});
$("close").addEventListener("click", closePanel);

/* ---------- bar, collection and keys ---------- */
// before 0.12.0 comics and manga were a format of Books
const isComic = i => i.format === "Comic / manga";
$("empty-move").addEventListener("click", async () => {
  const gone = lib.books.filter(isComic), was = { books: lib.books, next: new Map(lib.books.map(i => [i, i.next])), items: new Map(gone.map(i => [i, { ...i }])) };
  for (const i of gone) { const v = volumeOf(i); delete i.format; delete i.next; if (v.num && !i.number) { i.number = v.num; i.series ||= v.name; } }
  const out = new Set(gone); lib.books = lib.books.filter(i => !out.has(i)); lib.comics.push(...gone); renumber(queue("books")); await persist(); render();
  toast(`Moved ${gone.length} from Books`, false, { label: "Undo", run: async () => {
    lib.comics = lib.comics.filter(i => !out.has(i)); for (const [i, o] of was.items) { for (const k of Object.keys(i)) delete i[k]; Object.assign(i, o); }
    const here = new Set(lib.books), back = was.books.filter(i => here.has(i) || out.has(i)), before = new Set(was.books); lib.books = [...back, ...lib.books.filter(i => !before.has(i))]; renumber(queue("books")); if (ui.sel && !current()) closePanel(); await persist(); render();
  } });
});
const startAdd = () => openPanel(null, true);
$("add").addEventListener("click", startAdd);
$("empty-add").addEventListener("click", e => { if (e.currentTarget.dataset.act === "clear") { $("q").value = ui.q = ""; delete ui.show[ui.col]; render(); } else startAdd(); });
for (const b of document.querySelectorAll(".tabs button")) b.addEventListener("click", () => {
  if (ui.col === b.dataset.col) return;
  if (ui.sel || ui.isNew) closePanel();
  // switching collection is instant: the new covers replace the old ones in place, no fade
  ui.col = b.dataset.col; ui.picked.clear(); bulkUndo = null; $("q").value = ui.q = ""; keepUi(); Wall.reset(); render(); $("main").scrollTop = 0;
});
// switching view (Wall, Grid, List, Stats) is instant too, and each view keeps its place
for (const b of document.querySelectorAll(".seg button[data-view]")) b.addEventListener("click", () => {
  if (ui.view === b.dataset.view) return;
  ui.view = b.dataset.view; keepUi(); render();
});
$("q").addEventListener("input", e => { ui.q = e.target.value; render(); });
$("list-head").addEventListener("click", e => {
  const k = e.target.closest("th")?.dataset.k; if (!k) return;
  ui.dir[sortId()] = sortKey() === k ? -dirOf(k) : ["rating", "hours", "soldOn", "soldFor", "made"].includes(k) ? -1 : 1; ui.sort[sortId()] = k; keepUi(); render();
});
$("main").addEventListener("click", e => { const t = e.target.closest("[data-id]"); if (t && !t.classList.contains("tile")) openPanel(t.dataset.id); });
$("list-body").addEventListener("keydown", e => { if (e.key === "Enter" && e.target.dataset.id) openPanel(e.target.dataset.id); });

const typing = el => el && (el.matches("input, textarea, select") || el.isContentEditable);
document.addEventListener("keydown", e => {
  const mod = e.ctrlKey || e.metaKey;
  if (document.querySelector("dialog[open]")) return;   // an open window handles its own keys (Esc closes it, not the panel behind)
  if (e.key === "Escape") {
    if (ListMenu.close() || Filter.close(true) || Sort.close(true) || Themes.close(true) || Themes.cancel()) e.preventDefault();
    else if (ui.sel || ui.isNew) { e.preventDefault(); closePanel(); }
    else if (!$("bulk").hidden) { e.preventDefault(); endBulk(); }
    else if (document.activeElement === $("q") && ui.q) { $("q").value = ui.q = ""; render(); }
    return;
  }
  if (mod && e.key.toLowerCase() === "n") { e.preventDefault(); startAdd(); return; }
  if (mod && e.key.toLowerCase() === "f") { e.preventDefault(); $("q").focus(); $("q").select(); return; }
  if (typing(document.activeElement)) return;
  if (mod && !e.shiftKey && e.key.toLowerCase() === "z" && Trash.full) { e.preventDefault(); $("toast").hidden = true; Trash.undo(); return; }
  if (e.key === "/") { e.preventDefault(); $("q").focus(); return; }
  // arrow keys step through the collection while the panel is open
  if (ui.sel && ["ArrowDown", "ArrowRight", "ArrowUp", "ArrowLeft"].includes(e.key)) {
    const list = visible(), i = list.findIndex(x => x.id === ui.sel);
    const next = list[i + (e.key === "ArrowDown" || e.key === "ArrowRight" ? 1 : -1)];
    if (next) { e.preventDefault(); openPanel(next.id); }
  }
});

/* ---------- appearance: a theme, put on by theme.js (the window's title bar follows) ---------- */
function applyTheme() {
  const t = Look.apply(ui, Themes.draft), de = document.documentElement, fx = t === "vhs" && ui.vhs.fx !== "off";
  de.classList.toggle("fx-light", fx && ui.vhs.fx === "light");
  de.classList.toggle("fx-full", fx && ui.vhs.fx !== "light");
  for (const k of ["noise", "hs", "scan", "stamp"]) de.classList.toggle("fx-" + k, fx && !!ui.vhs[k]);
  $("static-btn").setAttribute("aria-pressed", String(!!ui.vhs.noise)); $("static-btn").title = ui.vhs.noise ? "Turn the static off" : "Turn the static on";
  Themes.show(); $("vhs-opts").hidden = ui.theme !== "vhs";
  try { T?.window.getCurrentWindow().setTheme(t === "vhs" ? "light" : t); } catch (e) {}
  Footage.set(fx && !!ui.vhs.noise, fx && !!ui.vhs.hs, fx && !!ui.vhs.stamp); Wall.draw(); if (lib) bakeAhead(visible(), vhsLook());
}
const icon = name => { const b = h("span", {}); b.innerHTML = `<svg class="i" aria-hidden="true"><use href="#i-${name}"/></svg>`; return b.firstChild; };
/* Themes: the button in the toolbar opens a short menu, Settings → Themes shows them all as tiles, and one of your own is
   written as CSS in a sheet at the side. While it's being written the whole app wears it; closing the sheet puts the
   saved look back. */
const Themes = (() => {
  const btn = $("theme-btn"), menu = $("theme-menu"), sheet = $("theme-sheet"), css = $("sheet-css"), nameIn = $("sheet-name"), note = $("sheet-note");
  const own = id => ui.themes.find(t => t.id === id), cssOf = id => (Look.BUILT.find(t => t.id === id) || own(id) || Look.BUILT[0]).css, titleOf = id => Look.nameOf(cssOf(id)) || "My theme";
  const all = () => [...Look.BUILT, ...ui.themes].map(t => t.id);
  const self = { draft: undefined }; let editing = null, typing = 0;
  const thumb = id => {
    const b = h("span", {}); b.innerHTML = `<svg class="pv" viewBox="0 0 160 100" aria-hidden="true"><use href="#pv-app"/></svg>`;
    for (const [k, v] of Object.entries(Look.preview(cssOf(id)))) b.firstChild.style.setProperty(k, v); return b.firstChild;
  };
  // a theme from a file: checked as in the sheet, then worn
  self.bring = then => {
    const file = h("input", { type: "file", accept: ".css,text/css,.txt,text/plain", hidden: true }); document.body.append(file);
    file.addEventListener("cancel", () => file.remove());
    file.addEventListener("change", async () => {
      const f = file.files[0]; file.remove(); if (!f) return;
      const text = f.size > 1048576 ? " ".repeat(1048577) : await f.text(), problem = Look.read(text).problem; if (problem) { toast(`${f.name} can't be used: ${problem}`, true); return; }
      const css = Look.nameOf(text) ? text : Look.withName(text, f.name.replace(/\.[^.]*$/, "").slice(0, 40) || "My theme"), t = ui.themes.find(x => x.css === css) || { id: "own-" + uid(), css };
      if (!ui.themes.includes(t)) ui.themes.push(t); self.pick(t.id); self.show(); then?.(); toast(`Theme “${Look.nameOf(css)}” imported`);
    });
    file.click();
  };
  // the themes to choose from on the welcome page
  self.tiles = then => [...Look.BUILT, ...ui.themes].map(({ id }) => { const b = h("button", { type: "button", className: "tile-btn", onclick: () => { self.pick(id); then(); } }, thumb(id), h("span", { className: "menu-t", textContent: titleOf(id) })); b.setAttribute("role", "radio"); b.setAttribute("aria-checked", String((ui.theme || Look.BUILT[0].id) === id)); return h("div", { className: "theme-tile" }, b); });
  self.pick = id => { if (self.draft !== undefined) shut(); ui.theme = id; keepUi(); applyTheme(); };
  let drawn = "";
  self.show = () => {
    const sig = JSON.stringify([Look.night.matches, ui.themes]);
    if (sig !== drawn) {
      drawn = sig;
      $("theme-rows").replaceChildren(...all().map(id => { const b = h("button", { type: "button", className: "menu-row", dataset: { theme: id } }, thumb(id), h("span", { className: "menu-t", textContent: titleOf(id) }), icon("check")); b.setAttribute("role", "radio"); return b; }));
      $("theme-tiles").replaceChildren(...all().map(id => {
        const b = h("button", { type: "button", className: "tile-btn", dataset: { theme: id } }, thumb(id), h("span", { className: "menu-t", textContent: titleOf(id) })); b.setAttribute("role", "radio");
        const edit = own(id) && h("button", { type: "button", className: "mini", title: "Edit", ariaLabel: `Edit ${titleOf(id)}`, dataset: { edit: id } }, icon("edit")), bin = own(id) && h("button", { type: "button", className: "mini", title: "Remove", ariaLabel: `Remove ${titleOf(id)}`, dataset: { remove: id } }, icon("bin"));
        return h("div", { className: "theme-tile" }, b, edit, bin);
      }));
    }
    for (const b of document.querySelectorAll("[data-theme]")) if (b !== document.documentElement) b.setAttribute("aria-checked", String(b.dataset.theme === ui.theme));
  };
  // the menu under the toolbar button
  function open() {
    self.show(); menu.hidden = false; btn.setAttribute("aria-expanded", "true");
    const r = btn.getBoundingClientRect(); menu.style.top = r.bottom + 6 + "px"; menu.style.left = Math.max(8, Math.min(innerWidth - menu.offsetWidth - 8, r.right - menu.offsetWidth)) + "px"; menu.style.maxHeight = innerHeight - r.bottom - 16 + "px";
    (menu.querySelector('.theme-rows [aria-checked="true"]') || menu.querySelector("button")).focus();
  }
  self.close = back => { if (menu.hidden) return false; menu.hidden = true; btn.setAttribute("aria-expanded", "false"); if (back) btn.focus(); return true; };
  btn.addEventListener("click", () => menu.hidden ? open() : self.close());
  document.addEventListener("pointerdown", e => { if (!e.target.closest("#theme-menu, #theme-btn")) self.close(); });
  addEventListener("resize", () => self.close());
  menu.addEventListener("keydown", e => {
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); self.close(true); return; }
    const list = [...menu.querySelectorAll("button")], at = list.indexOf(document.activeElement), to = { ArrowDown: at + 1, ArrowUp: at - 1, ArrowRight: at + 1, ArrowLeft: at - 1, Home: 0, End: list.length - 1 }[e.key];
    if (to !== undefined) { e.preventDefault(); e.stopPropagation(); list[(to + list.length) % list.length].focus(); }
  });
  for (const box of [menu, $("sp-themes")]) box.addEventListener("click", e => {
    const b = e.target.closest("button"); if (!b) return;
    if (b.dataset.theme) self.pick(b.dataset.theme); else if (b.dataset.edit) edit(b.dataset.edit);
    else if (b.dataset.remove) {
      if (!b.classList.contains("armed")) { b.classList.add("armed"); b.textContent = "Remove?"; b.addEventListener("blur", () => setTimeout(() => { if (b.isConnected) { drawn = ""; self.show(); } }), { once: true }); return; }
      const id = b.dataset.remove; ui.themes = ui.themes.filter(t => t.id !== id); drawn = ""; self.pick(ui.theme === id ? Look.BUILT[0].id : ui.theme);
    }
  });
  $("theme-new").addEventListener("click", () => edit(null)); $("tiles-new").addEventListener("click", () => edit(null)); $("tiles-import").addEventListener("click", () => self.bring());
  $("theme-all").addEventListener("click", () => { self.close(); openSettings("themes"); });
  // the sheet
  function check() {
    const p = Look.read(css.value).problem; $("sheet-save").disabled = !!p; note.classList.toggle("warn", !!p);
    note.textContent = p || (Look.weak(css.value) ? "The text is hard to read on the background or the panels." : "Previewing in the app.");
    if (!p) note.classList.toggle("warn", Look.weak(css.value));
  }
  function edit(id) {
    self.close(); if (settings.open) settings.close(); if (ui.sel || ui.isNew) closePanel();
    editing = id; css.value = id ? own(id).css : Look.withName(cssOf(ui.theme), "My theme");      // a new one starts as a copy of the theme you're wearing
     nameIn.value = id ? titleOf(id) : ""; $("sheet-title").textContent = id ? "Edit theme" : "New theme";
    self.draft = css.value; sheet.inert = false; sheet.classList.add("open"); document.body.classList.add("sheet-open"); applyTheme(); check(); (id ? css : nameIn).focus(); css.setSelectionRange(0, 0); css.scrollTop = 0;
  }
  function shut() { clearTimeout(typing); self.draft = undefined; sheet.classList.remove("open"); sheet.inert = true; document.body.classList.remove("sheet-open"); }
  self.cancel = () => { if (self.draft === undefined) return false; shut(); applyTheme(); btn.focus(); return true; };
  css.addEventListener("input", () => {
    clearTimeout(typing); typing = setTimeout(() => {
      const n = Look.nameOf(css.value); if (n && n !== Look.nameOf(self.draft)) nameIn.value = n;      // a pasted theme brings its name
      self.draft = css.value; check(); if (!Look.read(css.value).problem) applyTheme();
    }, 200);
  });
  $("theme-form").addEventListener("submit", e => {
    e.preventDefault(); if (Look.read(css.value).problem) { check(); return; }
    const t = { id: editing || "own-" + uid(), css: Look.withName(css.value, nameIn.value.trim() || Look.nameOf(css.value) || "My theme") }, k = ui.themes.findIndex(x => x.id === t.id);
    if (k < 0) ui.themes.push(t); else ui.themes[k] = t; self.pick(t.id); toast("Theme saved"); btn.focus();
  });
  $("sheet-cancel").addEventListener("click", self.cancel); $("sheet-close").addEventListener("click", self.cancel);
  const PROMPT = `Write a custom theme for Hakobune, an app that catalogues a collection of games, consoles, movies, music and books. Ask me how it should look if I haven't said. Then return the theme as one CSS text in one code block, with nothing else in the block.

1. Start with a comment: /* @name: <Theme name> */
2. Then one :root block setting these tokens. Any CSS colour works; a token left out follows from the others.
- Surfaces: --background, --foreground, --card (panels and windows), --sidebar (the toolbar)
- Quiet text and fills: --muted, --muted-foreground, --accent (hover and selected), --border
- Buttons, links and lit corners: --primary (must be easy to read as text on --background and --card), --primary-foreground, --destructive, --success
- Headings and the selected tab's underline: --iris, a linear-gradient of colours that are each easy to read on --background, ending with the colour it starts with
- Charts: --chart-1 to --chart-5
- Shape and type: --radius (0px for square), --font-sans, --head (headings), --caps (small capitals)
- Light and texture: --lit (the glow of what's selected), --scan (the colour of the scanlines, transparent for none)
Only if I ask for a theme that follows the system: put the light colours in :root and the dark ones in a .dark block.
3. Optional rules after that, using only these selectors: .bar (toolbar), .tabs, .shelf, .seg (view buttons), .search, .btn, .btn.primary, .card, .cover, .list, .wall, .panel (details), .menu, .settings, .st-card (charts), .status (bottom line).

Rules: no @import, no image-set(), no backslash escapes, and url() only with a data: address. Don't change the size or position of .wall or anything in it. Text must be easy to read.`;
  const copy = async () => { try { await navigator.clipboard.writeText(PROMPT); toast("Prompt copied. Paste it into an AI chat, then paste the theme it writes into New theme."); } catch (e) { toast("Couldn't copy: " + (e.message || e), true); } };
  $("sheet-prompt").addEventListener("click", copy);
  // hidden: five quick taps on the mark in Settings, About put VHS on; any theme in the menu takes it off again
  let taps = 0, last = 0;
  $("about-mark").addEventListener("click", () => {
    const now = Date.now(); taps = now - last < 600 ? taps + 1 : 1; last = now;
    if (taps === 5) { taps = 0; self.pick("vhs"); toast("Be kind, rewind. The Theme button takes you back."); }
  });
  Look.night.addEventListener("change", () => applyTheme());
  return self;
})();
/* VHS footage: grain is a small canvas of random greys, redrawn about 20 times a second and stretched over the window,
   so it reads soft like tape noise; the date stamp is a camcorder's, bottom left. Both stop when switched off. */
const Footage = (() => {
  const c = $("ft-noise"), g = c.getContext("2d"), img = g.createImageData(c.width, c.height);
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  let grain = false, lines = false, raf = 0, clock = 0, moved = -1e3;
  const heads = [...document.querySelectorAll(".ft-hs i")];
  // it all holds still while the page scrolls or the Wall moves, so those get every frame
  const hold = () => { moved = performance.now(); };
  $("main").addEventListener("scroll", hold, { passive: true });
  // it fades out toward the middle, so the static sits at the edges. The fade is in the grain's own alpha: as a CSS mask
  // it was worked out over the whole window on every frame
  const fade = new Uint8Array(c.width * c.height).map((_, k) => {
    const x = ((k % c.width + .5) / c.width - .5) / .7, y = ((Math.floor(k / c.width) + .5) / c.height - .5) / .65;
    return 255 * Math.max(0, Math.min(1, (Math.hypot(x, y) - .35) / .65));
  });
  function paint() { const p = img.data; for (let i = 0; i < p.length; i += 4) { p[i] = p[i + 1] = p[i + 2] = 72 + Math.random() * 112 | 0; p[i + 3] = fade[i >> 2]; } g.putImageData(img, 0, 0); }
  // a timer, not every frame: the window has nothing to draw in between
  function loop() {
    if (!grain && !lines) { raf = 0; return; }
    if (performance.now() - moved > 200 && !document.hidden) {
      if (grain) paint();
      if (lines) for (const l of heads) l.style.transform = `translateX(${Math.random() * 16 - 8 | 0}px)`;
    }
    raf = setTimeout(loop, 70);
  }
  function tick() {
    const d = new Date(), mon = ["JAN.", "FEB.", "MAR.", "APR.", "MAY", "JUN.", "JUL.", "AUG.", "SEP.", "OCT.", "NOV.", "DEC."][d.getMonth()];
    $("ft-stamp").textContent = `${mon} ${d.getDate()} ${d.getFullYear()}  ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  }
  return { hold, set(noise, hs, stamp) {
    if (noise && !grain) paint(); grain = noise; lines = hs;
    if ((grain || lines) && !raf && !still.matches) raf = setTimeout(loop, 70);
    clearInterval(clock); if (stamp) { tick(); clock = setInterval(tick, 15000); }
  } };
})();

/* ---------- settings ---------- */
const settings = $("settings");
function syncSettings() {
  applyTheme();
  for (const c of document.querySelectorAll("[data-vhs]")) { if (c.type === "checkbox") c.checked = !!ui.vhs[c.dataset.vhs]; else c.value = ui.vhs[c.dataset.vhs]; }
  $("wall-label-on").checked = ui.wallLabel;
  drawMarkButtons(); $("auto-lookup").checked = ui.auto; drawGameList(); Ratings.draw();
  { const n = coverless().length; $("fill-covers").textContent = n ? `Fill in missing covers (${n})…` : "Every item has a cover"; $("fill-covers").disabled = !n; }
  const shown = Object.keys(COLLECTIONS).filter(k => !ui.hiddenCols.includes(k));
  $("col-toggles").replaceChildren(...Object.keys(COLLECTIONS).map(k => {
    const on = !ui.hiddenCols.includes(k), n = lib[k].length;
    const box = h("input", { type: "checkbox", checked: on, disabled: on && shown.length === 1, dataset: { col: k } });
    return h("label", { className: "check" }, box, ` ${COLLECTIONS[k].label}`, h("span", { className: "n", textContent: n ? ` ${n}` : "" }));
  }));
  const col = COLLECTIONS[ui.col];
  $("examples-add").textContent = "Add examples to every tab";
  $("csv-export").textContent = `Export ${col.label} as CSV`;
  $("csv-import-label").firstChild.textContent = "Import…";
  $("money-cur").value = ui.money.cur;
  $("money-remind").checked = ui.money.remind !== false;
  $("money-remind-days").value = ui.money.remindDays || 30; $("money-remind-days").disabled = ui.money.remind === false;
  for (const el of document.querySelectorAll("[data-key]")) el.value = ui.keys[el.dataset.key] || "";
  for (const el of document.querySelectorAll("[data-source]")) el.checked = ui.sources[el.dataset.source] !== false;
  $("pc-status").textContent = ui.keys.pricecharting ? (ui.money.autoOn ? `Updated automatically, last on ${ui.money.autoOn}.` : "Current values will update automatically.") : "";
  $("money-rate").textContent = ui.money.ratesOn ? `Rates of ${ui.money.ratesOn}: 1 US$ = ${ui.money.rates.EUR} € = ${ui.money.rates.JPY} ¥.` : "No exchange rates yet: they're fetched when you're online.";
  $("csv-example").textContent = "Save an example CSV";
  $("csv-folder").hidden = !T;
}
const navAll = [...document.querySelectorAll("#settings-nav [data-tab]")], navTabs = navAll.filter(b => !b.hidden);
function showTab(k, focus) {
  if (!navTabs.some(b => b.dataset.tab === k)) k = "themes"; if (ui.tab !== k) { ui.tab = k; keepUi(); }
  for (const b of navTabs) { const on = b.dataset.tab === k; b.setAttribute("aria-selected", String(on)); b.tabIndex = on ? 0 : -1; $("sp-" + b.dataset.tab).hidden = !on; if (on && focus) b.focus(); }
  $("settings-body").scrollTop = 0; Account.shown(k);
}
function openSettings(tab) { syncSettings(); settings.showModal(); showTab(tab || ui.tab, true); }
$("settings-nav").addEventListener("click", e => { const b = e.target.closest("[data-tab]"); if (b) showTab(b.dataset.tab); });
$("settings-nav").addEventListener("keydown", e => {
  const at = navTabs.indexOf(e.target), to = { ArrowDown: at + 1, ArrowRight: at + 1, ArrowUp: at - 1, ArrowLeft: at - 1, Home: 0, End: navTabs.length - 1 }[e.key];
  if (at >= 0 && to !== undefined) { e.preventDefault(); showTab(navTabs[(to + navTabs.length) % navTabs.length].dataset.tab, true); }
});
$("settings-btn").addEventListener("click", () => { Themes.cancel(); openSettings(); });
/* New versions: once a day the app reads one small public file with the newest version number and a line about it. Nothing
   is sent along, and nothing is downloaded or installed. */
const Updates = (() => {
  const FILE = "https://zangetsu.space/hako/latest.json"; let have = "";
  const parts = v => v.split(".").map(Number), newer = (a, b) => { const x = parts(a), y = parts(b); for (let k = 0; k < 3; k++) if (x[k] !== y[k]) return x[k] > y[k]; return false; };
  const out = () => have && ui.updates.latest && newer(ui.updates.latest, have);
  function draw(say) {
    const show = out() && ui.updates.on; $("version-new").hidden = !show; $("version-new").textContent = show ? `${ui.updates.latest} is out` : "";
    $("updates-on").checked = ui.updates.on; $("update-now").disabled = !have;
    $("update-note").textContent = say || (out() ? `Version ${ui.updates.latest} is out.${ui.updates.note ? " " + ui.updates.note : ""}` : "");
  }
  async function check(asked) {
    if (!have || !asked && (!ui.updates.on || ui.updates.checkedOn === today())) return;
    try {
      const r = JSON.parse(await Store.fetchText(FILE)), v = String(r?.version || "");
      if (!/^\d{1,4}\.\d{1,4}\.\d{1,4}$/.test(v)) throw new Error("no version in the answer");
      Object.assign(ui.updates, { checkedOn: today(), latest: v, note: typeof r.note === "string" ? r.note.slice(0, 200) : "" });
    } catch (e) { if (asked) draw("Couldn't check: " + (e.message || e)); return; }      // on its own it tries again in an hour
    if (out() && !asked && ui.updates.said !== ui.updates.latest) { ui.updates.said = ui.updates.latest; toast(`Hakobune ${ui.updates.latest} is out`, false, { label: "About", run: () => openSettings("about") }); }
    keepUi(); draw(out() ? "" : "This is the newest version.");
  }
  $("updates-on").addEventListener("change", e => { ui.updates.on = e.target.checked; keepUi(); draw(); check(); });
  $("update-now").addEventListener("click", () => check(true));
  $("version-new").addEventListener("click", () => openSettings("about"));
  return { check, start(v) { have = /^\d+\.\d+\.\d+$/.test(v) ? v : ""; draw(); setTimeout(check, 4000); setInterval(check, 36e5); } };
})();
for (const b of document.querySelectorAll("dialog [data-close]")) b.addEventListener("click", () => b.closest("dialog").close());
settings.addEventListener("click", e => { if (e.target === settings) settings.close(); });   // click outside the card
$("settings-btn").addEventListener("keydown", e => e.stopPropagation());
$("static-btn").addEventListener("click", () => { ui.vhs.noise = !ui.vhs.noise; keepUi(); applyTheme(); syncSettings(); });
$("vhs-opts").addEventListener("change", e => { const k = e.target.dataset.vhs; if (!k) return; ui.vhs[k] = e.target.type === "checkbox" ? e.target.checked : e.target.value; keepUi(); applyTheme(); });
$("money-remind").addEventListener("change", e => { ui.money.remind = e.target.checked; keepUi(); syncSettings(); });
$("money-remind-days").addEventListener("change", e => { ui.money.remindDays = Math.min(365, Math.max(1, Math.round(Number(e.target.value)) || 30)); e.target.value = ui.money.remindDays; keepUi(); });
for (const el of document.querySelectorAll("[data-key]")) el.addEventListener("change", () => { ui.keys[el.dataset.key] = el.value.trim(); keepUi(); syncSettings(); tryKey(el.dataset.key); if (el.dataset.key === "pricecharting" && ui.keys.pricecharting) PriceUpdates.run(true); });
for (const el of document.querySelectorAll("[data-source]")) el.addEventListener("change", () => { ui.sources[el.dataset.source] = el.checked; keepUi(); });
$("money-cur").addEventListener("change", async e => {
  ui.money.cur = e.target.value; keepUi();
  if (!rateOf(ui.money.cur)) await refreshRates();
  if (!rateOf(ui.money.cur)) toast("Couldn't get today's exchange rates: amounts in other currencies show as they were entered until you're online", true);
  render(); syncSettings();
  if (ui.sel) openPanel(ui.sel);
});
$("wall-label-on").addEventListener("change", e => { ui.wallLabel = e.target.checked; keepUi(); Wall.draw(); });
$("col-toggles").addEventListener("change", e => {
  const k = e.target.dataset.col; if (!k) return;
  ui.hiddenCols = e.target.checked ? ui.hiddenCols.filter(c => c !== k) : [...ui.hiddenCols, k];
  if (ui.hiddenCols.includes(ui.col)) { if (ui.sel || ui.isNew) closePanel(); ui.col = Object.keys(COLLECTIONS).find(c => !ui.hiddenCols.includes(c)); Wall.reset(); }
  keepUi(); render(); syncSettings();
});

/* ---------- connecting to Hitsu: the same few controls in Settings and on the welcome page. An address, then, when both
   sides have titles, what should happen to them; afterwards how the connection is doing. ---------- */
const plural = (n, one, many = one + "s") => `${n.toLocaleString()} ${n === 1 ? one : many}`;
const allTitles = l => Merge.TABS.reduce((n, c) => n + (Array.isArray(l?.[c]) ? l[c].length : 0), 0);
const LinkBox = (() => {
  const boxes = new Set();
  // the same title, edition and platform on both sides under different ids: perhaps one copy, perhaps two
  function doubles(theirs) {
    const mine = new Set(Merge.TABS.flatMap(c => lib[c].map(i => i.id))), ids = new Set(Merge.TABS.flatMap(c => (theirs[c] || []).map(i => i.id))), out = [];
    for (const c of Merge.TABS) {
      const by = new Map(); for (const i of theirs[c] || []) if (i.title && !mine.has(i.id)) { const k = exactKey(c, i); by.set(k, [...(by.get(k) || []), i]); }
      for (const i of lib[c]) if (i.title && !ids.has(i.id)) { const t = by.get(exactKey(c, i))?.shift(); if (t) out.push({ c, mine: i, theirs: t }); }
    }
    return out;
  }
  function states() {
    const { kind, text, waiting } = Sync, wait = waiting ? `, ${plural(waiting, "change")} waiting` : "";
    return kind === "ok" ? ["Connected", ""] : kind === "busy" ? [text || "Connecting", ""] : kind === "out" ? ["Signed out" + wait, "Sign in again to go on syncing. Changes are kept here until then."] : kind === "away" ? ["Offline" + wait, `${text}. Changes are kept here and sent when it's back.`] : ["Problem" + wait, text];
  }
  function mount(box) {
    let found = null, url = "", busy = false, how = "combine", note = "", typed = "", pressing = false, asking = null, signed = false;
    const say = (t, bad) => { note = t; const n = box.querySelector(".link-note"); if (n) { n.textContent = t; n.classList.toggle("bad", !!bad); } };
    async function go(run) { if (busy) return; busy = true; for (const b of box.querySelectorAll("button")) b.disabled = true; try { await run(); } catch (e) { busy = false; draw(); say(String(e?.message || e), true); return; } busy = false; draw(); }
    // what's on the server at url, and then: connect, or ask what should happen to two libraries
    async function look() {
      const there = await Sync.peek(url), n = there ? allTitles(there.lib) : 0, here = allTitles(lib); found = there;
      if (n && here) { how = "combine"; note = ""; return; }
      say("Connecting…"); await Sync.connect(url, there && !here ? "theirs" : there ? "mine" : "combine", there); found = null; note = "";
    }
    // the browser is opened to sign in there; then goes on once somebody pressed Allow
    async function signIn(then) {
      const mine = asking = { open: (await Sync.signin(url)).open, then }; note = "";
      (async () => {
        for (;;) {
          await new Promise(ok => setTimeout(ok, 600)); if (asking !== mine) return;
          if (!box.isConnected) { asking = null; Sync.stopSignin(); return; }
          let who; try { who = await Sync.signed(); } catch (e) { if (asking === mine) { asking = null; draw(); say(String(e?.message || e), true); } return; }
          if (who && asking === mine) { asking = null; signed = true; return go(then); }
        }
      })();
    }
    function waitingFor() {
      const at = h("input", { type: "text", readOnly: true, value: asking.open, ariaLabel: "Address to sign in at", onfocus: () => at.select() }), then = asking.then;
      return [h("p", { className: "hint", textContent: "Hitsu is open in the browser. Sign in there, then press Allow." }),
        h("div", { className: "row" }, h("button", { type: "button", className: "btn small", textContent: "Open again", onclick: () => go(() => signIn(then)) }), h("button", { type: "button", className: "btn small quiet", textContent: "Cancel", onclick: () => { asking = null; note = ""; Sync.stopSignin(); draw(); } })),
        h("p", { className: "hint", textContent: "Nothing opened? Open this address in a browser on this computer:" }), h("div", { className: "row link-form" }, at)];
    }
    const connect = same => go(async () => { say("Connecting…"); await Sync.connect(url, found ? how : "combine", found, same); found = null; note = ""; });
    function form() {
      const input = h("input", { type: "text", inputMode: "url", placeholder: "http://192.168.1.10:8550", ariaLabel: "Address of the Hitsu server", autocomplete: "off", spellcheck: false, value: typed }), b = h("button", { type: "button", className: "btn small primary", textContent: "Connect" });
      const run = () => go(async () => {
        typed = input.value; say("Looking for Hitsu…"); const at = await Sync.check(typed); url = at.url; signed = false;
        if (at.logins) await signIn(look); else await look();
      });
      b.addEventListener("click", run); input.addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); run(); } });
      return [h("div", { className: "row link-form" }, input, b)];
    }
    function choose() {
      const here = allTitles(lib), there = allTitles(found.lib), pairs = how === "combine" ? doubles(found.lib) : [], same = h("div", { className: "link-same" });
      const option = (k, title, words) => { const r = h("input", { type: "radio", name: "link-how", value: k, checked: how === k, onchange: () => { how = k; draw(); } }); return h("label", { className: "link-opt" }, r, h("span", {}, h("b", { textContent: title }), h("small", { textContent: words }))); };
      if (pairs.length) {
        const all = h("button", { type: "button", className: "link", textContent: "Tick all", onclick: () => { for (const c of same.querySelectorAll("input")) c.checked = true; } });
        same.append(h("p", { className: "hint" }, `${plural(pairs.length, "title")} ${pairs.length === 1 ? "is" : "are"} on both sides under the same name. Tick what is one and the same copy; the rest stays as two. `, all),
          h("div", { className: "link-pairs" }, ...pairs.map((p, k) => h("label", { className: "check" }, h("input", { type: "checkbox", dataset: { pair: k } }), h("span", {}, p.mine.title, h("small", { textContent: [COLLECTIONS[p.c].label, COLLECTIONS[p.c].sub(p.mine)].filter(Boolean).join(" · ") }))))));
      }
      return [h("p", { className: "hint", textContent: `Both have titles: ${here.toLocaleString()} on this computer, ${there.toLocaleString()} on Hitsu.` }),
        h("div", { className: "link-opts", role: "radiogroup", ariaLabel: "What happens to the two libraries" },
          option("combine", "Combine them", "Everything from both. Where a title has different details, this computer's stay."),
          option("mine", "Use this computer's", `Hitsu's ${plural(there, "title")} ${there === 1 ? "is" : "are"} replaced.`),
          option("theirs", "Use Hitsu's", `The ${plural(here, "title")} on this computer ${here === 1 ? "is" : "are"} replaced.`)),
        same, h("p", { className: "hint", textContent: "Whatever you choose, both libraries are first kept in Backups." }),
        h("div", { className: "row" }, h("button", { type: "button", className: "btn small primary", textContent: "Continue", onclick: () => connect([...same.querySelectorAll("input:checked")].map(c => pairs[c.dataset.pair]).map(p => [p.mine.id, p.theirs.id])) }),
          h("button", { type: "button", className: "btn small quiet", textContent: "Cancel", onclick: () => { found = null; note = ""; if (signed) Sync.signout(url).catch(() => {}); draw(); } }))];
    }
    // the button says what it's doing for as long as it takes, at least long enough to be seen, and the line below how it went
    async function sync(e) {
      const b = e.currentTarget; if (pressing) return; pressing = true; b.disabled = true; b.textContent = "Syncing…"; note = ""; say("");
      await Promise.all([Sync.now(), new Promise(ok => setTimeout(ok, 500))]);
      pressing = false; note = Sync.kind === "ok" ? `Up to date, checked at ${new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}.` : ""; draw();
    }
    function linked() {
      const [head, words] = states(), off = h("button", { type: "button", className: "btn small quiet", textContent: "Disconnect" });
      off.addEventListener("click", () => { if (off.dataset.sure) return go(async () => { await Sync.disconnect(); note = ""; }); off.dataset.sure = "1"; off.textContent = "Disconnect? The library stays here"; });
      return [h("p", { className: "link-state", dataset: { kind: Sync.kind } }, h("b", { textContent: head }), ` ${Sync.url}${Sync.who ? ` as ${Sync.who}` : ""}`), words && h("p", { className: "hint", textContent: words }), h("div", { className: "row" }, Sync.kind === "out" ? h("button", { type: "button", className: "btn small primary", textContent: "Sign in", onclick: () => { url = Sync.url; go(() => signIn(() => Sync.back())); } }) : h("button", { type: "button", className: "btn small", textContent: "Sync now", onclick: sync }), off)];
    }
    function draw() {
      if (busy || box.contains(document.activeElement) && document.activeElement.matches("input[type=text]") && !found && !Sync.on && !asking) return;
      box.replaceChildren(...(asking ? waitingFor() : Sync.on ? linked() : found ? choose() : form()).filter(Boolean), h("p", { className: "hint link-note", role: "status", textContent: note }));
    }
    for (const b of boxes) if (!b.box.isConnected) boxes.delete(b);
    boxes.add({ box, state: () => { if (pressing || asking) return; if (!Sync.on) return draw(); if (!busy) { if (!box.querySelector("[data-sure]")) draw(); } else say(states()[0] + "…"); } }); draw();
  }
  let was = "";
  Sync.draw = () => {
    const now = JSON.stringify([Sync.on, Sync.who, Sync.kind, Sync.text, Sync.waiting]); if (now === was) return; was = now;
    $("sync-box").hidden = !Sync.on; if (Sync.on) { const [head, words] = states(); $("sync").textContent = `Hitsu: ${head[0].toLowerCase() + head.slice(1)}`; $("sync").title = [Sync.url, words].filter(Boolean).join("\n"); $("sync-box").dataset.kind = Sync.kind; }
    for (const b of boxes) b.state();
  };
  $("sync").addEventListener("click", () => openSettings("library"));
  // on Hitsu itself: how other devices get here
  const others = () => [h("p", { className: "hint" }, "This library is on the Hitsu server at ", h("b", { className: "link-at", textContent: location.origin }), ". Changes made on one device show up on the others within half a minute."),
    h("ul", { className: "plain" }, h("li", {}, h("b", { textContent: "Phone or tablet: " }), "open that address in its browser, then choose “Add to Home Screen”."), h("li", {}, h("b", { textContent: "Computer: " }), "open it in any browser, or connect the Hakobune app under Settings, Library. The app keeps a full copy and works without the server too."))];
  return { mount, others };
})();
if (T) { $("hitsu-h").textContent = "Sync with Hitsu"; LinkBox.mount($("hitsu-set")); $("hitsu-set").before(h("p", { className: "hint", textContent: "Hitsu is Hakobune's server for the home network. Connected to it, this computer, a phone and other computers share one library, and a full copy stays here." })); }
else if (H) { $("hitsu-h").textContent = "Other devices"; $("hitsu-set").append(...LinkBox.others()); }
else { $("hitsu-h").hidden = $("hitsu-set").hidden = true; }

/* ---------- signing in, on Hitsu only: a page over everything until the server knows who this is. The first visitor of a
   new Hitsu makes the first account; an invite link (#invite=…) leads to choosing a password. The page itself holds
   nothing secret: the library only comes once the server says yes. ---------- */
const Sign = (() => {
  const dlg = $("sign"), form = $("sign-form"), self = { me: null, passwords: true, oidc: null, url: null }, behind = () => document.querySelectorAll("body > header, body > main, body > aside, body > footer");
  const post = async (path, body) => {
    let r; try { r = await fetch("api/v1/" + path, { method: "POST", headers: { "X-Hitsu": "1", "Content-Type": "application/json" }, body: JSON.stringify(body) }); } catch (e) { throw "Hitsu can't be reached. Try again in a moment."; }
    if (!r.ok) throw (await r.text()).slice(0, 300) || `Hitsu answered ${r.status}`; return r.status === 204 ? null : r.json();
  };
  const field = (label, name, props) => h("label", { className: "sign-field" }, h("span", { textContent: label }), h("input", { name, required: true, spellcheck: false, autocapitalize: "none", ...props }));
  const user = props => field("Username", "username", { type: "text", autocomplete: "username", maxLength: 40, ...props });
  const fresh = () => [field("Password", "password", { type: "password", autocomplete: "new-password" }), field("The same password again", "again", { type: "password", autocomplete: "new-password" })];
  // the values of a form, or why it can't go out yet
  function values(form, note) {
    const v = Object.fromEntries(new FormData(form)), empty = [...form.elements].find(x => x.required && !x.value.trim()), no = (el, t) => { el.focus(); note.textContent = t; return null; }; note.textContent = "";
    if (empty) return no(empty, "Fill in every field.");
    if ("again" in v && v.password.length < 8) return no(form.elements.password, "The password needs at least 8 characters.");
    if ("again" in v && v.password !== v.again) return no(form.elements.again, "The two passwords aren't the same.");
    return v;
  }
  // the way through the OIDC provider: this page (or a tab next to it) goes there and comes back signed in. Hitsu is only
  // known there by its own address, so the way starts from that one.
  async function through(body, tab) {
    if (location.origin !== self.oidc.url) { if (body.for === "link") throw `Open Hitsu at ${self.oidc.url} to do that.`; (tab || window).location.href = self.oidc.url + "/" + (location.hash || app?.hash || ""); return; }
    try { (tab || window).location.href = (await post("oidc/start", body)).url; } catch (e) { tab?.close(); throw e; }
  }
  const SAID = { failed: () => `Signing in with ${self.oidc?.name || "OIDC"} didn't work. Try again; Hitsu's log says why.`, cancelled: () => "The sign-in was cancelled.", unknown: () => `That ${self.oidc?.name || "OIDC"} login has no account on this Hitsu. Ask its admin for an invite link.`, taken: () => `That ${self.oidc?.name || "OIDC"} login belongs to another account, or the link was used already.`, linked: () => `Connected. You can sign in with ${self.oidc?.name || "OIDC"} from now on.` };
  // the desktop app opened this page to be signed in (#app=…, core/src/signin.rs): kept until it's answered, also on the
  // way through the provider. The answer goes to the app on this same computer, and only it can use the code.
  let app = null;
  function asked() {
    try { if (/^#app=/.test(location.hash)) { sessionStorage.setItem("ma-app", JSON.stringify([location.hash, Date.now()])); history.replaceState(null, "", location.pathname); } const [hash, at] = JSON.parse(sessionStorage.getItem("ma-app") || "[]"), m = Date.now() - at < 600000 && /^#app=(\d{1,5})\.([\w-]{43})\.([\w-]{16,64})\.([^.]{1,400})$/.exec(hash); return m ? { hash, port: +m[1], challenge: m[2], state: m[3], name: decodeURIComponent(m[4]).slice(0, 40) } : null; } catch (e) { return null; }
  }
  function answer(words) { try { sessionStorage.removeItem("ma-app"); } catch (e) {} location.href = `http://127.0.0.1:${app.port}/?state=${app.state}&${words}`; return never; }
  function allow() {
    $("welcome").close(); const b = (text, run) => h("button", { type: "button", className: "btn", textContent: text, onclick: run });
    show("Connect Hakobune", `The Hakobune app on ${app.name} asks for this library. It can then read and change everything in it, until it's signed out in Settings, Account.`, [h("p", {}, "Signed in as ", h("b", { textContent: self.me.name }), ".")], "Allow",
      async () => answer("code=" + (await Hitsu.ask("account/apps", { method: "POST", body: JSON.stringify({ challenge: app.challenge, name: app.name }) })).code), null,
      h("div", { className: "sign-more" }, b("Cancel", () => answer("error=cancelled")), b("Use another account", self.out)));
    return never;
  }
  // below a form with a password: the other way in
  const way = (text, run) => { const b = h("button", { type: "button", className: "btn", textContent: text, onclick: async () => { const note = b.closest("form").querySelector(".sign-note"); b.disabled = true; note.textContent = ""; try { await run(); } catch (e) { note.textContent = String(e?.message || e); } setTimeout(() => b.disabled = false, 1500); } }); return b; };
  const or = (text, run) => h("div", { className: "sign-or" }, h("span", { textContent: "or" }), way(text, run));
  // where an account is made it comes first: below the password it looks like the button that sends the password
  const first = (text, words, below, run) => h("div", { className: "sign-or" }, way(text, run), h("p", { className: "hint", textContent: words }), h("span", { textContent: below }));
  // one page: a title, a line, the fields, a button. run gets the values and signs in. more goes below the button.
  function show(title, words, fields, button, run, after, more) {
    const note = h("p", { className: "sign-note", role: "alert" }), b = h("button", { className: "btn primary", textContent: button });
    form.replaceChildren(h("img", { src: "mark.png", alt: "", width: 64, height: 64 }), h("h2", { id: "sign-title", textContent: title }), ...(words ? [h("p", { textContent: words })] : []), ...fields, note, b, ...(more ? [more] : []));
    form.onsubmit = async e => {
      e.preventDefault(); if (b.disabled) return; const v = values(form, note); if (!v) return;
      b.disabled = true;
      try { await run(v); await (after || enter)(); } catch (x) { note.textContent = String(x?.message || x); b.disabled = false; const p = form.elements.password; if (p && button === "Sign in") { p.value = ""; p.focus(); } }
    };
    document.querySelectorAll("dialog:modal").forEach(d => d.close()); for (const e of behind()) e.inert = true; if (!dlg.open) dlg.show();
    [...form.elements].find(x => x.matches("input") && !x.readOnly && !x.value)?.focus();
  }
  // everything starts over with the person who signed in: nothing of an earlier one is left in the page
  function enter() { history.replaceState(null, "", location.pathname); location.reload(); return new Promise(() => {}); }
  // What this browser remembers (theme, tabs, keys, a list of scans) belongs to one person. Somebody else gets their own.
  function own(id) {
    const KEYS = ["ma-ui", "ma-scan", "ma-trash"];
    try {
      const was = localStorage.getItem("ma-person"); if (was === id) return false; localStorage.setItem("ma-person", id); if (!was) return false;
      localStorage.setItem("ma-of-" + was, JSON.stringify(KEYS.map(k => localStorage.getItem(k)))); const mine = JSON.parse(localStorage.getItem("ma-of-" + id) || "[]"); localStorage.removeItem("ma-of-" + id);
      KEYS.forEach((k, n) => mine[n] ? localStorage.setItem(k, mine[n]) : localStorage.removeItem(k)); return true;
    } catch (e) { return false; }
  }
  const state = async () => { const r = await fetch("api/v1/session", { cache: "no-store" }); if (!r.ok) throw (await r.text()).slice(0, 300); return r.json(); };
  const never = new Promise(() => {}), learn = s => { self.passwords = s.passwords !== false; self.oidc = s.oidc || null; self.url = s.url || null; return s; };
  // other: the way through the provider, where the page itself mustn't leave
  const signIn = (words, props, after, other) => {
    const go = other || (() => through({})), name = self.oidc && "Sign in with " + self.oidc.name;
    if (!self.passwords) return show("Sign in", words, [], name, go, other ? async () => {} : () => never);
    show("Sign in", words, [user(props), field("Password", "password", { type: "password", autocomplete: "current-password" })], "Sign in", v => post("session", { name: v.username, password: v.password }), after, name && or(name, go));
  };
  self.start = async () => {
    if (!H) return; document.body.classList.add("unsigned"); addEventListener("hashchange", () => { if (/^#(invite|app)=/.test(location.hash)) location.reload(); }); app = asked();
    const open = () => document.body.classList.remove("unsigned"), code = /^#invite=([\w-]+)/.exec(location.hash)?.[1], word = /^#oidc=(\w+)/.exec(location.hash)?.[1];
    let s; for (;;) { try { s = learn(await state()); break; } catch (e) { open(); show("Hitsu isn't answering", String(e?.message || e), [], "Try again", async () => {}); await new Promise(ok => { form.onsubmit = e => { e.preventDefault(); ok(); }; }); } }
    const said = Object.hasOwn(SAID, word || "") ? SAID[word]() : ""; if (word) history.replaceState(null, "", location.pathname);
    // someone new makes their account as the first step of the welcome page, and goes on from there
    const begin = async (name, make, other) => {
      open(); await Welcome.account(name, make, self.oidc && (() => through(other)), said); history.replaceState(null, "", location.pathname); const id = (await state()).person;
      if (own(id.id)) { location.reload(); return never; } self.me = id; if (app) return allow(); Account.start(); return true;
    };
    if (s.first) return begin("", v => post("session/first", { name: v.username, password: v.password }), {});
    if (code) {
      try {
        const who = await post("session/invite", { code }), use = v => post("session/invite", { code, password: v.password }); if (who.new || !self.passwords) return begin(who.name, use, { for: "invite", code });
        show(`Hello, ${who.name}`, "Choose a new password. Everything else that is signed in to this account gets signed out.", [user({ value: who.name, readOnly: true }), ...fresh()], "Save the password", use);
      } catch (e) { show("This link doesn't work", String(e?.message || e), [], "Go to Hitsu", async () => {}); }
      open(); return never;
    }
    if (!s.person) { signIn(app ? `This connects the Hakobune app on ${app.name}.` : ""); if (said) form.querySelector(".sign-note").textContent = said; open(); return never; }
    self.me = s.person; if (own(s.person.id)) { location.reload(); return never; } if (app) { open(); return allow(); } dlg.close(); for (const e of behind()) e.inert = false; if (!$("panel").classList.contains("open")) $("panel").inert = true; open(); Account.start(); if (said) setTimeout(() => toast(said, word !== "linked"), 600);
  };
  // signed out while the page was open: what was typed stays, and is saved after signing in again
  self.again = () => {
    if (dlg.open) return;
    const back = async () => {
      const s = await state(); if (s.person?.id !== self.me.id) return enter();
      dlg.close(); for (const e of behind()) e.inert = e === $("panel") ? !e.classList.contains("open") : false; if (unsaved) persist(); Others.look();
    };
    // the provider opens in a tab of its own, and this page waits for it with what was typed
    const aside = async () => {
      const tab = window.open("about:blank"); if (!tab) throw "The browser blocked the new tab. Allow it for this page, then try again."; tab.opener = null; await through({}, tab);
      const look = setInterval(async () => { if (!dlg.open) return clearInterval(look); try { if ((await state()).person) { clearInterval(look); tab.close(); await back(); } } catch (e) {} }, 1500);
    };
    signIn(unsaved ? "You were signed out. The changes on this page are saved once you're back." : "You were signed out.", { value: self.me.name }, back, aside);
  };
  Object.assign(self, { values, user, fresh, or, first, through });
  self.out = async () => { await saving.catch(() => {}); await Hitsu.ask("session", { method: "DELETE" }); self.me = null; enter(); };
  return self;
})();

/* ---------- Settings, Account and People, on Hitsu only. ---------- */
const Account = (() => {
  const line = (title, words, ...buttons) => h("li", {}, h("div", {}, h("b", { textContent: title }), h("small", { textContent: words })), ...buttons);
  const btn = (text, run, kind = "") => h("button", { type: "button", className: `btn small ${kind}`, textContent: text, onclick: run });
  // asks once more on the button itself
  const sure = (text, again, run) => { const b = btn(text, () => { if (b.dataset.sure) return run(); b.dataset.sure = "1"; b.textContent = again; b.classList.add("armed"); setTimeout(() => { delete b.dataset.sure; b.textContent = text; b.classList.remove("armed"); }, 4000); }, "danger"); return b; };
  const day = s => { const n = Math.floor((Date.now() / 1000 - s) / 86400); return n < 1 ? "in the last day" : n < 2 ? "yesterday" : `${n} days ago`; };
  const browser = a => { const b = /Edg\//.test(a) ? "Edge" : /OPR\//.test(a) ? "Opera" : /Firefox\//.test(a) ? "Firefox" : /Chrome\//.test(a) ? "Chrome" : /Safari\//.test(a) ? "Safari" : "Browser", o = /iPhone/.test(a) ? "iPhone" : /iPad/.test(a) ? "iPad" : /Android/.test(a) ? "Android" : /Windows/.test(a) ? "Windows" : /Mac OS/.test(a) ? "Mac" : /Linux/.test(a) ? "Linux" : ""; return o ? `${b} on ${o}` : b; };
  // a secret shown once, with a button that copies it (over plain http the browser has no clipboard for pages)
  function once(words, value) {
    const box = h("input", { type: "text", readOnly: true, value, ariaLabel: words, onfocus: () => box.select() });
    const b = btn("Copy", async () => { box.select(); try { if (navigator.clipboard && isSecureContext) await navigator.clipboard.writeText(value); else if (!document.execCommand("copy")) throw 0; b.textContent = "Copied"; } catch (e) { b.textContent = "Press Ctrl+C"; } setTimeout(() => b.textContent = "Copy", 2000); }, "primary");
    return h("div", { className: "once" }, h("p", { className: "hint", textContent: words }), h("div", { className: "row link-form" }, box, b));
  }
  const note = () => h("p", { className: "hint link-note", role: "status" }), say = (n, t, bad) => { n.textContent = t; n.classList.toggle("bad", !!bad); };
  const input = props => h("input", { spellcheck: false, autocapitalize: "none", ...props });
  // Settings is one form already, so Enter in a field is caught by hand
  const enter = (box, run) => { box.addEventListener("keydown", e => { if (e.key === "Enter" && e.target.matches("input")) { e.preventDefault(); run(); } }); return box; };
  const invite = code => (Sign.url ? Sign.url + "/" : location.origin + location.pathname) + "#invite=" + code;
  let made = null;      // the token or invite just made, shown until Settings is left

  async function account(box) {
    const a = await Hitsu.ask("account"), again = () => draw("account"), pass = note(), tok = note(), oid = note(), by = Sign.oidc?.name;
    const old = input({ type: "password", placeholder: "Current password", ariaLabel: "Current password", autocomplete: "current-password" }), now = input({ type: "password", placeholder: "New password", ariaLabel: "New password", autocomplete: "new-password" }), twice = input({ type: "password", placeholder: "New password again", ariaLabel: "New password again", autocomplete: "new-password" });
    const change = async () => { if (now.value.length < 8) return say(pass, "The password needs at least 8 characters.", true); if (now.value !== twice.value) return say(pass, "The two new passwords aren't the same.", true); try { await Hitsu.ask("account/password", { method: "PUT", body: JSON.stringify({ old: old.value, new: now.value }) }); old.value = now.value = ""; await again(); toast("Password changed. Your other browsers and desktop apps are signed out."); } catch (e) { say(pass, String(e), true); } };
    const name = input({ type: "text", placeholder: "What it's for", ariaLabel: "What the token is for", maxLength: 60, autocomplete: "off" });
    const make = async () => { if (!name.value.trim()) return name.focus(); try { const r = await Hitsu.ask("account/tokens", { method: "POST", body: JSON.stringify({ name: name.value }) }); made = { tab: "account", words: `The token for ${name.value.trim()}. It's shown only now, so copy it.`, value: r.token }; await again(); } catch (e) { say(tok, String(e), true); } };
    const drop = d => async () => { await Hitsu.ask("account/devices/" + d.id, { method: "DELETE" }); again(); }, apps = a.tokens.filter(t => t.desktop), tokens = a.tokens.filter(t => !t.desktop);
    const proof = Sign.passwords && a.password && input({ type: "password", placeholder: "Current password", ariaLabel: `Current password, to connect ${by}`, autocomplete: "current-password" });
    const connect = async () => { if (proof && !proof.value) return proof.focus(); try { await saving.catch(() => {}); await Sign.through({ for: "link", password: proof ? proof.value : "" }); } catch (e) { say(oid, String(e?.message || e), true); } };
    const apart = async () => { try { await Hitsu.ask("account/oidc", { method: "DELETE" }); await again(); } catch (e) { say(oid, String(e), true); } };
    const other = !by ? [] : [h("h3", { textContent: by }), !a.oidc && proof && h("p", { className: "hint", textContent: `Connect your ${by} login to sign in with it as well.` }), a.oidc ? h("div", { className: "me" }, h("p", { textContent: `Connected. Signing in with ${by} opens this account.` }), Sign.passwords && a.password && sure("Disconnect", "Disconnect?", apart)) : enter(h("div", { className: "row link-form" }, proof || h("p", { className: "hint", textContent: `Connect your ${by} login to sign in with it.` }), btn("Connect", connect)), connect), oid];
    const words = Sign.passwords ? [h("h3", { textContent: "Password" }), enter(h("div", { className: "row link-form" }, h("input", { type: "text", autocomplete: "username", value: a.name, hidden: true }), a.password && old, now, twice, btn("Change", change, "primary")), change), pass] : [];
    box.replaceChildren(h("h3", { textContent: "Signed in" }), h("div", { className: "me" }, h("p", {}, h("b", { textContent: a.name }), a.admin ? " · admin" : ""), btn("Sign out", Sign.out)),
      ...words, ...other,
      h("h3", { textContent: "Signed-in devices" }), h("ul", { className: "rows" }, ...a.browsers.sort((x, y) => y.here - x.here || y.seen - x.seen).map(b => line(browser(b.agent), b.here ? "This browser" : `Used ${day(b.seen)}`, !b.here && btn("Sign out", drop(b)))), ...apps.map(t => line(t.name, `Hakobune app, used ${day(t.seen)}`, btn("Sign out", drop(t))))),
      h("h3", { textContent: "Tokens" }), h("p", { className: "hint", textContent: "For a script or another app that reads or changes this library. A token can't open Account or People." }), made?.tab === "account" && once(made.words, made.value),
      tokens.length && h("ul", { className: "rows" }, ...tokens.map(t => line(t.name, `Used ${day(t.seen)}`, sure("Remove", "Remove for good?", drop(t))))), enter(h("div", { className: "row link-form" }, name, btn("Make a token", make)), make), tok);
  }
  async function people(box) {
    const all = await Hitsu.ask("people"), again = () => draw("people"), n = note(), name = input({ type: "text", placeholder: "Username", ariaLabel: "Username of the new person", maxLength: 40, autocomplete: "off" });
    const link = (who, code, isNew) => { made = { tab: "people", words: `Send this link to ${who}. It opens a page to ${Sign.passwords ? `choose ${isNew ? "a" : "a new"} password` : `sign in with ${Sign.oidc.name}`}, works once, and ends after 7 days.`, value: invite(code) }; };
    const add = async () => { if (!name.value.trim()) return name.focus(); try { const r = await Hitsu.ask("people", { method: "POST", body: JSON.stringify({ name: name.value }) }); link(name.value.trim(), r.code, true); await again(); } catch (e) { say(n, String(e), true); } };
    const act = run => async () => { try { await run(); await again(); } catch (e) { say(n, String(e), true); } };
    box.replaceChildren(h("h3", { textContent: "People" }), h("p", { className: "hint", textContent: "Everyone here has a library of their own, which the others don't see." }), made?.tab === "people" && once(made.words, made.value),
      h("ul", { className: "rows" }, ...all.map(p => { const me = p.id === Sign.me.id; return line(p.name, [me && "You", p.admin && "Admin", !p.ready && (p.invited ? "Hasn't used the invite link yet" : "The invite link is too old")].filter(Boolean).join(" · ") || "Member",
        !me && btn(p.ready && Sign.passwords ? "New password link" : "New invite link", act(async () => link(p.name, (await Hitsu.ask(`people/${p.id}/invite`, { method: "POST" })).code, !p.ready))),
        !me && btn(p.admin ? "Make member" : "Make admin", act(() => Hitsu.ask("people/" + p.id, { method: "PUT", body: JSON.stringify({ admin: !p.admin }) }))),
        !me && !p.first && sure("Remove", "Remove?", act(() => Hitsu.ask("people/" + p.id, { method: "DELETE" })))); })),
      h("h3", { textContent: "Add someone" }), enter(h("div", { className: "row link-form" }, name, btn("Add", add, "primary")), add), n, h("p", { className: "hint", textContent: "When an account is removed, its library stays on the server, in the folder people." }));
  }
  const pages = { account, people };
  async function draw(k) { const box = $("sp-" + k); try { await pages[k](box); for (const x of [...box.childNodes]) if (x.nodeType === 3) x.remove(); } catch (e) { box.replaceChildren(h("p", { className: "hint", textContent: String(e?.message || e) })); } }
  return {
    start() { for (const k of ["account", ...(Sign.me.admin ? ["people"] : [])]) { const b = $("st-" + k); b.hidden = false; if (!navTabs.includes(b)) navTabs.push(b); } navTabs.sort((a, b) => navAll.indexOf(a) - navAll.indexOf(b)); settings.addEventListener("close", () => { made = null; }); },
    shown(k) { if (pages[k] && Sign.me) draw(k); },
  };
})();

/* ---------- the welcome page: shown once, when there's no library yet, and again from Settings → About. Every step
   changes the real settings at once, so leaving at any point keeps what was chosen. ---------- */
const Welcome = (() => {
  const dlg = $("welcome"), body = $("welcome-body"), behind = () => document.querySelectorAll("body > header, body > main, body > aside, body > footer"); let at = 0;
  const p = (...kids) => h("p", {}, ...kids), draw = {};
  const press = (label, on, run) => { const b = h("button", { type: "button", className: "choice", textContent: label, onclick: () => run(b) }); b.setAttribute("aria-pressed", String(on)); return b; };
  // on Hitsu it begins with the account; afterwards this step only says whose it is
  let making = null;
  draw.account = () => {
    if (Sign.me) return ["Your account", p("Signed in as ", h("b", { textContent: Sign.me.name }), "."), h("p", { className: "hint", textContent: "The password, signed-in devices and tokens are in Settings, Account." })];
    const { name, other, said } = making, by = Sign.oidc?.name, note = h("p", { className: "sign-note", role: "alert", textContent: said || "" });
    const form = Sign.passwords ? h("form", { className: "sign-fields", noValidate: true }, other && Sign.first("Continue with " + by, `The ${by} login opens the account. No password needed here.`, "or with a password", other), Sign.user(name ? { value: name, readOnly: true } : {}), ...Sign.fresh(), note, h("button", { hidden: true })) : h("form", { className: "sign-fields" }, note);
    form.addEventListener("submit", e => { e.preventDefault(); make(); }); setTimeout(() => [...form.elements].find(x => x.matches("input") && !x.readOnly)?.focus(), 0);
    return [name ? `Welcome, ${name}` : "Welcome to Hakobune", p("A catalogue for the games, consoles, films, music, books and graphic novels on your shelves."),
      h("h3", { textContent: !name ? "Make the first account" : Sign.passwords ? "Choose your password" : `Sign in with ${by}` }), !name && p("It becomes the admin, who can add other people later. A library that is on this server already goes to this account."), name && !Sign.passwords && p(`Your ${by} login opens this account from then on.`), form];
  };
  async function make() {
    const form = body.querySelector("form"), note = form.querySelector(".sign-note"), next = $("welcome-next"); if (next.disabled) return; const v = Sign.passwords ? Sign.values(form, note) : {}; if (!v) return;
    next.disabled = true; try { if (!Sign.passwords) { await making.other(); setTimeout(() => next.disabled = false, 1500); return; } await making.run(v); making.done(); } catch (e) { note.textContent = String(e?.message || e); next.disabled = false; }
  }
  // resolves once the account is there; the page then loads the library, and goes on with the next step
  const account = (name, run, other, said) => new Promise(done => { making = { name, run, other, said, done }; for (const e of behind()) e.inert = true; dlg.show(); show(0); });
  draw.start = () => {
    const tabs = h("div", { className: "choices", role: "group", ariaLabel: "What to keep track of" }), cur = h("div", { className: "choices", role: "group", ariaLabel: "Currency" });
    const fill = () => {
      tabs.replaceChildren(...Object.keys(COLLECTIONS).map(c => press(COLLECTIONS[c].label, !ui.hiddenCols.includes(c), () => {
        const left = Object.keys(COLLECTIONS).filter(x => x === c ? ui.hiddenCols.includes(c) : !ui.hiddenCols.includes(x)); if (!left.length) return;      // one tab always stays
        ui.hiddenCols = Object.keys(COLLECTIONS).filter(x => !left.includes(x)); if (!left.includes(ui.col)) { ui.col = left[0]; Wall.reset(); } keepUi(); render(); fill();
      })));
      cur.replaceChildren(...[["EUR", "Euro €"], ["USD", "US dollar $"], ["JPY", "Yen ¥"]].map(([k, t]) => press(t, ui.money.cur === k, () => { $("money-cur").value = k; $("money-cur").dispatchEvent(new Event("change")); fill(); })));
    };
    fill();
    return [...H ? ["Your collection"] : ["Welcome to Hakobune", p("A catalogue for the games, consoles, films, music, books and graphic novels on your shelves.")],
      h("h3", { textContent: "What do you collect?" }), tabs, h("h3", { textContent: "Show prices in" }), cur,
      h("p", { className: "hint", textContent: H ? "The library and its covers stay on this server. Nothing about them is sent anywhere, except the titles you look up." : "The library and its covers stay in one folder on this computer. Nothing about them is sent anywhere, except the titles you look up." })];
  };
  draw.look = () => {
    const box = h("div", { className: "theme-tiles", role: "radiogroup", ariaLabel: "Theme" }), fill = () => box.replaceChildren(...Themes.tiles(fill)); fill();
    return ["Choose a theme", p("Washi is light, the others are dark. A theme made by you or someone else can be imported as a CSS file."), box,
      h("div", { className: "row" }, h("button", { type: "button", className: "btn small", textContent: "Import theme…", onclick: () => Themes.bring(fill) }))];
  };
  draw.sync = () => {
    if (H) return ["Your other devices", ...LinkBox.others(), Sign.me?.admin && h("p", { className: "hint", textContent: "For somebody else in the house, make an account in Settings, People. Each account has a library of its own." })];
    const box = h("div", { className: "link-box" }); setTimeout(() => LinkBox.mount(box), 0);
    return ["Share it with other devices", p("Hitsu is Hakobune's own server, for a NAS or any computer that stays on. Connected to it, a phone and other computers use the same library, and a full copy stays on this one."),
      p("No server? Leave this empty. Nothing is missing without it, and it can be connected later in Settings."), T ? box : h("p", { className: "hint", textContent: "Connecting works in the desktop app." })];
  };
  draw.library = () => {
    const now = h("p", { className: "welcome-have", role: "status" }), file = h("input", { type: "file", accept: ".csv,text/csv,.zip,.ged,.db", hidden: true, tabIndex: -1 });
    const count = () => { const l = Object.keys(COLLECTIONS).filter(c => lib[c].length).map(c => `${COLLECTIONS[c].label} ${lib[c].length.toLocaleString()}`); now.textContent = l.length ? "In the library now: " + l.join(" · ") : ""; now.hidden = !l.length; };
    const card = (title, words, button, run) => { const b = h("button", { type: "button", className: "btn small", textContent: button }); b.addEventListener("click", async () => { b.disabled = true; try { await run(); } finally { b.disabled = false; count(); } }); return h("div", { className: "way" }, h("b", { textContent: title }), h("p", { textContent: words }), b); };
    const choose = async () => { file.click(); };
    file.addEventListener("change", async e => { const f = e.target.files[0]; e.target.value = ""; if (f) { await importOther(f); count(); } }); count();
    return ["Bring in your collection", p("Already keeping a list somewhere? Its titles can come along. Otherwise go on, and add the first one by hand."), now,
      h("div", { className: "ways" }, card("PriceCharting", "Download the collection there as a CSV file. Platforms, conditions, what you paid and current values come with it.", "Choose the CSV…", choose),
        card("Another app or a spreadsheet", "A CSV with at least a Title column, or a GAMEYE backup.", "Choose a file…", choose),
        card("Another Hakobune", "A zip from Hakobune export.", "Choose the zip…", choose),
        card("Just looking", "About 100 examples in every tab, to try things out. They can be removed in one go, in Settings.", "Add examples", addExamples)), file];
  };
  draw.tour = () => {
    const card = ([i, title, words]) => h("li", {}, icon(i), h("div", {}, h("b", { textContent: title }), h("p", { textContent: words }))), list = [
      ["plus", "Add", "Type a title, and its cover and details are looked up. Several at once: scan barcodes with a camera, or paste a list."],
      ["wall", "Five views", "Wall for browsing covers, Grid and List for finding things, Backlog for what's next, Stats for the numbers."],
      ["check", "Collection, Wishlist, Loans, Sold", "What you own, what you're after and at which price, what's lent out or borrowed, and what's gone."],
      ["board", "Backlog", "Line up what to play, watch or read next by dragging. “Pick for me” decides when you can't."],
      ["stats", "Prices", "Note what you paid. With a PriceCharting import, current values and profit show next to it."],
      ["gear", "Settings", "Keys for sharper film posters and ratings, barcode services, export, and this page again under About."]];
    return ["Good to know", h("ul", { className: "tour" }, ...list.map(card)),
      h("p", { className: "hint", textContent: H ? "A copy of the library is kept every day in the Backups folder on the server." : "A copy of the library is kept every day in the Backups folder, next to the library itself." })];
  };
  const STEPS = [...H ? [["account", "Account"], ["start", "Collection"]] : [["start", "Welcome"]], ["look", "Theme"], ["sync", H ? "Devices" : "Sync"], ["library", "Library"], ["tour", "Good to know"]];
  function show(k, focus = true) {
    at = Math.max(0, Math.min(STEPS.length - 1, k)); const [title, ...kids] = draw[STEPS[at][0]]();
    body.replaceChildren(h("h2", { id: "welcome-title", textContent: title }), ...kids.filter(Boolean)); body.dataset.step = STEPS[at][0]; body.scrollTop = 0;
    $("welcome-steps").replaceChildren(...STEPS.map(([, t], n) => { const b = h("button", { type: "button", onclick: () => show(n) }, h("i", { textContent: n + 1 }), h("span", { textContent: t })); if (n === at) b.setAttribute("aria-current", "step"); b.classList.toggle("done", n < at); b.disabled = H && !Sign.me && n > 0; return h("li", {}, b); }));
    const last = at === STEPS.length - 1, signing = H && !Sign.me; $("welcome-back").style.visibility = at ? "" : "hidden"; $("welcome-skip").hidden = last || signing || ui.welcomed; $("welcome-next").disabled = false; $("welcome-next").textContent = last ? "Open Hakobune" : signing ? (Sign.passwords ? "Make the account" : `Continue with ${Sign.oidc.name}`) : "Next";
    if (focus && !signing) body.focus({ preventScroll: true });
  }
  function close() { if (!dlg.open) return; ui.welcomed = true; keepUi(); dlg.close(); for (const e of behind()) e.inert = e === $("panel") ? !e.classList.contains("open") : false; Wall.reset(); render(); Wall.reveal(); }
  function open() { if (settings.open) settings.close(); if (ui.sel || ui.isNew) closePanel(); for (const e of behind()) e.inert = true; if (!dlg.open) dlg.show(); show(H ? 1 : 0); }
  $("welcome-next").addEventListener("click", () => H && !Sign.me ? make() : at === STEPS.length - 1 ? close() : show(at + 1)); $("welcome-back").addEventListener("click", () => show(at - 1)); $("welcome-skip").addEventListener("click", close);
  $("welcome-again").addEventListener("click", open);
  return { open, close, show, account };
})();

/* ---------- start ---------- */
(async () => {
  let fresh = false; applyTheme(); const made = await Sign.start(); if (made) ui.welcomed = false;
  $("platforms").replaceChildren(...PLATFORMS.map(p => h("option", { value: p })));
  $("makers").replaceChildren(...MAKERS.map(p => h("option", { value: p })));
  $("editions").replaceChildren(...EDITIONS.map(p => h("option", { value: p })));
  try {
    const got = await Store.load(), saved = got?.lib; if (made && saved) { ui.welcomed = true; keepUi(); location.reload(); return; } fresh = !saved && !ui.welcomed;
    if (saved) {
      lib = { ...lib, ...saved, version: saved.version || 1 };
      for (const c of Object.keys(COLLECTIONS)) lib[c] = Array.isArray(lib[c]) ? lib[c].filter(i => i && typeof i === "object" && i.id) : [];
      upgradeLists();
    }
    if (got?.note) setTimeout(() => toast(got.note, true), 500);
    // amounts saved before they carried their currency were in the Settings currency of the time
    for (const c of Object.keys(COLLECTIONS)) for (const i of lib[c]) {
      if (known(i.price) && !i.priceCur) i.priceCur = ui.money.cur;
      if (i.valueUsd) { i.value = i.valueUsd; i.valueCur = "USD"; i.valueAuto = true; delete i.valueUsd; }
      else if (known(i.value) && !i.valueCur) i.valueCur = ui.money.cur;
    }
  } catch (e) { unread = String(e.message || e); toast("Couldn't open the library, so nothing will be saved until it can be: " + unread, true); }
  try { $("where").textContent = "Saved in " + await Store.where(); } catch (e) {}
  const number = T ? await T.app.getVersion().catch(() => "") : H ? document.querySelector('meta[name="hakobune"]')?.content || "" : "browser preview", version = number + " " + STAGE; Updates.start(number); if (!unread) Sync.start().then(Trash.start); $("version-t").textContent = version;
  try { $("about").textContent = `Version ${version}. Your library and covers live in the data folder${T ? "" : H ? " on the Hitsu server" : " of this browser"}: ${$("where").textContent.replace(/^Saved in /, "")}`; } catch (e) {}
  if (ui.money.ratesOn !== today()) refreshRates().then(ok => ok && render());   // once a day, for the conversions
  Others.start(); PriceUpdates.start(); setTimeout(announceTargets, 1500); setTimeout(Loans.announce, 5000);
  if (ui.hiddenCols.includes(ui.col)) ui.col = Object.keys(COLLECTIONS).find(c => !ui.hiddenCols.includes(c)) || "games";
  if (!COLLECTIONS[ui.col]) ui.col = "games";
  render(); if (fresh) Welcome.open(); else if (made) Welcome.close();
})();

/* ---------- examples: 100 made-up items with generated poster art, to try the Wall and the globe with a full library.
   Each is marked example: true; "Remove examples" deletes exactly those (and their covers) and nothing else. ---------- */
const EX_A = ["Last", "Silent", "Hollow", "Crimson", "Northern", "Paper", "Glass", "Iron", "Midnight", "Electric", "Distant", "Golden",
  "Broken", "Velvet", "Burning", "Frozen", "Hidden", "Wild", "Neon", "Quiet", "Lunar", "Salt", "Amber", "Restless"];
const EX_B = ["Signal", "Harbor", "Kingdom", "Orchard", "Engine", "Tide", "Garden", "Circuit", "Lantern", "Frontier", "Echo", "Atlas",
  "Meridian", "Comet", "Canyon", "Archive", "Voyage", "Monarch", "Reverie", "Station", "Horizon", "Cathedral", "Static", "Mirage"];
const EX_PEOPLE = ["A. Moreau", "K. Tanaka", "L. Okafor", "M. Lindqvist", "S. Varga", "R. Castell", "E. Novak", "J. Halloran", "N. Petrakis", "I. Duarte"];
function exRand(seed) { let x = seed >>> 0 || 1; return () => ((x = (x * 1664525 + 1013904223) >>> 0) / 4294967296); }
async function exPoster(title, ratio, rnd, marked = true) {
  const W = 600, H = Math.round(W / ratio), c = document.createElement("canvas"); c.width = W; c.height = H;
  const g = c.getContext("2d"), h1 = Math.floor(rnd() * 360), h2 = (h1 + 30 + rnd() * 120) % 360, dark = rnd() < .6;
  const bg = g.createLinearGradient(0, 0, W * rnd(), H);
  bg.addColorStop(0, `hsl(${h1} ${45 + rnd() * 40}% ${dark ? 14 : 62}%)`); bg.addColorStop(1, `hsl(${h2} ${40 + rnd() * 45}% ${dark ? 30 : 38}%)`);
  g.fillStyle = bg; g.fillRect(0, 0, W, H);
  const style = Math.floor(rnd() * 4);
  g.globalCompositeOperation = "screen";
  for (let k = 0; k < 6 + rnd() * 10; k++) {
    g.fillStyle = g.strokeStyle = `hsla(${(h1 + rnd() * 80) % 360} 90% ${50 + rnd() * 30}% / ${.12 + rnd() * .35})`;
    const x = rnd() * W, y = rnd() * H * .75, r = 20 + rnd() * W * .45;
    if (style === 0) { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }
    else if (style === 1) { g.lineWidth = 4 + rnd() * 26; g.beginPath(); g.arc(W / 2, H * .38, r, 0, 7); g.stroke(); }
    else if (style === 2) { g.save(); g.translate(x, y); g.rotate(rnd() * 3.14); g.fillRect(-r, -6 - rnd() * 30, r * 2, 12 + rnd() * 60); g.restore(); }
    else { g.beginPath(); g.moveTo(x, y); g.lineTo(x + r, y + r * 1.4); g.lineTo(x - r, y + r * 1.2); g.closePath(); g.fill(); }
  }
  g.globalCompositeOperation = "source-over";
  const shade = g.createLinearGradient(0, H * .5, 0, H); shade.addColorStop(0, "rgba(0,0,0,0)"); shade.addColorStop(1, "rgba(0,0,0,.7)");
  g.fillStyle = shade; g.fillRect(0, H * .5, W, H * .5);
  g.fillStyle = "#fff"; g.textBaseline = "alphabetic"; g.font = `700 ${Math.round(W * .1)}px system-ui, sans-serif`;
  const words = title.toUpperCase().split(" "); let y = H - W * .09 - (words.length - 1) * W * .105;
  for (const w of words) { g.fillText(w, W * .07, y, W * .86); y += W * .105; }
  g.font = `600 ${Math.round(W * .03)}px system-ui, sans-serif`; g.fillStyle = "rgba(255,255,255,.7)"; if (marked) g.fillText("EXAMPLE", W * .07, W * .09);
  const blob = await new Promise(r => c.toBlob(r, "image/jpeg", .85));
  c.width = c.height = 0;   // hands the picture's memory back now: iPhones allow a page only so much of it
  return new Uint8Array(await blob.arrayBuffer());
}
// An example's cover is a generated poster with its title painted on, so it's drawn again when the title changes. The
// seed keeps the same artwork; a photo or a looked-up cover replaces the poster for good.
const posterRatio = colKey => ({ books: 2 / 3, comics: 2 / 3, movies: 2 / 3, consoles: 1, music: 1 })[colKey] || 3 / 4;
const hasPoster = i => !!i.cover && (i.cover === `${i.id}.jpg` || i.cover.startsWith(`${i.id}-poster`));
async function redrawPoster(item) {
  if (!hasPoster(item)) return;
  const colKey = Object.keys(COLLECTIONS).find(c => lib[c].includes(item)) || ui.col, title = item.title;
  item.posterSeed ??= Math.floor(Math.random() * 4294967295);
  try {
    const bytes = await exPoster(title, posterRatio(colKey), exRand(item.posterSeed), !!item.example);
    if (item.title !== title || !hasPoster(item)) return;      // changed again meanwhile
    const old = item.cover, name = `${item.id}-poster-${Date.now().toString(36)}.jpg`;
    await Store.putCover(name, bytes); item.cover = name; delete item.shape;
    Store.delCover(old).catch(() => {}); dropCopies(old);
    if (current() === item) drawCover(item);
  } catch (e) { /* the old poster stays */ }
}
// examples in every collection (real titles for games, films and books, 100 made-up ones elsewhere), with every field filled the way a real collection would be: prices and current
// values (some bought in yen or dollars), purchase dates over the last years, regions, conditions, editions,
// barcodes, notes, and 12 wishlist items each with target prices (some already reached).
const EX_TAGS = ["Favourite", "Gift", "Signed", "Import", "Childhood", "Co-op", "For the shelf", "To replace"];
const EX_SHOPS = ["Flea market", "eBay", "Local game shop", "Amazon", "Gift", "Car boot sale", "Retro fair", "Facebook Marketplace", "Vinted", "Charity shop"];
const EX_NOTES = ["Small crease on the cover", "Bought with the strategy guide", "Manual has a coffee stain", "Still smells like the shop", "Spine faded", "Signed by a friend", "Disc like new", "Price sticker on the back"];
const EX_EDITIONS = { games: ["Platinum", "Collector's Edition", "Limited Edition", "Greatest Hits", "Game of the Year", "Steelbook"], consoles: ["Black", "White", "Crystal", "Limited colour", "Bundle"],
  movies: EDITIONS, music: ["Black", "Clear", "Splatter", "180 g", "Remastered", "Anniversary edition"], comics: ["First printing", "Variant cover", "Newsstand", "Deluxe", "Collector's edition"], books: ["First edition", "Second printing", "Anniversary edition", "Illustrated", "Book club"] };
const EX_FRIENDS = ["Alex", "Maria", "Nikos", "Sam"], soon = n => { const d = new Date(); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
// real titles for the examples of games, films and books (names, platforms, years and makers only; the posters are drawn)
const EX_REAL = {
  games: [ // title, platform, year, developer, genre
    ["Super Mario Bros.", "NES", 1985, "Nintendo EAD", "Platform"], ["The Legend of Zelda", "NES", 1986, "Nintendo", "Action"],
    ["Metroid", "NES", 1987, "Intelligent Systems", "Platform"], ["Mega Man 2", "NES", 1988, "Capcom", "Platform"],
    ["Castlevania", "NES", 1986, "Konami", "Platform"], ["Mike Tyson's Punch-Out!!", "NES", 1987, "Nintendo R&D3", "Fighting"],
    ["Super Mario Bros. 3", "NES", 1988, "Nintendo EAD", "Platform"], ["Contra", "NES", 1988, "Konami", "Platform"],
    ["Super Mario World", "SNES", 1990, "Nintendo EAD", "Platform"], ["The Legend of Zelda: A Link to the Past", "SNES", 1991, "Nintendo EAD", "Action"],
    ["Super Metroid", "SNES", 1994, "Intelligent Systems", "Adventure"], ["Chrono Trigger", "SNES", 1995, "Square", "Role-Playing"],
    ["Final Fantasy VI", "SNES", 1994, "Square", "Role-Playing"], ["EarthBound", "SNES", 1994, "HAL Laboratory", "Role-Playing"],
    ["Donkey Kong Country", "SNES", 1994, "Rare", "Platform"], ["Street Fighter II Turbo", "SNES", 1993, "Capcom", "Fighting"],
    ["Super Mario Kart", "SNES", 1992, "Nintendo EAD", "Racing"], ["Sonic the Hedgehog 2", "Mega Drive", 1992, "Sonic Team", "Platform"],
    ["Streets of Rage 2", "Mega Drive", 1993, "Ancient", "Beat 'em Up"], ["Gunstar Heroes", "Mega Drive", 1993, "Treasure", "Platform"],
    ["Phantasy Star IV", "Mega Drive", 1993, "Sega AM7", "Role-Playing"], ["Pokémon Red Version", "Game Boy", 1996, "Game Freak", "Role-Playing"],
    ["Tetris", "Game Boy", 1989, "Bullet-Proof Software", "Puzzle"], ["The Legend of Zelda: Link's Awakening", "Game Boy", 1993, "Nintendo EAD", "Adventure"],
    ["Pokémon Gold Version", "Game Boy Color", 1999, "Game Freak", "Adventure"], ["Super Mario 64", "Nintendo 64", 1996, "Nintendo EAD", "Action"],
    ["The Legend of Zelda: Ocarina of Time", "Nintendo 64", 1998, "Nintendo EAD", "Action"], ["GoldenEye 007", "Nintendo 64", 1997, "Rare", "Shooter"],
    ["Mario Kart 64", "Nintendo 64", 1996, "Nintendo EAD", "Racing"], ["Banjo-Kazooie", "Nintendo 64", 1998, "Rare", "Adventure"],
    ["The Legend of Zelda: Majora's Mask", "Nintendo 64", 2000, "Nintendo EAD", "Action"], ["Paper Mario", "Nintendo 64", 2000, "Intelligent Systems", "Platform"],
    ["Final Fantasy VII", "PlayStation", 1997, "Square", "Role-Playing"], ["Metal Gear Solid", "PlayStation", 1998, "Konami Computer Entertainment Japan", "Shooter"],
    ["Castlevania: Symphony of the Night", "PlayStation", 1997, "Konami", "Action"], ["Crash Bandicoot", "PlayStation", 1996, "Naughty Dog", "Action"],
    ["Spyro the Dragon", "PlayStation", 1998, "Insomniac Games", "Action"], ["Resident Evil 2", "PlayStation", 1998, "Capcom", "Horror"],
    ["Silent Hill", "PlayStation", 1999, "Team Silent", "Action"], ["Gran Turismo 2", "PlayStation", 1999, "Polyphony Digital", "Racing"],
    ["Tony Hawk's Pro Skater 2", "PlayStation", 2000, "Neversoft Entertainment", "Sports"], ["Final Fantasy IX", "PlayStation", 2000, "Squaresoft", "Role-Playing"],
    ["Sonic Adventure", "Dreamcast", 1998, "Sonic Team", "Platform"], ["Jet Grind Radio", "Dreamcast", 2000, "Smilebit", "Action"],
    ["Shenmue", "Dreamcast", 2000, "Sega AM2", "Adventure"], ["Soulcalibur", "Dreamcast", 1999, "Project Soul", "Fighting"],
    ["Panzer Dragoon Saga", "Saturn", 1998, "Team Andromeda", "Role-Playing"], ["Nights into Dreams...", "Saturn", 1996, "Sonic Team", "Action"],
    ["Metroid Prime", "GameCube", 2002, "Retro Studios", "Shooter"], ["The Legend of Zelda: The Wind Waker", "GameCube", 2003, "Nintendo EAD", "Action"],
    ["Super Smash Bros. Melee", "GameCube", 2001, "HAL Laboratory", "Action"], ["Resident Evil 4", "GameCube", 2005, "Capcom Production Studio 4", "Horror"],
    ["Pikmin", "GameCube", 2001, "Nintendo EAD", "Strategy"], ["Shadow of the Colossus", "PlayStation 2", 2005, "Team ICO", "Action"],
    ["Final Fantasy X", "PlayStation 2", 2001, "Square", "Role-Playing"], ["Kingdom Hearts", "PlayStation 2", 2002, "Square", "Action"],
    ["Kingdom Hearts II", "PlayStation 2", 2006, "Square Enix", "Action"], ["Metal Gear Solid 3: Snake Eater", "PlayStation 2", 2004, "Konami Computer Entertainment Japan", "Shooter"],
    ["Okami", "PlayStation 2", 2006, "Clover Studio", "Action"], ["Grand Theft Auto: San Andreas", "PlayStation 2", 2004, "Rockstar North", "Adventure"],
    ["Silent Hill 2", "PlayStation 2", 2001, "Team Silent", "Action"], ["God of War", "PlayStation 2", 2005, "SCE Santa Monica Studio", "Action"],
    ["Halo: Combat Evolved", "Xbox", 2001, "Bungie", "Shooter"], ["Star Wars: Knights of the Old Republic", "Xbox", 2003, "BioWare", "Role-Playing"],
    ["Pokémon Emerald Version", "Game Boy Advance", 2004, "Game Freak", "Adventure"], ["Metroid Fusion", "Game Boy Advance", 2002, "Nintendo R&D1", "Action"],
    ["Advance Wars", "Game Boy Advance", 2001, "Intelligent Systems", "Strategy"], ["Castlevania: Aria of Sorrow", "Game Boy Advance", 2003, "Konami", "Action"],
    ["The World Ends with You", "Nintendo DS", 2007, "Square Enix", "Action"], ["Mario Kart DS", "Nintendo DS", 2005, "Nintendo", "Racing"],
    ["Super Mario Galaxy", "Wii", 2007, "Nintendo EAD", "Action"], ["Xenoblade Chronicles", "Wii", 2010, "Monolith Soft", "Role-Playing"],
    ["Mass Effect 2", "Xbox 360", 2010, "BioWare", "Adventure"], ["Red Dead Redemption", "Xbox 360", 2010, "Rockstar San Diego", "Action"],
    ["The Last of Us", "PlayStation 3", 2013, "Naughty Dog", "Action"], ["Uncharted 2: Among Thieves", "PlayStation 3", 2009, "Naughty Dog", "Action"],
    ["Demon's Souls", "PlayStation 3", 2009, "FromSoftware", "Action"], ["Persona 4 Golden", "PS Vita", 2012, "Atlus", "Adventure"],
    ["The Legend of Zelda: A Link Between Worlds", "Nintendo 3DS", 2013, "Nintendo", "Action"], ["Bloodborne", "PlayStation 4", 2015, "FromSoftware", "Action"],
    ["Persona 5", "PlayStation 4", 2017, "Atlus", "Role-Playing"], ["God of War", "PlayStation 4", 2018, "SIE Santa Monica Studio", "Action"],
    ["Marvel's Spider-Man", "PlayStation 4", 2018, "Insomniac Games", "Action"], ["The Witcher 3: Wild Hunt", "PC", 2015, "CD Projekt RED", "Action"],
    ["Final Fantasy VII Remake", "PlayStation 4", 2020, "Square Enix", "Action"], ["Ghost of Tsushima", "PlayStation 4", 2020, "Sucker Punch Productions", "Action"],
    ["The Legend of Zelda: Breath of the Wild", "Nintendo Switch", 2017, "Monolith Soft", "Action"], ["Super Mario Odyssey", "Nintendo Switch", 2017, "Nintendo EPD", "Action"],
    ["Hollow Knight", "Nintendo Switch", 2018, "Team Cherry", "Action"], ["Celeste", "Nintendo Switch", 2018, "Matt Makes Games", "Action"],
    ["Hades", "Nintendo Switch", 2020, "Supergiant Games", "Action"], ["Animal Crossing: New Horizons", "Nintendo Switch", 2020, "Nintendo EPD", "Life Simulation"],
    ["Metroid Dread", "Nintendo Switch", 2021, "MercurySteam", "Adventure"], ["The Legend of Zelda: Tears of the Kingdom", "Nintendo Switch", 2023, "Nintendo EPD", "Action"],
    ["Elden Ring", "PlayStation 5", 2022, "FromSoftware", "Action"], ["Astro Bot", "PlayStation 5", 2024, "Team Asobi", "Platform"],
    ["Final Fantasy XVI", "PlayStation 5", 2023, "Square Enix Creative Business Unit III", "Action"], ["Baldur's Gate III", "PlayStation 5", 2023, "Larian Studios", "Role-Playing"],
    ["Mario Kart World", "Nintendo Switch 2", 2025, "Nintendo EPD", "Racing"], ["Donkey Kong Bananza", "Nintendo Switch 2", 2025, "Nintendo EPD", "Adventure"],
  ].map(([title, platform, year, developer, genre]) => ({ title, platform, year, developer, genre })),
  movies: [ // title, year, director
    ["Metropolis", 1927, "Fritz Lang"], ["Casablanca", 1942, "Michael Curtiz"], ["Rear Window", 1954, "Alfred Hitchcock"],
    ["Seven Samurai", 1954, "Akira Kurosawa"], ["Vertigo", 1958, "Alfred Hitchcock"], ["Psycho", 1960, "Alfred Hitchcock"],
    ["Lawrence of Arabia", 1962, "David Lean"], ["2001: A Space Odyssey", 1968, "Stanley Kubrick"], ["The Godfather", 1972, "Francis Ford Coppola"],
    ["Jaws", 1975, "Steven Spielberg"], ["Taxi Driver", 1976, "Martin Scorsese"], ["Star Wars", 1977, "George Lucas"],
    ["Alien", 1979, "Ridley Scott"], ["Apocalypse Now", 1979, "Francis Ford Coppola"], ["The Shining", 1980, "Stanley Kubrick"],
    ["Blade Runner", 1982, "Ridley Scott"], ["The Thing", 1982, "John Carpenter"], ["Back to the Future", 1985, "Robert Zemeckis"],
    ["Aliens", 1986, "James Cameron"], ["Akira", 1988, "Katsuhiro Otomo"], ["My Neighbor Totoro", 1988, "Hayao Miyazaki"],
    ["Die Hard", 1988, "John McTiernan"], ["Goodfellas", 1990, "Martin Scorsese"], ["Terminator 2: Judgment Day", 1991, "James Cameron"],
    ["Jurassic Park", 1993, "Steven Spielberg"], ["Pulp Fiction", 1994, "Quentin Tarantino"], ["The Shawshank Redemption", 1994, "Frank Darabont"],
    ["Heat", 1995, "Michael Mann"], ["Ghost in the Shell", 1995, "Mamoru Oshii"], ["Se7en", 1995, "David Fincher"],
    ["Princess Mononoke", 1997, "Hayao Miyazaki"], ["The Matrix", 1999, "The Wachowskis"], ["Fight Club", 1999, "David Fincher"],
    ["Spirited Away", 2001, "Hayao Miyazaki"], ["The Lord of the Rings: The Fellowship of the Ring", 2001, "Peter Jackson"], ["Oldboy", 2003, "Park Chan-wook"],
    ["Kill Bill: Volume 1", 2003, "Quentin Tarantino"], ["Eternal Sunshine of the Spotless Mind", 2004, "Michel Gondry"], ["Children of Men", 2006, "Alfonso Cuarón"],
    ["No Country for Old Men", 2007, "Joel and Ethan Coen"], ["There Will Be Blood", 2007, "Paul Thomas Anderson"], ["The Dark Knight", 2008, "Christopher Nolan"],
    ["Inception", 2010, "Christopher Nolan"], ["Drive", 2011, "Nicolas Winding Refn"], ["Her", 2013, "Spike Jonze"],
    ["Interstellar", 2014, "Christopher Nolan"], ["Mad Max: Fury Road", 2015, "George Miller"], ["Arrival", 2016, "Denis Villeneuve"],
    ["Your Name", 2016, "Makoto Shinkai"], ["Blade Runner 2049", 2017, "Denis Villeneuve"], ["Parasite", 2019, "Bong Joon-ho"],
    ["Everything Everywhere All at Once", 2022, "Daniels"], ["Spider-Man: Across the Spider-Verse", 2023, "Joaquim Dos Santos"], ["Oppenheimer", 2023, "Christopher Nolan"],
    ["Dune: Part Two", 2024, "Denis Villeneuve"], ["The Boy and the Heron", 2023, "Hayao Miyazaki"], ["Perfect Days", 2023, "Wim Wenders"],
    ["Godzilla Minus One", 2023, "Takashi Yamazaki"], ["Furiosa: A Mad Max Saga", 2024, "George Miller"], ["Sinners", 2025, "Ryan Coogler"],
  ].map(([title, year, director]) => ({ title, kind: "Movie", year, director })),
  books: [ // title, author, year
    ["The King in Yellow", "Robert W. Chambers", 1895], ["Frankenstein", "Mary Shelley", 1818], ["Dracula", "Bram Stoker", 1897],
    ["The Picture of Dorian Gray", "Oscar Wilde", 1890], ["Pride and Prejudice", "Jane Austen", 1813], ["Moby-Dick", "Herman Melville", 1851],
    ["Crime and Punishment", "Fyodor Dostoevsky", 1917], ["The Brothers Karamazov", "Fyodor Dostoevsky", 2015], ["Anna Karenina", "Leo Tolstoy", 1944],
    ["The Metamorphosis", "Franz Kafka", 1996], ["The Great Gatsby", "F. Scott Fitzgerald", 1920], ["Mrs Dalloway", "Virginia Woolf", 1925],
    ["Brave New World", "Aldous Huxley", 1932], ["The Call of Cthulhu and Other Weird Stories", "H. P. Lovecraft", 2022], ["Nineteen Eighty-Four", "George Orwell", 1949],
    ["The Stranger", "Albert Camus", 1942], ["The Lord of the Rings", "J. R. R. Tolkien", 1954], ["The Hobbit", "J. R. R. Tolkien", 1937],
    ["Fahrenheit 451", "Ray Bradbury", 1953], ["Lolita", "Vladimir Nabokov", 1777], ["On the Road", "Jack Kerouac", 1957],
    ["Dune", "Frank Herbert", 1965], ["One Hundred Years of Solitude", "Gabriel García Márquez", 1971], ["Solaris", "Stanisław Lem", 1961],
    ["Slaughterhouse-Five", "Kurt Vonnegut", 1956], ["Gravity's Rainbow", "Thomas Pynchon", 1973], ["The Shining", "Stephen King", 1977],
    ["The Name of the Rose", "Umberto Eco", 1983], ["Neuromancer", "William Gibson", 1984], ["Blood Meridian", "Cormac McCarthy", 1985],
    ["Norwegian Wood", "Haruki Murakami", 1987], ["The Remains of the Day", "Kazuo Ishiguro", 1989], ["Beloved", "Toni Morrison", 1987],
    ["The Secret History", "Donna Tartt", 1992], ["Infinite Jest", "David Foster Wallace", 1996], ["House of Leaves", "Mark Z. Danielewski", 1998],
    ["The Road", "Cormac McCarthy", 2006], ["Never Let Me Go", "Kazuo Ishiguro", 2005], ["The Name of the Wind", "Patrick Rothfuss", 2007],
    ["Wolf Hall", "Hilary Mantel", 2009], ["The Hunger Games", "Suzanne Collins", 2008], ["A Game of Thrones", "George R. R. Martin", 1996],
    ["Annihilation", "Jeff VanderMeer", 2014], ["The Three-Body Problem", "Liu Cixin", 2008], ["Station Eleven", "Emily St. John Mandel", 2014],
    ["The Martian", "Andy Weir", 2011], ["Piranesi", "Susanna Clarke", 2020], ["Project Hail Mary", "Andy Weir", 2021],
    ["Klara and the Sun", "Kazuo Ishiguro", 2019], ["Tomorrow, and Tomorrow, and Tomorrow", "Gabrielle Zevin", 2022], ["Babel", "R. F. Kuang", 2022],
    ["Fourth Wing", "Rebecca Yarros", 2023], ["Intermezzo", "Sally Rooney", 2024], ["James", "Percival Everett", 2024],
    ["Orbital", "Samantha Harvey", 2023], ["Gideon the Ninth", "Tamsyn Muir", 2019], ["The Silmarillion", "J. R. R. Tolkien", 1977],
    ["Mexican Gothic", "Silvia Moreno-Garcia", 2020],
  ].map(([title, author, year]) => ({ title, author, year })),
};
const EX_TOTAL = Object.keys(COLLECTIONS).reduce((n, c) => n + (EX_REAL[c]?.length || 100), 0);
const EX_MONEY = { games: [6, 70], consoles: [45, 420], movies: [3, 45], music: [4, 60], books: [4, 35], comics: [3, 50] };
async function addExamples() {
  const rnd = exRand(Date.now()), btn = $("examples-add"); btn.disabled = true;
  // a few covers are stored at a time, and the library is saved along the way: a phone can drop the page at any moment,
  // and whatever is there by then stays. An item goes in only once its cover is stored.
  const under = new Set(); let failed = null, savedAt = 0;
  const progress = () => { const t = `Adding examples… ${made}/${EX_TOTAL}`; btn.textContent = t; toast(t); };
  const pick = a => a[Math.floor(rnd() * a.length)], between = (a, b) => a + rnd() * (b - a);
  const dateBack = years => { const d = new Date(Date.now() - rnd() * years * 365 * 864e5); return d.toISOString().slice(0, 10); };
  const digits = n => Array.from({ length: n }, () => Math.floor(rnd() * 10)).join("");
  const list = intoList(); let made = 0;   // the list that was open when it started
  try {
    progress();
    for (const colKey of Object.keys(COLLECTIONS)) {
      const col = COLLECTIONS[colKey], ratio = posterRatio(colKey), [lo, hi] = EX_MONEY[colKey];
      const real = EX_REAL[colKey], count = real ? real.length : 100;
      for (let k = 0; k < count; k++) {
        const n = Math.floor(k * 100 / count);   // where it falls among 100: the same share is wished for, sold, lent and borrowed
        const title = real ? real[k].title : pick(EX_A) + " " + pick(EX_B), wish = n >= 88, sold = n >= 80 && !wish;
        const item = { id: uid(), title, example: true, posterSeed: Math.floor(rnd() * 4294967295) };
        for (const f of col.fields) {
          if (f.k === "title" || f.k === "keepCur" || f.sold || f.loan || (wish ? f.owned : f.wish)) continue;
          if (f.options) { const opts = f.options.filter(Boolean); if (opts.length && rnd() < .93) item[f.k] = opts[Math.floor(Math.pow(rnd(), 1.6) * opts.length)]; continue; }
          if (f.type === "stars") { if (rnd() < .7) item.rating = Math.max(1, Math.round((5 - Math.pow(rnd(), 1.5) * 4) * 2) / 2); }
          else if (f.k === "hours") item.hours = 2 + Math.floor(Math.pow(rnd(), 2) * 110);
          else if (f.k === "finishedOn") { if (rnd() < .5) item.finishedOn = dateBack(4); }
          else if (f.k === "developer") item.developer = pick(["Studio Meridian", "Paper Lantern", "Northlight Works", "Atlas & Co."]);
          else if (f.k === "genre") item.genre = pick(["Action", "Adventure", "Role-Playing", "Puzzle", "Horror", "Drama"]);
          else if (f.k === "platform") item.platform = pick(PLATFORMS.slice(0, 20));
          else if (f.k === "manufacturer") item.manufacturer = pick(MAKERS.slice(0, 5));
          else if (f.k === "edition") { if (rnd() < .45) item.edition = pick(EX_EDITIONS[colKey]); }
          else if (f.k === "barcode") item.barcode = "0" + digits(11);
          else if (f.k === "isbn") item.isbn = "978" + digits(10);
          else if (f.k === "boughtFrom") item.boughtFrom = pick(EX_SHOPS);
          else if (f.k === "boughtOn") item.boughtOn = dateBack(9);
          else if (f.k === "tags") { if (rnd() < .45) setTags(item, [pick(EX_TAGS), pick(EX_TAGS)], EX_TAGS); }
          else if (f.k === "notes") { if (rnd() < .3) item.notes = pick(EX_NOTES); }
          else if (f.k === "label") item.label = pick(["Northlight Records", "Paper Lantern", "Harbour Sound", "Blue Hour"]);
          else if (f.k === "catno") item.catno = pick(["NLR", "PL", "HS", "BH"]) + " " + digits(3);
          else if (f.k === "country") item.country = pick(["United Kingdom", "Germany", "Japan", "United States", "Greece"]);
          else if (f.k === "publisher") item.publisher = pick(["Lantern Comics", "Harbour Press", "Northlight", "Meridian"]);
          else if (f.k === "number") item.number = String(1 + Math.floor(rnd() * 24));
          else if (f.k === "grade") { if (rnd() < .15) item.grade = "CGC " + pick(["9.8", "9.6", "9.4", "9.0", "8.5"]); }
          else if (f.k === "author" || f.k === "director" || f.k === "artist") item[f.k] = pick(EX_PEOPLE);
          else if (f.k === "studio") item.studio = pick(["Criterion", "Arrow Video", "Warner Bros.", "Studio Ghibli", "Second Sight", "Eureka"]);
          else if (f.k === "series") { if (rnd() < .5) item.series = pick(EX_B) + " Cycle"; }
          else if (f.k === "language") item.language = pick(["English", "English", "Greek", "Japanese", "French"]);
          else if (f.k === "model") item.model = pick(["SCPH", "DOL", "AGS", "CUH", "HAC", "NUS"]) + "-" + digits(4);
          else if (f.k === "serial") item.serial = digits(2) + pick(["A", "B", "K", "X"]) + digits(7);
          else if (f.k === "storage") item.storage = pick(["8 MB memory card", "120 GB", "500 GB", "1 TB", "2 TB", "None"]);
          else if (f.k === "season") item.season = String(1 + Math.floor(rnd() * 6));
          else if (f.k === "year") item.year = 1975 + Math.floor(rnd() * 51);
          else if (f.k === "imdb") item.imdb = Math.round((9.2 - Math.pow(rnd(), 1.4) * 5) * 10) / 10;
          else if (f.k === "rt") { if (rnd() < .85) item.rt = 25 + Math.floor(Math.sqrt(rnd()) * 75); }
          else if (f.k === "tmdb") item.tmdb = 45 + Math.floor(rnd() * 42);
          else if (f.k === "pages") item.pages = 120 + Math.floor(rnd() * 780);
          else if (f.k === "discs") item.discs = 1 + Math.floor(Math.pow(rnd(), 3) * 8);
        }
        if (real) for (const [f, v] of Object.entries(real[k])) if (v != null) item[f] = v;
        // money: what it cost, and what it's worth now (most hold or grow, some lose); a few bought abroad
        const paid = Math.round(Math.exp(between(Math.log(lo), Math.log(hi))) * 100) / 100;
        const worth = Math.round(paid * Math.exp((rnd() + rnd() + rnd()) / 3 * 2.2 - .75) * 100) / 100;
        const cur = rnd() < .08 ? "JPY" : rnd() < .1 ? "USD" : ui.money.cur, conv = c => convert(1, ui.money.cur, c) || 1;
        if (!wish) { item.price = cur === "JPY" ? Math.round(paid * conv("JPY")) : Math.round(paid * conv(cur) * 100) / 100; item.priceCur = cur; if (cur !== ui.money.cur && rnd() < .5) item.keepCur = cur; }
        if (rnd() < .92 || wish) { item.value = worth; item.valueCur = ui.money.cur; item.valueOn = today(); }
        if (wish) { item.wish = true; item.target = Math.round(worth * between(.75, 1.25) * 100) / 100; item.targetCur = ui.money.cur; }
        if (sold) {
          const got = Math.round(worth * between(.7, 1.15)); Object.assign(item, { sold: true, soldFor: got, soldForCur: ui.money.cur, soldOn: dateBack(2), soldTo: pick(["eBay", "Vinted", "A friend", "Local shop", "Flea market"]) });
          if (rnd() < .6) { item.soldCosts = Math.round((2 + got * .08) * 100) / 100; item.soldCostsCur = ui.money.cur; }
        }
        if (n >= 75 && n < 78) Object.assign(item, { lentTo: pick(EX_FRIENDS), lentOn: dateBack(1), ...(n > 75 ? { dueOn: soon(n === 76 ? -9 : 20) } : {}) });
        if (n >= 78 && n < 80) { for (const k of [...NOT_MINE, "priceCur", "valueCur", "valueOn"]) delete item[k]; Object.assign(item, { borrowed: true, borrowedFrom: pick(EX_FRIENDS), borrowedOn: dateBack(1), dueOn: soon(12) }); }
        item.added = item.boughtOn || dateBack(2);
        const name = `${item.id}.jpg`, bytes = await exPoster(title, ratio, exRand(item.posterSeed));
        const one = Store.putCover(name, bytes).then(() => {
          item.cover = name; putIn(item, wish || sold || item.borrowed ? "" : list); lib[colKey].push(item); made++; progress();
        }).catch(e => { failed ??= e; }).finally(() => under.delete(one));
        under.add(one); if (under.size >= 4) await Promise.race(under);
        if (failed != null) throw failed;
        if (made - savedAt >= 50) { savedAt = made; await persist(); render(); }
      }
    }
    await Promise.all(under); if (failed != null) throw failed;
    for (const c of Object.keys(COLLECTIONS)) if (FLOW[c] && !queue(c).length) enqueue(lib[c].filter(i => waiting(i, c)).slice(0, 5), c);
    await persist(); render(); toast(`Added ${made} examples: real titles for games, films and books, made-up ones elsewhere; some on the wishlist, sold, lent out and borrowed`);
  } catch (err) { await Promise.all(under); await persist(); render(); toast("Couldn't add all the examples: " + err, true); }
  finally { btn.disabled = false; btn.textContent = "Add examples to every tab"; }
}
async function removeExamples() {
  let gone = 0;
  for (const c of Object.keys(COLLECTIONS)) {
    const keep = [];
    for (const i of lib[c]) { if (i.example) { gone++; for (const n of picturesOf(i)) await Store.delCover(n).catch(() => {}); } else keep.push(i); }
    lib[c] = keep;
  }
  if (ui.sel && !current()) closePanel();
  await persist(); render(); toast(gone ? `Removed ${gone} examples` : "No examples to remove");
}
$("examples-add").addEventListener("click", () => { settings.close(); addExamples(); });
$("examples-remove").addEventListener("click", () => { settings.close(); removeExamples(); });

/* ---------- CSV: export, import, example. Columns are the field names as shown in the app (Title, Platform, …);
   import also accepts the internal names, in any order and any case. Excel-friendly: UTF-8 with a BOM, CRLF, and
   files saved by European Excel (semicolons) read fine. ---------- */
// A text that starts like a formula gets a ' in front, so a spreadsheet shows it instead of running it; import takes it off.
const csvCell = v => { let t = v == null ? "" : String(v); if (typeof v === "string" && /^'*[=+\-@\t]/.test(t)) t = "'" + t; return /[",;\r\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; };
/* CSV: one tab or all of them in one file. Every file has a Section column (Games, Consoles…), a Collection column (the
   name of the collection the item is in) and a Wishlist column (Yes for wished-for items), so everything comes back
   where it was. Columns are the fields' names; amounts are written in the currency each item is shown in. A CSV can't
   hold pictures: "Export everything with covers" makes a zip of the CSV and the covers, with a Cover and a Photos column. */
function csvColumns(colKeys) {
  const cols = [];
  for (const c of colKeys) for (const f of COLLECTIONS[c].fields) if (!cols.includes(f.label)) cols.push(f.label);
  return ["Section", "Collection", ...cols, "Added", "Wishlist", "Sold", "Borrowed", ...(colKeys.some(c => FLOW[c]) ? ["Up next"] : [])];
}
function toCSV(colKeys, entries, covers) {    // entries: [{ colKey, item }]
  colKeys = [].concat(colKeys);
  const head = [...csvColumns(colKeys), ...(covers ? ["Cover", "Photos"] : [])];
  const cell = (colKey, i, h0) => {
    if (h0 === "Section") return COLLECTIONS[colKey].label;
    if (h0 === "Collection") return listOf(i) && listName(listOf(i));
    if (h0 === "Cover") return i.cover;
    if (h0 === "Photos") return (Array.isArray(i.photos) ? i.photos : []).map(n => (kindOf(i, n) ? kindOf(i, n) + ": " : "") + n).join("; ");
    if (h0 === "Added") return i.added;
    if (h0 === "Wishlist") return i.wish ? "Yes" : "";
    if (h0 === "Sold") return i.sold ? "Yes" : "";
    if (h0 === "Borrowed") return i.borrowed ? "Yes" : "";
    if (h0 === "Up next") return waiting(i, colKey) ? i.next : "";
    const f = COLLECTIONS[colKey].fields.find(x => x.label === h0); if (!f || (f.sold || f.loan) && !showsField(f, i)) return "";
    return MONEY.has(f.k) ? amountIn(i, f.k, shownCur(i)) : i[f.k];
  };
  return "\ufeff" + [head.map(csvCell).join(","), ...entries.map(({ colKey, item }) => head.map(h0 => csvCell(cell(colKey, item, h0))).join(","))].join("\r\n") + "\r\n";
}
/* A zip with the files stored as they are (covers are compressed already), and reading one back, also when another
   program packed it again with compression. */
const crc32 = (() => { const t = new Uint32Array(256).map((_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n; }); return b => { let c = ~0; for (let k = 0; k < b.length; k++) c = t[(c ^ b[k]) & 255] ^ (c >>> 8); return ~c >>> 0; }; })();
function makeZip(files) {                      // files: [{ name, bytes }]
  const parts = [], dir = []; let at = 0, dirLen = 0;
  for (const { name, bytes } of files) {
    const nm = new TextEncoder().encode(name), crc = crc32(bytes);
    const head = (sig, size) => { const d = new DataView(new ArrayBuffer(size)); d.setUint32(0, sig, true); return d; };
    const l = head(0x04034b50, 30); l.setUint16(4, 20, true); l.setUint16(6, 0x800, true); l.setUint16(12, 0x21, true);
    l.setUint32(14, crc, true); l.setUint32(18, bytes.length, true); l.setUint32(22, bytes.length, true); l.setUint16(26, nm.length, true);
    const c = head(0x02014b50, 46); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x800, true); c.setUint16(14, 0x21, true);
    c.setUint32(16, crc, true); c.setUint32(20, bytes.length, true); c.setUint32(24, bytes.length, true); c.setUint16(28, nm.length, true); c.setUint32(42, at, true);
    parts.push(l, nm, bytes); dir.push(c, nm); at += 30 + nm.length + bytes.length; dirLen += 46 + nm.length;
  }
  const e = new DataView(new ArrayBuffer(22)); e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, dirLen, true); e.setUint32(16, at, true);
  const out = new Uint8Array(at + dirLen + 22); let o = 0;
  for (const p of [...parts, ...dir, e]) { const b = p instanceof DataView ? new Uint8Array(p.buffer) : p; out.set(b, o); o += b.length; }
  return out;
}
function readZip(bytes) {                      // → Map of name → async () => bytes
  const d = new DataView(bytes.buffer, bytes.byteOffset, bytes.length), files = new Map(); let e = bytes.length - 22;
  while (e >= 0 && d.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) return files;
  let p = d.getUint32(e + 16, true);
  for (let n = d.getUint16(e + 10, true); n > 0 && p + 46 <= bytes.length && d.getUint32(p, true) === 0x02014b50; n--) {
    const how = d.getUint16(p + 10, true), size = d.getUint32(p + 20, true), nl = d.getUint16(p + 28, true), at = d.getUint32(p + 42, true);
    files.set(new TextDecoder().decode(bytes.subarray(p + 46, p + 46 + nl)), async () => {
      const from = at + 30 + d.getUint16(at + 26, true) + d.getUint16(at + 28, true), raw = bytes.slice(from, from + size);
      if (how === 0) return raw;
      return new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).arrayBuffer());
    });
    p += 46 + nl + d.getUint16(p + 30, true) + d.getUint16(p + 32, true);
  }
  return files;
}
async function exportZip() {
  const entries = Object.keys(COLLECTIONS).flatMap(colKey => lib[colKey].filter(i => !i.example).map(item => ({ colKey, item })));
  if (!entries.length) { toast("Nothing to export: no items of your own yet"); return; }
  toast("Packing the covers…");
  try {
    const files = [{ name: "library.csv", bytes: new TextEncoder().encode(toCSV(Object.keys(COLLECTIONS), entries, true)) }]; let missing = 0, photos = 0;
    for (const { item } of entries) for (const name of picturesOf(item)) {
      const buf = await Store.getCover(name).catch(() => null), cover = name === item.cover;
      if (buf) { files.push({ name: (cover ? "covers/" : "photos/") + name, bytes: new Uint8Array(buf) }); if (!cover) photos++; } else missing++;
    }
    const where = await Store.exportBytes(`hakobune-${today()}.zip`, makeZip(files));
    toast(`Exported ${entries.length} with ${files.length - 1 - photos} covers${photos ? ` and ${photos} photo${photos === 1 ? "" : "s"}` : ""} to ${where}${missing ? ` (${missing} pictures couldn't be read)` : ""}`, missing > 0);
  } catch (e) { toast("Couldn't export: " + (e.message || e), true); }
}
// "1.234,56", "1,234.56", "€ 12,50", "1 234": the last of two kinds of separator is the decimal one, a separator that
// repeats isn't, and a single one before exactly three digits groups thousands (for a comma, or in an amount of money)
function readNumber(raw, cash) {
  let t = String(raw).replace(/[^\d.,-]/g, ""); if (!/\d/.test(t)) return undefined;
  const dot = t.lastIndexOf("."), comma = t.lastIndexOf(","), dec = dot > comma ? "." : ",", at = Math.max(dot, comma);
  if (at >= 0) {
    const one = t.split(dec).length === 2, both = dot >= 0 && comma >= 0, thousands = !both && /^-?[1-9]\d{0,2}[.,]\d{3}$/.test(t) && (cash || dec === ",");
    t = one && !thousands ? t.slice(0, at).replace(/[.,]/g, "") + "." + t.slice(at + 1) : t.replace(/[.,]/g, "");
  }
  const n = Number(t); return Number.isFinite(n) ? n : undefined;
}
function parseCSV(text) {
  text = text.replace(/^﻿/, "");
  const first = text.split(/\r?\n/, 1)[0], sep = (first.match(/;/g) || []).length > (first.match(/,/g) || []).length ? ";" : ",";
  const rows = []; let row = [], cell = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; }
    else if (c === '"') q = true;
    else if (c === sep) { row.push(cell); cell = ""; }
    else if (c === "\n" || c === "\r") { if (c === "\r" && text[i + 1] === "\n") i++; row.push(cell); rows.push(row); row = []; cell = ""; }
    else cell += c;
  }
  if (cell !== "" || row.length) { row.push(cell); rows.push(row); }
  return rows.filter(r => r.some(c => c.trim() !== ""));
}
const csvName = (colKey, what) => `${what}-${colKey}-${today()}.csv`;
const dupKey = (colKey, i) => [i.title, i.platform || i.author || i.format || i.manufacturer || "", ...(colKey === "music" ? [i.artist || ""] : colKey === "comics" ? [i.number ?? ""] : [])].map(v => String(v || "").trim().toLowerCase()).join("|");
async function exportCSV(all) {
  const keys = all ? Object.keys(COLLECTIONS) : [ui.col];
  const entries = keys.flatMap(colKey => lib[colKey].filter(i => !i.example).map(item => ({ colKey, item })));
  if (!entries.length) { toast(all ? "Nothing to export: no items of your own yet" : `Nothing to export: ${COLLECTIONS[ui.col].label} has no items of your own yet`); return; }
  const name = all ? `hakobune-all-${today()}.csv` : csvName(ui.col, "hakobune");
  try { const where = await Store.exportFile(name, toCSV(keys, entries)); toast(`Exported ${entries.length} to ${where}`); }
  catch (e) { toast("Couldn't export: " + e, true); }
}
async function exampleCSV() {
  const colKey = ui.col;
  const sample = {
    games: [{ title: "The Legend of Zelda: Ocarina of Time", platform: "Nintendo 64", region: "PAL", condition: "Good", completeness: "Complete in box", boughtFrom: "Flea market", boughtOn: "2024-05-12", price: 45, notes: "Gold cartridge" },
            { title: "Metal Gear Solid", platform: "PlayStation", edition: "Platinum", region: "PAL", condition: "Fair", completeness: "Game and case", price: 12.5 }],
    consoles: [{ title: "PlayStation 2 Slim", manufacturer: "Sony", model: "SCPH-90004", edition: "Black", region: "PAL", condition: "Good", completeness: "Console and cables", modded: "No", storage: "8 MB memory card", price: 60 },
               { title: "Game Boy Advance SP", manufacturer: "Nintendo", model: "AGS-001", edition: "Cobalt blue", region: "PAL", condition: "Like new", completeness: "Complete in box", modded: "Yes", notes: "Backlit screen mod" }],
    movies: [{ title: "Blade Runner", kind: "Movie", year: 1982, format: "4K UHD", edition: "Steelbook", region: "Region free", discs: 3, studio: "Warner Bros.", director: "Ridley Scott", condition: "New", price: 29.99 },
             { title: "Twin Peaks", kind: "Complete series", season: "1-3", format: "Blu-ray", region: "B (Europe, Africa, Oceania)", discs: 21, director: "David Lynch, Mark Frost", condition: "Good" }],
    music: [{ title: "Kind of Blue", artist: "Miles Davis", format: "Vinyl", size: "12\" LP (33 rpm)", label: "Columbia", catno: "CS 8163", country: "United States", year: 1959, genre: "Jazz", condition: "Very good plus (VG+)", sleeve: "Very good (VG)", price: 35 },
            { title: "Homogenic", artist: "Björk", format: "CD", label: "One Little Indian", year: 1997, condition: "Near mint (NM)", price: 6 }],
    comics: [{ title: "Akira, Vol. 1", series: "Akira", number: "1", kind: "Manga volume", author: "Katsuhiro Otomo", language: "English", pages: 364, isbn: "9781935429005", condition: "Like new" },
             { title: "The Amazing Spider-Man", series: "The Amazing Spider-Man", number: "300", kind: "Single issue", author: "David Michelinie", artist: "Todd McFarlane", publisher: "Marvel", year: 1988, grade: "CGC 9.4", price: 400 }],
    books: [{ title: "Dune", author: "Frank Herbert", series: "Dune", format: "Paperback", language: "English", pages: 617, isbn: "9780441172719", condition: "Good", price: 9.99 },
            { title: "Neuromancer", author: "William Gibson", series: "Sprawl", format: "Mass market", language: "English", pages: 271, isbn: "9780441569595", condition: "Like new" }],
  };
  // the example has every collection, so it shows the Collection column too; the last game is on the wishlist
  sample.games.push({ title: "Panzer Dragoon Saga", platform: "Saturn", region: "PAL", completeness: "Complete in box", target: 400, wish: true });
  const entries = Object.keys(COLLECTIONS).flatMap(k => sample[k].map(r => ({ colKey: k, item: { added: today(), ...r } })));
  try { const where = await Store.exportFile(`example-all-collections.csv`, toCSV(Object.keys(COLLECTIONS), entries)); toast(`Saved an example CSV to ${where}`); if (T) Store.showExports().catch(() => {}); }
  catch (e) { toast("Couldn't save the example: " + e, true); }
}
async function importCSV(text, zip) {          // zip: the files of an export with covers, see readZip
  const rows = parseCSV(text);
  if (rows.length < 2) { toast("That file has no rows under its header", true); return; }
  const norm = t => String(t || "").trim().toLowerCase().replace(/[^a-z0-9]+/g, "");
  const heads = rows[0].map(norm), wishAt = heads.indexOf("wishlist"), soldAt = heads.indexOf("sold"), borrowedAt = heads.indexOf("borrowed"), coverAt = heads.indexOf("cover"), photosAt = heads.indexOf("photos");
  // which tab a row belongs to: its Section cell (name or key), else the open one
  const byCol = {}; for (const [k, c] of Object.entries(COLLECTIONS)) { byCol[norm(k)] = k; byCol[norm(c.label)] = k; byCol[norm(c.one)] = k; byCol[norm(c.many || "")] = k; }
  byCol.movies = "movies"; byCol.tv = "movies"; byCol.movie = "movies"; byCol.book = "books"; byCol.game = "games"; byCol.console = "consoles"; byCol.album = byCol.vinyl = byCol.cd = "music"; byCol.comics = byCol.comic = byCol.manga = byCol.comicsmanga = byCol.comicsandmanga = "comics"; delete byCol[""];
  // files saved before there could be several collections had the section in their Collection column
  let colAt = heads.indexOf("section"), listAt = heads.indexOf("collection");
  if (colAt < 0 && listAt >= 0 && rows.slice(1).every(r => !String(r[listAt] || "").trim() || byCol[norm(r[listAt])])) { colAt = listAt; listAt = -1; }
  const listFor = name => { name = String(name || "").trim().slice(0, 40); if (!name) return intoList(); if (/^collection$/i.test(name)) return ""; return lib.lists.find(l => l.name.toLowerCase() === name.toLowerCase())?.id || addList(name); };
  const same = (colKey, i) => dupKey(colKey, i) + (i.wish ? "|w" : i.sold ? "|s" : i.borrowed ? "|b" : "");
  const maps = {};
  const fieldMap = colKey => maps[colKey] ||= (() => {
    const m = new Map(); for (const f of COLLECTIONS[colKey].fields) { m.set(norm(f.label), f); m.set(norm(f.k), f); }
    m.set("added", { k: "added" }); m.set("dateadded", { k: "added" }); if (FLOW[colKey]) m.set("upnext", { k: "next", type: "number" }); m.set("name", COLLECTIONS[colKey].fields[0]); return m;
  })();
  const used = new Set(), counts = {}, seen = {}, fresh = [], knownTags = allTags();
  let dup = 0, untitled = 0, covers = 0, photos = 0;
  // a cover from the zip, for a new item or one already here without its own
  const bringCover = async (item, r) => {
    const name = zip && coverAt >= 0 ? String(r[coverAt] || "").trim() : "", get = name && zip.get("covers/" + name); if (!get || (item.cover && !hasPoster(item))) return;
    try { const bytes = await get(); (await createImageBitmap(new Blob([bytes]))).close(); bytes.ext = /\.(webp|png)$/i.exec(name)?.[1].toLowerCase() || "jpg"; await setCover(item, bytes); covers++; } catch (e) { /* not a picture: the item comes without it */ }
  };
  const bringPhotos = async (item, r) => {         // the same for its photos
    if (!zip || photosAt < 0 || picturesOf(item).length > (item.cover ? 1 : 0)) return;
    for (const [name, kind] of String(r[photosAt] || "").split(/\s*;\s*/).filter(Boolean).map(t => t.split(/:\s+/)).map(t => [t.pop(), t[0]])) { const get = zip.get("photos/" + name); if (!get) continue;
      try { const bytes = await get(); (await createImageBitmap(new Blob([bytes]))).close(); const own = `${item.id}-p${uid()}.${/\.(webp|png)$/i.exec(name)?.[1].toLowerCase() || "jpg"}`; await Store.putCover(own, bytes); item.photos = [...(item.photos || []), own]; if (kind) setKind(item, own, kind); photos++; } catch (e) { /* not a picture */ } }
  };
  for (const r of rows.slice(1)) {
    if (!r.some(c => String(c).trim())) continue;
    const colKey = colAt >= 0 ? byCol[norm(r[colAt])] || ui.col : ui.col, m = fieldMap(colKey);
    const item = { id: uid(), added: today() };
    rows[0].forEach((h0, i) => {
      const f = m.get(norm(h0)); if (!f) return; used.add(i);
      const raw = String(r[i] ?? "").trim().replace(/^'(?='*[=+\-@\t])/, ""); if (!raw) return;
      if (f.type === "number" || f.type === "stars") { const n = readNumber(raw, MONEY.has(f.k)); if (n !== undefined) item[f.k] = f.type === "stars" ? Math.max(.5, Math.min(5, Math.round(n * 2) / 2)) : n; }
      else if (f.type === "tags") setTags(item, [raw], knownTags);
      else if (f.options) item[f.k] = f.options.find(o => o.toLowerCase() === raw.toLowerCase()) || raw;
      else item[f.k] = raw;
    });
    if (!item.title) { untitled++; continue; }
    for (const k of ["price", "value", "target", "soldFor", "soldCosts"]) if (known(item[k])) item[k + "Cur"] = item.keepCur || ui.money.cur;
    if (soldAt >= 0 && /^(yes|y|true|1|x|sold)$/i.test(String(r[soldAt] || "").trim())) item.sold = true;
    else if (borrowedAt >= 0 && /^(yes|y|true|1|x|borrowed)$/i.test(String(r[borrowedAt] || "").trim())) item.borrowed = true;
    else if (wishAt >= 0 ? /^(yes|y|true|1|x|wishlist)$/i.test(String(r[wishAt] || "").trim()) : ui.shelf === "wish") item.wish = true;
    else putIn(item, listAt >= 0 ? listFor(r[listAt]) : intoList());
    // what was here before the import, so each row matches one item and two copies of a game stay two
    const here = seen[colKey] ||= lib[colKey].reduce((m2, i) => { const k = same(colKey, i); m2.has(k) ? m2.get(k).push(i) : m2.set(k, [i]); return m2; }, new Map());
    const twin = here.get(same(colKey, item))?.shift(); if (twin) { dup++; if (item.list && !listOf(twin)) putIn(twin, item.list); await bringCover(twin, r); await bringPhotos(twin, r); continue; }
    await bringCover(item, r); await bringPhotos(item, r); lib[colKey].push(item); fresh.push({ colKey, item }); counts[colKey] = (counts[colKey] || 0) + 1;
  }
  for (const at of [colAt, listAt, wishAt, soldAt, borrowedAt, zip ? coverAt : -1, zip ? photosAt : -1]) if (at >= 0) used.add(at);
  // a file of every tab has columns that only some of them use: only a name no tab knows is worth mentioning
  const ignored = rows[0].filter((h0, i) => !used.has(i) && String(h0).trim() && !Object.keys(COLLECTIONS).some(k => fieldMap(k).has(norm(h0))));
  const added = Object.values(counts).reduce((a, b) => a + b, 0);
  if (added || covers || photos) { await persist(); render(); }
  const into = Object.entries(counts).map(([k, n]) => `${n} into ${COLLECTIONS[k].label}`).join(", ");
  toast([added ? `Imported ${into}` : "Nothing new to import", covers && `${covers} covers`, photos && `${photos} photos`, dup && `${dup} already there`, untitled && `${untitled} without a title`, ignored.length && `ignored columns: ${ignored.join(", ")}`].filter(Boolean).join(" · "), !added && !dup);
  offerCovers(fresh);
}
$("zip-export").addEventListener("click", () => { settings.close(); exportZip(); });
$("csv-export").addEventListener("click", () => { settings.close(); exportCSV(false); });
$("csv-export-all").addEventListener("click", () => { settings.close(); exportCSV(true); });
$("csv-example").addEventListener("click", () => { settings.close(); exampleCSV(); });
$("csv-folder").addEventListener("click", () => Store.showExports().catch(e => toast("Couldn't open the folder: " + e, true)));
$("csv-import").addEventListener("change", e => { const f = e.target.files[0]; e.target.value = ""; if (f) { settings.close(); importOther(f); } });

/* ---------- moving in from another app: a PriceCharting collection export (collection.zip, or the CSV inside it) or
   a GAMEYE restore point (.ged). Games and consoles go to their own collections whichever tab is open. An item that
   is already here (same title, edition and platform, ignoring accents, punctuation and "Version") is not added
   again: its empty fields are filled in, and PriceCharting's market value is refreshed, so importing a newer
   PriceCharting export updates the values. Nothing you typed is overwritten. ---------- */
function platformFrom(name) {
  let region = "", n = String(name || "").trim();
  const m = n.match(/^(PAL|JP)\s+(.*)$/); if (m) { region = m[1] === "PAL" ? "PAL" : "NTSC-J"; n = m[2]; }
  const key = n.toLowerCase().replace(/[^a-z0-9]+/g, "");
  const map = { playstation: "PlayStation", playstation1: "PlayStation", playstation2: "PlayStation 2", playstation3: "PlayStation 3",
    playstation4: "PlayStation 4", playstation5: "PlayStation 5", psp: "PSP", playstationvita: "PS Vita", psvita: "PS Vita",
    nintendods: "Nintendo DS", nintendo3ds: "Nintendo 3DS", gameboy: "Game Boy", gameboycolor: "Game Boy Color", gameboyadvance: "Game Boy Advance",
    gamecube: "GameCube", nintendo64: "Nintendo 64", supernintendo: "SNES", snes: "SNES", nes: "NES", wii: "Wii", wiiu: "Wii U",
    nintendoswitch: "Nintendo Switch", nintendoswitch2: "Nintendo Switch 2", xbox: "Xbox", xbox360: "Xbox 360", xboxone: "Xbox One",
    xboxseriesx: "Xbox Series X|S", segagenesis: "Mega Drive", segamegadrive: "Mega Drive", segadreamcast: "Dreamcast", dreamcast: "Dreamcast",
    segasaturn: "Saturn", segamastersystem: "Master System", pcgames: "PC", pc: "PC" };
  return { platform: map[key] || n, region };
}
const makerOf = p => /^(PlayStation|PSP|PS )/.test(p) ? "Sony" : /^(Nintendo|Game Boy|GameCube|Wii|SNES|NES)/.test(p) ? "Nintendo"
  : /^Xbox/.test(p) ? "Microsoft" : /^(Mega Drive|Dreamcast|Saturn|Master System)/.test(p) ? "Sega" : "";
const splitEdition = t => { const m = String(t || "").trim().match(/^(.*?)\s*\[([^\]]+)\]$/); return m ? [m[1], m[2]] : [String(t || "").trim(), ""]; };
function boxed(colKey, { box, manual, sealed }) {
  const g = colKey === "games";
  if (sealed) return g ? "Sealed" : "Complete in box";
  if (box && manual) return "Complete in box";
  if (box) return g ? "Game and case" : "Boxed, missing parts";
  return g ? "Game only" : "Console only";
}
function placeItem(colKey, platform, item) {
  const k = colKey === "games" ? "platform" : "manufacturer", v = colKey === "games" ? platform : makerOf(platform);
  item[k] = v || "Unknown"; if (!v) item.check = k;
  return { colKey, item };
}
const PC_CONDITION = { "normal wear": "Good", "like new": "Like new", mint: "Like new", new: "New", sealed: "Sealed", "heavy wear": "Fair", damaged: "Poor" };
function fromPriceCharting(r) {
  const { platform, region } = platformFrom(r["console-name"]);
  const [title, edition] = splitEdition(r["product-name"]);
  const colKey = /console/i.test(r.folder || "") || /\bconsole\b/i.test(title) ? "consoles" : "games";
  const inc = String(r["include-string"] || "").toLowerCase(), cents = k => Number(r[k]) > 0 ? Number(r[k]) / 100 : undefined;
  return placeItem(colKey, platform, {
    title, edition, region,
    condition: PC_CONDITION[String(r["condition-string"] || "").toLowerCase()] || r["condition-string"] || "",
    completeness: boxed(colKey, { box: inc.includes("box"), manual: inc.includes("manual"), sealed: /\b(new|sealed)\b/.test(inc) && !inc.includes("item") }),
    price: cents("cost-basis-in-pennies"), priceCur: cents("cost-basis-in-pennies") ? "USD" : undefined,
    value: cents("price-in-pennies"), valueCur: cents("price-in-pennies") ? "USD" : undefined, valueAuto: cents("price-in-pennies") ? true : undefined, valueOn: today(),
    boughtOn: /^\d{4}-\d\d-\d\d$/.test(r["date-purchased"] || "") ? r["date-purchased"] : "",
    added: /^\d{4}-\d\d-\d\d$/.test(r["date-entered"] || "") ? r["date-entered"] : "",
    notes: r.notes || "", pcId: r.id || "",
  });
}
// GAMEYE stores platforms and countries as numbers; these are the ones read from real GAMEYE backups so far
const GE_PLATFORM = { 4: "Game Boy", 5: "Game Boy Advance", 8: "Nintendo DS", 11: "PlayStation 2", 12: "PlayStation 3", 13: "PSP",
  39: "Game Boy Color", 41: "Nintendo 3DS", 46: "PlayStation 4", 105: "PlayStation 5" };
const GE_REGION = { 3: "NTSC-J", 15: "PAL" };   // ids 1 and 5 held PAL copies too, so they say nothing reliable
function fromGameye(r) {
  const [title, edition] = splitEdition(r.title);
  const platform = GE_PLATFORM[r.platform] || "", mask = Number(r.mask) || 0;
  const colKey = r.category === 1 || /\bconsole\b/i.test(title) ? "consoles" : "games";
  const notes = r.note || "";
  return placeItem(colKey, platform, {
    title, edition, region: GE_REGION[r.country] || "",
    completeness: boxed(colKey, { box: !!(mask & 2), manual: !!(mask & 4) }),
    price: Number(r.paid) > 0 ? Number(r.paid) / 100 : undefined, priceCur: Number(r.paid) > 0 ? ui.money.cur : undefined,
    added: r.created ? new Date(r.created * 1000).toISOString().slice(0, 10) : "", notes,
  });
}
// Matching across apps: titles are compared as words with accents, punctuation and "Version" dropped and roman
// numerals read as numbers ("Kingdom Hearts II" = "Kingdom Hearts 2"), and never across regions (a PAL and a
// Japanese copy stay two items). If that finds nothing, a looser match also drops a trailing "… Edition" and words
// like "The", "Remake", "Console" or "1TB", but only when it points at exactly one item and the editions agree
// (one side has none, or they start with the same word), so two different copies are never merged.
const ROMAN = { ii: "2", iii: "3", iv: "4", v: "5", vi: "6", vii: "7", viii: "8", ix: "9", x: "10" };
// Japanese Pokémon titles as GAMEYE lists them ("Pocket Monsters Gin") against PriceCharting's ("Pokemon Silver")
const ALIAS = { pocket: "", monsters: "pokemon", gin: "silver", kin: "gold", midori: "green", aka: "red", ao: "blue" };
const fold = v => String(v || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const words = v => fold(v).replace(/[^a-z0-9]+/g, " ").trim().split(" ").filter(Boolean).map(w => ROMAN[w] || w);
const platformKey = i => words(i.platform || i.manufacturer).join("");
const exactKey = (c, i) => [c, words(i.title).filter(w => w !== "version").join(""), words(i.edition).join(""), platformKey(i)].join("|");
const looseKey = (c, i) => [c, words(i.title).map(w => w in ALIAS ? ALIAS[w] : w).filter(w => w && !/^(version|the|remake|remastered|console|\d+(gb|tb))$/.test(w))
  .join(" ").replace(/( \w+)? edition$/, "").replace(/ /g, ""), platformKey(i)].join("|");
const sameRegion = (a, b) => !a.region || !b.region || a.region === b.region;
const sameEdition = (a, b) => !a.edition || !b.edition || words(a.edition)[0] === words(b.edition)[0];
function findSame(colKey, item, addedNow) {
  const list = lib[colKey].filter(i => !addedNow.has(i.id) && sameRegion(i, item)).sort((a, b) => !!a.sold - !!b.sold);   // a copy still owned before one that was sold
  if (item.pcId) { const m = list.find(i => i.pcId === item.pcId); if (m) return m; }
  const ek = exactKey(colKey, item), exact = list.find(i => exactKey(colKey, i) === ek); if (exact) return exact;
  const lk = looseKey(colKey, item), loose = list.filter(i => looseKey(colKey, i) === lk && sameEdition(i, item));
  return loose.length === 1 ? loose[0] : null;
}
const FRESH_VALUE = new Set(["value", "valueCur", "valueAuto", "valueOn"]);
async function refreshRates() {             // European Central Bank rates of the day, via Frankfurter
  try {
    const r = await (await fetch("https://api.frankfurter.dev/v1/latest?base=USD&symbols=EUR,JPY")).json();
    if (r.rates?.EUR) { ui.money.rates = { USD: 1, ...r.rates }; ui.money.ratesOn = r.date || today(); keepUi(); return true; }
  } catch (e) {}
  return false;
}
async function importOther(file) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const binary = (bytes[0] === 0x50 && bytes[1] === 0x4b) || new TextDecoder().decode(bytes.slice(0, 15)) === "SQLite format 3";
  let rows;
  try {
    let text = binary ? null : new TextDecoder().decode(bytes);
    const zip = binary && bytes[0] === 0x50 ? readZip(bytes) : null;
    if (zip?.has("library.csv")) return importCSV(new TextDecoder().decode(await zip.get("library.csv")()), zip);
    if (binary) {
      const r = await Store.openImport(bytes);
      if (r.kind === "gameye") { rows = r.rows.filter(x => x.title).map(fromGameye); } else text = r.text;
    }
    if (text != null) {
      const t = parseCSV(text), head = t[0]?.map(x => x.trim().toLowerCase()) || [];
      if (!head.includes("product-name") || !head.includes("console-name")) return importCSV(text);
      rows = t.slice(1).filter(r => r.some(Boolean)).map(r => fromPriceCharting(Object.fromEntries(head.map((k, i) => [k, (r[i] ?? "").trim()]))));
    }
  } catch (e) { toast("Couldn't read that file: " + (e.message || e), true); return; }
  const valued = rows.some(r => r.item.valueAuto);
  const counts = { games: 0, consoles: 0 }; let updated = 0, same = 0;
  const addedNow = new Set();
  for (const { colKey, item } of rows) {
    if (!item.title) continue;
    for (const k of Object.keys(item)) if (item[k] === "" || item[k] == null) delete item[k];
    const old = findSame(colKey, item, addedNow);
    if (old) {
      let changed = false;
      for (const [k, v] of Object.entries(item)) {
        if (k === "added") continue;
        // current values follow the newest import unless one was typed by hand; everything else only fills gaps
        const fresh = FRESH_VALUE.has(k) ? old.valueAuto !== false : k === "pcId";
        if (fresh ? old[k] !== v : old[k] == null || old[k] === "") { old[k] = v; changed = true; }
      }
      changed ? updated++ : same++;
    } else {
      item.id = uid(); item.added ||= today(); putIn(item, intoList()); lib[colKey].push(item); addedNow.add(item.id); counts[colKey]++;
    }
  }
  if (counts.games || counts.consoles || updated || valued) { await persist(); render(); setTimeout(announceTargets, 4000); }
  const unsure = rows.filter(r => r.item.check && lib[r.colKey].includes(r.item)).length;
  const added = [counts.games && `${counts.games} ${counts.games === 1 ? "game" : "games"}`, counts.consoles && `${counts.consoles} ${counts.consoles === 1 ? "console" : "consoles"}`].filter(Boolean).join(" and ");
  toast([added ? `Imported ${added}` : "Nothing new to import", updated && `${updated} already here, filled in`, same && `${same} unchanged`,
    unsure && `⚠ ${unsure} with an unknown platform, marked to check`, valued && "current values updated"].filter(Boolean).join(" · "));
  offerCovers(rows.filter(r => addedNow.has(r.item.id)));
  return { added: counts, updated, same };
}

/* ---------- wishlist: switch with Collection / Wishlist next to the tabs. A wished-for item has a target price
   instead of what was paid; once its current value is at or below the target it's marked ✓ (in the list, on its
   cover, in its panel), and the app says so when it starts and after current values change. "I bought it" moves it
   into the collection with today's date. ---------- */
function showShelf(shelf, list = ui.list) {
  if (ui.sel || ui.isNew) closePanel();
  ui.shelf = shelf; ui.list = list; ui.picked.clear(); bulkUndo = null; keepUi(); Wall.reset(); render(); $("main").scrollTop = 0;
}
for (const b of document.querySelectorAll(".shelf [data-shelf]")) b.addEventListener("click", () => {
  const shelf = b.dataset.shelf; if ((ui.shelf || "owned") !== shelf) showShelf(shelf); else if (shelf === "owned") ListMenu.toggle();
});

/* ---------- the collections menu (▾ next to the open one's name): everything owned, or one of the user's collections;
   add, rename, delete. Deleting a collection never deletes its items: they're still in Collection. ---------- */
const ListMenu = (() => {
  const box = $("list-menu"), btn = $("list-menu-btn"); let mode = "";
  const row = (text, run, props = {}, ...kids) => { const b = h("button", { type: "button", className: "menu-row", ...props }, h("span", { className: "menu-t", textContent: text }), ...kids); b.addEventListener("click", run); return b; };
  const save = async () => { await persist(); render(); };
  function nameForm(value, label, done) {
    const input = h("input", { value, maxLength: 40, ariaLabel: "Collection name", placeholder: "Name, such as For sale", autocomplete: "off", spellcheck: false }), note = h("small", { className: "menu-note" });
    const f = h("form", { className: "menu-form" }, input, h("div", { className: "row" }, h("button", { className: "btn small primary", textContent: label }), h("button", { type: "button", className: "btn small quiet", textContent: "Cancel", onclick: () => draw("") })), note);
    f.addEventListener("submit", e => {
      e.preventDefault(); const name = input.value.trim().replace(/\s+/g, " ");
      if (!name) { note.textContent = "Type a name first."; return; }
      if (name.toLowerCase() !== value.toLowerCase() && [...lib.lists.map(l => l.name), "Wishlist", "Collection", "Loans", "Sold"].some(n => n.toLowerCase() === name.toLowerCase())) { note.textContent = "That name is taken."; return; }
      done(name);
    });
    setTimeout(() => { input.focus(); input.select(); }, 0);
    return f;
  }
  function draw(m) {
    mode = m;
    const open = ui.shelf !== "owned" ? null : ui.list, one = lib.lists.find(l => l.id === open);
    const entry = (id, name, note) => row(name, () => { close(); showShelf("owned", id); }, { ariaCurrent: String(id === open) }, ...(note ? [h("span", { className: "n", textContent: note })] : []), h("span", { className: "n", textContent: inListCount(id) || "" }));
    const kids = [entry("all", "Collection", "Everything you own"), ...(lib.lists.length ? [h("div", { className: "menu-head", textContent: "Your collections" }), ...[...lib.lists].sort((a, b) => byName(a.name, b.name)).map(l => entry(l.id, l.name))] : []), h("hr")];
    if (mode === "new") kids.push(nameForm("", "Create", async name => { const id = addList(name); close(); showShelf("owned", id); await save(); toast(`Created ${name}`); }));
    else if (mode === "rename" && one) kids.push(nameForm(one.name, "Rename", async name => { one.name = name; close(); await save(); }));
    else if (mode === "delete" && one) {
      const n = inListCount(one.id);
      kids.push(h("div", { className: "menu-form" }, h("small", { className: "menu-note", textContent: n ? `Delete ${one.name}? Its ${n} ${n === 1 ? "item stays" : "items stay"} in Collection.` : `Delete ${one.name}? It's empty.` }),
        h("div", { className: "row" }, h("button", { type: "button", className: "btn small danger", textContent: "Delete collection", onclick: async () => {
          const gone = one.id;
          for (const c of Object.keys(COLLECTIONS)) for (const i of lib[c]) if (i.list === gone) putIn(i, "");
          lib.lists = lib.lists.filter(l => l.id !== gone); close(); showShelf("owned", "all"); await save(); toast(`Deleted ${one.name}`);
        } }), h("button", { type: "button", className: "btn small quiet", textContent: "Cancel", onclick: () => draw("") }))));
    } else {
      kids.push(row("New collection…", () => draw("new")));
      if (one) kids.push(row(`Rename ${one.name}…`, () => draw("rename")));
      if (one) kids.push(row(`Delete ${one.name}…`, () => draw("delete"), { className: "menu-row danger" }));
    }
    box.replaceChildren(...kids);
  }
  function open() {
    draw(""); box.hidden = false; btn.setAttribute("aria-expanded", "true");
    const r = btn.parentElement.getBoundingClientRect();
    box.style.left = Math.max(8, Math.min(r.left, innerWidth - box.offsetWidth - 8)) + "px"; box.style.top = r.bottom + 6 + "px";
    box.querySelector("[aria-current=true]")?.focus({ preventScroll: true });
  }
  function close() { box.hidden = true; btn.setAttribute("aria-expanded", "false"); }
  btn.addEventListener("click", () => box.hidden ? open() : close());
  document.addEventListener("pointerdown", e => { if (!box.hidden && !box.contains(e.target) && !e.target.closest(".shelf")) close(); });
  box.addEventListener("keydown", e => {
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key]; if (!step || e.target.matches("input")) return;
    e.preventDefault(); e.stopPropagation(); const all = [...box.querySelectorAll("button")]; all[(all.indexOf(document.activeElement) + step + all.length) % all.length]?.focus();
  });
  return { toggle: () => box.hidden ? open() : close(), close: () => { if (box.hidden) return false; if (mode) draw(""); else { close(); btn.focus(); } return true; } };
})();
$("queue").addEventListener("click", async () => {
  const item = current(); if (!item) return; flushEdit();
  if (item.next) { delete item.next; renumber(queue()); } else enqueue([item]);
  await persist(); openPanel(item.id); toast(item.next ? `${item.title} is number ${item.next} in Up next` : `${item.title} is out of Up next`);
});
/* ---------- the filter menu ---------- */
const Filter = (() => {
  const box = $("filter-menu"), btn = $("show"), openGroups = new Set(["status", "platform", "manufacturer", "format"]);
  const changed = () => { Wall.reset(); $("main").scrollTop = 0; render(); draw(); };
  function draw() {
    const f = filterNow(), pool = items().filter(matchesSearch), at = document.activeElement?.dataset?.key, top = box.scrollTop, kids = [];
    kids.push(h("div", { className: "filter-head" }, h("span", { className: "menu-head", textContent: "Filter " + (COLLECTIONS[ui.col].many || COLLECTIONS[ui.col].label.toLowerCase()) }),
      h("button", { type: "button", className: "link", textContent: "Clear all", hidden: !filterCount(), dataset: { key: "clear" }, onclick: () => { delete ui.show[ui.col]; changed(); } })));
    for (const x of facetsOf(ui.col)) {
      const n = new Map(), on = f.ticks[x.k] || []; for (const i of pool) if (passes(i, x.k)) for (const v of facetValues(i, x.k)) n.set(v, (n.get(v) || 0) + 1);
      for (const v of on) if (!n.has(v)) n.set(v, 0);
      const named = [...n.keys()].filter(Boolean); if (!named.length) continue;
      named.sort((a, b) => x.options ? x.options.indexOf(a) - x.options.indexOf(b) : byName(a, b)); if (n.has("")) named.push("");
      const d = h("details", { className: "facet", open: openGroups.has(x.k) || on.length > 0 }, h("summary", { dataset: { key: "g-" + x.k } }, x.label, on.length ? h("i", { textContent: on.length }) : ""),
        h("div", { className: "facet-list" }, ...named.map(v => h("label", { className: "check" }, h("input", { type: "checkbox", checked: on.includes(v), dataset: { key: x.k + "|" + v }, onchange: e => {
          const l = f.ticks[x.k] || []; f.ticks[x.k] = e.target.checked ? [...l, v] : l.filter(y => y !== v); changed();
        } }), h("span", { textContent: v || "Not set" }), h("i", { className: "n", textContent: n.get(v) })))));
      d.addEventListener("toggle", () => d.open ? openGroups.add(x.k) : openGroups.delete(x.k)); kids.push(d);
    }
    if (ui.shelf === "owned" && hasRating(ui.col)) kids.push(h("label", { className: "facet-row" }, h("span", { textContent: "My rating" }),
      h("select", { dataset: { key: "rating" }, onchange: e => { f.rating = Number(e.target.value); changed(); } }, ...[0, 5, 4, 3, 2, 1].map(v => h("option", { value: v, textContent: v ? (v === 5 ? "★ 5" : `★ ${v} or more`) : "Any", selected: f.rating === v })))));
    const year = (k, ph) => h("input", { type: "number", min: 0, max: 9999, placeholder: ph, ariaLabel: `Year, ${ph}`, value: f[k], dataset: { key: k }, onchange: e => { f[k] = Number(e.target.value) || ""; changed(); } });
    kids.push(h("div", { className: "facet-row" }, h("span", { textContent: "Year" }), year("from", "from"), year("to", "to")));
    box.replaceChildren(...kids); box.scrollTop = top;
    if (at) [...box.querySelectorAll("[data-key]")].find(e => e.dataset.key === at)?.focus({ preventScroll: true });
  }
  function open() {
    draw(); box.hidden = false; btn.setAttribute("aria-expanded", "true"); const r = btn.getBoundingClientRect();
    box.style.top = r.bottom + 6 + "px"; box.style.left = Math.max(8, Math.min(innerWidth - box.offsetWidth - 8, r.left)) + "px"; box.style.maxHeight = innerHeight - r.bottom - 16 + "px";
    box.querySelector("input, summary")?.focus({ preventScroll: true });
  }
  function close(back) { if (box.hidden) return false; box.hidden = true; btn.setAttribute("aria-expanded", "false"); if (back) btn.focus(); return true; }
  btn.addEventListener("click", () => box.hidden ? open() : close());
  document.addEventListener("pointerdown", e => { if (!e.target.closest("#filter-menu, #show")) close(); }); addEventListener("resize", () => close());
  return { close };
})();
/* ---------- the sort menu: pick what to sort by; the picked one again turns the order around ---------- */
const Sort = (() => {
  const box = $("sort-menu"), btn = $("sort"), self = { keys: [] };
  function draw() {
    const now = sortKey(), at = document.activeElement?.dataset?.sort;
    box.replaceChildren(h("p", { className: "menu-head", textContent: "Sort by" }), ...self.keys.map(k => {
      const on = k === now, down = on && dirOf(k) < 0;
      return h("button", { type: "button", className: "menu-row", ariaCurrent: String(on), title: on ? "Turn the order around" : "", dataset: { sort: k }, onclick: () => {
        if (on) ui.dir[sortId()] = -dirOf(k); else { ui.sort[sortId()] = k; delete ui.dir[sortId()]; }
        keepUi(); Wall.reset(); $("main").scrollTop = 0; render(); draw();
      } }, h("span", { className: "menu-t", textContent: label(ui.col, k) }), on ? h("span", { className: "sort-way", textContent: down ? "↓" : "↑", role: "img", ariaLabel: down ? "descending" : "ascending" }) : "");
    }));
    if (at) [...box.querySelectorAll("[data-sort]")].find(e => e.dataset.sort === at)?.focus({ preventScroll: true });
  }
  function open() {
    draw(); box.hidden = false; btn.setAttribute("aria-expanded", "true"); const r = btn.getBoundingClientRect();
    box.style.top = r.bottom + 6 + "px"; box.style.left = Math.max(8, Math.min(innerWidth - box.offsetWidth - 8, r.left)) + "px"; box.style.maxHeight = innerHeight - r.bottom - 16 + "px";
    box.querySelector("[aria-current=true]")?.focus({ preventScroll: true });
  }
  self.close = back => { if (box.hidden) return false; box.hidden = true; btn.setAttribute("aria-expanded", "false"); if (back) btn.focus(); return true; };
  btn.addEventListener("click", () => box.hidden ? open() : self.close());
  box.addEventListener("keydown", e => { const step = { ArrowDown: 1, ArrowUp: -1 }[e.key]; if (!step) return; e.preventDefault(); e.stopPropagation(); const all = [...box.querySelectorAll("button")]; all[(all.indexOf(document.activeElement) + step + all.length) % all.length]?.focus(); });
  document.addEventListener("pointerdown", e => { if (!e.target.closest("#sort-menu, #sort")) self.close(); }); addEventListener("resize", () => self.close());
  return self;
})();
/* ---------- the Backlog view: what's under way, what's up next in the order you drag it into, and everything waiting. ---------- */
const Board = (() => {
  const board = $("board"), DO = { start: "Start", finish: "Finish", resume: "Resume", add: "Add to Up next", drop: "Remove from Up next", back: "Put back" }, ZONES = ["now", "next", "wait"];
  const act = (k, ic) => { const b = h("button", { type: "button", className: ic ? "icon" : "btn small", dataset: { do: k } }); if (ic) { b.title = b.ariaLabel = DO[k]; b.append(icon(ic)); } else b.textContent = DO[k]; return b; };
  function line(i, zone) {
    const col = COLLECTIONS[ui.col], F = FLOW[ui.col], paused = i.status === F.paused, sub = [paused && "Paused", col.sub(i), zone === "now" && known(i.hours) && `${i.hours} h played`].filter(Boolean).join(" · ");
    return keep("line", i, [zone, zone === "next" ? i.next : "", i.title, sub, i.cover, i.rating, ...SCORES.map(k => i[k]), marksOn()].join("\n"), old => h("div", { className: "line" + (paused ? " paused" : ""), dataset: { id: i.id } },
      Object.assign(h("button", { type: "button", className: "grip", title: "Drag to another list, or use the arrow keys", ariaLabel: `${i.title}${zone === "next" ? `, number ${i.next}` : ""}. Left and right move it to another list${zone === "next" ? ", up and down change the order" : ""}` }), { innerHTML: '<svg class="i" aria-hidden="true"><use href="#i-grip"/></svg>' }),
      zone === "next" && h("span", { className: "nr", textContent: i.next }), coverAgain(i, old),
      h("button", { type: "button", className: "line-t" }, h("b", { textContent: i.title || "Untitled" }), h("span", { textContent: sub }), ((ui.marks.mine && known(i.rating)) || SCORES.some(k => ui.marks[k] && known(i[k]))) && h("span", { className: "line-s" }, ui.marks.mine && known(i.rating) && h("i", { className: "mine", title: `My rating: ${i.rating} of 5`, textContent: starsText(i.rating) }), ...scoreEls(i, SCORES.filter(k => ui.marks[k])))),
      ...(zone === "now" ? [act(paused ? "resume" : "finish"), Object.assign(act("back", "back"), { title: `Back to ${F.wait}`, ariaLabel: `Back to ${F.wait}` })] : zone === "next" ? [act("start"), act("drop", "close")] : [Object.assign(act("start", "play"), { title: F.start, ariaLabel: F.start }), act("add", "plus")])));
  }
  function draw(list) {
    const F = FLOW[ui.col], shown = new Set(list), now = list.filter(i => i.status === F.now).concat(F.paused ? list.filter(i => i.status === F.paused) : []), next = queue().filter(i => shown.has(i)), wait = list.filter(i => waiting(i) && !i.next);
    $("lane-now-t").textContent = F.nowT; $("lane-wait-t").textContent = F.wait;
    for (const [k, l] of [["now", now], ["next", next], ["wait", wait]]) { $("lane-" + k + "-n").textContent = l.length || ""; place($("lane-" + k), l.map(i => line(i, k))); $("lane-" + k + "-none").hidden = l.length > 0; }
    const un = list.filter(i => !i.status).length, narrowed = filterCount() > 0 || ui.q.trim();
    $("lane-now-none").textContent = narrowed ? "Nothing here with these filters." : `Drag something here, or press its Start button.`;
    $("lane-next-none").textContent = narrowed ? "Nothing here with these filters." : `Drag something here, or press + in ${F.wait}.`;
    $("lane-wait-none").textContent = narrowed ? "Nothing here with these filters." : un ? `${un} ${un === 1 ? COLLECTIONS[ui.col].one + " has" : (COLLECTIONS[ui.col].many || COLLECTIONS[ui.col].label.toLowerCase()) + " have"} no status. Set it to ${F.wait} in the panel, or for many at once in the List.` : "Nothing waiting.";
    $("pick-btn").disabled = !list.some(i => waiting(i));
  }
  async function done(msg) { await persist(); render(); if (msg) toast(msg); }
  board.addEventListener("click", e => {
    const b = e.target.closest("[data-do], .grip"); if (!b) return; e.stopPropagation(); if (b.matches(".grip")) return;
    const row = b.closest(".line"), i = lib[ui.col].find(x => x.id === row.dataset.id), F = FLOW[ui.col], lane = row.parentElement, at = [...lane.children].indexOf(row); if (!i) return;
    const what = b.dataset.do; let msg = "";
    if (what === "add") enqueue([i]); else if (what === "drop") delete i.next; else if (what === "back") setStatus(i, F.wait); else if (what === "finish") { setStatus(i, F.done); msg = `${i.title} is finished`; } else setStatus(i, F.now);
    renumber(queue()); done(msg).then(() => { if (ui.sel === i.id) openPanel(i.id); (lane.children[Math.min(at, lane.children.length - 1)]?.querySelector(`[data-do="${what}"]`) || $("pick-btn")).focus({ preventScroll: true }); });
  });
  // order: the line follows the pointer between the others; with a filter on, it goes next to the ones that show
  function reorder(id, before) { const l = queue(), i = l.find(x => x.id === id); l.splice(l.indexOf(i), 1); const k = before ? l.findIndex(x => x.id === before) : -1; l.splice(k < 0 ? l.length : k, 0, i); renumber(l); }
  const zoneOf = row => row.parentElement.id.slice(5), restOf = (box, row) => [...box.querySelectorAll(".line")].filter(x => x !== row);
  // to another list, or to another place in Up next (before: whose place it takes)
  async function moveTo(id, from, to, before) {
    const i = lib[ui.col].find(x => x.id === id), F = FLOW[ui.col]; if (!i || (from === to && to !== "next")) { render(); return; }
    if (to === "next") { enqueue([i]); reorder(id, before); } else setStatus(i, to === "now" ? F.now : F.wait);
    renumber(queue()); await done(); if (ui.sel === id) openPanel(id);
  }
  /* Dragging: a copy of the line hangs on the pointer and a gap shows where it lands. With a mouse from anywhere on the line,
     with a finger by its handle, so the lists still scroll. Only Up next has an order of its own; the other two take it as a whole. */
  board.addEventListener("pointerdown", e => {
    const row = e.target.closest(".line"), grip = e.target.closest(".grip"); if (!row || e.button || !e.isPrimary || (!grip && (e.pointerType !== "mouse" || e.target.closest("[data-do]")))) return;
    const id = row.dataset.id, from = zoneOf(row), r0 = row.getBoundingClientRect(), gap = h("div", { className: "line-gap" }); let x = e.clientX, y = e.clientY, ghost = null, raf = 0;
    if (grip) e.preventDefault();
    const put = () => {
      const lanes = ZONES.map(z => $("lane-" + z)), far = l => { const r = l.parentElement.getBoundingClientRect(); return Math.hypot(Math.max(r.left - x, 0, x - r.right), Math.max(r.top - y, 0, y - r.bottom)); };
      const to = lanes.reduce((a, b) => far(b) < far(a) ? b : a), rest = restOf(to, row);
      const after = to.id === "lane-next" ? rest.find(l => { const r = l.getBoundingClientRect(); return y < r.top + r.height / 2; }) : to.id === "lane-" + from ? row : rest[0];
      if (gap.parentElement !== to || (gap.nextElementSibling === row ? row.nextElementSibling : gap.nextElementSibling) !== (after === row ? row.nextElementSibling : after || null)) to.insertBefore(gap, after || null);
      for (const l of lanes) l.parentElement.classList.toggle("over", l === to);
    };
    const lift = () => {
      ghost = row.cloneNode(true); ghost.classList.add("ghost"); ghost.removeAttribute("data-id"); ghost.style.width = r0.width + "px"; gap.style.height = r0.height + "px";
      document.body.append(ghost); row.classList.add("drag"); document.body.classList.add("dragging"); put(); raf = requestAnimationFrame(run);
    };
    const run = () => {                          // near an edge, the list under the pointer scrolls, and so does the page
      const box = gap.parentElement?.parentElement, page = $("main").getBoundingClientRect(); let went = !gap.isConnected;
      for (const [el, r] of [[box, box?.getBoundingClientRect()], [$("main"), page]]) { if (!el) continue; const by = y < r.top + 50 ? -8 : y > Math.min(r.bottom, page.bottom) - 40 ? 8 : 0, was = el.scrollTop; if (by) { el.scrollTop += by; if (el.scrollTop !== was) { went = true; break; } } }
      if (went) put(); raf = requestAnimationFrame(run);
    };
    const follow = () => { ghost.style.transform = `translate3d(${r0.left + x - e.clientX}px, ${r0.top + y - e.clientY}px, 0)`; };
    const move = ev => { if (ev.pointerId !== e.pointerId) return; x = ev.clientX; y = ev.clientY; if (!ghost) { if (!grip && Math.hypot(x - e.clientX, y - e.clientY) < 6) return; lift(); } follow(); put(); };
    const finish = keep => {
      for (const [t, f] of all) document.removeEventListener(t, f, true); cancelAnimationFrame(raf); if (!ghost) return;
      const eat = ev => { ev.stopPropagation(); ev.preventDefault(); }; addEventListener("click", eat, { capture: true, once: true }); setTimeout(() => removeEventListener("click", eat, true), 0);      // letting go isn't a click on the line
      const to = gap.parentElement && zoneOf(gap); let next = gap.nextElementSibling; if (next === row) next = row.nextElementSibling;
      const g = gap.getBoundingClientRect(); gap.remove(); row.classList.remove("drag"); document.body.classList.remove("dragging"); for (const l of board.children) l.classList.remove("over");
      if (keep && to && !matchMedia("(prefers-reduced-motion: reduce)").matches) ghost.animate([{ transform: ghost.style.transform }, { transform: `translate3d(${g.left}px, ${g.top}px, 0)`, opacity: .4 }], { duration: 160, easing: "ease-out" }).onfinish = () => ghost.remove(); else ghost.remove();
      if (keep && to) moveTo(id, from, to, next?.dataset.id); else render();
    };
    const end = ev => { if (ev.pointerId === e.pointerId) finish(ev.type === "pointerup"); }, esc = ev => { if (ev.key === "Escape" && ghost) { ev.preventDefault(); ev.stopPropagation(); finish(false); } };
    const all = [["pointermove", move], ["pointerup", end], ["pointercancel", end], ["keydown", esc]]; for (const [t, f] of all) document.addEventListener(t, f, true);
  });
  board.addEventListener("keydown", e => {
    const grip = e.target.closest(".grip"), up = { ArrowUp: -1, ArrowDown: 1 }[e.key], side = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (!grip || !(up || side)) return; e.preventDefault(); e.stopPropagation();
    const row = grip.closest(".line"), id = row.dataset.id, from = zoneOf(row), focus = () => board.querySelector(`[data-id="${CSS.escape(id)}"] .grip`)?.focus();
    if (side) { const to = ZONES[ZONES.indexOf(from) + side]; if (to) moveTo(id, from, to).then(focus); return; }
    const to = up < 0 ? row.previousElementSibling : row.nextElementSibling; if (!to || from !== "next") return;
    moveTo(id, from, from, up < 0 ? to.dataset.id : to.nextElementSibling?.dataset.id).then(focus);
  });
  return { draw };
})();
/* ---------- Pick for me: one at random from what's waiting, within the search and filters ----------
   Opened like a loot case: a strip of covers rushes past the marker, ticks as each one goes by, slows down and stops on the
   pick, which was drawn before the strip was made. The colour under a cover says how long it has been waiting: the longer,
   the rarer. A click on the strip, Skip, Enter or Space goes straight to the end. Reduced motion: no strip rushing by, just the pick. */
const Pick = (() => {
  const dlg = $("pick"), reel = $("reel"), strip = $("reel-strip"), again = $("pick-again"), still = matchMedia("(prefers-reduced-motion: reduce)");
  const CELLS = 46, WIN = 40, TIME = 5200, had = new Set(); let item = null, run = null, audio = null;
  const daysIn = i => { const d = [i.added, i.boughtOn].map(d => Date.parse(d)).filter(n => n > 0); return d.length ? Math.max(0, Math.floor((Date.now() - Math.min(...d)) / 864e5)) : 0; };
  const tierOf = i => { const d = daysIn(i); return d < 30 ? 1 : d < 180 ? 2 : d < 365 ? 3 : d < 1095 ? 4 : 5; };
  const waited = i => { const d = daysIn(i), n = d >= 365 ? [Math.floor(d / 365), "year"] : d >= 30 ? [Math.floor(d / 30), "month"] : [d, "day"]; return n[0] ? `Waiting for ${n[0]} ${n[1]}${n[0] > 1 ? "s" : ""}` : "New today"; };
  function note(f, at, len, vol, type = "sine") {
    if (!ui.pickSound) return;
    try { audio ||= new AudioContext(); audio.resume(); const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime + at; o.type = type; o.frequency.value = f;
      g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0001, t + len); o.connect(g).connect(audio.destination); o.start(t); o.stop(t + len + .02); } catch (e) {}
  }
  function draw(all) {                           // everything once before anything twice
    let l = all.filter(i => !had.has(i.id)); if (!l.length) { had.clear(); l = all.filter(i => i !== item); if (!l.length) l = all; }
    const i = l[Math.floor(Math.random() * l.length)]; had.add(i.id); return i;
  }
  function filler(all, win) {                    // the covers going by: shuffled rounds of what's waiting, never the same one twice in a row
    const out = []; let bag = [];
    for (let k = 0; k < CELLS; k++) {
      if (k === WIN) { out.push(win); continue; }
      if (!bag.length) { bag = [...all]; for (let n = bag.length - 1; n > 0; n--) { const m = Math.floor(Math.random() * (n + 1)); [bag[n], bag[m]] = [bag[m], bag[n]]; } }
      const bad = [out[k - 1], k + 1 === WIN && win]; let at = bag.findIndex(i => !bad.includes(i)); if (at < 0) at = 0; out.push(bag.splice(at, 1)[0]);
    }
    return out;
  }
  const cell = i => { const c = coverEl(i); if (c.load) { near.unobserve(c); c.load(); } return h("div", { className: `reel-cell tier-${tierOf(i)}` }, c); };
  const middle = c => c.offsetLeft + c.offsetWidth / 2, put = x => { strip.style.transform = `translate3d(${reel.clientWidth / 2 - x}px, 0, 0)`; };
  function stop() { if (run) cancelAnimationFrame(run.raf); run = null; }
  function spin() {
    const all = visible().filter(i => waiting(i)); if (!all.length) { dlg.close(); return; }
    stop(); item = draw(all); const quick = still.matches || all.length < 2, list = quick ? [item] : filler(all, item), cells = list.map(cell);
    reel.className = `reel ${ui.col}`; strip.style.transition = "none"; strip.replaceChildren(...cells); $("reel-sparks").replaceChildren();
    $("pick-name").textContent = $("pick-sub").textContent = ""; $("pick-start").textContent = FLOW[ui.col].start; $("pick-start").disabled = $("pick-queue").disabled = true; $("pick-queue").hidden = false;
    $("pick-from").textContent = `From ${all.length} in ${FLOW[ui.col].wait}${filterCount() || ui.q.trim() ? ", with your search and filters" : ""}`;
    const win = cells[quick ? 0 : WIN]; run = { win, n: all.length, raf: 0 };
    if (quick) { land(true); return; }
    again.disabled = false; again.textContent = "Skip"; const from = middle(cells[2]), to = middle(win) + (Math.random() - .5) * win.offsetWidth * .8, step = middle(cells[1]) - middle(cells[0]), me = run; let t0 = 0, last = 0, beat = 0;
    put(from);
    const frame = t => {
      if (run !== me) return; t0 ||= t; const p = Math.min(1, (t - t0) / TIME), x = from + (to - from) * (1 - Math.pow(1 - p, 3.6)), at = Math.floor((x - from) / step + .5);
      put(x); if (at !== last) { last = at; if (t - beat > 45) { beat = t; note(1500, 0, .035, .05, "triangle"); } }
      if (p < 1) me.raf = requestAnimationFrame(frame); else land();
    };
    me.raf = requestAnimationFrame(frame);
  }
  function land(quiet) {
    const { win, n } = run, tier = tierOf(item), col = COLLECTIONS[ui.col]; stop();
    strip.style.transition = quiet ? "none" : ""; put(middle(win)); win.classList.add("won"); reel.classList.add("landed", `tier-${tier}`);
    $("pick-name").textContent = item.title; $("pick-sub").textContent = [col.sub(item), item.genre, waited(item)].filter(Boolean).join(" · ");
    again.textContent = "Spin again"; again.disabled = n < 2; $("pick-queue").hidden = !!item.next; $("pick-start").disabled = $("pick-queue").disabled = false;
    if (still.matches) return;
    [523, 659, 784, 1047, 1319].slice(0, tier + 1).forEach((f, k) => note(f, k * .08, .5, .09)); navigator.vibrate?.(tier > 3 ? [20, 40, 30] : 20);
    $("reel-sparks").replaceChildren(...Array.from({ length: 10 + tier * 6 }, () => {
      const s = h("i", {}), a = Math.random() * Math.PI * 2, d = 80 + Math.random() * 60 * (1 + tier / 3);
      s.animate([{ transform: "translate(0, 0) scale(1)", opacity: 1 }, { transform: `translate(${Math.cos(a) * d * 1.6}px, ${Math.sin(a) * d}px) scale(.2)`, opacity: 0 }], { duration: 700 + Math.random() * 600, easing: "cubic-bezier(.1, .7, .3, 1)", fill: "forwards" }); return s;
    }));
  }
  const drawSound = () => { const b = $("pick-sound"); b.setAttribute("aria-pressed", String(ui.pickSound)); b.title = ui.pickSound ? "Sound is on" : "Sound is off"; b.replaceChildren(icon(ui.pickSound ? "sound" : "mute")); };
  $("pick-btn").addEventListener("click", () => { had.clear(); drawSound(); dlg.showModal(); again.focus(); spin(); });
  again.addEventListener("click", () => run ? land() : spin()); reel.addEventListener("click", () => { if (run) land(); });
  $("pick-sound").addEventListener("click", () => { ui.pickSound = !ui.pickSound; keepUi(); drawSound(); note(1047, 0, .2, .08); });
  dlg.addEventListener("close", () => { stop(); strip.replaceChildren(); $("reel-sparks").replaceChildren(); });
  addEventListener("resize", () => { const w = strip.querySelector(".won"); if (dlg.open && w) { strip.style.transition = "none"; put(middle(w)); } });
  $("pick-queue").addEventListener("click", async () => { enqueue([item]); dlg.close(); await persist(); render(); toast(`${item.title} is number ${item.next} in Up next`); });
  $("pick-start").addEventListener("click", async () => { setStatus(item, FLOW[ui.col].now); renumber(queue()); dlg.close(); await persist(); render(); toast(`${item.title} is in ${FLOW[ui.col].nowT}`); });
})();
$("got-it").addEventListener("click", async () => {
  const item = current(); if (!item?.wish && !item?.borrowed) return;
  delete item.wish; endLoan(item); item.boughtOn = today(); putIn(item, "");
  await persist(); closePanel(); render();
  toast(`${item.title} moved to your collection. Add what you paid in its panel.`);
});
/* ---------- sold: "Mark as sold" in the panel, or for several in the List, asks for the price, costs, date and buyer.
   The item leaves Collection (and its totals) and moves to Sold, with everything known about it. "Back in collection"
   undoes it; what was typed stays with the item, unseen, in case it's sold again. ---------- */
const Sale = (() => {
  const dlg = $("sale"), val = k => { const n = Number($("sale-" + k).value); return $("sale-" + k).value === "" || isNaN(n) ? undefined : n; };
  let list = [];
  // several for one price: each gets its share by current value, or an equal one when not every value is known
  function shares(total, cur) {
    if (total === undefined) return list.map(() => undefined);
    const v = list.map(i => amountIn(i, "value", cur)), sum = v.reduce((a, b) => a + (b || 0), 0), by = list.length > 1 && sum > 0 && v.every(x => x !== undefined);
    const f = cur === "JPY" ? 1 : 100, out = v.map(x => Math.floor(total * f * (by ? x / sum : 1 / list.length) + 1e-6) / f);
    out[0] = Math.round((out[0] + total - out.reduce((a, b) => a + b, 0)) * f) / f; return out;                // the cents left over
  }
  function draw() {
    const cur = ui.money.cur, got = val("for"), costs = val("costs") || 0, paid = list.map(i => amountIn(i, "price", cur)), all = paid.every(p => p !== undefined), one = list.length === 1;
    const m = got === undefined || !all ? undefined : roundIn(got - costs - paid.reduce((a, b) => a + b, 0), cur);
    $("sale-note").textContent = [got === undefined ? "The price can be filled in later, too." : m !== undefined ? `${m < 0 ? "Loss" : "Profit"} ${money(Math.abs(m), cur)}${costs ? " after costs" : ""}` : `No profit shown: what you paid isn't known${one ? "" : " for all of them"}.`,
      !one && `The amounts are for all ${list.length} together, divided ${list.every(i => amountIn(i, "value", cur) !== undefined) ? "by their current values" : "equally"}.`].filter(Boolean).join(" ");
    $("sale-note").classList.toggle("gain", m > 0);
  }
  function open(l) {
    list = l; if (!l.length) return; const one = l.length === 1 ? l[0] : null, cur = ui.money.cur;
    $("sale-title").textContent = one ? `Sold: ${one.title}` : `Sold: ${l.length} ${COLLECTIONS[ui.col].many || COLLECTIONS[ui.col].label.toLowerCase()}`;
    $("sale-for-l").textContent = `Sold for (${cur})`; $("sale-costs-l").textContent = `Selling costs (${cur})`;
    $("sale-for").value = one ? amountIn(one, "soldFor", cur) ?? "" : ""; $("sale-costs").value = one ? amountIn(one, "soldCosts", cur) ?? "" : "";
    $("sale-on").value = one?.soldOn || today(); $("sale-to").value = one?.soldTo || "";
    $("sale-tos").replaceChildren(...[...new Set([...Object.keys(COLLECTIONS).flatMap(c => lib[c].map(i => i.soldTo)), "eBay", "Vinted"].filter(Boolean))].slice(0, 40).map(v => h("option", { value: v })));
    draw(); dlg.showModal(); $("sale-for").focus();
  }
  $("sale-form").addEventListener("input", draw);
  $("sale-form").addEventListener("submit", async e => {
    e.preventDefault(); const cur = ui.money.cur, got = shares(val("for"), cur), costs = shares(val("costs"), cur), on = $("sale-on").value, to = $("sale-to").value.trim(), l = list; if (!l.length) return; list = [];
    l.forEach((i, n) => {
      i.sold = true; endLoan(i);
      for (const [k, v] of [["soldFor", got[n]], ["soldCosts", costs[n]]]) if (v === undefined) { delete i[k]; delete i[k + "Cur"]; } else { i[k] = v; i[k + "Cur"] = cur; }
      for (const [k, v] of [["soldOn", on], ["soldTo", to]]) if (v) i[k] = v; else delete i[k];
    });
    dlg.close(); if (ui.sel) closePanel(); endBulk(); await persist();
    const m = l.map(i => madeIn(i, cur)), sum = m.every(x => x !== undefined) ? m.reduce((a, b) => a + b, 0) : undefined;
    toast(`${l.length === 1 ? l[0].title : l.length} moved to Sold${sum !== undefined ? ` · ${sum < 0 ? "loss" : "profit"} ${money(Math.abs(sum), cur)}` : ""}`);
  });
  async function back(l) {
    if (!l.length) return; for (const i of l) delete i.sold;
    if (ui.sel) closePanel(); endBulk(); await persist(); toast(`${l.length === 1 ? l[0].title : l.length} back in your collection`);
  }
  return { open, back };
})();
const pickedNow = () => items().filter(i => ui.picked.has(i.id));
$("sell").addEventListener("click", () => { const i = current(); if (i) Sale.open([i]); });
$("unsell").addEventListener("click", () => { const i = current(); if (i?.sold) Sale.back([i]); });
$("bulk-sell").addEventListener("click", () => Sale.open(pickedNow()));
$("bulk-unsell").addEventListener("click", () => Sale.back(pickedNow()));
/* ---------- loans: "Lend…" in the panel, or for several in the List, asks who, since when and when it's due back. A lent
   item stays in Collection and its totals, and shows in Loans too. Something borrowed is added in Loans; it isn't yours, so it
   counts nowhere else. Once it's given back it leaves the library, and Undo brings it back. ---------- */
function endLoan(i) { for (const k of ["borrowed", ...LOAN.map(f => f.k)]) delete i[k]; }
const Loans = (() => {
  const dlg = $("loan"); let list = [];
  function open(l) {
    if (!l.length) return; list = l; const people = [...new Set(Object.keys(COLLECTIONS).flatMap(c => lib[c].flatMap(i => [i.lentTo, i.borrowedFrom])).filter(Boolean))];
    $("loan-title").textContent = l.length === 1 ? `Lend ${l[0].title}` : `Lend ${l.length} ${COLLECTIONS[ui.col].many || COLLECTIONS[ui.col].label.toLowerCase()}`;
    $("loan-to").value = ""; $("loan-on").value = today(); $("loan-due").value = ""; $("loan-people").replaceChildren(...people.slice(0, 40).map(v => h("option", { value: v })));
    dlg.showModal(); $("loan-to").focus();
  }
  $("loan-form").addEventListener("submit", async e => {
    e.preventDefault(); const to = $("loan-to").value.trim(), on = $("loan-on").value, due = $("loan-due").value, l = list; if (!to || !l.length) { $("loan-to").focus(); return; } list = [];
    for (const i of l) { i.lentTo = to; delete i.example; for (const [k, v] of [["lentOn", on], ["dueOn", due]]) if (v) i[k] = v; else delete i[k]; }
    dlg.close(); const one = ui.sel; endBulk(); await persist(); if (one) openPanel(one); toast(`${l.length === 1 ? l[0].title : l.length} lent to ${to}${due ? `, due back ${day(due)}` : ""}`);
  });
  async function back(l) {
    const gone = l.filter(isBorrowed), mine = l.filter(isLent); if (!gone.length && !mine.length) return;
    flushEdit(); for (const i of mine) endLoan(i);
    if (gone.length) Trash.take(ui.col, gone);
    const keepOpen = ui.shelf === "owned" && ui.sel; if (ui.sel) closePanel(); endBulk(); await persist(); if (keepOpen) openPanel(keepOpen);
    const name = x => x.length === 1 ? x[0].title : String(x.length), text = [mine.length && `${name(mine)} ${mine.length === 1 ? "is" : "are"} back`, gone.length && `Gave back ${name(gone)}`].filter(Boolean).join(" · ");
    gone.length ? Trash.said(text) : toast(text);
  }
  // at the start: what's due today or late. Said once, until that changes
  function announce() {
    const due = Object.keys(COLLECTIONS).flatMap(c => lib[c].filter(i => onLoan(i) && i.dueOn && i.dueOn <= today())), sig = due.map(i => i.id + i.dueOn).sort().join();
    if (sig === (ui.money.loansSeen || "")) return; ui.money.loansSeen = sig; keepUi(); if (!due.length) return;
    toast(due.length === 1 ? `${due[0].title}: ${loanText(due[0])}` : `${due.length} loans are due back`, false, { label: "Show", run: () => { if (!lib[ui.col].some(i => due.includes(i))) ui.col = Object.keys(COLLECTIONS).find(c => lib[c].includes(due[0])); showShelf("loans"); } });
  }
  return { open, back, announce };
})();
$("lend").addEventListener("click", () => { const i = current(); if (i) Loans.open([i]); });
$("returned").addEventListener("click", () => { const i = current(); if (i) Loans.back([i]); });
$("bulk-lend").addEventListener("click", () => Loans.open(pickedNow()));
$("bulk-returned").addEventListener("click", () => Loans.back(pickedNow()));
function announceTargets() {
  const hits = Object.keys(COLLECTIONS).flatMap(c => lib[c].filter(reached));
  if (!hits.length) return;
  const sig = hits.map(i => i.id + ":" + i.value).sort().join(",");
  if (sig === ui.money.targetsSeen) return;                    // say it once per change, not on every start
  ui.money.targetsSeen = sig; keepUi();
  toast(hits.length === 1 ? `✓ ${hits[0].title} is at or below your target price` : `✓ ${hits.length} wishlist items are at or below your target price`);
}

/* ---------- stats: one collection at a time (owned items only). Headline tiles, then charts drawn as inline SVG:
   donuts for what the collection is made of (8 colours in a fixed order, the rest folded into "Other"), histograms
   of what was paid, what it's worth and the profit on each item, the collection's value over time, paid against
   worth item by item, and purchases by year. Every mark has a tooltip; colours come from CSS tokens per theme. ---------- */
const esc = t => String(t ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const niceStep = (span, n) => { const raw = span / n, p = Math.pow(10, Math.floor(Math.log10(raw || 1))); return [1, 2, 2.5, 5, 10].map(m => m * p).find(s => s >= raw) || p * 10; };
function donut(title, rows) {          // rows: [[label, count]] sorted desc
  const total = rows.reduce((a, r) => a + r[1], 0); if (!total) return "";
  const top = rows.slice(0, 7), rest = rows.slice(7).reduce((a, r) => a + r[1], 0);
  if (rest) top.push(["Other", rest]);
  const R = 70, r = 46, C = 90; let a0 = -Math.PI / 2, segs = "";
  top.forEach(([k, n], idx) => {
    const a1 = a0 + n / total * Math.PI * 2, large = a1 - a0 > Math.PI ? 1 : 0, gap = top.length > 1 ? .012 : 0;
    const s0 = a0 + gap, s1 = a1 - gap, pt = (rad, a) => `${(C + rad * Math.cos(a)).toFixed(2)},${(C + rad * Math.sin(a)).toFixed(2)}`;
    const d = top.length === 1 ? `M${C},${C - R}A${R},${R} 0 1 1 ${C - .01},${C - R}L${C - .01},${C - r}A${r},${r} 0 1 0 ${C},${C - r}Z`
      : `M${pt(R, s0)}A${R},${R} 0 ${large} 1 ${pt(R, s1)}L${pt(r, s1)}A${r},${r} 0 ${large} 0 ${pt(r, s0)}Z`;
    const cls = k === "Other" || k === "Not set" ? "c-other" : `c${idx + 1}`;
    segs += `<path class="${cls}" d="${d}" data-tip="${esc(k)}: ${n} (${Math.round(n / total * 100)}%)"/>`;
    a0 = a1;
  });
  const legend = top.map(([k, n], idx) => `<li><i class="${k === "Other" || k === "Not set" ? "c-other" : `c${idx + 1}`}"></i><span>${esc(k)}</span><b>${Math.round(n / total * 100)}%</b></li>`).join("");
  return `<section class="st-card st-donut"><h3>${esc(title)}</h3><div class="st-donut-body"><svg viewBox="0 0 180 180" role="img" aria-label="${esc(title)}">${segs}
    <text x="90" y="88" class="st-c-big">${total}</text><text x="90" y="106" class="st-c-small">items</text></svg><ul class="st-legend">${legend}</ul></div></section>`;
}
function histogram(title, values, fmt, diverging) {
  if (values.length < 2) return "";
  let lo = Math.min(...values), hi = Math.max(...values); if (!diverging) lo = Math.min(0, lo);
  const step = niceStep(hi - lo || 1, 10), start = Math.floor(lo / step) * step, nb = Math.max(1, Math.ceil((hi - start) / step + 1e-9));
  const bins = Array.from({ length: nb }, (_, b) => ({ a: start + b * step, n: 0 }));
  for (const v of values) bins[Math.min(nb - 1, Math.floor((v - start) / step))].n++;
  const W = Box.w, H = Box.h, L = 30, B = 22, max = Math.max(...bins.map(b => b.n)), bw = (W - L) / nb;
  const yStep = niceStep(max, 4); let grid = "";
  for (let y = 0; y <= max; y += yStep) { const yy = H - B - y / max * (H - B - 10); grid += `<line x1="${L}" x2="${W}" y1="${yy}" y2="${yy}" class="st-grid-l"/><text x="${L - 6}" y="${yy + 3}" class="st-ax" text-anchor="end">${y}</text>`; }
  const bars = bins.map((b, k) => {
    const h0 = b.n / max * (H - B - 10), x = L + k * bw + 1, cls = diverging ? (b.a + step / 2 < 0 ? "c-neg" : "c-pos") : "c1";
    return `<rect class="${cls}" x="${x.toFixed(1)}" y="${(H - B - h0).toFixed(1)}" width="${Math.max(1, bw - 2).toFixed(1)}" height="${Math.max(0, h0).toFixed(1)}" rx="2" data-tip="${esc(fmt(b.a))} to ${esc(fmt(b.a + step))}: ${b.n} item${b.n === 1 ? "" : "s"}"/>`;
  }).join("");
  const ticks = [0, Math.floor(nb / 2), nb].map(k => `<text x="${L + k * bw}" y="${H - 6}" class="st-ax" text-anchor="${k === 0 ? "start" : k === nb ? "end" : "middle"}">${esc(fmt(start + k * step))}</text>`).join("");
  const zero = diverging && start < 0 && start + nb * step > 0 ? `<line class="st-zero" x1="${L + (-start / step) * bw}" x2="${L + (-start / step) * bw}" y1="6" y2="${H - B}"/>` : "";
  return `<section class="st-card"><h3>${esc(title)}</h3><svg viewBox="0 0 ${W} ${H}" class="st-svg" role="img" aria-label="${esc(title)}">${grid}${bars}${zero}${ticks}</svg></section>`;
}
function valueOverTime(all, cur) {
  // month by month: what had been spent so far, and what the items owned by then are worth now
  const dated = all.filter(i => /^\d{4}-\d\d/.test(i.boughtOn || i.added || "")).map(i => ({ m: (i.boughtOn || i.added).slice(0, 7), p: amountIn(i, "price", cur) || 0, v: amountIn(i, "value", cur) || 0 }));
  if (dated.length < 3) return "";
  const months = [...new Set(dated.map(d => d.m))].sort(); const first = months[0], last = months[months.length - 1];
  const seq = []; for (let [y, m] = first.split("-").map(Number); `${y}-${String(m).padStart(2, "0")}` <= last; m === 12 ? (y++, m = 1) : m++) seq.push(`${y}-${String(m).padStart(2, "0")}`);
  let sp = 0, wv = 0; const pts = seq.map(m => { for (const d of dated) if (d.m === m) { sp += d.p; wv += d.v; } return { m, sp, wv }; });
  const W = Box.ww, H = Box.h - 24, L = 64, B = 24, T = 12, max = Math.max(...pts.map(p => Math.max(p.sp, p.wv))) || 1, n = pts.length;
  const x = k => L + (n === 1 ? 0 : k / (n - 1) * (W - L - 8)), y = v => H - B - v / max * (H - B - T);
  const line = key => pts.map((p, k) => `${k ? "L" : "M"}${x(k).toFixed(1)},${y(p[key]).toFixed(1)}`).join("");
  const yStep = niceStep(max, 4); let grid = "";
  for (let v = 0; v <= max; v += yStep) grid += `<line x1="${L}" x2="${W}" y1="${y(v)}" y2="${y(v)}" class="st-grid-l"/><text x="${L - 6}" y="${y(v) + 3}" class="st-ax" text-anchor="end">${esc(money(v, cur).replace(/[.,]00$/, ""))}</text>`;
  const jan = seq.map((m, k) => [m, k]).filter(([m]) => m.endsWith("-01")), skip = Math.ceil(jan.length / Math.max(1, (W - L) / 42));
  const years = jan.filter((_, k) => k % skip === 0).map(([m, k]) => `<text x="${x(k)}" y="${H - 6}" class="st-ax" text-anchor="middle">${m.slice(0, 4)}</text>`).join("");
  const area = `${line("wv")}L${x(n - 1)},${H - B}L${x(0)},${H - B}Z`;
  const hit = pts.map((p, k) => `<rect class="st-hit" x="${(x(k) - (W - L) / n / 2).toFixed(1)}" y="${T}" width="${Math.max(2, (W - L) / n).toFixed(1)}" height="${H - B - T}" data-x="${x(k).toFixed(1)}" data-tip="${p.m}: spent ${esc(money(p.sp, cur))} · worth now ${esc(money(p.wv, cur))}"/>`).join("");
  const lp = pts[n - 1];
  return `<section class="st-card st-time"><h3>Value over time</h3><ul class="st-legend st-legend-row"><li><i class="c1"></i><span>Worth now, of what you owned by then</span></li><li><i class="c2"></i><span>Spent so far</span></li></ul>
    <svg viewBox="0 0 ${W} ${H}" class="st-svg" role="img" aria-label="Value over time">${grid}<path class="st-area" d="${area}"/><path class="st-line l1" d="${line("wv")}"/><path class="st-line l2" d="${line("sp")}"/>
    <circle class="st-dot c1" cx="${x(n - 1)}" cy="${y(lp.wv)}" r="4"/><circle class="st-dot c2" cx="${x(n - 1)}" cy="${y(lp.sp)}" r="4"/>${years}<line class="st-cross" x1="0" x2="0" y1="${T}" y2="${H - B}" visibility="hidden"/>${hit}</svg></section>`;
}
function scatter(all, cur) {
  const pts = all.map(i => [i, amountIn(i, "price", cur), amountIn(i, "value", cur)]).filter(p => p[1] !== undefined && p[2] !== undefined);
  if (pts.length < 3) return "";
  const W = Box.w, H = Box.h - 36, L = 40, B = 24, T = 10, max = Math.max(...pts.flatMap(p => [p[1], p[2]])) || 1;
  const x = v => L + v / max * (W - L - 8), y = v => H - B - v / max * (H - B - T);
  const st = niceStep(max, 4); let grid = "";
  for (let v = 0; v <= max; v += st) grid += `<line x1="${L}" x2="${W}" y1="${y(v)}" y2="${y(v)}" class="st-grid-l"/><text x="${L - 6}" y="${y(v) + 3}" class="st-ax" text-anchor="end">${Math.round(v)}</text><text x="${x(v)}" y="${H - 6}" class="st-ax" text-anchor="middle">${Math.round(v)}</text>`;
  const dots = pts.map(([i, pd, wv]) => `<circle class="st-pt ${wv >= pd ? "c-pos" : "c-neg"}" cx="${x(pd).toFixed(1)}" cy="${y(wv).toFixed(1)}" r="4.5" data-tip="${esc(i.title)}: paid ${esc(money(pd, cur))}, worth ${esc(money(wv, cur))}"/>`).join("");
  return `<section class="st-card"><h3>Paid against worth now</h3><svg viewBox="0 0 ${W} ${H}" class="st-svg" role="img" aria-label="Paid against worth now">${grid}
    <line class="st-even" x1="${x(0)}" y1="${y(0)}" x2="${x(max)}" y2="${y(max)}"/><text x="${x(max) - 4}" y="${y(max) + 14}" class="st-ax" text-anchor="end">break-even</text>${dots}</svg>
    <p class="st-note">Above the line: worth more than you paid. Across: what you paid; up: what it's worth.</p></section>`;
}
function columns(title, rows) {
  if (!rows.length) return "";
  const W = Box.w, H = Box.h, L = 26, B = 22, max = Math.max(...rows.map(r => r[1])), bw = (W - L) / rows.length;
  const st = niceStep(max, 4); let grid = "";
  for (let v = 0; v <= max; v += st) { const yy = H - B - v / max * (H - B - 10); grid += `<line x1="${L}" x2="${W}" y1="${yy}" y2="${yy}" class="st-grid-l"/><text x="${L - 6}" y="${yy + 3}" class="st-ax" text-anchor="end">${v}</text>`; }
  const every = Math.ceil(rows.length / 8);
  const bars = rows.map(([k, n], idx) => { const h0 = n / max * (H - B - 10), xx = L + idx * bw + 1;
    return `<rect class="c1" x="${xx.toFixed(1)}" y="${(H - B - h0).toFixed(1)}" width="${Math.max(1, bw - 3).toFixed(1)}" height="${h0.toFixed(1)}" rx="2" data-tip="${esc(k)}: ${n}"/>` +
      (idx % every === 0 ? `<text x="${(xx + bw / 2).toFixed(1)}" y="${H - 6}" class="st-ax" text-anchor="middle">${esc(k)}</text>` : ""); }).join("");
  return `<section class="st-card"><h3>${esc(title)}</h3><svg viewBox="0 0 ${W} ${H}" class="st-svg" role="img" aria-label="${esc(title)}">${grid}${bars}</svg></section>`;
}
function rankBars(title, rows, fmt, signedCls) {
  if (!rows.length) return "";
  const top = Math.max(...rows.map(r => Math.abs(r[1]))) || 1;
  return `<section class="st-card"><h3>${esc(title)}</h3><div class="st-bars">${rows.map(([k, n]) => `<div class="st-row" data-tip="${esc(k)}: ${esc(fmt(n))}"><span class="st-k">${esc(k)}</span><span class="st-bar"><i class="${signedCls ? (n < 0 ? "c-neg" : "c-pos") : "c1"}" style="width:${Math.max(2, Math.abs(n) / top * 100)}%"></i></span><span class="st-n">${esc(fmt(n))}</span></div>`).join("")}</div></section>`;
}
const Box = { w: 340, ww: 1200, h: 150, span: 1, drawn: "" };     // the space inside a chart's box, set by renderStats
new ResizeObserver(() => requestAnimationFrame(() => { const m = $("main"); if (ui.view === "stats" && Box.drawn !== m.clientWidth + "x" + m.clientHeight) renderStats(); })).observe($("main"));
function renderStats() {
  const gone = ui.shelf === "sold", sales = lib[ui.col].filter(isSold), col = COLLECTIONS[ui.col], all = gone ? sales : owned(ui.col), cur = ui.money.cur, m = n => money(n, cur);
  const count = f => { const mp = new Map(); for (const i of all) { const k = f(i) || "Not set"; mp.set(k, (mp.get(k) || 0) + 1); } return [...mp].sort((a, b) => (a[0] === "Not set") - (b[0] === "Not set") || b[1] - a[1]); };
  const sumIn = k => all.reduce((s, i) => s + (amountIn(i, k, cur) || 0), 0);
  const withBoth = all.filter(i => profitOf(i) !== undefined), profit = withBoth.reduce((s, i) => s + profitOf(i), 0);
  const wish = lib[ui.col].filter(isWish), hit = wish.filter(reached).length;
  const tile = (k, v, sub, cls = "") => `<div class="st-tile ${cls}"><span class="st-tk">${esc(k)}</span><b>${esc(v)}</b>${sub ? `<small>${esc(sub)}</small>` : ""}</div>`;
  const groupKey = { games: "platform", consoles: "manufacturer", movies: "format", music: "format", books: "format", comics: "kind" }[ui.col];
  const byValue = all.filter(i => amountIn(i, "value", cur) !== undefined).sort((a, b) => amountIn(b, "value", cur) - amountIn(a, "value", cur));
  const gains = withBoth.slice().sort((a, b) => profitOf(b) - profitOf(a));
  const years = count(i => (i.boughtOn || i.added || "").slice(0, 4)).filter(([y]) => /^\d{4}$/.test(y)).sort((a, b) => a[0].localeCompare(b[0]));
  const has = k => col.fields.some(f => f.k === k);
  const short = n => money(n, cur).replace(/[.,]00(?=\D*$)/, "");
  if (!all.length) { $("stats").innerHTML = `<p class="st-empty">${gone ? "Sales show here once something is marked as sold." : ""}${gone ? "" : "Stats appear once  " + esc(col.many || col.label.toLowerCase()) + " are in the collection."}</p>`; return; }
  // The page is filled edge to edge with equal boxes: as many columns as fit, every row the same height (stretched to the
  // bottom of the window when there's room), and Value over time takes the cells that would be left over.
  const made = sales.map(i => [i, madeIn(i, cur)]).filter(x => x[1] !== undefined), total = made.reduce((s, x) => s + x[1], 0), best = made.slice().sort((a, b) => b[1] - a[1]);
  const perYear = new Map(); for (const [i, v] of made) { const y = (i.soldOn || "").slice(0, 4); if (y) perYear.set(y, (perYear.get(y) || 0) + v); }
  const charts = () => gone ? [
    rankBars("Profit by year", [...perYear].sort((a, b) => b[0].localeCompare(a[0])).slice(0, 10), n => signed(roundIn(n, cur)), true),
    columns("Sold, by year", count(i => (i.soldOn || "").slice(0, 4)).filter(([y]) => /^\d{4}$/.test(y)).sort((a, b) => a[0].localeCompare(b[0]))),
    donut("Sold to", count(i => i.soldTo)),
    donut(label(ui.col, groupKey), count(i => i[groupKey])),
    histogram("What they sold for", all.map(i => amountIn(i, "soldFor", cur)).filter(v => v !== undefined), short),
    histogram("Profit per sale", made.map(x => x[1]), n => (n > 0 ? "+" : "") + short(n), true),
    rankBars("Best sales", best.filter(x => x[1] > 0).slice(0, 8).map(([i, v]) => [i.title, v]), n => signed(n), true),
    rankBars("Sold at a loss", best.filter(x => x[1] < 0).slice(-8).reverse().map(([i, v]) => [i.title, v]), n => signed(n), true)].filter(Boolean) : [
    valueOverTime(all, cur),
    donut(label(ui.col, groupKey), count(i => i[groupKey])),
    has("status") && all.some(i => i.status) ? donut("Status", count(i => i.status)) : "",
    all.some(i => known(i.rating)) ? columns("My ratings", [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(n => [`${n / 2}`, all.filter(i => i.rating === n / 2).length])) : "",
    has("genre") && all.some(i => i.genre) ? donut("Genre", count(i => (i.genre || "").split(",")[0].trim())) : "",
    has("region") ? donut("Region", count(i => i.region)) : "",
    has("condition") ? donut("Condition", count(i => i.condition)) : "",
    has("completeness") ? donut("Completeness", count(i => i.completeness)) : "",
    ui.col === "movies" ? donut("Type", count(i => i.kind)) : "",
    ui.col === "books" || ui.col === "comics" ? donut("Language", count(i => i.language)) : "",
    ui.col === "music" ? donut("Artist", count(i => i.artist)) : "", ui.col === "comics" ? donut("Series", count(i => i.series)) : "", ui.col === "comics" ? donut("Publisher", count(i => i.publisher)) : "",
    histogram("What you paid", all.map(i => amountIn(i, "price", cur)).filter(v => v !== undefined), short),
    histogram("What it's worth now", all.map(i => amountIn(i, "value", cur)).filter(v => v !== undefined), short),
    histogram("Profit per item", withBoth.map(profitOf), n => (n > 0 ? "+" : "") + short(n), true),
    scatter(all, cur),
    columns("Bought or added, by year", years),
    rankBars("Most valuable", byValue.slice(0, 10).map(i => [i.title, amountIn(i, "value", cur)]), m),
    rankBars("Biggest gains", gains.filter(i => profitOf(i) > 0).slice(0, 8).map(i => [i.title, profitOf(i)]), n => signed(n), true),
    rankBars("Biggest losses", gains.filter(i => profitOf(i) < 0).slice(-8).reverse().map(i => [i.title, profitOf(i)]), n => signed(n), true)].filter(Boolean);
  const main = $("main"), rem = parseFloat(getComputedStyle(document.documentElement).fontSize), pad = getComputedStyle(main), gap = .75 * rem;
  const wide = main.clientWidth - parseFloat(pad.paddingLeft) - parseFloat(pad.paddingRight), cols = Math.max(1, Math.min(6, Math.floor((wide + gap) / (23 * rem + gap))));
  Box.span = 1; const list = charts(), first = list[0]?.includes("st-time") ? 1 : 0, rest = list.length - first;
  Box.span = first ? cols - rest % cols : 1; const rows = Math.ceil((rest + (first ? Box.span : 0)) / cols);
  const tiles = wide < 46 * rem ? 2 : 1, free = main.clientHeight - parseFloat(pad.paddingTop) * 2 - tiles * 6.75 * rem - (tiles + rows) * gap;
  const high = Math.max(20 * rem, Math.min(34 * rem, free / rows)), cell = (wide - (cols - 1) * gap) / cols;
  Box.w = (cell - 2.25 * rem) / 1.15; Box.ww = (cell * Box.span + (Box.span - 1) * gap - 2.25 * rem) / 1.15; Box.h = (high - 4.25 * rem) / 1.15;
  $("stats").style.cssText = `--st-cols:${cols};--st-row:${high.toFixed(1)}px;--st-span:${Box.span}`; Box.drawn = main.clientWidth + "x" + main.clientHeight;
  const madeTile = tile(total >= 0 ? "Profit made" : "Loss made", (total >= 0 ? "+" : "−") + m(Math.abs(total)), "", total >= 0 ? "pos" : "neg");
  if (gone) { $("stats").innerHTML = `<div class="st-tiles">${tile("Sold", String(all.length), sales.length ? `${owned0(ui.col)} still in the collection` : "")}${tile("Sales", m(sumIn("soldFor")), "")}${tile("Selling costs", m(sumIn("soldCosts")), "")}${madeTile}</div><div class="st-grid">${charts().join("")}</div><div class="st-tip" id="st-tip" hidden></div>`; return; }
  $("stats").innerHTML = `<div class="st-tiles">${tile(col.label, String(all.length), [wish.length && `${wish.length} on the wishlist${hit ? `, ${hit} at target` : ""}`, all.filter(isLent).length && `${all.filter(isLent).length} lent out`].filter(Boolean).join(" · "))}${tile("Spent", m(sumIn("price")), "")}${tile("Worth now", m(sumIn("value")), "")}${tile(profit >= 0 ? "Profit" : "Loss", (profit >= 0 ? "+" : "−") + m(Math.abs(profit)), made.length && ui.list === "all" ? `sold: ${signed(roundIn(total, cur))}` : "", profit >= 0 ? "pos" : "neg")}</div>
    <div class="st-grid">${charts().join("")}</div>
    <div class="st-tip" id="st-tip" hidden></div>`;
}
// one tooltip for every chart: follows the pointer over anything with data-tip; the value-over-time chart also
// draws a crosshair at the hovered month
$("stats").addEventListener("pointermove", e => {
  const tip = $("st-tip"); if (!tip) return;
  const t = e.target.closest("[data-tip]"), svg = e.target.closest("svg"), cross = svg?.querySelector(".st-cross");
  if (cross) { if (t?.dataset.x) { cross.setAttribute("x1", t.dataset.x); cross.setAttribute("x2", t.dataset.x); cross.setAttribute("visibility", "visible"); } else cross.setAttribute("visibility", "hidden"); }
  if (!t) { tip.hidden = true; return; }
  tip.textContent = t.dataset.tip; tip.hidden = false;
  const box = $("stats").getBoundingClientRect(), x = e.clientX - box.left + $("stats").scrollLeft, y = e.clientY - box.top;
  tip.style.transform = `translate(${Math.min(x + 14, box.width - tip.offsetWidth - 8)}px, ${y + 16}px)`;
});
$("stats").addEventListener("pointerleave", () => { const tip = $("st-tip"); if (tip) tip.hidden = true; for (const c of document.querySelectorAll(".st-cross")) c.setAttribute("visibility", "hidden"); });

/* ---------- bulk edit: in the List view, tick items (shift-click ticks a run), then set region and edition on all
   of them at once. Undo puts back exactly what each item had. ---------- */
let bulkUndo = null, lastPick = -1;
// a message shows above the bar, however many rows it has (measured when it changes: asking for it in render() is slow with a long list)
new ResizeObserver(([e]) => { if (e.contentRect.height) $("toast").style.setProperty("--bulk-h", e.target.offsetHeight + "px"); }).observe($("bulk"));
const remember = i => ({ i, was: Object.fromEntries(["region", "edition", "list", "status", "next", "tags"].map(k => [k, i[k]])) });      // for Undo in the bulk bar
function renderBulk() {
  const col = COLLECTIONS[ui.col], n = items().filter(i => ui.picked.has(i.id)).length;
  $("bulk").hidden = ui.view !== "list" || !n;
  if ($("bulk").hidden) return;
  $("bulk-n").textContent = `${n} ${n === 1 ? col.one : col.many || col.label.toLowerCase()} selected`;
  const reg = col.fields.find(f => f.k === "region");
  $("bulk-region-wrap").hidden = !reg;
  if (reg && $("bulk-region").dataset.col !== ui.col) {
    $("bulk-region").replaceChildren(h("option", { value: "\u0000keep", textContent: "Leave as it is" }), ...reg.options.map(o => h("option", { value: o, textContent: o || "None" })));
    $("bulk-region").dataset.col = ui.col;
  }
  const eds = new Set([...items().map(i => i.edition).filter(Boolean), ...(ui.col === "movies" ? EDITIONS : [])]);
  $("bulk-editions").replaceChildren(...[...eds].sort().map(e => h("option", { value: e })));
  const st = ui.shelf === "owned" && statusField(ui.col); $("bulk-status-wrap").hidden = !st;
  if (st && $("bulk-status").dataset.col !== ui.col) { $("bulk-status").replaceChildren(h("option", { value: "\u0000keep", textContent: "Leave as it is" }), ...st.options.map(o => h("option", { value: o, textContent: o || "None" }))); $("bulk-status").dataset.col = ui.col; }
  drawTagList(); $("bulk-apply").textContent = `Apply to ${n}`;
  $("bulk-undo").hidden = !bulkUndo;
  $("bulk-delete").textContent = $("bulk-delete").classList.contains("armed") ? `Click again to delete ${n}` : `Delete ${n}`;
  $("bulk-list-wrap").hidden = !lib.lists.length || ui.shelf !== "owned"; $("bulk-sell").hidden = $("bulk-lend").hidden = ui.shelf !== "owned"; $("bulk-returned").hidden = ui.shelf !== "loans"; $("bulk-queue").hidden = !hasBoard(); $("bulk-unsell").hidden = ui.shelf !== "sold";
  const sig = lib.lists.map(l => l.id + l.name).join("|");
  if ($("bulk-list").dataset.sig !== sig) { $("bulk-list").replaceChildren(h("option", { value: "", textContent: "Leave as it is" }), ...lib.lists.map(l => h("option", { value: l.id, textContent: l.name })), h("option", { value: "none", textContent: "None" })); $("bulk-list").dataset.sig = sig; }
}
$("list").addEventListener("click", e => {
  const box = e.target.closest("input.pick-one, input.pick-all, td.pick, th.pick"); if (!box) return;
  e.stopPropagation();                                          // ticking never opens the panel
  const list = visible();
  if (box.matches(".pick-all, th.pick")) {
    const on = !list.every(i => ui.picked.has(i.id));
    for (const i of list) on ? ui.picked.add(i.id) : ui.picked.delete(i.id);
  } else {
    const id = box.closest("tr").dataset.id, at = list.findIndex(i => i.id === id), on = !ui.picked.has(id);
    const run = e.shiftKey && lastPick >= 0 ? list.slice(Math.min(at, lastPick), Math.max(at, lastPick) + 1) : [list[at]];
    for (const i of run) on ? ui.picked.add(i.id) : ui.picked.delete(i.id);
    lastPick = at;
  }
  bulkUndo = null; render();
}, true);
$("bulk-edition").addEventListener("input", () => { if ($("bulk-edition").value) $("bulk-edition-clear").checked = false; });
$("bulk-edition-clear").addEventListener("change", e => { if (e.target.checked) $("bulk-edition").value = ""; });
$("bulk-apply").addEventListener("click", async () => {
  const col = COLLECTIONS[ui.col], region = $("bulk-region-wrap").hidden ? "\u0000keep" : $("bulk-region").value;
  const edition = $("bulk-edition").value.trim(), clearEd = $("bulk-edition-clear").checked;
  const to = $("bulk-list-wrap").hidden ? "" : $("bulk-list").value, tags = $("bulk-tags").value.split(/[,;]/).map(t => t.trim()).filter(Boolean), knownTags = allTags();
  const status = $("bulk-status-wrap").hidden ? "\u0000keep" : $("bulk-status").value;
  if (region === "\u0000keep" && status === "\u0000keep" && !edition && !clearEd && !to && !tags.length) { toast("Choose what to change first", true); return; }
  const picked = items().filter(i => ui.picked.has(i.id));
  bulkUndo = picked.map(i => remember(i));
  for (const i of picked) {
    if (region !== "\u0000keep") { if (region) i.region = region; else delete i.region; }
    if (edition) i.edition = edition; else if (clearEd) delete i.edition;
    if (status !== "\u0000keep") { if (status) i.status = status; else delete i.status; }
    if (to) putIn(i, to === "none" ? "" : to);
    if (tags.length) setTags(i, [...tagsOf(i), ...tags], knownTags);
  }
  $("bulk-tags").value = "";
  $("bulk-list").value = ""; if (status !== "\u0000keep") $("bulk-status").value = "\u0000keep";
  await persist(); render();
  const what = [region !== "\u0000keep" && (region ? `region ${region}` : "no region"), status !== "\u0000keep" && (status ? `status “${status}”` : "no status"), edition ? `edition “${edition}”` : clearEd && "no edition", tags.length && `${tags.length === 1 ? "tag" : "tags"} “${tags.join(", ")}”`].filter(Boolean).join(" and ");
  const n = `${picked.length} ${picked.length === 1 ? col.one : col.many || col.label.toLowerCase()}`;
  toast([what && `Set ${what} on ${n}`, to && (to === "none" ? `${what ? "took them" : `Took ${n}`} out of their collections` : `${what ? "put them" : `Put ${n}`} in ${listName(to)}`)].filter(Boolean).join(" and "));
});
$("bulk-undo").addEventListener("click", async () => {
  if (!bulkUndo) return;
  for (const { i, was } of bulkUndo) for (const [k, v] of Object.entries(was)) if (v === undefined) delete i[k]; else i[k] = v;
  bulkUndo = null; await persist(); render(); toast("Undone");
});
function endBulk() { ui.picked.clear(); bulkUndo = null; $("bulk-edition").value = $("bulk-tags").value = ""; $("bulk-edition-clear").checked = false; $("bulk-delete").classList.remove("armed"); render(); }
$("bulk-done").addEventListener("click", endBulk);
$("bulk-queue").addEventListener("click", async () => {
  const all = visible().filter(i => ui.picked.has(i.id)), l = all.filter(i => !i.status || waiting(i)), left = all.length - l.length;      // started or finished ones keep their status
  if (!l.length) { if (left) toast("Nothing added: these are already started or finished"); return; } bulkUndo = l.map(i => remember(i));
  enqueue(l); await persist(); render(); toast(`Added ${l.length} to Up next${left ? `, left out ${left} already started or finished` : ""}`);
});
// like Delete in the panel: the first click arms it, the second within 3 s deletes
$("bulk-delete").addEventListener("click", async () => {
  const b = $("bulk-delete"), gone = items().filter(i => ui.picked.has(i.id)); if (!gone.length) return;
  if (!b.classList.contains("armed")) { b.classList.add("armed"); renderBulk(); clearTimeout(b.t); b.t = setTimeout(() => { b.classList.remove("armed"); renderBulk(); }, 3000); return; }
  clearTimeout(b.t); const ids = new Set(gone.map(i => i.id)), col = COLLECTIONS[ui.col];
  flushEdit(); Trash.take(ui.col, gone);
  if (ids.has(ui.sel)) closePanel();
  endBulk(); await persist();
  Trash.said(`Deleted ${gone.length} ${gone.length === 1 ? col.one : col.many || col.label.toLowerCase()}`);
});

/* ---------- keeping current values current. With a PriceCharting API token (paid subscription, Settings → Prices)
   every item that came from a PriceCharting export (or was matched by barcode) is updated once a day, one request a
   second. Without one, a reminder says how old the values are and how to update them (export the collection from
   PriceCharting again and import it) once they're older than the interval set in Settings (30 days to start with);
   "Later" asks again after the same interval. Checked when the app starts and every hour while it's open. ---------- */
const PC_API = "https://www.pricecharting.com/api/product";
// which PriceCharting price fits the copy: sealed = new, complete = complete in box, otherwise loose
const pcPriceKey = i => /sealed/i.test(i.completeness || "") || i.condition === "Sealed" ? "new-price" : /complete in box/i.test(i.completeness || "") ? "cib-price" : "loose-price";
const PriceUpdates = (() => {
  let timer = 0, running = false;
  const tracked = () => ["games", "consoles"].flatMap(c => lib[c]).filter(i => i.pcId && !i.sold && !i.borrowed && i.valueAuto !== false);
  const oldest = () => tracked().map(i => i.valueOn).filter(Boolean).sort()[0];
  const daysSince = d => d ? Math.floor((Date.parse(today()) - Date.parse(d)) / 864e5) : Infinity;
  function remind(force) {
    if (ui.keys.pricecharting || ui.money.remind === false || !tracked().length) return;
    const every = Math.max(1, Number(ui.money.remindDays) || 30), on = oldest(), days = on ? daysSince(on) : null;
    if (!force && (days < every || daysSince(ui.money.remindedOn) < every)) return;
    $("remind-text").textContent = `Current values are from ${on}${days ? ` (${days} day${days === 1 ? "" : "s"} ago)` : " (today)"}. To update them, export your collection from PriceCharting again and import it here. Automatic updates need a PriceCharting API subscription (paid); its token goes in Settings → Prices.`;
    $("remind").hidden = false;
  }
  async function run(force) {
    const token = ui.keys.pricecharting; if (!token || running) return;
    if (!force && ui.money.autoOn === today()) return;
    running = true; let done = 0, failed = 0, firstErr = "";
    const list = tracked();
    for (const i of list) {
      try {
        const r = JSON.parse(await Store.fetchText(`${PC_API}?t=${encodeURIComponent(token)}&id=${encodeURIComponent(i.pcId)}`));
        if (r.status && r.status !== "success") throw new Error(r["error-message"] || r.status);
        const cents = Number(r[pcPriceKey(i)]);
        if (cents > 0) { i.value = cents / 100; i.valueCur = "USD"; i.valueAuto = true; i.valueOn = today(); done++; }
      } catch (e) { failed++; firstErr ||= String(e.message || e); if (/401|403|invalid|token/i.test(firstErr)) break; }
      $("where").textContent = `Updating current values… ${done + failed} of ${list.length}`;
      await new Promise(r => setTimeout(r, 1100));
    }
    running = false;
    if (done) { ui.money.autoOn = today(); keepUi(); await persist(); render(); announceTargets(); }
    try { $("where").textContent = "Saved in " + await Store.where(); } catch (e) {}
    if (done || failed) toast([done && `Current values updated for ${done}`, failed && `${failed} couldn't be updated (${firstErr})`].filter(Boolean).join(" · "), !done);
  }
  return {
    run, remind,
    start() {
      clearInterval(timer);
      timer = setInterval(() => { remind(); run(); }, 60 * 60 * 1000);
      remind(); run();
    },
  };
})();
$("remind-import").addEventListener("click", () => { $("remind").hidden = true; ui.money.remindedOn = today(); keepUi(); $("csv-import").click(); });
$("remind-later").addEventListener("click", () => { $("remind").hidden = true; ui.money.remindedOn = today(); keepUi(); });
$("remind-off").addEventListener("click", () => { $("remind").hidden = true; ui.money.remind = false; keepUi(); toast("No more reminders. Turn them back on in Settings → Prices."); });

/* ---------- barcodes: type it, scan it with a barcode scanner (it types like a keyboard and presses Enter) or with
   the camera, then look it up. Books use their ISBN; everything else asks the barcode services switched on in
   Settings → Barcode lookup, in order, until one knows the code. ---------- */
const isIsbn = c => /^(97[89])\d{10}$/.test(c) || /^\d{9}[\dX]$/i.test(c);
const KNOWN_PLATFORMS = [...PLATFORMS].sort((a, b) => b.length - a.length);
function guessPlatform(title) {         // "Kingdom Hearts III - PlayStation 4 (PS4)" → title + platform
  const ps = { ps5: "PlayStation 5", ps4: "PlayStation 4", ps3: "PlayStation 3", ps2: "PlayStation 2", "nintendo switch": "Nintendo Switch", "xbox series x": "Xbox Series X|S" };
  let t = String(title || ""), platform = "";
  for (const p of KNOWN_PLATFORMS) if (new RegExp(`(^|[^a-z0-9])${p.replace(/[|]/g, "\\|")}(?![a-z0-9])`, "i").test(t)) { platform = p; break; }   // whole words: "NES" isn't in "Kindness"
  if (!platform) for (const [k, v] of Object.entries(ps)) if (new RegExp(`\\b${k}\\b`, "i").test(t)) { platform = v; break; }
  if (platform) t = t.replace(new RegExp(`\\s*[-–:(\\[]?\\s*(${platform.replace(/[|]/g, "\\|")}|${Object.keys(ps).join("|")})\\s*[)\\]]?`, "ig"), " ");
  return { title: t.replace(/\s+/g, " ").replace(/[\s\-–:,]+$/, "").trim(), platform, raw: String(title || "").replace(/\s+/g, " ").trim() };
}
const BARCODE_SOURCES = [
  { id: "musicbrainz", name: "MusicBrainz", music: true, async find(code) {
      const l = (await mb(`release?limit=10&query=barcode:${code}`)).releases?.map(pressing).filter(x => x.fields.format) || []; if (!l.length) return null;
      const r = { ...l[0], fields: { ...l[0].fields } }; if (l.length > 1) { for (const k in r.fields) if (l.some(x => x.fields[k] !== r.fields[k])) delete r.fields[k]; r.detail = [r.fields.artist, r.fields.format, `${l.length} pressings with this code`].filter(Boolean).join(" · "); }      // only what they agree on
      return r;
    } },
  { id: "openlibrary", name: "Open Library", books: true, async find(code) {
      const r = JSON.parse(await Store.fetchText(`https://openlibrary.org/search.json?isbn=${code}&fields=title,author_name,first_publish_year,number_of_pages_median,publisher,cover_i&limit=1`));
      const d = r.docs?.[0]; if (!d) return null;
      return { title: d.title, fields: { author: (d.author_name || []).join(", "), pages: d.number_of_pages_median, year: d.first_publish_year, isbn: code },
        thumb: d.cover_i ? `https://covers.openlibrary.org/b/id/${d.cover_i}-S.jpg` : "", image: d.cover_i ? `https://covers.openlibrary.org/b/id/${d.cover_i}-L.jpg` : "" };
    } },
  { id: "googlebooks", name: "Google Books", books: true, async find(code) {
      const r = JSON.parse(await Store.fetchText(`https://www.googleapis.com/books/v1/volumes?q=isbn:${code}&maxResults=1${ui.keys.googlebooks ? "&key=" + encodeURIComponent(ui.keys.googlebooks) : ""}`));
      const v = r.items?.[0]?.volumeInfo; if (!v) return null;
      return { title: [v.title, v.subtitle].filter(Boolean).join(": "), fields: { author: (v.authors || []).join(", "), pages: v.pageCount, isbn: code, language: v.language }, thumb: v.imageLinks?.smallThumbnail?.replace(/^http:/, "https:") || "" };
    } },
  { id: "pricecharting", name: "PriceCharting", needs: "pricecharting", async find(code) {
      const r = JSON.parse(await Store.fetchText(`${PC_API}?t=${encodeURIComponent(ui.keys.pricecharting)}&upc=${code}`));
      if (r.status !== "success" || !r["product-name"]) return null;
      const { platform, region } = platformFrom(r["console-name"]), [title, edition] = splitEdition(r["product-name"]);
      const item = { platform, region, edition, barcode: code, pcId: String(r.id), valueAuto: true, valueCur: "USD", valueOn: today() };
      const cents = Number(r["cib-price"] || r["loose-price"]); if (cents > 0) item.value = cents / 100;
      return { title, fields: item, detail: [r["console-name"], cents > 0 && `about US$${(cents / 100).toFixed(2)} complete`].filter(Boolean).join(" · ") };
    } },
  { id: "upcitemdb", name: "UPCitemdb", async find(code) {
      const r = JSON.parse(await Store.fetchText(`https://api.upcitemdb.com/prod/trial/lookup?upc=${code}`));
      const it = r.items?.[0]; if (!it) return null;
      const g = guessPlatform(it.title);
      return { title: g.title, raw: g.raw, fields: { platform: g.platform, barcode: code, manufacturer: it.brand }, thumb: it.images?.[0] || "", detail: it.brand || "" };
    } },
  { id: "upcdatabase", name: "UPC Database", needs: "upcdatabase", async find(code) {
      const r = JSON.parse(await Store.fetchText(`https://api.upcdatabase.org/product/${code}?apikey=${encodeURIComponent(ui.keys.upcdatabase)}`));
      const t = r.title || r.description; if (!r.success && !t) return null; if (!t) return null;
      const g = guessPlatform(t);
      return { title: g.title, raw: g.raw, fields: { platform: g.platform, barcode: code, manufacturer: r.brand }, detail: r.brand || "" };
    } },
  { id: "goupc", name: "Go-UPC", needs: "goupc", async find(code) {
      const r = JSON.parse(await Store.fetchText(`https://go-upc.com/api/v1/code/${code}?key=${encodeURIComponent(ui.keys.goupc)}`));
      const pr = r.product; if (!pr?.name) return null;
      const g = guessPlatform(pr.name);
      return { title: g.title, raw: g.raw, fields: { platform: g.platform, barcode: code, manufacturer: pr.brand }, thumb: pr.imageUrl || "", detail: [pr.brand, pr.category].filter(Boolean).join(" · ") };
    } },
  { id: "barcodelookup", name: "Barcode Lookup", needs: "barcodelookup", async find(code) {
      const r = JSON.parse(await Store.fetchText(`https://api.barcodelookup.com/v3/products?barcode=${code}&key=${encodeURIComponent(ui.keys.barcodelookup)}`));
      const pr = r.products?.[0]; if (!pr?.title) return null;
      const g = guessPlatform(pr.title);
      return { title: g.title, raw: g.raw, fields: { platform: g.platform, barcode: code, manufacturer: pr.brand }, thumb: pr.images?.[0] || "", detail: [pr.brand, pr.category].filter(Boolean).join(" · ") };
    } },
];
const cleanCode = c => String(c || "").replace(/[^0-9Xx]/g, "").toUpperCase();
const sameCode = c => String(c || "").replace(/\D/g, "").replace(/^0+/, "");       // a UPC is an EAN with a 0 in front
// the last digit of a barcode is worked out from the others, so a misread or mistyped one shows
function goodCode(c) {
  if (/^\d{9}[\dX]$/.test(c)) return [...c].reduce((t, d, k) => t + (d === "X" ? 10 : Number(d)) * (10 - k), 0) % 11 === 0;
  if (!/^(\d{8}|\d{12,14})$/.test(c)) return false;
  return [...c].reverse().reduce((t, d, k) => t + Number(d) * (k % 2 ? 3 : 1), 0) % 10 === 0;
}
// which services to ask: books by ISBN, also for manga and collected comics; MusicBrainz first for music
const askKind = (colKey, code, fixed) => colKey === "books" || isIsbn(code) && (!fixed || colKey === "comics") ? "books" : colKey === "music" ? "music" : "";
const asks = (s, kind) => s.books ? kind === "books" : s.music ? kind === "music" : kind !== "books";
// what the services said, kept so that a code never costs a second request from a day's allowance
const Codes = (() => {
  let m; try { m = new Map(JSON.parse(localStorage.getItem("ma-codes") || "[]")); } catch (e) { m = new Map(); }
  return { get: c => m.get(sameCode(c)), set(c, r) { m.delete(sameCode(c)); m.set(sameCode(c), r); while (m.size > 600) m.delete(m.keys().next().value); try { localStorage.setItem("ma-codes", JSON.stringify([...m])); } catch (e) {} } };
})();
const spent = {};                                // service → the day its allowance ran out
async function askBarcode(code, kind, say, alive = () => true) {   // → { r, tried, off, spent }
  const usable = BARCODE_SOURCES.filter(s => asks(s, kind) && ui.sources[s.id] !== false && (!s.needs || ui.keys[s.needs])), tried = [], out = [];
  const known = Codes.get(code); if (known) return { r: structuredClone(known), tried, out, off: [] };
  for (const s of usable) {
    if (spent[s.id] === today()) { out.push(s.name); continue; }
    for (let go = 0; ; go++) {
      say(`Looking up ${code} on ${s.name}…`);
      try {
        const r = await s.find(code); tried.push(s.name); if (!r) break;
        r.image = r.image && /^https:\/\/(covers\.openlibrary|coverartarchive)\.org\//.test(r.image) ? r.image : undefined;   // only covers the app may download
        for (const k of Object.keys(r.fields)) if (r.fields[k] == null || r.fields[k] === "") delete r.fields[k];
        r.service = s.name; if (s.id !== "pricecharting") Codes.set(code, r);       // prices go out of date
        return { r: structuredClone(r), tried, out, off: [] };
      } catch (e) {
        const why = String(e.message || e), limit = /^429/.test(why);
        if (limit && !/EXCEED|daily|quota/i.test(why) && go < 5) {                    // too many in a minute: wait, then go on
          for (let t = 15; t > 0; t--) { if (!alive()) return { tried, out, off: [] }; say(`${s.name} takes only a few codes a minute; going on in ${t} s`); await new Promise(ok => setTimeout(ok, 1000)); }
          continue;
        }
        if (limit) { spent[s.id] = today(); out.push(s.name); } else tried.push(`${s.name} (${why.slice(0, 80)})`);
        break;
      }
    }
  }
  return { tried, out, off: BARCODE_SOURCES.filter(s => asks(s, kind) && s.needs && !ui.keys[s.needs]).map(s => s.name) };
}
const notFound = (code, a) => `${code} wasn't found on ${a.tried.join(", ") || "any service"}.${a.out.length ? ` ${a.out.join(" and ")} answered as many codes as it does in a day; try again tomorrow.` : ""}`;
async function lookupBarcode(code) {
  code = cleanCode(code);
  if (code.length < 8) { $("lookup-note").textContent = "That doesn't look like a barcode: UPC and EAN codes have 8 to 13 digits."; return; }
  const item = current(); if (!item) return;
  const colKey = ui.col, kind = askKind(colKey, code);
  if (colKey === "books" || colKey === "comics" && isIsbn(code)) item.isbn = code; else item.barcode = code;
  refreshPanel(item); if (!ui.isNew) persist();
  $("lookup-results").replaceChildren();
  const here = () => current() === item, a = await askBarcode(code, kind, t => { if (here()) $("lookup-note").textContent = t; }, here); if (!here()) return;
  if (!a.r) { $("lookup-note").textContent = notFound(code, a) + (a.off.length ? ` More services can be added in Settings → Barcode lookup (${a.off.join(", ")}: these need a key).` : ""); return; }
  let r = a.r; if (colKey === "music" && r.raw) r = { ...r, ...albumName(r.raw, r.fields) }; else if (colKey !== "games" && r.raw) r.title = r.raw;                  // a console's name includes its platform
  $("lookup-note").textContent = `Found on ${r.service}. Pick it to fill the empty fields, or use Look up online for more details.`;
  const b = h("button", { type: "button" }, thumbEl(r.thumb), h("span", {}, h("b", { textContent: r.title }), h("small", { textContent: [r.service, r.detail].filter(Boolean).join(" · ") })));
  b.addEventListener("click", () => applyLookup(r));
  $("lookup-results").replaceChildren(b);
}
// the scan window: a field that a barcode scanner types into, and the camera
const scanDlg = $("scan");
let camReader = null;
function stopCamera() { try { camReader?.reset(); } catch (e) {} camReader = null; $("scan-video").hidden = true; $("scan-cam").textContent = "Use the camera"; }
$("scan-btn").addEventListener("click", () => { $("scan-code").value = ""; $("scan-note").textContent = ""; scanDlg.showModal(); $("scan-code").focus(); });
scanDlg.addEventListener("close", stopCamera);
$("scan-form").addEventListener("submit", e => { e.preventDefault(); const c = $("scan-code").value.trim(); if (!c) return; scanDlg.close(); lookupBarcode(c); });
function loadZXing() {
  return window.ZXing ? Promise.resolve() : new Promise((ok, no) => document.head.appendChild(h("script", { src: "vendor/zxing.min.js", onload: ok, onerror: () => no(new Error("the scanner library didn't load")) })));
}
$("scan-cam").addEventListener("click", async () => {
  if (camReader) return stopCamera();
  $("scan-note").textContent = "Starting the camera…";
  try {
    if (!navigator.mediaDevices?.getUserMedia) throw new Error("this system doesn't let the app use a camera");
    await loadZXing();
    camReader = new ZXing.BrowserMultiFormatReader();
    $("scan-video").hidden = false; $("scan-cam").textContent = "Stop the camera";
    $("scan-note").textContent = "Hold the barcode up to the camera, flat and well lit.";
    await camReader.decodeFromVideoDevice(undefined, $("scan-video"), res => {
      if (!res) return;
      const c = res.getText(); stopCamera(); scanDlg.close(); lookupBarcode(c);
    });
  } catch (e) { stopCamera(); $("scan-note").textContent = "The camera didn't start: " + (e.message || e) + ". A barcode scanner, or typing the digits, works too."; }
});

/* ---------- search the stores by title: opens the browser on eBay (sold listings or for sale), Amazon or
   PriceCharting, searching the title plus what tells copies apart (platform, maker, format or author). The store
   follows the currency in Settings: euro → .de, yen → amazon.co.jp, otherwise .com. ---------- */
function searchWords(item) {
  const extra = { games: item.platform, consoles: item.manufacturer && !String(item.title).toLowerCase().includes(String(item.manufacturer).toLowerCase()) ? item.manufacturer : "",
    movies: item.format, music: [item.artist, item.format].filter(Boolean).join(" "), books: item.author, comics: item.number && !nameWords(item.title).includes(String(item.number)) ? `#${item.number}` : "" }[ui.col];
  return [item.title, item.edition, extra && extra !== "Unknown" ? extra : ""].filter(Boolean).join(" ");
}
$("search-on").addEventListener("click", async e => {
  const b = e.target.closest("[data-site]"), item = current(); if (!b || !item) return;
  if (!(item.title || "").trim()) { $("lookup-note").textContent = "Type a title first."; return; }
  const cur = ui.money.cur, base = b.dataset.site;
  const site = ["pricecharting", "bluray", "hltb", "discogs"].includes(base) ? base : base === "amazon" ? (cur === "EUR" ? "amazon-de" : cur === "JPY" ? "amazon-jp" : "amazon-com") : `${base}-${cur === "EUR" ? "de" : "com"}`;
  const q = base === "discogs" ? cleanCode(item.barcode) || [item.artist, item.title, item.catno].filter(Boolean).join(" ") : base === "bluray" ? item.imdbId || plainEdition(item.title) || item.title : base === "hltb" ? (plainEdition(item.title) || item.title).replace(/[™®©]|\s[-–—](?=\s)/g, "").replace(/\s+/g, " ") : searchWords(item);
  b.disabled = true; setTimeout(() => { b.disabled = false; }, 2500);      // one click, one tab
  if (T) { try { await T.core.invoke("open_search", { site, query: q }); toast(`Opened ${b.textContent} in your browser`); } catch (err) { toast("Couldn't open the browser: " + err, true); } }
  else {
    const enc = encodeURIComponent(q).replace(/%20/g, "+"), urls = { "ebay-sold-de": `https://www.ebay.de/sch/i.html?_nkw=${enc}&LH_Sold=1&LH_Complete=1`, "ebay-sold-com": `https://www.ebay.com/sch/i.html?_nkw=${enc}&LH_Sold=1&LH_Complete=1`,
      "ebay-de": `https://www.ebay.de/sch/i.html?_nkw=${enc}`, "ebay-com": `https://www.ebay.com/sch/i.html?_nkw=${enc}`, "amazon-de": `https://www.amazon.de/s?k=${enc}`,
      "amazon-com": `https://www.amazon.com/s?k=${enc}`, "amazon-jp": `https://www.amazon.co.jp/s?k=${enc}`, pricecharting: `https://www.pricecharting.com/search-products?q=${enc}&type=prices`, bluray: `https://www.blu-ray.com/search/?quicksearch=1&quicksearch_keyword=${enc}&section=theatrical`, hltb: `https://howlongtobeat.com/?q=${enc}`, discogs: `https://www.discogs.com/search/?type=all&q=${enc}` };
    window.open(urls[site], "_blank", "noopener");
  }
});

/* ---------- online lookup. Games: the game list (LaunchBox Games Database), kept on this computer, so the box is the
   one for the item's own platform and region. Movies, series and consoles: Wikipedia, with the details from Wikidata and
   series posters from TVmaze. Books: Open Library. Music and comics have their own, below. A lookup fills empty fields (what you typed is never overwritten) and
   brings the cover when the item has none, or has one that an earlier lookup brought. ---------- */
let askBusy = null;                             // told the host when a service says it's busy, for the note in the panel
const askAt = new Map();                        // each service gets one request at a time, with a pause between them
async function ask(url, { auth, body, tries } = {}) {
  const host = new URL(url).host, gap = /musicbrainz|comics\.org/.test(host) ? 1100 : /wiki|anilist/.test(host) ? 900 : /themoviedb|thetvdb|omdbapi/.test(host) ? 60 : 400;
  const run = (askAt.get(host) || Promise.resolve()).then(async () => {
    for (let go = 0; ; go++) {
      try { const r = JSON.parse(await Store.fetchText(url, auth, body)); await new Promise(ok => setTimeout(ok, gap)); return r; }
      catch (e) {
        const waits = host === "www.comics.org" ? [] : host === "musicbrainz.org" ? [1500, 2000, 3000, 4000, 6000, 8000] : [4000, 12000, 30000];       // MusicBrainz often says it's busy, for a moment
        if (go >= Math.min(waits.length, tries ?? 99) || !/^(Error: )?(429|5\d\d)/.test(String(e.message || e))) throw e;      // busy: wait, then ask again
        askBusy?.(host);
        await new Promise(ok => setTimeout(ok, waits[go]));
      }
    }
  });
  askAt.set(host, run.catch(() => {})); return run;
}
const NUMERALS = { ii: 2, iii: 3, iv: 4, v: 5, vi: 6, vii: 7, viii: 8, ix: 9, x: 10, xi: 11, xii: 12, xiii: 13, xiv: 14, xv: 15, xvi: 16 };
const SMALL = new Set(["the", "a", "an", "and"]);
function nameWords(t) {                             // "The Legend of Zelda™ II" and "legend of zelda 2" are the same words
  const all = String(t || "").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/&/g, " and ").replace(/['’`™®©]/g, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim().split(" ").map(w => String(NUMERALS[w] || w));
  const kept = all.filter(w => !SMALL.has(w)); return kept.length ? kept : all;
}
const squash = t => nameWords(t).join("");
const plainEdition = t => String(t || "").replace(/\[[^\]]*\]/g, " ").replace(/\b(steelbook|launch|day one|limited|collector'?s?|special|standard|platinum|greatest hits|essentials|player'?s choice|game of the year|goty|edition|version)\b/ig, " ").trim();
// the same words in any order, without a year in brackets or a short form of the name in front: "PES 2011: Pro Evolution Soccer" is
// Pro Evolution Soccer 2011, and "Dirge of Cerberus: Final Fantasy VII" is Final Fantasy VII Dirge of Cerberus
const plainYear = t => String(t || "").replace(/\s*\((?:19|20)\d\d\)\s*$/, "");
function wordBag(t) {
  const w = nameWords(plainEdition(plainYear(t))), rest = w.slice(1).filter(x => !/^\d+$/.test(x));
  return (w[0].length > 1 && w[0].length === rest.length && w[0] === rest.map(x => x[0]).join("") ? w.slice(1) : w).sort().join(" ");
}
function likeness(q, name) {                    // 0 to 1; a different number is a different game
  const a = nameWords(q), b = nameWords(name); if (a.join("") === b.join("")) return 1;
  const A = new Set(a), B = new Set(b), both = [...A].filter(w => B.has(w)).length, num = s => [...s].filter(w => /^\d+$/.test(w)).sort().join();
  let s = 2 * both / (A.size + B.size);
  if (both === A.size) s = Math.max(s, .7 + .2 * A.size / B.size); else if (both === B.size) s = Math.max(s, .55 + .3 * B.size / A.size);
  const sub = String(name).indexOf(":"); if (sub > 0 && a.join("") === nameWords(String(name).slice(0, sub)).join("")) return .93;     // all but the subtitle
  return Math.min(num(A) === num(B) ? .92 : .55, s);
}

/* The game list. Each platform is a file, read when first needed. */
const GAME_FILES = { "PlayStation 5": "ps5", "PlayStation 4": "ps4", "PlayStation 3": "ps3", "PlayStation 2": "ps2", PlayStation: "ps1", PSP: "psp", "PS Vita": "vita",
  "Nintendo Switch 2": "switch2", "Nintendo Switch": "switch", "Wii U": "wiiu", Wii: "wii", GameCube: "gamecube", "Nintendo 64": "n64", SNES: "snes", NES: "nes",
  "Nintendo 3DS": "3ds", "Nintendo DS": "ds", "Game Boy Advance": "gba", "Game Boy Color": "gbc", "Game Boy": "gb", "Xbox Series X|S": "xboxseries", "Xbox One": "xboxone",
  "Xbox 360": "xbox360", Xbox: "xbox", PC: "pc", "Mega Drive": "megadrive", Dreamcast: "dreamcast", Saturn: "saturn", "Master System": "mastersystem" };
const BOX_REGIONS = {
  PAL: ["Europe", "United Kingdom", "World", "", "Australia", "Oceania", "The Netherlands", "France", "Spain", "Italy", "Germany", "North America", "United States"],
  "NTSC-U": ["North America", "United States", "Canada", "World", "", "Europe", "United Kingdom"],
  "NTSC-J": ["Japan", "Asia", "World", "", "North America", "Europe"],
};
const GameList = (() => {
  const loaded = new Map(); let ready = false, timer = 0, started = false; const waiting = new Set();
  async function status() { const s = JSON.parse(await Store.gamesStatus()); ready = s.ready; return s; }
  function load(platform) {
    if (!loaded.has(platform)) loaded.set(platform, Store.gamesPlatform(GAME_FILES[platform]).then(t => {
      const rows = JSON.parse(t), by = new Map(), bags = new Map();
      for (const g of rows) { g.p = platform; for (const k of new Set([g.t, ...(g.a || [])].flatMap(n => [squash(n), squash(plainEdition(n))]))) { if (!k) continue; if (!by.has(k)) by.set(k, [g]); else if (!by.get(k).includes(g)) by.get(k).push(g); }
        for (const k of new Set([g.t, ...(g.a || [])].map(wordBag))) { if (!k) continue; if (!bags.has(k)) bags.set(k, [g]); else bags.get(k).push(g); } }
      return { rows, by, bags };
    }).catch(e => { loaded.delete(platform); throw e; }));
    return loaded.get(platform);
  }
  // the download, shown wherever it was asked for: prompt(box, then) draws the question, then the progress, then goes on
  function prompt(box, then, again) {
    const line = h("p", { className: "hint" }), bar = h("progress", { max: 1, value: 0, hidden: true }), go = h("button", { type: "button", className: "btn small" + (again ? "" : " primary"), textContent: again ? "Update the list" : "Download the game list" });
    line.textContent = again || "Finding games needs a one-time download of the game list (110 MB).";
    const draw = s => {
      if (!line.isConnected) { waiting.delete(draw); return; }          // closed meanwhile, or another item is open
      go.hidden = s.running || s.ready && !s.error; bar.hidden = !s.running;
      if (s.running) { if (s.total) bar.value = s.done / s.total; else bar.removeAttribute("value"); line.textContent = s.unpacking ? "Unpacking the game list…" : `Downloading the game list… ${Math.round(s.done / 1e6)}${s.total ? ` of ${Math.round(s.total / 1e6)}` : ""} MB`; return; }
      waiting.delete(draw);
      if (s.error) { line.textContent = "The download didn't work: " + s.error; go.textContent = "Try again"; }
      else if (s.ready) then(s);
    };
    go.addEventListener("click", async () => { waiting.add(draw); started = true; await Store.gamesFetch(today()); watch(); });
    box.replaceChildren(h("div", { className: "list-get" }, line, bar, go));
    status().then(s => { if (s.running) { waiting.add(draw); draw(s); watch(); } }).catch(() => {});
  }
  function watch() {
    clearTimeout(timer);
    timer = setTimeout(async () => {
      let s; try { s = await status(); } catch (e) { s = { running: false, error: String(e) }; }
      if (!s.running && !s.error) loaded.clear();
      if (!s.running && !s.error && s.ready && started) { started = false; toast("The game list is ready"); }
      for (const d of [...waiting]) d(s);
      if (s.running) watch();
    }, 400);
  }
  return { status, load, prompt, isReady: async () => ready || (await status().catch(() => ({}))).ready };
})();
const OWN_BOX = { PAL: ["Europe", "United Kingdom", "Australia", "Oceania", "The Netherlands", "France", "Spain", "Italy", "Germany"], "NTSC-U": ["North America", "United States", "Canada"], "NTSC-J": ["Japan", "Asia"] };
const SISTERS = { "PlayStation 5": ["PlayStation 4", "Xbox Series X|S"], "PlayStation 4": ["PlayStation 5", "Xbox One"], "Xbox Series X|S": ["Xbox One", "PlayStation 5"], "Xbox One": ["Xbox Series X|S", "PlayStation 4"], "PlayStation 3": ["Xbox 360"], "Xbox 360": ["PlayStation 3"],
  "Nintendo Switch 2": ["Nintendo Switch"], "Nintendo Switch": ["Nintendo Switch 2"], "Game Boy": ["Game Boy Color"], "Game Boy Color": ["Game Boy"] };
const boxRank = (b, region) => { const at = (BOX_REGIONS[region] || BOX_REGIONS[{ USD: "NTSC-U", JPY: "NTSC-J" }[ui.money.cur] || "PAL"]).indexOf(b[0]); return at < 0 ? 99 : at; };
const boxFor = (g, region) => g.b?.length ? g.b.reduce((best, b) => boxRank(b, region) < boxRank(best, region) ? b : best) : undefined;
async function findGames(item) {
  const wanted = item.platform && item.platform !== "Unknown" ? [item.platform] : Object.keys(GAME_FILES);
  if (!GAME_FILES[wanted[0]]) return { list: [], sure: false, why: `${item.platform} isn't in the game list` };
  const lists = await Promise.all(wanted.map(GameList.load)), bare = plainEdition(item.title), hits = new Map(), flat = t => String(t).toLowerCase().replace(/[^\p{L}\p{N}+]+/gu, " ").trim();
  for (const key of [squash(item.title), squash(bare)]) { if (!key) continue; for (const l of lists) for (const g of l.by.get(key) || []) if (!hits.has(g)) hits.set(g, flat(g.t) === flat(item.title) ? 1 : squash(g.t) === key ? .99 : (g.a || []).some(n => squash(n) === key) ? .98 : .96); if (hits.size) break; }
  if (!hits.size) for (const l of lists) for (const g of l.bags.get(wordBag(item.title)) || []) hits.set(g, .97);
  if (!hits.size && /\bremake\b/i.test(bare)) {           // "Resident Evil 4 Remake" is the newest Resident Evil 4
    const made = lists.flatMap(l => l.bags.get(wordBag(bare.replace(/\bremake\b/ig, " "))) || []), newest = Math.max(...made.map(g => Number(g.y) || 0));
    for (const g of made) if (Number(g.y) === newest) hits.set(g, .97);
  }
  const exact = hits.size, away = [];
  // not in this platform's list: the same game's box on a sister platform can still be picked
  if (!exact && wanted.length === 1) for (const l of await Promise.all((SISTERS[item.platform] || []).map(p => GameList.load(p).catch(() => null)))) if (l) for (const g of l.by.get(squash(item.title)) || l.by.get(squash(bare)) || []) if (g.b?.length) { hits.set(g, .94); away.push(g); }
  // nothing by that exact name, or only one match to offer: add the closest names
  if (!away.length && (!exact || wanted.length === 1)) {
    const close = [];
    const sub = []; for (const l of lists) for (const g of l.rows) { if (hits.has(g)) continue; const s = Math.max(...[g.t, ...(g.a || [])].map(n => likeness(bare || item.title, n))); if (s >= .5) close.push([g, s]); if (s === .93 && g.b?.some(b => OWN_BOX[item.region]?.includes(b[0]))) sub.push(g); }
    close.sort((a, b) => b[1] - a[1] || !!b[0].b - !!a[0].b); for (const [g, s] of close.slice(0, 8)) hits.set(g, s);
    if (!exact && sub.length === 1) hits.set(sub[0], .95);      // "Gran Turismo 3": the only one with a subtitle that came out in this region
  }
  const list = [...hits].map(([g, s]) => {
    const box = boxFor(g, item.region), url = box && "https://images.launchbox-app.com/" + box[1];
    return { g, title: g.t, score: s, detail: [g.p, g.y, g.d].filter(Boolean).join(" · "), thumb: url, image: url, fields: { platform: g.p, year: g.y && Number(g.y), developer: g.d, genre: g.g }, from: "the game list" };
  }).sort((a, b) => b.score - a.score || !!b.image - !!a.image);
  // sure when one game has this name on this platform: the closest spelling that has a box, then the year if it's known
  let top = list.filter(r => r.score >= .95); if (top.some(r => r.image)) top = top.filter(r => r.image);
  top = top.filter(r => r.score === top[0].score);
  if (top.length > 1 && item.year) top = top.filter(r => r.fields.year === Number(item.year));
  // the same game listed twice: the one with a box for this region, then the one with more boxes
  if (top.length > 1 && top.every(r => r.g.b?.length && r.fields.year === top[0].fields.year && wordBag(r.title) === wordBag(top[0].title))) top = top.sort((a, b) => boxRank(boxFor(a.g, item.region), item.region) - boxRank(boxFor(b.g, item.region), item.region) || b.g.b.length - a.g.b.length).slice(0, 1);
  return { list: top.length === 1 ? [top[0], ...list.filter(r => r !== top[0])] : list, sure: top.length === 1 };
}

const WP = "https://en.wikipedia.org/w/api.php?origin=*&format=json&action=query&redirects=1&prop=pageimages%7Cdescription%7Cpageprops&piprop=thumbnail&pithumbsize=960&pilicense=any&pilimit=50&ppprop=wikibase_item&";
const WD = "https://www.wikidata.org/w/api.php?origin=*&format=json&action=wbgetentities&languages=en&";
const WIKI_KIND = {
  movies: [/\bfilms?\b|television|tv series|miniseries|mini-series|anime|web series|documentary/i, /film (series|director|actor|actress|producer|score|franchise)|cancell?ed|planned|unproduced|unmade|franchise|director|actor|actress|characters?\b|soundtrack|episode|topics referred|list of/i],
  consoles: [/console|handheld/i, /compan|franchise|controller|list of|topics referred|video game for/i],
};
// "Metallic Silver Nintendo DS Lite", "Playstation 4 Pro 1TB Console": the model, without its colour and size
function consoleModel(title) {
  const tint = "(?:(?:metallic|pearl|matte|piano|ceramic|midnight|jet|light|dark|ice|polar|glacier|lime|neon|clear|cobalt|crystal) )?(?:black|white|silver|gr[ae]y|blue|red|green|yellow|orange|purple|pink|gold|indigo|platinum|crimson|turquoise|teal)", both = new RegExp(`^${tint}\\s+|\\s+${tint}$`, "i");
  let t = String(title || "").replace(/\[[^\]]*\]/g, " ").replace(/\bgameboy\b/ig, "Game Boy").replace(/\bplaystation\b/ig, "PlayStation").replace(/\bLL\b/g, "XL").replace(/\b\d+\s?[gt]b\b/ig, " ").replace(/\b(system|console|bundle)\b/ig, " ").replace(/\s+/g, " ").trim();
  while (both.test(t)) t = t.replace(both, "").trim();
  return t || title;
}
const wikiAsk = (item, colKey) => {            // the names its article could have
  const { q, year } = wikiSaid(colKey === "consoles" ? { ...item, title: consoleModel(item.title) } : item);
  return colKey === "movies" ? [q, `${q} (film)`, ...(year ? [`${q} (${year} film)`] : []), `${q} (TV series)`] : [q, `${q} (console)`];
};
const wikiSaid = item => { const said = String(item.title || "").match(/^(.*?)\s*\((\d{4})\)\s*$/); return { q: said ? said[1] : item.title, year: item.year || (said && Number(said[2])) }; };
// for a list of titles: their articles in as few requests as possible (50 names each)
async function wikiAhead(entries) {
  const names = entries.flatMap(e => wikiAsk(e.item, e.colKey)), pages = [];
  for (let k = 0; k < names.length; k += 50) pages.push(...Object.values((await ask(WP + "titles=" + encodeURIComponent(names.slice(k, k + 50).join("|")))).query?.pages || {}));
  return pages;
}
async function findWiki(item, colKey, ahead) {
  const { q, year } = wikiSaid(colKey === "consoles" ? { ...item, title: consoleModel(item.title) } : item);
  const [yes, no] = WIKI_KIND[colKey], seen = new Map();
  const take = d => { for (const p of Object.values(d.query?.pages || {}).sort((a, b) => (a.index || 0) - (b.index || 0))) {
    const desc = p.description || ""; if (p.missing !== undefined || seen.has(p.pageid) || !yes.test(desc) || no.test(desc)) continue;
    const title = p.title.replace(/\s*\([^)]*\)$/, ""), img = p.thumbnail?.source?.split("?")[0], y = Number(desc.match(/\b(19|20)\d\d\b/)?.[0] || p.title.match(/\b(19|20)\d\d\b/)?.[0]) || undefined;
    const series = colKey === "movies" && /television|tv |series/i.test(desc), by = desc.match(/\bfilm by (.+)$/i)?.[1];
    let score = likeness(q, title); if (year && y) score = Math.abs(y - year) <= 1 ? score + .01 : Math.min(score, .6);
    seen.set(p.pageid, { title, score, detail: desc, thumb: img, image: img, qid: p.pageprops?.wikibase_item, series, year: y,
      fields: colKey === "movies" ? { kind: series ? "TV series" : "Movie", year: y, director: by } : { year: y }, from: "Wikipedia" });
  } };
  if (ahead) take({ query: { pages: ahead.filter(p => likeness(q, p.title.replace(/\s*\([^)]*\)$/, "")) === 1) } });
  else take(await ask(WP + "titles=" + encodeURIComponent(wikiAsk(item, colKey).join("|"))));
  const full = () => [...seen.values()].filter(r => r.score >= 1);
  if (colKey === "consoles" && !full().length) {      // a model without an article of its own, such as the PlayStation 4 Pro: Wikidata knows it, often with a photo
    const known = await ask(`https://www.wikidata.org/w/api.php?origin=*&format=json&action=wbsearchentities&language=en&limit=5&search=${encodeURIComponent(q)}`).catch(() => ({}));
    const it = (known.search || []).find(x => likeness(q, x.label) === 1 && /console|handheld|accessory|peripheral|adapter/i.test(x.description || ""));
    if (it) { const r = { title: it.label, score: 1, detail: it.description, qid: it.id, fields: {}, from: "Wikidata" }; seen.set(it.id, r); await enrichWiki([r], colKey).catch(() => {}); }
  }
  const primary = full().length === 1;           // the article with just this name
  if (!primary) take(await ask(WP + `generator=search&gsrlimit=10&gsrsearch=${encodeURIComponent(`${q} ${year || ""} ${colKey === "movies" ? (/series|season/i.test(item.kind || "") ? "television series" : "film") : "video game console"}`)}`));
  let list = [...seen.values()].filter(r => r.score >= .4);
  if (item.kind) { const tv = item.kind !== "Movie" && !/collection/i.test(item.kind); for (const r of list) if (r.series !== tv) r.score -= .1; }
  list.sort((a, b) => b.score - a.score);
  if (colKey === "consoles" && !ahead) await enrichWiki(list.slice(0, 5), colKey).catch(() => {});       // for the photos
  return { list: list.slice(0, 8), sure: list.length > 0 && list[0].score >= 1 && !(list[1]?.score >= list[0].score) };
}
// what Wikidata knows about the chosen ones: director, studio, maker, genre, year; and a sharper poster for a series
async function enrichWiki(list, colKey) {
  list = list.filter(r => r.qid && !r.rich);
  for (let at = 0; at < list.length; at += 40) {
    const part = list.slice(at, at + 40), val = (en, p) => (en?.claims?.[p] || []).map(c => c.mainsnak?.datavalue?.value).filter(Boolean);
    const ent = (await ask(WD + `props=claims&ids=${part.map(r => r.qid).join("%7C")}`)).entities || {};
    const refs = [...new Set(part.flatMap(r => ["P57", "P170", "P272", "P178", "P176", "P136"].flatMap(p => val(ent[r.qid], p).slice(0, 3).map(v => v.id))).filter(Boolean))], names = new Map();
    for (let k = 0; k < refs.length; k += 50) for (const [id, e] of Object.entries((await ask(WD + `props=labels&ids=${refs.slice(k, k + 50).join("%7C")}`)).entities || {})) names.set(id, e.labels?.en?.value);
    for (const r of part) {
      const en = ent[r.qid], nm = (p, n) => val(en, p).slice(0, 3).map(v => names.get(v.id)).filter(Boolean).slice(0, n), y = val(en, "P577").map(v => Number(v.time?.slice(1, 5))).filter(Boolean).sort()[0];
      r.fields.year ||= y;
      if (colKey === "movies") r.fields.imdbId = val(en, "P345").find(v => /^tt\d+$/.test(v));
      if (colKey === "consoles") r.fields.manufacturer = MAKERS.find(m => [r.detail, ...nm("P178", 3), ...nm("P176", 3)].some(t => t?.includes(m)));
      if (colKey === "consoles") {               // Wikipedia often leads with a logo; Wikidata has the photo
        const photo = val(en, "P18")[0], at = w => `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(photo)}?width=${w}`;
        if (photo) { r.image = at(960); r.thumb = at(250); }
      }
      else Object.assign(r.fields, { director: nm(r.series ? "P170" : "P57", 2).join(", ") || nm(r.series ? "P57" : "P170", 2).join(", ") || r.fields.director, studio: nm("P272", 1)[0],
        genre: nm("P136", 3).map(g => g.replace(/ (film|television series|anime and manga)$/i, "")).filter((g, k, a) => a.indexOf(g) === k).slice(0, 2).map(g => g[0].toUpperCase() + g.slice(1)).join(", ") });
      r.rich = true;
    }
  }
  for (const r of list) if (r.series) try {
    const show = (await ask("https://api.tvmaze.com/search/shows?q=" + encodeURIComponent(r.title))).map(x => x.show).find(s => squash(s.name) === squash(r.title) && (!r.year || Math.abs(Number(s.premiered?.slice(0, 4)) - r.year) <= 1));
    if (show?.image?.original) r.image = show.image.original;
  } catch (e) { /* Wikipedia's poster stays */ }
}
async function findBooks(item) {
  const isbn = String(item.isbn || "").replace(/[^0-9Xx]/g, ""), by = String(item.title).match(/^(.+?)(?: by | [-–] )(.+)$/i), what = "&fields=title,author_name,first_publish_year,number_of_pages_median,cover_i,series,edition_count&limit=8";
  const search = async p => (await ask("https://openlibrary.org/search.json?" + p + what)).docs || [];
  let docs = isbn ? await search("isbn=" + isbn) : []; const known1 = docs.length === 1;
  if (!docs.length) docs = await search("q=" + encodeURIComponent([item.title.replace(/ by | [-–] /i, " "), item.author].filter(Boolean).join(" ")));
  const list = docs.map(b => ({ title: b.title, score: Math.max(likeness(item.title, b.title), by ? likeness(by[1], b.title) : 0), detail: [b.author_name?.slice(0, 2).join(", "), b.first_publish_year].filter(Boolean).join(" · "),
    thumb: b.cover_i && `https://covers.openlibrary.org/b/id/${b.cover_i}-M.jpg`, image: b.cover_i && `https://covers.openlibrary.org/b/id/${b.cover_i}-L.jpg`,
    fields: { author: b.author_name?.slice(0, 3).join(", "), pages: b.number_of_pages_median, series: b.series?.[0], year: b.first_publish_year }, known: b.edition_count || 0, from: "Open Library" }));
  // of several with the same title, the one printed far more often than the rest
  const top = list.filter(r => r.score === 1 && r.image).sort((a, b) => b.known - a.known);
  return { list: top.length ? [top[0], ...list.filter(r => r !== top[0])] : list, sure: known1 || top.length === 1 || (top.length > 1 && (!!item.author || !!by || top[0].known >= 4 * top[1].known)) };
}
/* Music: MusicBrainz, with covers from the Cover Art Archive. A title is first an album (artist, year, cover, genre); with
   a format or a catalogue number its pressings are offered too, and a barcode names the pressing itself. */
const mb = path => ask("https://musicbrainz.org/ws/2/" + path.replace("?", "?fmt=json&"), { tries: 3 });
/* MusicBrainz turns requests away when it's busy, at times for minutes. Then Deezer is asked: it knows the album, its
   year, genre and cover, but no pressings. MusicBrainz is left alone for a minute after that. */
let mbBusyUntil = 0;
async function viaDeezer(item) {
  const dz = async path => { const r = await ask("https://api.deezer.com/" + path); if (r.error && r.error.code !== 800) throw new Error(r.error.message || "no answer"); return r; }, code = cleanCode(item.barcode), pic = (a, size) => /^https:\/\/[\w-]+\.dzcdn\.net\//.test(a[`cover_${size}`] || "") ? a[`cover_${size}`] : "";
  const plainName = t => String(t || "").replace(/\s*[([][^)\]]*\b(remaster(ed)?|remix|mix|version|edition|deluxe|anniversary|expanded)\b[^)\]]*[)\]]/gi, "").trim();
  const entry = (a, score) => { const name = plainName(a.title), artist = a.artist?.name || "", r = { title: name, score, known: 0, exact: score === 1, detail: [artist, a.title !== name && a.title.slice(name.length).trim(), a.record_type !== "album" && a.record_type].filter(Boolean).join(" · "), thumb: pic(a, "medium"), image: pic(a, "xl") || pic(a, "big"), fields: { artist }, from: "Deezer" };
    r.more = async () => { const d = a.release_date && a.genres ? a : await dz("album/" + a.id), year = Number(String(d.release_date || "").slice(0, 4)); if (year > 1900 && a.title === name) r.fields.year = year; r.fields.genre = (d.genres?.data || []).map(g => g.name).slice(0, 2).join(", ") || undefined; }; return r; };
  if (code.length >= 8) { const a = await dz("album/upc:" + code); if (a.id) return { list: [entry(a, 1)], sure: true }; if (!item.title) return { list: [], sure: false }; }
  const ways = albumAsk(item), got = new Map(); for (const a of ways) for (const x of (await dz("search/album?limit=25&q=" + enc([a.artist, a.title].filter(Boolean).join(" ")))).data || []) got.set(x.id, x);
  const list = [...got.values()].map(x => entry(x, Math.max(...ways.map(a => likeness(a.title, plainName(x.title)) - (a.artist ? (1 - likeness(a.artist, x.artist?.name || "")) / 2 : 0) - (plainName(x.title) === x.title ? 0 : .02) - (x.record_type === "album" ? 0 : .02))))).filter(r => r.score >= .4).sort((x, y) => y.score - x.score).slice(0, 10);
  return { list, sure: list.length > 0 && list[0].score === 1 && ways.some(a => a.artist) && !(list[1]?.score === 1) };
}
async function findMusic(item) {
  let why = null;
  if (Date.now() > mbBusyUntil) try { return await askMusicBrainz(item); } catch (e) { why = e; mbBusyUntil = Date.now() + 60000; }
  const got = await viaDeezer(item).catch(e => { throw why || e; });
  if (!got.list.length) throw Object.assign(new Error("MusicBrainz is busy, and Deezer doesn't know this one. Try again in a minute."), { plain: true });
  return { ...got, trouble: item.format || item.catno ? "MusicBrainz is busy, so no pressings this time, only the album" : "" };
}
const quoted = t => `"${String(t).replace(/["\\]/g, " ").trim()}"`;
const DISC = [[/cassette/i, "Cassette"], [/sacd/i, "SACD"], [/minidisc/i, "MiniDisc"], [/8-track/i, "8-track"], [/shellac/i, "78 rpm"], [/vinyl/i, "Vinyl"], [/blu-?ray/i, "Blu-ray"], [/dvd/i, "DVD"], [/cd/i, "CD"]];
const discKind = t => DISC.find(([re]) => re.test(t || ""))?.[1] || "";
const GENRES = /\b(rock|pop|jazz|metal|punk|folk|blues|soul|funk|electronic|techno|house|ambient|classical|hip[- ]hop|rap|reggae|dub|disco|country|soundtrack|indie|industrial|new wave|r&b|trip[- ]hop|drum and bass|idm|shoegaze|grunge|latin|world|rebetiko|laiko)\b/i;
const genresOf = tags => (tags || []).filter(t => GENRES.test(t.name)).sort((a, b) => b.count - a.count).slice(0, 2).map(t => t.name[0].toUpperCase() + t.name.slice(1)).join(", ");
const creditOf = r => (r["artist-credit"] || []).map(a => typeof a === "string" ? a : a.name + (a.joinphrase || "")).join("").trim();
function countryName(c) { if (c === "XE") return "Europe"; if (c === "XW") return "Worldwide"; try { return c ? new Intl.DisplayNames(["en"], { type: "region" }).of(c) : ""; } catch (e) { return ""; } }
const artOf = (kind, id, size) => `https://coverartarchive.org/${kind}/${id}/front-${size}`;
function pressing(r) {                           // one release: what's printed on this very copy
  const media = r.media || [], format = discKind(media[0]?.format), l = r["label-info"]?.find(x => x.label?.name || x["catalog-number"]), year = Number((r.date || "").slice(0, 4)) || undefined, artist = creditOf(r), country = countryName(r.country);
  const inch = /^(7|10|12)"/.exec(media[0]?.format || "")?.[1], catno = l?.["catalog-number"] && !/^\[none\]$/i.test(l["catalog-number"]) ? l["catalog-number"] : undefined, group = r["release-group"]?.id;
  return { title: r.title, year, detail: [artist, format, year, country, l?.label?.name, catno, r.disambiguation].filter(Boolean).join(" · "), thumb: artOf("release", r.id, 250), image: artOf("release", r.id, 500), spare: group && artOf("release-group", group, 500),
    fields: { artist, format, year, country, label: l?.label?.name, catno, barcode: r.barcode || undefined, discs: media.length || undefined, edition: r.disambiguation || undefined, size: format === "Vinyl" && inch === "10" ? "10\"" : undefined, genre: genresOf(r.tags) }, from: "MusicBrainz" };
}
function albumAsk(item) {                        // "Artist - Album" and "Album by Artist", as people write them; → the ways to read it
  const t = String(item.title || "").replace(/\s*[([](vinyl|cd|lp|cassette|2lp|sacd)[)\]]\s*$/i, "").trim(), out = [{ title: t, artist: item.artist || "" }];
  if (!item.artist) { const a = t.match(/^(.+?)\s+[-–—]\s+(.+)$/), b = t.match(/^(.+)\s+by\s+(.+)$/i); if (a) out.unshift({ title: a[2], artist: a[1] }); if (b) out.unshift({ title: b[1], artist: b[2] }); }
  return out;
}
async function askMusicBrainz(item) {
  const code = cleanCode(item.barcode); let list = [];
  if (code.length >= 8) { list = ((await mb(`release?limit=10&query=barcode:${code}`)).releases || []).map(pressing); for (const r of list) r.score = 1; if (list.length === 1) return { list, sure: true }; }
  const byCode = list.length > 0, ways = albumAsk(item), sure1 = !!item.artist;      // every way to read it, in one question
  const got = (await mb(`release-group?limit=${sure1 ? 15 : 100}&query=${enc(ways.map(a => `(releasegroup:${quoted(a.title)}${a.artist ? ` AND artist:${quoted(a.artist)}` : ""})`).join(" OR "))}`))["release-groups"] || [];
  const rank = a => got.map(g => { const artist = creditOf(g), year = Number((g["first-release-date"] || "").slice(0, 4)) || undefined, extra = g["secondary-types"] || [], kind = g["primary-type"] || "";
    return { title: g.title, year, known: g.count || 0, score: likeness(a.title, g.title) - (a.artist ? (1 - likeness(a.artist, artist)) / 2 : 0) - (extra.length ? .03 : 0) - (kind === "Album" ? 0 : kind === "EP" ? .01 : .02), exact: likeness(a.title, g.title) === 1,
      detail: [artist, year, [...extra, kind && (kind !== "Album" || extra.length) ? kind.toLowerCase() : ""].filter(Boolean).join(" ")].filter(Boolean).join(" · "), thumb: artOf("release-group", g.id, 250), image: artOf("release-group", g.id, 500), fields: { artist, year, genre: genresOf(g.tags) }, from: "MusicBrainz" }; })
    .filter(r => r.score >= .4).sort((x, y) => y.score - x.score || y.known - x.known);
  const best = ways.map(a => ({ a, l: rank(a) })).filter(x => x.l.length).sort((x, y) => y.l[0].score - x.l[0].score || y.l[0].known - x.l[0].known)[0];
  if (!best) return { list, sure: false };
  const top = best.l.filter(r => r.score === best.l[0].score && r.exact); let more = [];
  if (!byCode && (item.format || item.catno) && top.length) {
    const f = { Vinyl: "*Vinyl", CD: "CD", Cassette: "Cassette", SACD: "*SACD", MiniDisc: "MiniDisc" }[item.format], by = top[0].fields.artist;
    more = ((await mb(`release?limit=100&query=${enc(`release:${quoted(top[0].title)} AND artist:${quoted(by)}${item.catno ? ` AND catno:${quoted(item.catno)}` : f ? ` AND format:${f}` : ""}`)}`).catch(() => ({}))).releases || []).map(pressing).filter(r => r.fields.format);
    if (item.country) { const there = more.filter(r => fold(r.fields.country) === fold(item.country)); if (there.length) more = there; } more = more.slice(0, 20);
  }
  // sure of the album: one by that name and artist, or one far better known than the rest
  const sure = !byCode && top.length > 0 && (top.length === 1 || !!best.a.artist && top[0].known > top[1].known || top[0].known >= 4 * Math.max(1, top[1].known));
  return { list: byCode ? list : [...best.l.slice(0, more.length ? 1 : 10), ...more], sure };
}
function albumName(raw, fields = {}) {           // a shop's name for a record: "Pink Floyd - Animals [Vinyl LP]" → artist, title, format
  const format = /\b(vinyl|\d?\s?x?\s?lp)\b/i.test(raw) ? "Vinyl" : discKind(raw), t = raw.replace(/\s*[([][^()[\]]*[)\]]/g, " ").replace(/\b(vinyl|\d?\s?x?\s?lps?|audio cd|cds?|cassette|record|180\s?g(ram)?)\b/ig, " ").replace(/\s+/g, " ").replace(/^[\s\-–:,]+|[\s\-–:,]+$/g, ""), m = t.match(/^(.+?)\s+[-–]\s+(.+)$/);
  return { title: m ? m[2] : t || raw, fields: { ...fields, ...(m ? { artist: m[1] } : {}), ...(format ? { format } : {}) } };
}
/* Comics: a volume or an issue is a title and a number. Books with an ISBN, manga volumes and collected editions come from
   Open Library, single issues from the Grand Comics Database, and a manga's author, or the series itself, from AniList. */
const COUNT = ["one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];
function volumeOf(item) {                        // "Berserk, Vol. 3", "Saga #1", "One Piece 12" → { name, num, issue }
  const t = String(item.title || "").replace(/\s+/g, " ").trim(), m = t.match(/^(.+?)(?:[\s,:(–-]+|(?=#))(?:(#|issue|no\.?|nr\.?)|vol(?:ume)?s?\.?|book|tome|band|τόμος)\s*(\d+(?:\.\d+)?|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\b/i) || t.match(/^(.+?\D)()\s(\d{1,3})$/);
  const num = String(item.number ?? "").trim() || String(COUNT.indexOf(m?.[3]?.toLowerCase()) + 1 || m?.[3] || ""), issue = item.kind === "Single issue" || !!m?.[2] && (!item.kind || item.kind === "Single issue");
  return { name: (m ? m[1] : t).replace(/[\s,:(–-]+$/, ""), num: num.replace(/^#|^0+(?=\d)/g, ""), issue };
}
const latin = t => /\p{Script=Latin}/u.test(t || "");
/* The comics database answers a limited number of questions an hour. What it said is kept while the app is open, and once
   it says stop, it's left alone for half an hour. */
const gcdSaid = new Map(); let gcdFrom = 0;
async function gcd(url) {
  if (gcdSaid.has(url)) return gcdSaid.get(url);
  const stop = () => Object.assign(new Error("The Grand Comics Database only takes so many lookups an hour. Try this one again later."), { plain: true });
  if (Date.now() < gcdFrom) throw stop();
  try { const r = await ask(url); gcdSaid.set(url, r); return r; } catch (e) { if (!/^(Error: )?429/.test(String(e.message || e))) throw e; gcdFrom = Date.now() + 18e5; throw stop(); }
}
const lookupTrouble = (e, start = "The lookup didn't work: ") => e.plain ? e.message : start + String(e.message || e).slice(0, 80);
async function findGcd(v, item) {                // the list of every series with that word in its name is in order of name: go to the right page
  const at = `https://www.comics.org/api/series/name/${enc(v.name.replace(/\//g, " "))}/issue/${enc(v.num)}/${item.year ? `year/${item.year}/` : ""}`, base = t => t.replace(/ \(\d{4} series\)$/, ""), key = t => fold(base(t)).replace(/^(the|a|an) /, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim(), want = key(v.name);
  const page = n => gcd(`${at}?format=json${n > 1 ? `&page=${n}` : ""}`), first = await page(1); let rows = first.results || [];
  if (first.count > rows.length && rows.length) {
    let lo = 1, hi = Math.ceil(first.count / rows.length), got = rows;
    for (let go = 0; go < 6 && lo <= hi; go++) {
      const guess = Math.ceil(hi * Math.max(0, want.charCodeAt(0) - 97) / 26), mid = !go ? 1 : go === 1 && guess > lo && guess < hi ? guess : (lo + hi) >> 1; if (go) got = (await page(mid)).results || []; if (!got.length) break;
      const a = key(got[0].series_name), z = key(got.at(-1).series_name); rows = got;
      if (a > want) hi = mid - 1; else if (z < want) lo = mid + 1; else { if (a === want && mid > 1) rows = [...((await page(mid - 1)).results || []), ...rows]; if (z === want && mid < Math.ceil(first.count / first.results.length)) rows = [...rows, ...((await page(mid + 1)).results || [])]; break; }
    }
  }
  return rows.map(x => {
    const name = base(x.series_name), from = Number(/\((\d{4}) series\)$/.exec(x.series_name)?.[1]) || undefined, year = Number(/\d{4}/.exec(x.publication_date || "")?.[0]) || undefined, variant = !!x.variant_of, what = /\[(.+)\]/.exec(x.descriptor || "")?.[1];
    const r = { title: v.issue ? `${name} #${v.num}` : `${name}, Vol. ${v.num}`, year, variant, later: true, score: likeness(v.name, name) - (variant ? .04 : 0) - (/USD|GBP/.test(x.price || "") ? 0 : .02), detail: [x.publication_date, from && `series of ${from}`, what].filter(Boolean).join(" · "),
      fields: { series: name, number: v.num, kind: v.issue ? "Single issue" : item.kind || undefined, year, pages: Math.round(Number(x.page_count)) || undefined, edition: what }, from: "the Grand Comics Database" };
    r.more = async () => {
      const d = await gcd(x.api_url), names = k => { const got = (d.story_set || []).filter(s => /story/i.test(s.type)).flatMap(s => String(s[k] || "").split(/\s*;\s*/)).map(n => n.replace(/\s*[([].*$/, "").trim()).filter(n => n && !/^(\?|none|typeset)$/i.test(n)); return [...new Set(got)].slice(0, 2).join(", "); };
      r.image = /^https:\/\/files1\.comics\.org\//.test(d.cover || "") ? d.cover : ""; Object.assign(r.fields, { publisher: String(d.indicia_publisher || "").split(";")[0].trim() || undefined, barcode: /^\d{12,18}$/.test(d.barcode || "") ? d.barcode : undefined, isbn: cleanCode(String(d.isbn || "").split(";")[0]) || undefined, author: names("script"), artist: names("pencils") });
    };
    return r;
  }).filter(r => r.score >= .5).sort((a, b) => b.score - a.score || (b.year || 0) - (a.year || 0));
}
async function findManga(name) {                 // AniList: the series, not a volume of it
  const query = "query($q:String){Page(perPage:6){media(search:$q,type:MANGA,format_not:NOVEL,isAdult:false){title{romaji english native}synonyms startDate{year}coverImage{extraLarge medium}popularity staff(perPage:6){edges{role node{name{full}}}}}}}";
  const got = (await ask("https://graphql.anilist.co", { body: JSON.stringify({ query, variables: { q: name } }) })).data?.Page?.media || [];
  return got.map(m => { const by = re => (m.staff?.edges || []).find(e => re.test(e.role))?.node.name.full, all = [m.title.english, m.title.romaji, ...(m.synonyms || [])].filter(Boolean), title = all[0] || m.title.native;
    return { title, native: m.title.native || "", year: m.startDate?.year, known: m.popularity || 0, score: Math.max(...all.map(t => likeness(name, t)), 0), author: by(/^(story|original (creator|story))/i), artist: by(/\bart\b/i), cover: m.coverImage?.extraLarge, thumb: m.coverImage?.medium }; }).sort((a, b) => b.score - a.score || b.known - a.known);
}
async function findComics(item) {
  const v = volumeOf(item), isbn = cleanCode(item.isbn), list = [], western = v.issue, trouble = [];
  const what = "&fields=key,title,author_name,first_publish_year,number_of_pages_median,cover_i,series,edition_count&limit=12", docs = async p => (await ask("https://openlibrary.org/search.json?" + p + what)).docs || [];
  const manga = !western && (!item.kind || item.kind === "Manga volume") ? findManga(v.name).catch(() => []) : Promise.resolve([]);
  const book = (b, score, title = b.title) => { const names = (b.author_name || []).filter(latin), r = { title, year: b.first_publish_year, score, known: b.edition_count || 0, detail: [title === b.title ? "" : b.title, names.slice(0, 2).join(", "), b.first_publish_year].filter(Boolean).join(" · "),
    thumb: b.cover_i && `https://covers.openlibrary.org/b/id/${b.cover_i}-M.jpg`, image: b.cover_i && `https://covers.openlibrary.org/b/id/${b.cover_i}-L.jpg`, fields: { author: names[0], artist: names[1], pages: b.number_of_pages_median, series: v.num ? v.name : b.series?.[0], number: v.num || undefined, year: b.first_publish_year, kind: item.kind || undefined }, from: "Open Library" };
    r.more = async () => { const m = (await manga)[0]; const word = t => nameWords(t || ""), same = !r.fields.author || word(r.fields.author).some(w => w.length > 2 && word(m?.author).includes(w));      // Kirkman's Invincible isn't the manga of that name
      if (m?.score === 1 && same) { if (!r.fields.kind) r.fields.kind = v.num ? "Manga volume" : undefined; r.fields.author ||= m.author; if (m.artist && m.artist !== r.fields.author) r.fields.artist ||= m.artist; } }; return r; };
  if (isbn.length >= 10) { const d = await docs("isbn=" + isbn); if (d.length === 1) { const x = volumeOf({ title: d[0].title }), r = book(d[0], 1); if (!v.num && x.num) Object.assign(r.fields, { number: x.num, series: x.name }); return { list: [r], sure: true }; } }
  if (v.num && western) try { list.push(...await findGcd(v, item)); } catch (e) { trouble.push(e); }
  if (!western) try {
    const own = v.num ? `${v.name}, Vol. ${v.num}` : v.name;
    const series = (await manga)[0], native = series?.score === 1 ? fold(series.native).replace(/\s/g, "") : "";      // ベルセルク 3 is Berserk 3
    const take = all => { for (const b of all) {
      const x = volumeOf({ title: b.title.replace(/\s*\(.*$/, "") }), known = latin(b.title) || !latin(item.title), same = (known ? likeness(v.name, x.name) : native && fold(x.name).replace(/\s/g, "") === native ? 1 : 0) - (b.cover_i ? 0 : .03), num = v.num === x.num; if (same < .5 || list.some(o => o.key === b.key)) continue;
      const r = book(b, num ? same : !v.num ? Math.min(same, .9) : x.num ? Math.min(same, .45) : Math.min(same, .7), known ? b.title : own); if (v.num && num && same > .95) r.title = own; r.key = b.key; list.push(r);
    } };
    take(await docs("q=" + enc([v.name, v.num && `Volume ${v.num}`, item.author].filter(Boolean).join(" "))));
    if (!list.some(r => r.score >= .9)) { take(await docs("q=" + enc(`title:${quoted(v.name)}${item.author ? ` author:${quoted(item.author)}` : ""}`))); if (v.num && series?.score !== 1 && !list.some(r => r.score >= .9)) list.push(...(await findGcd(v, item)).filter(r => r.fields.pages >= 60)); }      // collected editions are there too
  } catch (e) { trouble.push(e); }
  for (const m of (await manga).slice(0, 4)) if (m.score >= .6) list.push({ title: v.num ? `${m.title}, Vol. ${v.num}` : m.title, year: m.year, score: m.score - (v.num ? .06 : .02), known: m.known / 5000, detail: ["Manga series", m.author, m.year].filter(Boolean).join(" · "), thumb: v.num ? "" : m.thumb, image: v.num ? "" : m.cover,
    fields: { series: m.title, number: v.num || undefined, kind: v.num ? "Manga volume" : undefined, author: m.author, artist: m.artist !== m.author ? m.artist : undefined, year: v.num ? undefined : m.year }, from: "AniList" });
  if (!list.length && trouble.length) throw trouble[0];
  list.sort((a, b) => b.score - a.score || !!b.image - !!a.image || b.known - a.known);
  // an issue's number is in every series of that name, so only one series, or a year, makes it certain
  const top = list.filter(r => r.score >= .98 && r.score === list[0].score), books = top.filter(r => r.image);
  return { list: list.filter(r => r.score >= .4).slice(0, 14), sure: top.length === 1 || books.length === top.length && top.length > 1 && top[0].known >= 4 * Math.max(1, top[1].known) };
}
/* Movies and series, with the user's own keys (Settings): TMDB, and TheTVDB, which is asked first for a series. Without
   keys, or when they don't know the title, Wikipedia. Ratings of IMDb and Rotten Tomatoes come from OMDb, by IMDb number, TMDB's own score from TMDB. */
const enc = encodeURIComponent;
function tmdb(path) {                            // the short key goes in the address, the long "read access token" in a header
  const k = ui.keys.tmdb, long = k.length > 40;
  return ask(`https://api.themoviedb.org/3/${path}${long ? "" : `${path.includes("?") ? "&" : "?"}api_key=${enc(k)}`}`, long ? { auth: k } : {});
}
let tvdbPass = null;                            // TheTVDB wants a login first; its token lasts a month
async function tvdb(path) {
  const id = ui.keys.tvdb + "|" + ui.keys.tvdbPin, at = "https://api4.thetvdb.com/v4/";
  if (tvdbPass?.id !== id) tvdbPass = { id, token: ask(at + "login", { body: JSON.stringify({ apikey: ui.keys.tvdb, ...(ui.keys.tvdbPin ? { pin: ui.keys.tvdbPin } : {}) }) }).then(r => r.data.token) };
  const pass = tvdbPass;
  try { const token = await pass.token; return path ? (await ask(at + path, { auth: token })).data : token; }
  catch (e) { if (tvdbPass === pass && /^(Error: )?401/.test(String(e.message || e))) tvdbPass = null; throw e; }
}
function movieAsk(item) {                        // what to search for: the name without the edition, year, and season
  const { q, year } = wikiSaid(item), m = q.match(/^(.+?)[\s:,(–-]+(?:the\s+)?(?:complete\s+)?(?:season|series)\s+(\d+|one|two|three|four|five|six|seven|eight|nine|ten)\b/i);
  const name = plainEdition(m ? m[1] : q) || q, num = String(m ? m[2] : item.season || "").trim().toLowerCase(), word = ["one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"].indexOf(num) + 1;
  const season = word || (/^\d+$/.test(num) ? Number(num) : undefined);
  return { q: name, year: season ? undefined : year, season, tv: m ? true : item.kind && !/collection/i.test(item.kind) ? item.kind !== "Movie" : undefined };
}
function rankMovies(list, a) {                   // sure: one by exactly that name (and year), or one far better known than the rest
  for (const r of list) if (a.year && r.year) r.score = Math.abs(a.year - r.year) <= 1 ? r.score + .01 : Math.min(r.score, .6);
  list = list.filter(r => r.score >= .4).sort((x, y) => y.score - x.score || y.votes - x.votes);
  const top = list.filter(r => r.score >= 1 && r.score === list[0].score);
  return { list: list.slice(0, 10), sure: top.length === 1 || (top.length > 1 && top[0].votes > 100 && top[0].votes >= 5 * top[1].votes) };
}
const two = l => l.filter(Boolean).slice(0, 2).join(", ");
const seriesFields = a => a.season ? { kind: "Season", season: String(a.season) } : { kind: "TV series" };
async function findTmdb(item, a) {
  const kinds = a.tv === undefined ? ["movie", "tv"] : [a.tv ? "tv" : "movie"], out = [], pic = (p, w) => p ? `https://image.tmdb.org/t/p/w${w}${p}` : undefined;
  for (const k of kinds) {
    const get = async y => (await tmdb(`search/${k}?query=${enc(a.q)}${y ? `&${k === "tv" ? "first_air_date_year" : "year"}=${y}` : ""}`)).results || [];
    let found = a.year ? await get(a.year) : []; if (!found.length) found = await get();
    for (const x of found) {
      const title = x.title || x.name, y = Number((x.release_date || x.first_air_date || "").slice(0, 4)) || undefined, r = { title, year: y, votes: x.vote_count || 0, series: k === "tv",
        score: Math.max(likeness(a.q, title), likeness(a.q, x.original_title || x.original_name || "") === 1 ? 1 : 0), detail: [k === "tv" ? "TV series" : "Movie", y].filter(Boolean).join(" · "),
        thumb: pic(x.poster_path, 185), image: pic(x.poster_path, 780), fields: { ...(k === "tv" ? seriesFields(a) : { kind: "Movie" }), year: y }, from: "TMDB" };
      r.more = async () => {
        const d = await tmdb(`${k}/${x.id}?append_to_response=external_ids${k === "tv" ? "" : ",credits"}`), s = k === "tv" && a.season && d.seasons?.find(s => s.season_number === a.season);
        Object.assign(r.fields, { director: two(k === "tv" ? (d.created_by || []).map(p => p.name) : (d.credits?.crew || []).filter(p => p.job === "Director").map(p => p.name)), studio: (k === "tv" && d.networks?.[0] || d.production_companies?.[0])?.name,
          genre: two((d.genres || []).map(g => g.name)), imdbId: d.external_ids?.imdb_id || d.imdb_id, tmdb: tmdbScore(d) });
        if (s) { if (s.poster_path) { r.spare = r.image; r.image = pic(s.poster_path, 780); } r.fields.year = Number(s.air_date?.slice(0, 4)) || r.fields.year; }
      };
      out.push(r);
    }
  }
  return rankMovies(out, a);
}
async function findTvdb(item, a) {
  const pic = u => u && !/\/missing\//.test(u) ? (/^https:/.test(u) ? u : "https://artworks.thetvdb.com" + (u[0] === "/" ? "" : "/") + u) : undefined, imdb = l => (l || []).map(x => x.id).find(v => /^tt\d+$/.test(v));
  const found = await tvdb(`search?query=${enc(a.q)}&limit=15${a.tv === undefined ? "" : `&type=${a.tv ? "series" : "movie"}`}`) || [];
  const out = found.filter(x => x.type === "series" || x.type === "movie").map((x, n) => {
    const series = x.type === "series", title = (x.translations?.eng || x.name || "").replace(/\s*\(\d{4}\)$/, ""), y = Number(x.year) || undefined;
    const r = { title, year: y, series, votes: 0, score: Math.max(likeness(a.q, title), [x.name, ...(x.aliases || [])].some(t => likeness(a.q, t) === 1) ? 1 - n / 1000 : 0), detail: [series ? "TV series" : "Movie", y, x.network].filter(Boolean).join(" · "),
      thumb: pic(x.thumbnail || x.image_url), image: pic(x.image_url), fields: { ...(series ? seriesFields(a) : { kind: "Movie" }), year: y, director: x.director, studio: x.network || x.studios?.[0], genre: two(x.genres || []), imdbId: imdb(x.remote_ids) }, from: "TheTVDB" };
    r.more = async () => {
      const d = await tvdb(`${series ? "series" : "movies"}/${x.tvdb_id}/extended${series ? "" : "?short=true"}`), s = series && a.season && d.seasons?.find(s => s.number === a.season && s.type?.type === "official" && pic(s.image));
      r.fields.genre = two((d.genres || []).map(g => g.name)) || r.fields.genre; r.fields.imdbId ||= imdb(d.remoteIds); r.image ||= pic(d.image);
      if (s) { r.spare = r.image; r.image = pic(s.image); }
    };
    return r;
  });
  return rankMovies(out, a);
}
const badKey = e => /^(Error: )?401/.test(String(e.message || e));
async function findMovies(item, ahead) {
  const a = movieAsk(item), all = [], use = [ui.keys.tmdb && ["TMDB", findTmdb], ui.keys.tvdb && ["TheTVDB", findTvdb]].filter(Boolean); let trouble = "";
  if (a.tv) use.reverse();
  for (const [name, find] of [...use, ["Wikipedia", () => findWiki({ ...item, title: a.q, year: a.year, ...(a.tv ? { kind: "TV series" } : {}) }, "movies", ahead)]]) {
    if (name === "Wikipedia" && all.some(r => r.score >= .7)) break;                       // the key's services know it
    try {
      const f = await find(item, a), was = new Set(all.map(r => squash(r.title) + r.year)), fresh = f.list.filter(r => !was.has(squash(r.title) + r.year));
      if (name === "Wikipedia" && a.season) for (const r of fresh) if (r.series) Object.assign(r.fields, seriesFields(a));
      if (f.sure) return { list: [f.list[0], ...all, ...f.list.slice(1)], sure: true, trouble };
      all.push(...fresh);
    } catch (e) { if (name === "Wikipedia" && !use.length) throw e; trouble ||= badKey(e) ? `${name} didn't accept the key in Settings` : `${name} didn't answer (${String(e.message || e).slice(0, 80)})`; }
  }
  return { list: all.sort((x, y) => y.score - x.score).slice(0, 10), sure: false, trouble };
}
// → { imdb, rt, tmdb, imdbId, trouble }: what OMDb and TMDB know, or null when neither does
async function askRatings({ imdbId, title, year, kind }) {
  const tv = kind && !/^Movie$|collection/i.test(kind), out = {};
  if (ui.keys.omdb && (imdbId || (title && year))) try {
    const d = await ask(`https://www.omdbapi.com/?apikey=${enc(ui.keys.omdb)}&${imdbId ? `i=${enc(imdbId)}` : `t=${enc(title)}&y=${year}&type=${tv ? "series" : "movie"}`}`);
    if (d.Response !== "False" && (imdbId || likeness(title, d.Title) === 1)) {
      const rt = d.Ratings?.find(r => r.Source === "Rotten Tomatoes")?.Value;
      Object.assign(out, { imdb: Number(d.imdbRating) || undefined, rt: rt ? parseInt(rt, 10) : undefined, imdbId: d.imdbID });
    }
  } catch (e) { out.trouble = e; }
  const id = imdbId || out.imdbId;
  if (ui.keys.tmdb && id) try {
    const d = await tmdb(`find/${enc(id)}?external_source=imdb_id`); out.tmdb = tmdbScore(d.movie_results?.[0] || d.tv_results?.[0]);
  } catch (e) { out.trouble ||= e; }
  return Object.keys(out).length ? out : null;
}
const tmdbScore = d => d?.vote_count > 0 && d.vote_average > 0 ? Math.round(d.vote_average * 10) : undefined;      // shown as a percentage, the way TMDB does
// a new set of ratings takes the place of the old one; a service that didn't answer leaves its own as they were
function putRatings(item, r) { let got = 0; for (const k of SCORES) if (known(r?.[k])) { item[k] = r[k]; got++; } return got; }
const Ratings = (() => {                         // Settings → "Get ratings": for what's already in the library
  let on = false, stop = false;
  const all = () => lib.movies.filter(i => i.title && !i.example), missing = () => all().filter(i => (ui.keys.omdb && !known(i.imdb) && !known(i.rt)) || (ui.keys.tmdb && !known(i.tmdb)));
  async function run() {
    if (on) { stop = true; return; }
    const todo = missing().length ? missing() : all(); on = true; stop = false; let n = 0, got = 0, why = "";
    const say = t => { $("ratings-note").textContent = t; };
    draw();
    for (const i of todo) {
      if (stop) break; say(`${++n} of ${todo.length}: ${i.title}`);
      try {
        let id = i.imdbId;
        if (!id) { const f = await findMovies(i); if (f.sure) { const r = f.list[0]; if (r.more) await r.more(); else await enrichWiki([r], "movies"); id = r.fields.imdbId; } }
        const r = await askRatings({ ...i, imdbId: id }); if (!r) continue;
        const was = i.filled || {}; if (!i.imdbId && r.imdbId) { i.imdbId = r.imdbId; was.imdbId = r.imdbId; }
        i.filled = was; if (putRatings(i, r)) got++; if (r.trouble) throw r.trouble;
        if (n % 10 === 0) persist();
      } catch (e) { why = /limit/i.test(String(e.message || e)) ? "OMDb's limit for today is reached; the rest can follow tomorrow" : badKey(e) ? "A key wasn't accepted" : String(e.message || e).slice(0, 120); if (badKey(e) && !got) break; }
    }
    on = false; await persist(); render(); draw(); say([`Ratings for ${got} of ${todo.length}`, why].filter(Boolean).join(" · ") + ".");
  }
  function draw() {
    const b = $("ratings-get"), n = missing().length, m = all().length;
    const key = ui.keys.omdb || ui.keys.tmdb; b.disabled = !on && (!key || !m); b.textContent = on ? "Stop" : n ? `Get ratings (${n})` : m ? `Update ratings (${m})` : "Get ratings";
    if (!on) $("ratings-note").textContent = key ? "" : "Needs an OMDb or TMDB key.";
  }
  return { run, draw };
})();
$("ratings-get").addEventListener("click", () => Ratings.run());
// a key is tried the moment it's entered, so a typing mistake shows here and not at the next lookup
async function tryKey(name) {
  const main = name === "tvdbPin" ? "tvdb" : name, out = document.querySelector(`[data-key-note="${main}"]`); if (!out) return;
  const say = (t, bad) => { out.textContent = t; out.classList.toggle("bad", !!bad); };
  if (!ui.keys[main]) { say(""); return; }
  say("Trying the key…"); const key = ui.keys[main] + ui.keys.tvdbPin, same = () => key === ui.keys[main] + ui.keys.tvdbPin;
  try {
    if (main === "tmdb") await tmdb("authentication"); else if (main === "tvdb") { tvdbPass = null; await tvdb(""); } else await ask(`https://www.omdbapi.com/?i=tt0111161&apikey=${enc(ui.keys.omdb)}`);
    if (same()) say("✓ The key works");
  } catch (e) { if (same()) say(badKey(e) ? (/limit/i.test(String(e.message || e)) ? "The key works, but its limit for today is reached" : main === "tvdb" && !ui.keys.tvdbPin ? "Not accepted. Some keys also need your subscriber PIN" : "Not accepted: check it for typing mistakes") : "Couldn't check it: " + String(e.message || e).slice(0, 100), !0); }
}
for (const b of document.querySelectorAll("[data-get-key]")) b.addEventListener("click", async () => { try { if (T) await T.core.invoke("open_search", { site: "key-" + b.dataset.getKey, query: "key" }); } catch (e) { toast("Couldn't open the browser: " + e, true); } });

const findFor = (colKey, item, ahead) => colKey === "games" ? findGames(item) : colKey === "books" ? findBooks(item) : colKey === "movies" ? findMovies(item, ahead) : colKey === "music" ? findMusic(item) : colKey === "comics" ? findComics(item) : findWiki(item, colKey, ahead);

// the core of every lookup: fills the item's empty fields (and those an earlier lookup filled), brings the cover
// item.filled remembers what a lookup put in, so the next one may replace it but never something typed
async function fillFrom(item, r, colKey, picked) {
  if (r.qid && !r.rich) await enrichWiki([r], colKey).catch(() => {});
  if (r.more && !r.rich) await r.more().then(() => { r.rich = true; }, e => { r.busy = !!e.plain; });
  const before = item.filled || {}, now = {}, auto = k => k in before && item[k] === before[k];
  if (colKey === "movies") {
    if (before.imdbId && r.fields.imdbId !== before.imdbId) for (const k of [...SCORES, "imdbId"]) if (k !== "imdbId" || auto(k)) delete item[k];       // another film's ratings
    const g = await askRatings({ title: r.title, year: r.year || r.fields.year, kind: r.fields.kind, imdbId: (known(item.imdbId) && !auto("imdbId") && item.imdbId) || r.fields.imdbId || item.imdbId }).catch(() => null);
    if (g) r = { ...r, fields: { ...r.fields, ...Object.fromEntries(Object.entries(g).filter(([, v]) => known(v))) } };
  }
  let filled = 0, cover = "";
  if (r.title && (picked || r.exact || likeness(colKey === "movies" ? wikiSaid(item).q : item.title, r.title) === 1)) item.title = r.title;
  for (const [k, v] of Object.entries(r.fields)) {
    if (v == null || v === "" || !COLLECTIONS[colKey].fields.some(f => f.k === k)) continue;
    if (item[k] == null || item[k] === "" || auto(k) || SCORES.includes(k)) { if (item[k] !== v) filled++; item[k] = v; now[k] = v; }
  }
  if (r.fields.pcId) {                           // from PriceCharting: its values are in dollars, and the number keeps them up to date
    item.pcId ||= r.fields.pcId;
    if ("value" in now) for (const k of ["valueCur", "valueAuto", "valueOn"]) item[k] = r.fields[k];
  }
  if (item.check && item[item.check] && item[item.check] !== "Unknown") delete item.check;
  for (const k in before) if (!(k in now) && item[k] === before[k]) now[k] = before[k];
  item.filled = now; delete item.example;
  if (r.image && (!item.cover || hasPoster(item) || item.foundCover)) {
    try {
      let bytes; for (let go = 0; ; go++) try { bytes = await Store.fetchImage(r.image); break; } catch (e) { if (r.spare) { r.image = r.spare; r.spare = ""; continue; } if (go >= 3 || /40[34]/.test(String(e.message || e))) throw e; await new Promise(ok => setTimeout(ok, [2000, 6000, 15000][go])); }
      await setCover(item, await shrink(new Blob([bytes]))); item.foundCover = true; cover = "new";
    } catch (e) { if (/40[34]/.test(String(e.message || e))) { r.image = ""; cover = "none"; } else cover = "failed"; }      // none: the service has no picture of this one
  } else if (r.image) cover = "kept"; else if (r.busy) cover = "busy";
  if (cover !== "new") await redrawPoster(item);
  return { filled, cover };
}

/* ---------- lookup in the side panel ---------- */
function refreshPanel(item) {
  const col = COLLECTIONS[ui.col];
  $("fields").replaceChildren(...panelFields(item));
  footButtons(item);
  drawCover(item);
  $("photo-clear").hidden = !item.cover; Photos.draw();
  $("panel-title").textContent = item.title || (ui.isNew ? `New ${col.one}` : "Untitled"); drawTwin();
}
const thumbEl = url => h("span", { className: "th" }, url && h("img", { src: url, alt: "", loading: "lazy", decoding: "async", onerror: e => e.target.remove() }));
function showMatches(list, item, colKey) {
  $("lookup-results").replaceChildren(...list.map(r => {
    const b = h("button", { type: "button" }, thumbEl(r.thumb), h("span", {}, h("b", { textContent: r.title }), h("small", { textContent: r.detail || "" })));
    b.addEventListener("click", () => applyLookup(r, item, colKey, true));
    return b;
  }));
}
async function applyLookup(r, item = current(), colKey = ui.col, picked = true, rest) {
  if (!item) return;
  const here = () => current() === item;
  if (here()) { $("lookup-results").replaceChildren(); $("lookup-note").textContent = "Getting the cover and details…"; }
  // a barcode service knows the name and platform but has no box: the game list does
  if (colKey === "games" && !r.image && await GameList.isReady()) {
    const g = await findGames({ title: r.title, platform: r.fields.platform || item.platform, region: r.fields.region || item.region }).catch(() => null);
    if (g?.sure) r = { ...r, image: g.list[0].image, fields: { ...g.list[0].fields, ...r.fields } };
  }
  if (colKey === "movies" && !r.image && !r.more && !r.qid) {           // the same for a film's barcode
    const m = await findMovies({ kind: item.kind, ...r.fields, title: r.title }).catch(() => null), x = m?.sure && m.list[0];
    if (x) { if (x.more) await x.more().catch(() => {}); else await enrichWiki([x], "movies").catch(() => {}); x.rich = true; r = { ...r, image: x.image, fields: { ...x.fields, ...Object.fromEntries(Object.entries(r.fields).filter(e => e[1] != null && e[1] !== "")) } }; }
  }
  const { filled, cover } = await fillFrom(item, r, colKey, picked);
  if (!here() && !Object.keys(COLLECTIONS).some(c => lib[c].includes(item))) { dropFiles(picturesOf(item)); return; }   // deleted or never added meanwhile
  if (lib[colKey].includes(item)) { await persist(); render(); }
  if (!here()) return;
  refreshPanel(item); $("lookup-note").textContent = "";
  if (rest?.length) $("lookup-note").replaceChildren(`Filled in from ${r.from || "the lookup"}: ${[r.title, r.detail].filter(Boolean).join(" · ")}. `, h("button", { type: "button", className: "link", textContent: "Not this one?", onclick: () => { $("lookup-note").textContent = "Pick the right one:"; showMatches(rest, item, colKey); } }));
  toast(`Filled ${filled} field${filled === 1 ? "" : "s"}${{ new: " and the cover", kept: " (kept your own cover)", failed: " (the cover couldn't be downloaded)", none: " (no cover there)", busy: " (no cover: the comics database takes only so many lookups an hour, so try again later)" }[cover] || (r.image ? "" : " (no cover there)")}`, cover === "failed");
}
// nothing found: the item may have been started in the wrong tab. Say which tab was searched, offer the others
async function offerTabs(item, colKey, why) {
  const others = Object.keys(COLLECTIONS).filter(c => c !== colKey && !ui.hiddenCols.includes(c)); if (!others.length || !item.title) return;
  let game = null;
  if (others.includes("games") && await GameList.isReady()) game = (await findGames({ title: item.title }).catch(() => null))?.list.find(r => r.score >= .95);
  if (current() !== item) return;
  $("lookup-note").textContent = game ? `“${game.title}” is a game, and this is in ${COLLECTIONS[colKey].label}.` : why ? `${why}.` : `Nothing called “${item.title}” in ${COLLECTIONS[colKey].label}. Try a shorter title, or is it in the wrong tab?`;
  $("lookup-note").append(h("span", { className: "move-to" }, ...(game ? ["games"] : others).map(c => h("button", { type: "button", className: "btn small", textContent: `Move to ${COLLECTIONS[c].label}`, onclick: () => moveTo(item, colKey, c) }))));
}
async function moveTo(item, from, to) {
  const isNew = ui.isNew, keep = new Set(COLLECTIONS[to].fields.map(f => f.k));
  for (const f of COLLECTIONS[from].fields) if (!keep.has(f.k) || f.options && item[f.k] && !COLLECTIONS[to].fields.find(x => x.k === f.k).options?.includes(item[f.k])) delete item[f.k];   // a film's format means nothing for a game
  if (!isNew) { lib[from] = lib[from].filter(i => i !== item); lib[to].push(item); await persist(); }
  ui.draft = null; closePanel(); ui.col = to; ui.picked.clear(); bulkUndo = null; $("q").value = ui.q = ""; if (ui.show[to]) ui.show[to] = ""; keepUi(); Wall.reset(); render();
  openPanel(isNew ? null : item.id, isNew);
  if (isNew) { ui.draft = item; refreshPanel(item); }
  lookupItem(item, to, true);
}
// auto: right after adding. One clear match is used; otherwise the matches are shown to pick from
async function lookupItem(item, colKey, auto) {
  const here = () => current() === item, note = t => { if (here()) $("lookup-note").textContent = t; };
  $("lookup-results").replaceChildren();
  if (colKey === "games" && !await GameList.isReady()) { note(""); if (here()) GameList.prompt($("lookup-results"), () => { if (here()) lookupItem(item, colKey, auto); }); return; }
  const btn = $("lookup-btn"); btn.disabled = true; note("Searching…");
  askBusy = host => note(`${{ "musicbrainz.org": "MusicBrainz", "openlibrary.org": "Open Library", "en.wikipedia.org": "Wikipedia" }[host] || host} is busy, trying again…`);
  try {
    const { list, sure, why, trouble } = await findFor(colKey, item);
    if (trouble) toast(trouble, true);
    if (auto && sure) { await applyLookup(list[0], item, colKey, false, list.slice(1)); return; }
    note(list.length ? (auto ? "Which one is it? Pick one to fill in the cover and details." : `${list.length} found; pick one to fill the empty fields.`) : `${why || `Nothing found for “${item.title}”`}.${why ? "" : " Try a shorter title."}`);
    if (here()) showMatches(list, item, colKey);
    if (here() && !list.length) await offerTabs(item, colKey, why);
  } catch (e) { note(lookupTrouble(e, "The lookup didn't work (offline?): ")); }
  finally { btn.disabled = false; askBusy = null; }
}
$("lookup-btn").addEventListener("click", () => {
  const item = current();
  if (!(item?.title || "").trim()) { $("lookup-note").textContent = "Type a title first, then look it up."; $("form").elements.title.focus(); return; }
  lookupItem(item, ui.col, false);
});
// another platform or region has another box: a cover that a lookup brought follows
$("form").addEventListener("change", async e => {
  const item = current(), colKey = ui.col;
  if (colKey !== "games" || ui.isNew || !item || !["platform", "region"].includes(e.target.name) || !item.foundCover || !GAME_FILES[item.platform] || !await GameList.isReady()) return;
  const { list, sure } = await findGames({ ...item, year: undefined }).catch(() => ({ list: [] }));
  if (sure && list[0].image) applyLookup(list[0], item, colKey, false, list.slice(1));
  else if (current() === item) { $("lookup-note").textContent = list.length ? `Which one is the ${item.platform} version?` : `No box found for ${item.platform}; the old cover stays.`; showMatches(list, item, colKey); }
});

/* ---------- many at once: paste a list of titles, or fill in the items that have no cover. Every row shows what was
   found before anything is added or changed; a row that isn't certain is marked and waits for a choice. ---------- */
const PLATFORM_ALIAS = (() => {
  const m = new Map(PLATFORMS.map(p => [p.toLowerCase(), p]));
  const more = { "PlayStation 5": "ps5", "PlayStation 4": "ps4", "PlayStation 3": "ps3", "PlayStation 2": "ps2", PlayStation: "ps1 psx ps|playstation 1", "PS Vita": "vita psvita|playstation vita", PSP: "playstation portable",
    "Nintendo Switch 2": "switch2|switch 2", "Nintendo Switch": "switch", "Wii U": "wiiu", GameCube: "gc gcn|nintendo gamecube", "Nintendo 64": "n64", SNES: "super nintendo", NES: "nintendo entertainment system", "Nintendo 3DS": "3ds", "Nintendo DS": "ds nds",
    "Game Boy Advance": "gba", "Game Boy Color": "gbc", "Game Boy": "gb gameboy", "Xbox Series X|S": "xsx|xbox series x|xbox series s|xbox series|series x", "Xbox One": "xone|xb1", "Xbox 360": "x360", Xbox: "original xbox", PC: "windows steam", "Mega Drive": "megadrive genesis|sega genesis|sega mega drive", Dreamcast: "sega dreamcast", Saturn: "sega saturn", "Master System": "sega master system" };
  for (const [p, list] of Object.entries(more)) for (const group of list.split("|")) { m.set(group, p); if (!/^(nintendo|super|sega|playstation|xbox|series|original|switch) /.test(group)) for (const a of group.split(" ")) m.set(a, p); }
  return m;
})();
function readLine(line, colKey) {              // "Title (PS4)", "Title, PS4", "Title - PlayStation 4", "Heat (1995)"
  const t = line.replace(/^\s*(?:[-*•]|\d+[.)])\s+/, "").replace(/\s+/g, " ").trim(), out = { title: t };
  if (colKey === "games") {
    const m = t.match(/^(.+?)\s*[([]([^()[\]]+)[)\]]$/) || t.match(/^(.+)(?:\s[-–|]\s|\s*[,;]\s*)([^,;|]+)$/), p = m && PLATFORM_ALIAS.get(m[2].trim().toLowerCase());
    if (p) { out.title = m[1].trim(); out.platform = p; }
  } else if (colKey === "movies") { const m = t.match(/^(.+?)\s*\(((?:19|20)\d\d)\)$/); if (m) { out.title = m[1]; out.year = Number(m[2]); } }
  return out;
}
const Batch = (() => {
  const dlg = $("batch"), body = $("batch-body"), foot = $("batch-foot"), head = $("batch-title"); let run = 0, rows = [], mode = "add", busy = false;
  const btn = (text, cls, fn) => h("button", { type: "button", className: "btn " + cls, textContent: text, onclick: fn });
  const plural = (n, c) => `${n} ${n === 1 ? COLLECTIONS[c].one : COLLECTIONS[c].many || COLLECTIONS[c].label.toLowerCase()}`;
  const foots = (...kids) => foot.replaceChildren(h("span", { className: "grow batch-note", id: "batch-note" }), ...kids);
  const say = t => { const n = $("batch-note"); if (n) n.textContent = t; };
  function open() { run++; busy = false; if (!dlg.open) dlg.showModal(); }
  dlg.addEventListener("close", () => { run++; busy = false; rows = []; body.replaceChildren(); });

  function addMany() {
    mode = "add"; open(); const colKey = ui.col, col = COLLECTIONS[colKey];
    if (ui.sel || ui.isNew) closePanel();
    head.textContent = `Add many ${col.many || col.label.toLowerCase()}`;
    const eg = { games: "Bloodborne\nKingdom Hearts (PS2)\nMetroid Prime, GameCube", consoles: "PlayStation 2\nGame Boy Advance", movies: "Akira\nHeat (1995)\nTwin Peaks", music: "Pink Floyd - Animals\nHomogenic by Björk", comics: "Berserk, Vol. 3\nSaga #1\nWatchmen", books: "Dune by Frank Herbert\nNeuromancer" }[colKey];
    const area = h("textarea", { id: "batch-text", rows: 12, placeholder: eg, spellcheck: false, ariaLabel: "Titles, one on each line" });
    const plat = h("select", { id: "batch-platform" }, h("option", { value: "", textContent: "Different ones" }), ...PLATFORMS.map(p => h("option", { value: p, textContent: p })));
    const go = btn("Look them up", "primary", () => {
      const lines = area.value.split(/\r?\n/).map(l => l.trim()).filter(Boolean); if (!lines.length) { say("Type or paste at least one title."); area.focus(); return; }
      const here = new Set(lib[colKey].filter(i => !i.sold).map(i => dupKey(colKey, i)));
      search(lines.map(l => { const d = readLine(l, colKey); if (colKey === "games" && !d.platform && plat.value) d.platform = plat.value;
        const item = { id: uid(), added: today(), ...d, ...(ui.shelf === "wish" || ui.shelf === "loans" ? newHere() : putIn({}, intoList())) }, k = dupKey(colKey, item), dup = here.has(k); here.add(k); return { colKey, item, dup }; }));
    });
    body.replaceChildren(h("p", { className: "hint", textContent: `One title on each line.${colKey === "games" ? " A platform can follow it, such as (PS2); the others get the one chosen here." : colKey === "movies" ? " A year in brackets helps with remakes." : colKey === "music" ? " With the artist it finds the right one more often." : colKey === "comics" ? " # marks a single issue, Vol. a volume." : ""} They go to ${ui.shelf === "wish" ? "the wishlist" : ui.shelf === "loans" ? "Loans, as borrowed" : listName(intoList())}, after you've seen what was found.` }),
      area, ...(colKey === "games" ? [h("label", { className: "check" }, "Platform ", plat)] : []));
    foots(btn("Cancel", "quiet", () => dlg.close()), go); area.focus();
  }
  function fill(entries, why) {                // entries: [{ colKey, item }] already in the library
    if (!entries.length) { toast("Every item has a cover already"); return; }
    mode = "fill"; open(); head.textContent = "Covers and details";
    const per = Object.keys(COLLECTIONS).map(c => [c, entries.filter(e => e.colKey === c).length]).filter(x => x[1]).map(([c, n]) => plural(n, c)).join(", ");
    body.replaceChildren(h("p", { className: "hint", textContent: why || `Looks up ${per}.` }));
    foots(btn("Not now", "quiet", () => dlg.close()), btn(`Look up ${entries.length}`, "primary", () => search(entries.map(e => ({ ...e })))));
  }

  const NONE = -1;
  function drawRow(r) {
    const pick = r.at === NONE ? null : r.list[r.at], state = !r.done ? "…" : r.dup ? "Already here" : r.error ? "Didn't work" : !r.list.length ? "Not found" : r.sure || r.chosen ? "" : "Check";
    const sel = h("select", { ariaLabel: `Match for ${r.item.title}`, disabled: !r.done || !r.list.length }, ...r.list.map((m, k) => h("option", { value: k, textContent: [m.title, m.detail].filter(Boolean).join(" · ").slice(0, 110), selected: k === r.at })),
      h("option", { value: NONE, textContent: r.list.length ? (mode === "add" ? "None of these: title only" : "None of these") : "Title only", selected: r.at === NONE }));
    sel.addEventListener("change", () => { r.at = Number(sel.value); r.chosen = true; r.on = mode === "add" || r.at !== NONE; drawRow(r); count(); });
    const box = h("input", { type: "checkbox", checked: r.on, disabled: !r.done || busy, ariaLabel: `Include ${r.item.title}` });
    box.addEventListener("change", () => { r.on = box.checked; drawRow(r); count(); });
    const el = h("div", { className: "batch-row" + (r.on ? "" : " off") }, box, thumbEl(pick?.thumb), h("div", { className: "batch-t" }, h("b", { textContent: pick ? pick.title : r.item.title }),
      h("small", { textContent: pick ? pick.detail + (pick.thumb || pick.series || pick.later ? "" : " · no cover there") : [r.item.platform || r.item.year, r.done && r.list.length ? `${r.list.length} possible` : r.why].filter(Boolean).join(" · ") }), sel), h("span", { className: "tag" + (state === "Check" || state === "Didn't work" ? " paid" : " key"), textContent: state, hidden: !state }));
    if (r.el) r.el.replaceWith(el); r.el = el; return el;
  }
  function count() {
    const on = rows.filter(r => r.on).length, check = rows.filter(r => r.done && !r.sure && !r.chosen && !r.dup && r.list.length).length, none = rows.filter(r => r.done && !r.list.length).length, left = rows.filter(r => !r.done).length;
    say(left ? `Looking up ${rows.length - left + 1} of ${rows.length}…` : [`${rows.filter(r => r.sure).length} of ${rows.length} found`, check && `${check} to check`, none && `${none} not found`].filter(Boolean).join(" · "));
    const go = $("batch-go"); if (go) { go.disabled = !!left || !on; go.textContent = mode === "add" ? `Add ${on}` : `Fill in ${on}`; }
  }
  async function search(list) {
    const me = ++run;
    if (list.some(r => r.colKey === "games") && !await GameList.isReady()) {
      body.replaceChildren(h("div")); foots(btn("Cancel", "quiet", () => dlg.close()));
      GameList.prompt(body.firstChild, () => { if (run === me) search(list); }); return;
    }
    if (run !== me) return;
    rows = list.map(r => ({ ...r, list: [], at: NONE, on: mode === "add" && !r.dup, done: false }));
    body.replaceChildren(h("div", { className: "batch-list" }, ...rows.map(drawRow)));
    const go = btn("", "primary", apply); go.id = "batch-go"; foots(btn("Cancel", "quiet", () => dlg.close()), go); count();
    let n = 0, ahead, trouble = "";
    const wiki = rows.filter(r => (r.colKey === "movies" && !ui.keys.tmdb && !ui.keys.tvdb) || r.colKey === "consoles"); if (wiki.length > 1) ahead = await wikiAhead(wiki).catch(() => undefined);
    for (const r of rows) {
      try { const f = await findFor(r.colKey, r.item, wiki.includes(r) ? ahead : undefined); r.list = f.list.slice(0, 12); r.sure = f.sure; trouble ||= f.trouble; r.why = f.why || (f.list.length ? "" : "Nothing by that name"); if (f.sure) { r.at = 0; r.on = !r.dup; } else if (f.list[0]?.score >= .7) r.at = 0; }
      catch (e) { r.error = true; r.why = lookupTrouble(e); }
      if (run !== me) return;
      r.done = true; drawRow(r); count();
      if (r.colKey === "games" && ++n % 5 === 0) await new Promise(ok => setTimeout(ok));      // let the window draw
    }
    const shown = rows.filter(r => r.colKey === "consoles" && r.at !== NONE);
    if (shown.length) { await enrichWiki(shown.map(r => r.list[r.at]), "consoles").catch(() => {}); if (run !== me) return; for (const r of shown) drawRow(r); }      // the photos
    if (trouble) toast(trouble, true);
    const need = r => r.dup ? 3 : r.sure || r.chosen ? 2 : r.list.length ? 0 : 1;             // the ones to look at come first
    body.querySelector(".batch-list").append(...[...rows].sort((a, b) => need(a) - need(b)).map(r => r.el)); body.scrollTop = 0;
  }
  async function apply() {
    const me = ++run, todo = rows.filter(r => r.on), colsIn = new Set(todo.map(r => r.colKey)); let done = 0, covers = 0, failed = 0, stop = false; busy = true;
    for (const r of rows) drawRow(r);
    foots(btn("Stop", "quiet", () => { stop = true; say("Stopping…"); }));
    const tell = () => say(`${mode === "add" ? "Adding" : "Filling in"} ${Math.min(done + 1, todo.length)} of ${todo.length}…`); tell();
    for (const c of colsIn) if (c === "movies" || c === "consoles") await enrichWiki(todo.filter(r => r.colKey === c && r.at !== NONE).map(r => r.list[r.at]), c).catch(() => {});
    const queue = [...todo];
    const worker = async () => { for (let r; !stop && run === me && (r = queue.shift());) {
      if (r.at !== NONE) { const f = await fillFrom(r.item, r.list[r.at], r.colKey, true).catch(() => ({ cover: "failed" })); if (f.cover === "new") covers++; if (f.cover === "failed") failed++; }
      if (mode === "add") lib[r.colKey].push(r.item);
      r.on = false; done++; tell(); if (done % 10 === 0) persist();
    } };
    await Promise.all([worker(), worker(), worker()]);
    await persist(); if (run === me) dlg.close(); Wall.reset(); render();
    toast([`${mode === "add" ? "Added" : "Filled in"} ${done}`, `${covers} cover${covers === 1 ? "" : "s"}`, failed && `${failed} covers couldn't be downloaded: try Fill in missing covers in Settings`].filter(Boolean).join(" · "), failed > 0);
  }

  /* Scan many: every code gets a row the moment it's scanned and is looked up in the background, so scanning never waits.
     The codes are kept until they're added or cleared: closing the window loses nothing. */
  const ALBUM = /\b(vinyl|\d?\s?lp|audio cd|music cd|cassette)\b/i, FILM = /\b(blu-?\s?ray|dvd|4k ultra hd|ultra hd|uhd|vhs|laserdisc)\b/i;
  function kindOf(r, code, tab) {
    const t = r?.raw || r?.title || "";
    if (isIsbn(code)) return tab === "comics" ? "comics" : "books"; if (!r || tab === "music") return tab;
    return r.fields.platform && !/\bconsole\b/i.test(t) ? "games" : /\bconsole\b/i.test(t) ? "consoles" : FILM.test(t) ? "movies" : ALBUM.test(t) ? "music" : tab;
  }
  function filmName(raw) {                        // "Heat [Blu-ray] [1995]" → title, year, format
    const uhd = /4k|ultra hd|uhd/i.test(raw), bd = /blu-?\s?ray/i.test(raw), out = {}, y = raw.match(/[([]((?:19|20)\d\d)[)\]]/);
    out.format = uhd ? (bd && /\+|\/|&/.test(raw) ? "4K UHD + Blu-ray" : "4K UHD") : bd ? (/3d/i.test(raw) ? "Blu-ray 3D" : "Blu-ray") : /dvd/i.test(raw) ? "DVD" : /vhs/i.test(raw) ? "VHS" : /laserdisc/i.test(raw) ? "LaserDisc" : "";
    if (y) out.year = Number(y[1]);
    const cut = raw.replace(/\s*[([][^()[\]]*[)\]]/g, " "), at = cut.search(/\s*[-–:,+/]?\s*\b(4k|ultra hd|uhd|blu-?\s?ray|dvd|vhs|laserdisc|digital)\b/i);
    out.title = (at > 1 ? cut.slice(0, at) : cut).replace(/\s+/g, " ").replace(/[\s\-–:,/+]+$/, "").trim() || raw; return out;
  }
  function consoleName(f) {                       // "Sony PlayStation 2 Console Slim Black" → PlayStation 2, edition "Slim Black"
    const raw = f.raw || f.title, p = f.fields.platform; if (!p) return { title: raw };
    const rest = raw.replace(new RegExp(p.replace(/[|]/g, "\\|"), "i"), " ").replace(/\b(sony|microsoft|nintendo|sega|video ?game|gaming|console|system|playstation)\b/ig, " ").replace(/\s+/g, " ").replace(/^[\s\-–:,]+|[\s\-–:,]+$/g, "");
    return { title: p, ...(rest && rest.length < 40 ? { edition: rest } : {}) };
  }
  const KIND = { games: "Game", consoles: "Console", movies: "Movie or series", music: "Music", books: "Book", comics: "Graphic novel" };
  let scans = [], tab = "games", working = false, cam = null, camSeen = new Map(), audio;
  const keepScans = () => { try { localStorage.setItem("ma-scan", JSON.stringify(scans.map(r => ({ code: r.code, colKey: r.colKey, fixed: r.fixed, typed: r.typed, copy: r.copy, wish: r.wish, loan: r.loan, list: r.list })))); } catch (e) {} };
  const showing = () => mode === "scan" && dlg.open;
  function beep(good) {
    if (!ui.scan.sound) return;
    try { audio ||= new AudioContext(); audio.resume();
      for (const [f, at] of good ? [[1250, 0]] : [[330, 0], [250, .13]]) { const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime + at; o.frequency.value = f; g.gain.setValueAtTime(.12, t); g.gain.exponentialRampToValueAtTime(.001, t + .11); o.connect(g).connect(audio.destination); o.start(t); o.stop(t + .12); } } catch (e) {}
  }
  function freshItem(r) {
    const item = { id: uid(), added: today(), title: r.typed || "", [r.colKey === "books" || r.colKey === "comics" && isIsbn(r.code) ? "isbn" : "barcode"]: r.code, ...(r.wish ? { wish: true } : r.loan ? { borrowed: true, borrowedOn: today() } : putIn({}, r.list)) };
    const f = r.named && !r.typed ? r.named : null;
    if (f) { Object.assign(item, r.colKey === "movies" ? filmName(f.raw || f.title) : r.colKey === "music" && f.raw ? (({ title, fields }) => ({ title, ...(fields.artist ? { artist: fields.artist } : {}), ...(fields.format ? { format: fields.format } : {}) }))(albumName(f.raw)) : r.colKey === "consoles" ? consoleName(f) : { title: r.colKey === "games" ? f.title : f.raw || f.title });
      for (const [k, v] of Object.entries(f.fields)) if (k !== "barcode" && k !== "isbn" && COLLECTIONS[r.colKey].fields.some(x => x.k === k) || ["pcId", "valueAuto", "valueCur", "valueOn"].includes(k)) item[k] = v; }
    if (!item.region && r.colKey === "games" && ui.scan.region) item.region = ui.scan.region;
    return item;
  }
  const owns = r => Object.keys(COLLECTIONS).some(c => lib[c].some(i => !i.sold && sameCode(i.barcode || i.isbn) === sameCode(r.code)));
  async function details(r) {                     // the code has a name: find the cover and the rest by it
    r.item = freshItem(r); r.matches = []; r.at = NONE; r.sure = false; r.why = "";
    if (["books", "music", "comics"].includes(r.colKey) && r.named?.image && !r.typed) { r.matches = [{ ...r.named, detail: r.named.detail || [r.named.fields.author, r.named.service].filter(Boolean).join(" · "), thumb: r.named.thumb }]; r.at = 0; r.sure = true; }
    else if (r.item.title) {
      if (r.colKey === "games" && !await GameList.isReady()) { r.waits = true; askList(); }
      else { r.waits = false;
        try { const f = await findFor(r.colKey, r.item); r.matches = f.list.slice(0, 12); r.sure = f.sure; if (f.sure || f.list[0]?.score >= .7) r.at = 0; if (!f.list.length) r.why = "no cover or details by that name"; if (f.trouble) toast(f.trouble, true);
          if (r.colKey === "consoles" && r.at !== NONE) await enrichWiki([r.matches[r.at]], "consoles").catch(() => {}); }
        catch (e) { r.why = lookupTrouble(e, "the details couldn't be looked up: "); } }
    }
    const k = dupKey(r.colKey, { ...r.item, ...(r.at !== NONE ? { title: r.matches[r.at].title, platform: r.item.platform || r.matches[r.at].fields.platform } : {}) });
    r.dup = !r.copy && (owns(r) || !!r.item.title && lib[r.colKey].some(i => !i.sold && dupKey(r.colKey, i) === k)); r.on = !!r.item.title && !r.dup;
  }
  function askList() {                            // the first game without the game list on this computer
    const box = $("scan-list-ask"); if (!box || box.childElementCount) return;
    GameList.prompt(box, async () => { box.replaceChildren(); for (const r of scans.filter(x => x.waits)) { await details(r); drawScan(r); } tally(); });
  }
  async function pump() {
    if (working) return; working = true;
    for (let r; showing() && (r = scans.find(x => !x.done)); ) {
      const alive = () => showing() && scans.includes(r);
      if (!r.typed && !r.named) { const a = await askBarcode(r.code, askKind(r.colKey, r.code, r.fixed), t => { if (alive()) { r.step = t; tally(t); } }, alive);
        if (!alive()) continue;
        if (a.r) { r.named = a.r; if (!r.fixed) r.colKey = kindOf(a.r, r.code, r.colKey); } else { r.none = notFound(r.code, a); } }
      await details(r); if (!scans.includes(r)) continue;
      r.done = true; keepScans(); if (showing()) { drawScan(r); tally(); beep(!!r.item.title && !r.dup); }
    }
    working = false;
  }
  function drawScan(r) {
    const pick = r.done && r.at !== NONE ? r.matches[r.at] : null, named = r.done && r.item.title, state = !r.done ? "…" : !named ? "Not found" : r.dup ? "Already here" : r.sure || r.chosen ? "" : "Check";
    const back = () => $("scan-many")?.focus();
    const box = h("input", { type: "checkbox", checked: !!r.on, disabled: !named || busy, ariaLabel: "Include this one" }); box.addEventListener("change", () => { r.on = box.checked; drawScan(r); tally(); back(); });
    const kind = h("select", { ariaLabel: "What it is", disabled: !r.done || busy }, ...Object.keys(KIND).map(k => h("option", { value: k, textContent: KIND[k], selected: r.colKey === k })));
    kind.addEventListener("change", async () => { r.colKey = kind.value; r.fixed = true; r.done = false; r.chosen = false; drawScan(r); back(); pump(); });
    const name = () => { const i = h("input", { value: r.typed || "", placeholder: "Type its title, then Enter", ariaLabel: "Title", spellcheck: false, disabled: busy }); i.addEventListener("keydown", e => { if (e.key !== "Enter") return; e.preventDefault(); const t = i.value.trim(); if (!t) return;
      if (goodCode(cleanCode(t)) && /^[\dXx\s-]+$/.test(t)) { i.value = ""; take(t); back(); return; }                   // the scanner typed into the wrong field
      const d = readLine(t, r.colKey); r.typed = d.title; r.extra = d; r.chosen = false; r.done = false; back(); retype(r); }); return i; };
    const sel = h("select", { ariaLabel: "Match", disabled: busy }, ...(r.matches || []).map((m, k) => h("option", { value: k, textContent: [m.title, m.detail].filter(Boolean).join(" · ").slice(0, 110), selected: k === r.at })), h("option", { value: NONE, textContent: "None of these: title only", selected: r.at === NONE }));
    sel.addEventListener("change", async () => { r.at = Number(sel.value); r.chosen = true; r.on = true; drawScan(r); tally(); back(); });
    const drop = h("button", { type: "button", className: "link", textContent: "Remove", disabled: busy, onclick: () => { scans = scans.filter(x => x !== r); r.el.remove(); keepScans(); tally(); back(); } });
    const again = r.twice && h("button", { type: "button", className: "link", textContent: "Add a second copy", disabled: busy, onclick: () => { r.twice = false; drawScan(r); take(r.code, true); back(); } });
    const sub = !r.done ? r.step || "Waiting its turn" : [r.code, pick ? pick.detail : r.item.platform || r.item.format, !named && r.none?.replace(r.code + " ", ""), r.waits ? "waiting for the game list" : r.why, r.twice && "scanned again"].filter(Boolean).join(" · ");
    const el = h("div", { className: "batch-row" + (r.on || !r.done || !named ? "" : " off") }, box, thumbEl(pick?.thumb || pick?.image), h("div", { className: "batch-t" }, h("b", { textContent: pick ? pick.title : named || r.code }), h("small", { textContent: sub, title: sub }),
      h("div", { className: "scan-pick" }, kind, r.done && !busy && (!named || r.typed && !r.matches.length ? name() : r.matches.length ? sel : null), again, drop)), h("span", { className: "tag" + (["Check", "Not found"].includes(state) ? " paid" : " key"), textContent: state, hidden: !state }));
    if (r.el) r.el.replaceWith(el); r.el = el; return el;
  }
  async function retype(r) { drawScan(r); tally(); await details(r); for (const k of ["platform", "year"]) if (r.extra?.[k] && !r.item[k]) { r.item[k] = r.extra[k]; }
    if (r.extra?.platform) { const f = await findFor(r.colKey, r.item).catch(() => null); if (f) { r.matches = f.list.slice(0, 12); r.sure = f.sure; r.at = f.sure || f.list[0]?.score >= .7 ? 0 : NONE; } }
    if (!scans.includes(r)) return; r.done = true; keepScans(); if (showing()) { drawScan(r); tally(); } }
  function tally(t) {
    const left = scans.filter(r => !r.done).length, on = scans.filter(r => r.done && r.on).length, check = scans.filter(r => r.done && r.on && !r.sure && !r.chosen && r.matches.length).length, none = scans.filter(r => r.done && !r.item.title).length;
    say(scans.length ? [`${scans.length} scanned`, left && (t && / s$/.test(t) ? t : `${left} being looked up`), check && `${check} to check`, none && `${none} without a title`].filter(Boolean).join(" · ") : "");
    const go = $("batch-go"); if (go && !busy) { go.disabled = !on; go.textContent = on ? `Add ${on}` : "Add"; } const c = $("scan-clear"); if (c) c.hidden = !scans.length;
  }
  function take(raw, copy) {                      // one scanned code
    const code = cleanCode(raw), note = $("scan-said"); if (!code) return;
    if (!goodCode(code)) { note.textContent = code.length < 8 ? `${code}: too short for a barcode` : `${code}: misread or mistyped, the last digit doesn't fit. Scan it again.`; note.classList.add("warn"); beep(false); return; }
    note.classList.remove("warn"); const twin = !copy && scans.find(r => sameCode(r.code) === sameCode(code));
    if (twin) { twin.twice = true; note.textContent = `${code} was scanned already. Two copies? Press “Add a second copy” in its row.`; drawScan(twin); twin.el.scrollIntoView({ block: "nearest" }); beep(false); return; }
    const r = { code, colKey: isIsbn(code) ? (tab === "comics" ? "comics" : "books") : tab, copy: !!copy, wish: ui.shelf === "wish", loan: ui.shelf === "loans", list: intoList(), matches: [], at: -1, done: false };
    scans.unshift(r); note.textContent = `${code} scanned`; body.querySelector(".batch-list").prepend(drawScan(r)); keepScans(); tally(); pump();
  }
  function camOff() { try { cam?.reset(); } catch (e) {} cam = null; camSeen.clear(); const v = $("many-video"); if (v) v.hidden = true; const b = $("many-cam"); if (b) b.textContent = "Use the camera"; }
  async function camOn() {
    if (cam) return camOff(); const note = $("scan-said"); note.classList.remove("warn"); note.textContent = "Starting the camera…";
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error("this system doesn't let the app use a camera");
      await loadZXing(); if (!showing()) return; cam = new ZXing.BrowserMultiFormatReader(); const v = $("many-video"); v.hidden = false; $("many-cam").textContent = "Stop the camera"; note.textContent = "Hold one barcode after another up to the camera, flat and well lit.";
      await cam.decodeFromVideoDevice(undefined, v, res => {               // it reads the same code many times a second: once until it has been out of sight
        if (!res) return; const c = res.getText(), t = Date.now(), last = camSeen.get(c) || 0; camSeen.set(c, t); if (t - last > 2500 && goodCode(cleanCode(c))) take(c);
      });
    } catch (e) { camOff(); note.textContent = "The camera didn't start: " + (e.message || e) + ". A barcode scanner, or typing the digits, works too."; }
  }
  dlg.addEventListener("close", camOff);
  async function addScans() {
    const me = run, todo = scans.filter(r => r.done && r.on && r.item.title); if (!todo.length || busy) return; let done = 0, covers = 0, failed = 0; busy = true;
    for (const r of scans) drawScan(r); $("batch-go").disabled = true;
    for (const c of ["movies", "consoles"]) await enrichWiki(todo.filter(r => r.colKey === c && r.at !== NONE).map(r => r.matches[r.at]), c).catch(() => {});
    const queue = [...todo], worker = async () => { for (let r; (r = queue.shift()); ) {
      if (r.at !== NONE) { const f = await fillFrom(r.item, r.matches[r.at], r.colKey, true).catch(() => ({ cover: "failed" })); if (f.cover === "new") covers++; if (f.cover === "failed") failed++; }
      for (const k of ["region", "condition", "completeness"]) if (ui.scan[k] && !r.item[k] && COLLECTIONS[r.colKey].fields.find(f => f.k === k)?.options?.includes(ui.scan[k])) r.item[k] = ui.scan[k];
      lib[r.colKey].push(r.item); scans = scans.filter(x => x !== r); r.el?.remove(); done++; if (run === me) say(`Adding ${Math.min(done + 1, todo.length)} of ${todo.length}…`);
    } };
    await Promise.all([worker(), worker(), worker()]); busy = false; keepScans(); await persist(); Wall.reset(); render();
    toast([`Added ${done}`, `${covers} cover${covers === 1 ? "" : "s"}`, failed && `${failed} covers couldn't be downloaded: try Fill in missing covers in Settings`].filter(Boolean).join(" · "), failed > 0);
    if (showing()) { for (const r of scans) drawScan(r); $("scan-said").textContent = scans.length ? "These are left." : "All added. Scan more, or close."; tally(); $("scan-many").focus(); pump(); }
  }
  function scanMany() {
    open(); mode = "scan"; tab = ui.col; if (ui.sel || ui.isNew) closePanel(); head.textContent = "Scan many";
    if (!scans.length) { try { scans = JSON.parse(localStorage.getItem("ma-scan") || "[]").map(r => ({ ...r, matches: [], at: NONE, done: false })); } catch (e) { scans = []; } }
    else for (const r of scans) r.el = null;
    const input = h("input", { id: "scan-many", inputMode: "numeric", autocomplete: "off", spellcheck: false, placeholder: "Scan here, one after another", ariaLabel: "Barcode" });
    input.addEventListener("keydown", e => { if (e.key !== "Enter" && e.key !== "Tab" || e.key === "Tab" && !input.value) return; e.preventDefault(); const v = input.value; input.value = ""; take(v); });
    const opt = (k, text, from) => { const x = h("select", {}, ...COLLECTIONS.games.fields.find(f => f.k === from).options.map(o => h("option", { value: o, textContent: o || "—", selected: ui.scan[k] === o })));
      x.addEventListener("change", async () => { ui.scan[k] = x.value; keepUi(); input.focus(); if (k === "region") for (const r of scans.filter(y => y.done && y.colKey === "games" && y.item.title && !y.chosen)) { await details(r); drawScan(r); } }); return h("label", { className: "check" }, text + " ", x); };
    const snd = h("input", { type: "checkbox", checked: ui.scan.sound }); snd.addEventListener("change", () => { ui.scan.sound = snd.checked; keepUi(); beep(true); input.focus(); });
    body.replaceChildren(h("p", { className: "hint", textContent: "A barcode scanner types the code and presses Enter by itself; keep scanning, the lookups catch up. A high beep is a match, a low one needs a look. Nothing is added until you press Add, and closing this window keeps the list." }),
      h("div", { className: "scan-bar" }, input, h("button", { type: "button", id: "many-cam", className: "btn small", textContent: "Use the camera", onclick: camOn }), h("p", { className: "hint", id: "scan-said", ariaLive: "polite" })), h("video", { id: "many-video", hidden: true, muted: true, playsInline: true }),
      h("div", { className: "scan-opts" }, h("span", { className: "hint", textContent: "For all of them:" }), opt("region", "Region", "region"), opt("condition", "Condition", "condition"), opt("completeness", "Completeness", "completeness"), h("label", { className: "check" }, snd, " Sounds")),
      h("div", { id: "scan-list-ask" }), h("div", { className: "batch-list" }, ...scans.map(drawScan)));
    const go = btn("Add", "primary", addScans); go.id = "batch-go"; const clear = btn("Clear the list", "quiet", () => { if (clear.dataset.sure) { scans = []; keepScans(); body.querySelector(".batch-list").replaceChildren(); $("scan-said").textContent = ""; tally(); delete clear.dataset.sure; clear.textContent = "Clear the list"; input.focus(); } else { clear.dataset.sure = 1; clear.textContent = "Click again to clear"; setTimeout(() => { delete clear.dataset.sure; clear.textContent = "Clear the list"; }, 3000); } }); clear.id = "scan-clear";
    foots(clear, btn("Close", "quiet", () => dlg.close()), go); tally(); input.focus(); if (scans.length) $("scan-said").textContent = "Still here from last time."; pump();
  }
  return { addMany, fill, scanMany };
})();
const coverless = () => Object.keys(COLLECTIONS).flatMap(colKey => lib[colKey].filter(i => !i.cover && !i.example && i.title).map(item => ({ colKey, item })));
$("add-many").addEventListener("click", () => Batch.addMany());
$("scan-many-btn").addEventListener("click", () => Batch.scanMany());
$("scan-more").addEventListener("click", () => { scanDlg.close(); Batch.scanMany(); });
$("fill-covers").addEventListener("click", () => { settings.close(); Batch.fill(coverless()); });
function drawMarkButtons() { for (const b of document.querySelectorAll("[data-mark]")) b.setAttribute("aria-pressed", String(ui.marks[b.dataset.mark])); }
for (const b of document.querySelectorAll("[data-mark]")) b.addEventListener("click", () => { ui.marks[b.dataset.mark] = !ui.marks[b.dataset.mark]; keepUi(); drawMarkButtons(); render(); });
$("auto-lookup").addEventListener("change", e => { ui.auto = e.target.checked; keepUi(); });
$("bulk-lookup").addEventListener("click", () => Batch.fill(items().filter(i => ui.picked.has(i.id)).map(item => ({ colKey: ui.col, item }))));
function offerCovers(added) {                  // after an import: added = [{ colKey, item }]
  const bare = added.filter(e => !e.item.cover); if (bare.length) Batch.fill(bare, `${bare.length} of the imported items ${bare.length === 1 ? "has" : "have"} no cover. Look them up now?`);
}
async function drawGameList() {                // Settings → Covers and details
  const box = $("game-list"); let s; try { s = await GameList.status(); } catch (e) { box.replaceChildren(); return; }
  const old = s.ready ? `${Number(s.about.games).toLocaleString()} games, list of ${s.about.on}. Update it to find newer games.` : "";
  GameList.prompt(box, () => drawGameList(), old);
}

// The toolbar wraps in narrow windows: keep --bar-h (the side panel's top) equal to its real height
{ const bar = document.querySelector(".bar"), root = document.documentElement;
  // Collection, Wishlist… sit beside the tabs when there's room for the gap between them, else on their own row
  const tabs = bar.querySelector(".tabs"), shelf = bar.querySelector(".shelf"), seg = bar.querySelector(".seg"), at = e => e.getBoundingClientRect();
  const apart = () => at(shelf).top < at(tabs).bottom - 4 && at(seg).top < at(shelf).bottom - 4;      // nor may the views end up on a row of their own
  const fit = () => {
    bar.classList.remove("below"); bar.classList.add("beside"); if (!apart()) { bar.classList.remove("beside"); bar.classList.add("below"); }
    root.style.setProperty("--bar-h", bar.offsetHeight + "px");
  };
  if (bar && "ResizeObserver" in window) { const seen = new ResizeObserver(fit); for (const e of [bar, tabs, shelf]) seen.observe(e, { box: "border-box" }); new MutationObserver(fit).observe(root, { attributes: true, attributeFilter: ["data-theme"] }); fit(); } }
