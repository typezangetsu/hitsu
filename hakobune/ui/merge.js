"use strict";
/* Two copies of one library, changed in different places, made into one. Nothing here touches the page or the disk, so
   the rules can be tested by themselves: node tools/test-merge.cjs

     Merge.combine(base, mine, theirs) → { lib, clashes }

   base is the library as both last knew it (null: they never met), mine is this device's, theirs the one on the server.
   Every title is matched by its id, and compared with base field by field:
     - changed on one side only: that change is kept, also when the other side changed another field of the same title
     - changed on both: mine, since it reaches the server last. clashes lists what it replaced, so it can be kept
     - deleted on one side: gone, unless the other side edited it meanwhile
   None of the three is changed; the result is made of new objects. */
const Merge = (() => {
  const TABS = ["games", "consoles", "movies", "music", "books", "comics"];
  // Fields that only mean something together. When both sides changed one of `leads`, the whole set comes from one side:
  // no price in the other one's currency, and nothing both sold and lent out.
  const SETS = [
    { leads: ["price", "priceCur"] }, { leads: ["target", "targetCur"] }, { leads: ["value", "valueCur"], rest: ["valueAuto", "valueOn"] },
    { leads: ["soldFor", "soldForCur"] }, { leads: ["soldCosts", "soldCostsCur"] },
    { leads: ["cover"], rest: ["coverFrom", "shape", "posterSeed"] },
    { leads: ["wish", "sold", "lentTo", "borrowed"], rest: ["soldOn", "soldFor", "soldForCur", "soldCosts", "soldCostsCur", "soldTo", "lentOn", "dueOn", "borrowedFrom", "borrowedOn"] },
  ];
  // What the app fills in by itself. It's no reason to bring back a title deleted elsewhere, and no loss when replaced.
  const FACTS = new Set(["imdb", "rt", "tmdb", "next"]), WORTH = new Set(["value", "valueCur", "valueAuto", "valueOn"]);
  const byItself = (k, i) => FACTS.has(k) || WORTH.has(k) && i.valueAuto !== false;

  const plain = v => !!v && typeof v === "object" && !Array.isArray(v), copy = v => v === undefined ? undefined : JSON.parse(JSON.stringify(v));
  const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k), get = (o, k) => o && has(o, k) ? o[k] : undefined;
  function same(a, b) {
    if (a === b) return true;
    if (Array.isArray(a)) return Array.isArray(b) && a.length === b.length && a.every((v, k) => same(v, b[k]));
    if (!plain(a) || !plain(b)) return false;
    return keysOf(a, b).every(k => same(get(a, k), get(b, k)));
  }
  const keysOf = (...os) => [...new Set(os.flatMap(o => o ? Object.keys(o) : []))].filter(k => k !== "__proto__");
  const texts = a => a === undefined || Array.isArray(a) && a.every(v => typeof v === "string");
  // a set of names both sides added to or took from: their order, then what mine added
  function names(base = [], mine = [], theirs = []) {
    const was = new Set(base), here = new Set(mine), there = new Set(theirs);
    return [...theirs.filter(v => here.has(v) || !was.has(v)), ...mine.filter(v => !there.has(v) && !was.has(v))];
  }
  const tags = t => t === undefined ? undefined : String(t).split(",").map(s => s.trim()).filter(Boolean);

  // one field that may have changed on both sides; clash(theirs) is told what was replaced
  function field(k, base, mine, theirs, clash) {
    if (same(mine, theirs) || same(theirs, base)) return mine;
    if (same(mine, base)) return theirs;
    if (k === "tags") return names(tags(base), tags(mine), tags(theirs)).join(", ") || undefined;
    if (k === "photos" && [base, mine, theirs].every(texts)) { const l = names(base, mine, theirs); return l.length ? l : undefined; }
    if (plain(mine) && plain(theirs)) return record(plain(base) ? base : {}, mine, theirs, () => clash(theirs));
    clash(theirs); return mine;
  }
  function record(base, mine, theirs, clash) {
    const out = {};
    for (const k of keysOf(theirs, mine)) { const v = field(k, get(base, k), get(mine, k), get(theirs, k), was => clash(k, was)); if (v !== undefined) out[k] = copy(v); }
    return out;
  }
  const changed = (base, now, keys) => keys.some(k => !same(get(base, k), get(now, k)));
  function item(base, mine, theirs, clash) {
    const out = record(base, mine, theirs, () => {}), told = new Set();
    for (const { leads, rest = [] } of SETS) {
      const all = [...leads, ...rest];
      if (!changed(base, mine, leads) || !changed(base, theirs, leads) || !changed(mine, theirs, all)) continue;
      for (const k of all) { const v = get(mine, k); if (v === undefined) delete out[k]; else out[k] = copy(v); }
      for (const k of all) if (!same(get(mine, k), get(theirs, k))) told.add(k);
    }
    record(base, mine, theirs, k => told.add(k));
    for (const k of told) if (!byItself(k, theirs)) clash(k, get(theirs, k));
    return out;
  }
  const edited = (base, now) => keysOf(base, now).some(k => !byItself(k, now) && !same(get(base, k), get(now, k)));

  // Things with an id, in their order, then what only mine has. at: which tab each is in, when there are several.
  function things(base, mine, theirs, clash) {
    const out = [];
    for (const id of new Set([...theirs.keys(), ...mine.keys()])) {
      const b = base.get(id), m = mine.get(id), t = theirs.get(id);
      if (m && t) {
        const at = b && m.at === b.at ? t.at : m.at;      // moved to another tab
        if (b && m.at !== b.at && t.at !== b.at && m.at !== t.at) clash(m.it, "tab", t.at);
        out.push({ at, it: item(b ? b.it : {}, m.it, t.it, (k, was) => clash(m.it, k, was)) });
      } else {
        const left = m || t;                              // new here or there, or deleted on the other side
        if (!b || left.at !== b.at || edited(b.it, left.it)) out.push({ at: left.at, it: copy(left.it) });
      }
    }
    return out;
  }
  const good = i => plain(i) && i.id !== undefined && i.id !== "";
  const list = (l, at) => new Map((Array.isArray(l) ? l : []).filter(good).map(it => [it.id, { at, it }]));
  const all = lib => new Map(TABS.flatMap(at => [...list(get(lib, at), at)]));

  function combine(base, mine, theirs) {
    base ||= {}; const clashes = [], clash = (it, k, was) => clashes.push({ id: it.id, title: it.title || it.name || "", field: k, was });
    const out = {};
    for (const k of keysOf(theirs, mine)) if (k !== "lists" && !TABS.includes(k)) { const v = field(k, get(base, k), get(mine, k), get(theirs, k), was => clash({}, k, was)); if (v !== undefined) out[k] = copy(v); }
    out.lists = things(list(base.lists), list(mine.lists), list(theirs.lists), clash).map(x => x.it);
    for (const c of TABS) out[c] = [];
    for (const x of things(all(base), all(mine), all(theirs), clash)) out[x.at].push(x.it);
    return { lib: out, clashes };
  }
  // how many titles and collections one copy has that differ from the other's: changes waiting to be sent
  function differs(base, now) {
    let n = 0;
    for (const [a, b] of [[all(base || {}), all(now)], [list((base || {}).lists), list(now.lists)]]) for (const id of new Set([...a.keys(), ...b.keys()])) { const x = a.get(id), y = b.get(id); if (!x || !y || x.at !== y.at || !same(x.it, y.it)) n++; }
    return n;
  }
  return { combine, differs, same, TABS };
})();
if (typeof module === "object") module.exports = Merge;
