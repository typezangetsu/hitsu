/* Runs before the page is drawn, so the chosen look never flashes another one first. app.js uses it too.
   A look is a mode (system, light, dark) and a theme: crystal (the default), standard, vhs, one from themes.js, or one of your own. A theme of your own is a
   CSS text in the format qui and shadcn/ui themes use: a name in the first comment, a :root block for light, a .dark block
   for dark, then any rules. Themes made for those paste in as they are; their tokens are turned into this app's own here. */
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
          if (!at.length || sel.some(x => x !== ":root" && x !== ".dark")) { if (!/^@(import|charset|namespace)/i.test(r.cssText)) out.rules += r.cssText + "\n"; if (!at.length) continue; }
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
    put("danger", t.destructive); put("good", t.success); put("font", t["font-sans"]); put("radius", t.radius);
    for (let k = 1; k <= 5; k++) put("chart-" + k, t["chart-" + k]);
    return v;
  }
  const isDark = mode => mode === "dark" || (mode !== "light" && night.matches);
  const valid = t => !!t && typeof t === "object" && typeof t.id === "string" && typeof t.css === "string";
  // themes from 0.8.0 were four colours
  const upgrade = t => t && !t.css && t.bg ? { id: t.id, css: `/* @name: ${t.name || "My theme"} */\n:root {\n  --background: ${t.bg};\n  --card: ${t.surface};\n  --foreground: ${t.ink};\n  --primary: ${t.accent};\n}\n` } : t;
  function prefs(p) {                            // how 0.8.0 and before kept the look: one word for both
    const old = ["system", "light", "dark"].includes(p.theme);
    return { theme: old ? "standard" : p.theme || "crystal", mode: ["light", "dark"].includes(p.mode) ? p.mode : !p.mode && old ? p.theme : "system", themes: (Array.isArray(p.themes) ? p.themes : []).map(upgrade).filter(valid) };
  }
  let set = [];
  // draft: the CSS being written in the editor. Answers with the look it's built on: light, dark, vhs, crystal or system
  function apply({ theme, mode, themes }, draft) {
    for (const k of set) de.style.removeProperty(k); set = []; document.getElementById("own-rules")?.remove(); de.classList.remove("dark");
    const css = draft ?? [...BUILT, ...themes].find(t => t.id === theme)?.css, t = css !== undefined ? read(css) : null;
    let on = ["vhs", "crystal"].includes(theme) && draft === undefined ? theme : mode;
    if (t && !t.problem) {
      const dark = isDark(mode), raw = tokens(t, dark), bg = raw.background; on = bg ? (lum(bg) < .2 ? "dark" : "light") : dark ? "dark" : "light";
      de.classList.toggle("dark", dark);
      for (const [k, v] of Object.entries({ ...Object.fromEntries(Object.entries(raw).map(([k, v]) => ["--" + k, v])), ...own(raw) })) { de.style.setProperty(k, v); set.push(k); }
      if (!raw.primary && !raw.ring && raw.accent) { de.style.removeProperty("--accent"); }   // shadcn's "accent" is a hover colour, not ours
      if (t.rules) document.head.append(Object.assign(document.createElement("style"), { id: "own-rules", textContent: t.rules }));
    }
    if (on === "system") delete de.dataset.theme; else de.dataset.theme = on;
    return on;
  }
  // the colours of the small drawing of a theme
  function preview(css, mode) {
    const dark = isDark(mode), t = read(css).problem ? {} : tokens(read(css), dark), v = own(t), d = (k, l, n) => v["--" + k] || (dark ? n : l), ink = d("ink", "#1c1c1e", "#e8e8ea"), s = d("surface", "#ffffff", "#1f1f21");
    return { "--pb": d("bg", "#f4f4f5", "#161617"), "--ps": d("bar", s, s), "--pi": ink, "--p2": d("ink2", "#66666b", "#a0a0a6"), "--pf": mix(ink, 12, s), "--pl": mix(ink, 16, s), "--pa": d("accent", "#0a66d6", "#4c9bff") };
  }
  function weak(css, mode) {                     // is the text hard to read?
    const t = tokens(read(css), isDark(mode)); if (!t.background || !t.foreground) return false;
    return Math.min(contrast(t.foreground, t.background), t.card ? contrast(t.foreground, t.card) : 99) < 4.5;
  }
  return { read, nameOf, withName, apply, prefs, preview, weak, isDark, night, BUILT };
})();
try { Look.apply(Look.prefs(JSON.parse(localStorage.getItem("ma-ui") || "{}"))); } catch (e) {}
