/* Runs before the page is drawn, so the chosen look never flashes another one first. app.js uses it too.
   A theme is one from themes.js, one of your own, or vhs, which is hidden (five taps on the mark in Settings, About). All but
   vhs share one layout. A theme is a CSS text in the format qui and shadcn/ui themes use: a name in the first comment, a
   :root block, if you like a .dark block that takes over while the system is dark, then any rules. Themes made for those paste in as they are; their tokens are turned into this app's own here. */
const Look = (() => {
  const BUILT = typeof BUILT_THEMES !== "undefined" ? BUILT_THEMES : [];      // themes.js: the ones that come with the app
  const de = document.documentElement, night = matchMedia("(prefers-color-scheme: dark)");
  const g = Object.assign(document.createElement("canvas"), { width: 1, height: 1 }).getContext("2d", { willReadFrequently: true });
  const rgb = c => { g.fillStyle = "#808080"; g.fillStyle = c; g.clearRect(0, 0, 1, 1); g.fillRect(0, 0, 1, 1); return [...g.getImageData(0, 0, 1, 1).data].slice(0, 3); };
  const lum = c => rgb(c).map(v => (v /= 255) <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4).reduce((n, v, k) => n + v * [.2126, .7152, .0722][k], 0);
  const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + .05) / (y + .05); };
  const mix = (a, part, b) => `color-mix(in srgb, ${a} ${part}%, ${b})`;

  const NAME = /\/\*[^*]*?@name:[ \t]*([^\n*]+?)[ \t]*(?=\n|\*)/;
  const nameOf = css => NAME.exec(css)?.[1].trim() || "";
  const withName = (css, name) => {
    const n = name.replace(/\*\/|\/\*|[\r\n*]/g, " ").replace(/\s+/g, " ").trim(), m = NAME.exec(css);
    if (!m) return `/* @name: ${n} */\n${css}`;
    const at = m.index + m[0].lastIndexOf(m[1]); return css.slice(0, at) + n + css.slice(at + m[1].length);
  };
  // a theme's own rules win over the app's: ".btn" is worth more than the app's own longer selectors
  const parts = s => { const out = [""]; let deep = 0; for (const c of s) { if ("([".includes(c)) deep++; if (")]".includes(c)) deep--; if (c === "," && !deep) out.push(""); else out[out.length - 1] += c; } return out.map(x => x.trim()); };
  function lift(rule) {
    if (rule.selectorText && !(rule.parentRule && rule.parentRule.selectorText)) rule.selectorText = parts(rule.selectorText).map(s => { const m = /^(html(?![\w-])|:root|\.dark(?![\w-]))/.exec(s); return m ? m[0] + ":root:root:root" + s.slice(m[0].length) : ":root:root:root " + s; }).join(", ");
    else if (rule.cssRules && !/^@(-webkit-)?keyframes/i.test(rule.cssText)) for (const r of rule.cssRules) lift(r);
  }
  // → { light, dark: the tokens of each; rules: the rest as text; problem: "" or why it can't be used }
  const seen = new Map();
  function read(css) {
    if (seen.has(css)) return seen.get(css);
    const out = { light: {}, dark: {}, rules: "", problem: "" };
    const bare = css.replace(/\/\*[\s\S]*?\*\//g, " ").replace(/"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'/g, s => /^.\s*data:/i.test(s) ? "data:" : '"x"');
    if (css.length > 1048576) out.problem = "The theme is larger than 1 MB.";
    else if (!css.trim()) out.problem = "Paste or write the CSS of a theme.";
    else if (/@import/i.test(bare) || /image-set\(|\bsrc\(/i.test(bare) || /url\(\s*(?!data:|#)/i.test(bare) || /\\/.test(bare)) out.problem = "A theme can't load other files: no @import, image-set() or url(), except data: addresses.";
    else {
      try {
        const sheet = new CSSStyleSheet(); sheet.replaceSync(css);
        for (const r of sheet.cssRules) {
          // ":root" is light, ".dark" is dark; one block may be both (":root, .dark")
          const sel = (r.selectorText || "").split(",").map(x => x.trim()), at = [sel.includes(":root") && out.light, sel.includes(".dark") && out.dark].filter(Boolean);
          if (!at.length || sel.some(x => x !== ":root" && x !== ".dark")) { if (!/^@(import|charset|namespace)/i.test(r.cssText)) { lift(r); out.rules += r.cssText + "\n"; }; if (!at.length) continue; }
          for (const p of r.style) if (p.startsWith("--")) for (const o of at) o[p.slice(2)] = r.style.getPropertyValue(p).trim();
        }
      } catch (e) { out.problem = "This CSS can't be read."; }
      if (!out.problem && !Object.keys(out.light).length && !Object.keys(out.dark).length) out.problem = "No tokens found yet: add a :root block, such as :root { --background: #ffffff; }";
    }
    if (seen.size > 60) seen.clear(); seen.set(css, out); return out;
  }
  function tokens(theme, dark) {
    const t = { ...theme.light, ...(dark || !Object.keys(theme.light).length ? theme.dark : {}) };
    const plain = (v, deep = 0) => { v = v.replace(/var\(\s*--([\w-]+)\s*(?:,([^()]*))?\)/g, (all, n, or) => t[n] !== undefined && deep < 6 ? plain(t[n], deep + 1) : or ?? all);
      return /^[\d.]+(deg)?\s+[\d.]+%\s+[\d.]+%$/.test(v) ? `hsl(${v})` : v; };       // older shadcn themes leave out hsl()
    return Object.fromEntries(Object.entries(t).map(([k, v]) => [k, plain(v)]));
  }
  // this app's own variables from a theme's tokens; what the theme doesn't say stays as in Light or Dark
  function own(t) {
    const v = {}, bg = t.background, ink = t.foreground, put = (k, x) => { if (x) v["--" + k] = x; };
    put("bg", bg); put("surface", t.card || t.popover || bg); put("ink", ink); put("bar", t.sidebar || t.card || bg);
    put("ink2", t["muted-foreground"] || (ink && bg && mix(ink, 70, bg))); put("ink3", ink && bg && mix(t["muted-foreground"] || ink, t["muted-foreground"] ? 78 : 54, bg));
    put("line", t.border || (ink && mix(ink, 14, "transparent"))); put("fill", t.muted || (ink && mix(ink, 6, "transparent"))); put("fill2", t.accent || t.secondary || (ink && mix(ink, 10, "transparent")));
    put("accent", t.primary || t.ring); put("on-accent", t["primary-foreground"] || (t.primary && (contrast(t.primary, "#fff") >= contrast(t.primary, "#0b0b0d") ? "#fff" : "#0b0b0d")));
    put("danger", t.destructive); put("good", t.success); put("font", t["font-sans"]); put("radius", /^0+(\.0+)?$/.test(t.radius) ? "0px" : t.radius);
    for (let k = 1; k <= 5; k++) put("chart-" + k, t["chart-" + k]);
    return v;
  }
  const valid = t => !!t && typeof t === "object" && typeof t.id === "string" && typeof t.css === "string";
  // themes from 0.8.0 were four colours
  const upgrade = t => t && !t.css && t.bg ? { id: t.id, css: `/* @name: ${t.name || "My theme"} */\n:root {\n  --background: ${t.bg};\n  --card: ${t.surface};\n  --foreground: ${t.ink};\n  --primary: ${t.accent};\n}\n` } : t;
  function prefs(p) {                            // how 0.8.0 and before kept the look: one word for both
    const old = ["system", "light", "dark"].includes(p.theme);
    // until 0.15.0 there was a mode beside the theme, and other themes
    const mode = old ? p.theme : p.mode, light = mode === "light" || (mode !== "dark" && !night.matches);
    const theme = old || p.theme === "standard" ? (light ? "washi" : "sumi") : { crystal: "hakobune", "qui-nightwalker": "yoru", "qui-wave": "washi", "qui-kyle": "tsubaki", "qui-meridian": "sumi", "qui-napster": "hakobune" }[p.theme] || p.theme || BUILT[0].id;
    return { theme, themes: (Array.isArray(p.themes) ? p.themes : []).map(upgrade).filter(valid) };
  }
  let set = [];
  // draft: the CSS being written in the editor. Answers with what it's built on: light, dark or vhs
  function apply({ theme, themes }, draft) {
    for (const k of set) de.style.removeProperty(k); set = []; document.getElementById("own-rules")?.remove(); de.classList.remove("dark");
    const vhs = theme === "vhs" && draft === undefined, css = draft ?? ([...BUILT, ...themes].find(t => t.id === theme) || BUILT[0]).css, t = vhs ? null : read(css);
    let on = vhs ? "vhs" : "dark";
    if (t && !t.problem) {
      const dark = night.matches, raw = tokens(t, dark), bg = raw.background; on = bg ? (lum(bg) < .2 ? "dark" : "light") : dark ? "dark" : "light";
      de.classList.toggle("dark", dark);
      for (const [k, v] of Object.entries({ ...Object.fromEntries(Object.entries(raw).map(([k, v]) => ["--" + k, v])), ...own(raw) })) { de.style.setProperty(k, v); set.push(k); }
      if (!raw.primary && !raw.ring && raw.accent) { de.style.removeProperty("--accent"); }   // shadcn's "accent" is a hover colour, not ours
      if (t.rules) document.head.append(Object.assign(document.createElement("style"), { id: "own-rules", textContent: t.rules }));
    }
    de.dataset.theme = on;
    return on;
  }
  // the colours of the small drawing of a theme
  function preview(css) {
    const dark = night.matches, t = read(css).problem ? {} : tokens(read(css), dark), v = own(t), d = (k, l, n) => v["--" + k] || (dark ? n : l), ink = d("ink", "#1c1c1e", "#e8e8ea"), s = d("surface", "#ffffff", "#1f1f21");
    return { "--pb": d("bg", "#f4f4f5", "#161617"), "--ps": d("bar", s, s), "--pi": ink, "--p2": d("ink2", "#66666b", "#a0a0a6"), "--pf": mix(ink, 12, s), "--pl": mix(ink, 16, s), "--pa": d("accent", "#0a66d6", "#4c9bff"),
      ...Object.fromEntries((t.iris?.match(/#[0-9a-f]{3,8}\b/gi) || []).slice(0, 4).map((c, k) => ["--g" + (k + 1), c])) };
  }
  function weak(css) {                           // is the text hard to read?
    const t = tokens(read(css), night.matches); if (!t.background || !t.foreground) return false;
    return Math.min(contrast(t.foreground, t.background), t.card ? contrast(t.foreground, t.card) : 99) < 4.5;
  }
  return { read, nameOf, withName, apply, prefs, preview, weak, night, BUILT };
})();
try { Look.apply(Look.prefs(JSON.parse(localStorage.getItem("ma-ui") || "{}"))); } catch (e) {}
