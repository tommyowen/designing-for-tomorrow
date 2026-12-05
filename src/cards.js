
// ---------------------------------------------------------------------------
// The option cards. Each is a real component: a glass card, a header, and a body
// laid out on a grid from a kit of parts. Shapes only, no numbers, so nothing
// reads as a real metric. Techniques follow Relay (tiles in a window, sparkline,
// ring gauge, week heatmap, lane bar); the code and the palette are ours.
// ---------------------------------------------------------------------------
const rng = (s) => () => { s |= 0; s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const S = (n, a) => { const e = document.createElementNS(NS, n); for (const k in a) e.setAttribute(k, a[k]); return e; };
const mk = (cls, kids, tag) => { const e = document.createElement(tag || "div"); if (cls) e.className = cls; if (kids) for (const k of kids) e.appendChild(k); return e; };

/* c is the card being composed: its random source, whether it plays, and the running sibling step. */
const P = {
  an(c, e, kind) { if (c.play) { e.classList.add("a-" + kind); e.style.setProperty("--d", c.base + c.n++ * 70 + "ms"); } return e; },
  bar(c, w, cls, h) { const b = mk("k-bar" + (cls ? " " + cls : ""), null, "i"); b.style.setProperty("--w", Math.round(w * 100) + "%"); if (h) b.style.setProperty("--h", h); return P.an(c, b, "w"); },
  tile(c, kids, cls) { return P.an(c, mk("k-tile" + (cls ? " " + cls : ""), kids), "f"); },
  kpi(c) { return P.tile(c, [P.bar(c, .36, "", 2), P.bar(c, .3 + c.R() * .34, "ink", 5)], "k-kpi"); },
  big(c, w) { const tri = document.createElement("b"); return mk("k-big", [mk("", [P.bar(c, w || .3, "ink", 9), P.an(c, tri, "f")], "span"), P.bar(c, (w || .3) * 1.3, "", 2)]); },
  spark(c) {
    const n = 10, pts = []; for (let i = 0; i < n; i++) pts.push([100 * i / (n - 1), 100 * (1 - Math.max(.06, Math.min(.94, .14 + .66 * i / (n - 1) + (c.R() - .5) * .3)))]);
    const box = mk("k-spark"), wipe = P.an(c, mk(""), "c"); wipe.style.cssText = "position:absolute;inset:0";
    const ar = mk("ar"); ar.style.clipPath = "polygon(" + pts.map((p) => p[0].toFixed(1) + "% " + p[1].toFixed(1) + "%").join(",") + ",100% 100%,0 100%)";
    const svg = S("svg", { viewBox: "0 0 100 100", preserveAspectRatio: "none", "aria-hidden": "true" });
    svg.appendChild(S("path", { d: pts.map((p, i) => (i ? "L" : "M") + p[0].toFixed(1) + " " + p[1].toFixed(1)).join("") }));
    wipe.append(ar, svg); box.appendChild(wipe);
    const dot = P.an(c, mk("dot", null, "i"), "o"); dot.style.left = "100%"; dot.style.top = pts[n - 1][1].toFixed(1) + "%"; if (c.play) dot.style.setProperty("--d", c.base + (c.n + 8) * 70 + "ms"); box.appendChild(dot);
    return box;
  },
  ring(c, size) {
    const f = .38 + c.R() * .42, svg = S("svg", { viewBox: "0 0 44 44", class: "k-ring", "aria-hidden": "true" }); svg.style.setProperty("--s", size || 44); svg.style.setProperty("--f", f.toFixed(3));
    svg.appendChild(S("circle", { cx: 22, cy: 22, r: 20, class: "tr" }));
    svg.appendChild(P.an(c, S("circle", { cx: 22, cy: 22, r: 20, class: "ar", pathLength: 1 }), "r")); return svg;
  },
  rows(c, n) { const ul = mk("k-rows", null, "ul"); for (let i = 0; i < n; i++) ul.appendChild(P.an(c, mk("", [P.bar({ R: c.R }, .4 + c.R() * .6, "line", 2.5)], "li"), "f")); if (c.play) c.n -= Math.max(0, n - 3); return ul; },
  bars(c, n) { const box = mk("k-bars"), hi = (c.R() * n) | 0; for (let i = 0; i < n; i++) { const b = P.an(c, mk(i === hi ? "hi" : "", null, "i"), "h"); b.style.setProperty("--v", Math.round((.22 + c.R() * .78) * 100) + "%"); box.appendChild(b); } if (c.play) c.n -= Math.max(0, n - 3); return box; },
  heat(c, cols, rows) { const g = mk("k-heat"); g.style.setProperty("--c", cols); for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { const x = mk("", null, "i"); x.style.setProperty("--o", (.08 + c.R() * .82).toFixed(2)); if (c.play) { x.classList.add("a-o"); x.style.setProperty("--d", c.base + (c.n + (i + j) * .3) * 70 + "ms"); } g.appendChild(x); } c.n += 3; return g; },
  lanes(c, n) { const box = mk("k-lanes"); for (let i = 0; i < n; i++) { const fill = P.an(c, mk("", null, "i"), "w"); fill.style.setProperty("--v", Math.round((.22 + c.R() * .7) * 100) + "%"); box.appendChild(mk("", [fill], "i")); } return box; },
  kan(c, alt) {
    const box = mk("k-kan" + (alt ? " alt" : ""));
    for (let col = 0; col < 3; col++) { const kids = [P.bar({ R: c.R }, .34, "", 2)], n = 1 + ((c.R() * 3) | 0); for (let k = 0; k < (alt ? Math.min(n, 3) : n); k++) kids.push(mk("k-chip", [P.bar({ R: c.R }, .45 + c.R() * .5, k === 0 && col === 1 ? "acc" : "", 2.5)])); box.appendChild(P.tile(c, kids)); }
    return box;
  },
  rail(c, n) { const box = mk("k-rail"), d = (c.R() * (n - 1)) | 0; for (let i = 0; i < n; i++) box.appendChild(P.an(c, mk(i <= d ? "on" : "", [document.createElement("b"), P.bar({ R: c.R }, 1, "line", 2.5)], "span"), "f")); if (c.play) c.n -= 2; return box; },
  step(c, on, alt) { return P.tile(c, [document.createElement("b"), mk("", [P.bar(c, .72, "ink", 4), P.bar({ R: c.R }, .58, "", 2), P.bar({ R: c.R }, .68, "", 2)], "span")], "k-step" + (on ? " on" : "") + (alt ? " alt" : "")); },
  cap(c, mid) { return mk("k-cap" + (mid ? " mid" : ""), [P.bar(c, mid ? .34 : .62, "ink", 5), P.bar(c, mid ? .22 : .44, "", 2.5)]); },
  leg(c) { const box = mk("k-leg"); [.15, .35, .55, .75, .95].forEach((o) => { const x = mk("", null, "i"); x.style.opacity = o; box.appendChild(x); }); box.appendChild(P.bar(c, .16, "", 2.5)); return P.an(c, box, "f"); },
};

/* A layout names its grid and what goes in each area. `alt` is its second arrangement; with the two mirrored that makes four. */
const G = (cols, rows, areas, parts) => ({ cols, rows, areas, parts });
const LAYOUTS = [
  { name: "headline", aud: "leader", base: G("1fr", "auto 1fr", ["big", "spark"], { big: (c) => P.big(c, .3), spark: P.spark }) },
  { name: "board", aud: "team", base: G("1fr", "1fr", ["kan"], { kan: (c) => P.kan(c) }), alt: G("1fr", "1fr", ["kan"], { kan: (c) => P.kan(c, true) }) },
  { name: "progress", aud: "customer", base: G("1fr", "auto 1fr", ["big", "lanes"], { big: (c) => P.big(c, .22), lanes: (c) => P.lanes(c, 3) }) },
  { name: "scorecard", aud: "leader", base: G("1fr 1fr 1fr", "auto 1fr", ["k1 k2 k3", "ring rows rows"], { k1: P.kpi, k2: P.kpi, k3: P.kpi, ring: (c) => P.ring(c, 50), rows: (c) => P.rows(c, 4) }) },
  { name: "table", aud: "team", base: G("2fr 1fr", "1fr", ["rows bars"], { rows: (c) => P.rows(c, 8), bars: (c) => P.bars(c, 6) }), alt: G("1fr", "1fr 1fr", ["bars", "rows"], { rows: (c) => P.rows(c, 4), bars: (c) => P.bars(c, 14) }) },
  { name: "timeline", aud: "customer", base: G("1fr", "auto 1fr", ["rail", "rows"], { rail: (c) => P.rail(c, 5), rows: (c) => P.rows(c, 4) }) },
  { name: "trend", aud: "leader", base: G("2fr 1fr", "1fr 1fr", ["spark k1", "spark k2"], { spark: P.spark, k1: P.kpi, k2: P.kpi }), alt: G("1fr 1fr", "auto 1fr", ["k1 k2", "spark spark"], { spark: P.spark, k1: P.kpi, k2: P.kpi }) },
  { name: "operations", aud: "team", base: G("1fr 1fr 1fr 1fr", "auto 1fr", ["k1 k2 k3 k4", "bars bars rows rows"], { k1: P.kpi, k2: P.kpi, k3: P.kpi, k4: P.kpi, bars: (c) => P.bars(c, 9), rows: (c) => P.rows(c, 4) }) },
  { name: "status", aud: "customer", base: G("auto 1fr", "1fr", ["ring cap"], { ring: (c) => P.ring(c, 96), cap: (c) => P.cap(c) }), alt: G("1fr", "1fr auto", ["ring", "cap"], { ring: (c) => P.ring(c, 88), cap: (c) => P.cap(c, true) }) },
  { name: "signal", aud: "leader", base: G("auto 1fr", "1fr auto", ["ring rows", "note note"], { ring: (c) => P.ring(c, 88), rows: (c) => P.rows(c, 3), note: (c) => P.bar(c, .27, "acc", 3) }) },
  { name: "heatmap", aud: "team", base: G("auto 1fr", "1fr", ["heat rows"], { heat: (c) => P.heat(c, 10, 7), rows: (c) => P.rows(c, 7) }), alt: G("1fr", "1fr auto", ["heat", "leg"], { heat: (c) => P.heat(c, 16, 5), leg: P.leg }) },
  { name: "steps", aud: "customer", base: G("1fr 1fr 1fr", "1fr", ["s1 s2 s3"], { s1: (c) => P.step(c, true), s2: (c) => P.step(c), s3: (c) => P.step(c) }), alt: G("1fr", "1fr 1fr 1fr", ["s1", "s2", "s3"], { s1: (c) => P.step(c, true, true), s2: (c) => P.step(c, false, true), s3: (c) => P.step(c, false, true) }) },
];
/* Compose one card. arrangement 0 base, 1 base mirrored, 2 second arrangement, 3 second mirrored.
   detail: "full" plays once on arrival; "lite" is flat and static (the flood); "thumb" is static with a title. */
const composeCard = (L, { title, tags, seed, arrangement = 0, detail = "full", delay = 0 }) => {
  const c = { R: rng(seed), play: detail === "full" && !REDUCED, base: delay + 220, n: 0 };
  const two = arrangement > 1, src = two && L.alt ? L.alt : L.base;
  let areas = src.areas, rows = src.rows.split(" ");
  if (two && !L.alt) { areas = [...areas].reverse(); rows = [...rows].reverse(); }
  const head = mk("dc-h");
  if (detail === "lite") head.appendChild(P.bar({ R: c.R }, .42, "", 3));
  else {
    const t = mk("dc-t", null, "span"); t.textContent = title; head.appendChild(t);
    if (tags && detail === "full") { const tg = mk("dc-tags", null, "span"); tags.forEach((x, j) => { const i = document.createElement("i"); i.dataset.k = String(j); i.textContent = x[0]; if (x[1]) i.className = "on"; tg.appendChild(i); }); head.appendChild(tg); }
  }
  const body = mk("dc-b" + (arrangement % 2 ? " rtl" : ""));
  body.style.gridTemplateColumns = src.cols; body.style.gridTemplateRows = rows.join(" "); body.style.gridTemplateAreas = areas.map((r) => '"' + r + '"').join(" ");
  for (const k of Object.keys(src.parts)) { const part = src.parts[k](c); part.style.gridArea = k; body.appendChild(part); }
  return mk("dc" + (c.play ? " play" : ""), [head, body]);
};
