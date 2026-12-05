// ---------------------------------------------------------------------------
// The intro
// ---------------------------------------------------------------------------
const el = (id) => document.getElementById(id);
const stage = el("stage"), story = el("story");
const big = el("big"), under = el("under"), veil = el("veil"), mid = el("mid"), narr = el("narr"), openBox = el("open"), work = el("work"), grid = el("grid"), tray = el("tray"), row = el("row"), countEl = el("count"), fill = el("fill"), rowLabel = el("rowlabel"), promptEl = el("prompt"), fine = el("fine"), mine = el("mine"), skip = el("skip");
const TOPICS = ["a product launch", "customer feedback", "team workload", "a new idea"];
/* Page 02, verbatim, cut into the phrases the picture answers one at a time. */
const S1 = ["As the ability to make becomes more accessible,"];
const S2 = ["The opportunity is not simply", "to make more things,", "faster."];
const S3 = ["It’s to make better decisions", "about what we create,", "why it matters", "and how it should feel."];
const S4 = ["The role of design isn’t diminished.", "It evolves."];
const NEED = ["need", [["explore", "They need to explore the data"], ["answer", "They need an answer"]], "Does this need to be a dashboard at all?"];
const WHAT = ["what", [["read", "Something to read at a glance"], ["tool", "Something to work in"]], "How will they use it?"];
const HOW = ["how", [["push", "Before they have to ask"], ["pull", "When they ask"]], "How should it reach them?"];
const WHY = ["aud", [["leader", "A leader has to make a call"], ["team", "A team has to get work done"], ["customer", "A customer has to trust us"]], "Who has to act on it?"];
const FEEL = ["feel", [["calm", "Calm"], ["bold", "Bold"]]];
const ATTR = { headline: ["read", "calm"], signal: ["read", "bold"], scorecard: ["tool", "calm"], trend: ["tool", "bold"], table: ["read", "calm"], heatmap: ["read", "bold"], board: ["tool", "calm"], operations: ["tool", "bold"], status: ["read", "calm"], progress: ["read", "bold"], timeline: ["tool", "calm"], steps: ["tool", "bold"] };
LAYOUTS.forEach((L) => { L.what = ATTR[L.name][0]; L.feel = ATTR[L.name][1]; L.need = "explore"; });
let run = 0, topic = "", seed = 0, cards = [], peak = 12, sel = {};
const wait = (ms) => { const r = run; return new Promise((res, rej) => setTimeout(() => (r === run ? res() : rej("stale")), REDUCED ? Math.min(ms, 60) : ms)); };
const quiet = (p) => p.catch((e) => { if (e !== "stale") throw e; });
const shown = (n) => { if (REDUCED) { n.classList.add("shown"); return; } n.addEventListener("animationend", (e) => { if (e.target === n && n.classList.contains("in")) { n.classList.remove("in"); n.classList.add("shown"); n.style.animationDelay = ""; } }); };

/* Fluid layout. Whenever the composition changes, everything already on screen glides from where it was to where it now belongs
   (first, last, invert, play) on one soft spring, so the page reorganizes instead of snapping. New things only fade in. */
const flights = new Map();
const tracked = () => [...narr.children, ...cards, openBox, tray].filter((e) => e.isConnected && e.offsetParent !== null);
const fluid = (change) => {
  const first = new Map(tracked().map((e) => [e, e.getBoundingClientRect()]));
  change();
  const now = tracked().filter((e) => first.has(e));
  now.forEach((e) => { const f = flights.get(e); if (f) { f.stop(); flights.delete(e); } e.style.transform = ""; });
  const last = new Map(now.map((e) => [e, e.getBoundingClientRect()]));
  now.forEach((e) => {
    const f = first.get(e), l = last.get(e); if (!l.width || !f.width) return;
    const isCard = e.classList.contains("card");
    const dx = f.left - l.left, dy = f.top - l.top, sx = isCard ? f.width / l.width : 1;
    if (Math.abs(dx) < .5 && Math.abs(dy) < .5 && Math.abs(sx - 1) < .003) return;
    e.style.transformOrigin = "0 0";
    const s = new Spring(0, { tension: 120, friction: 22 });
    const paint = (v) => { e.style.transform = v === 1 ? "" : `translate3d(${(dx * (1 - v)).toFixed(2)}px,${(dy * (1 - v)).toFixed(2)}px,0)` + (isCard ? ` scale(${(sx + (1 - sx) * v).toFixed(4)})` : ""); };
    s.onChange(paint); paint(0); s.start(1, { onRest: () => flights.delete(e) }); flights.set(e, s);
  });
};

/* The narrator: centered, and it re-centers as it grows. A phrase is added when its moment comes; what was read dims. */
let phrases = [];
const addPhrase = (t) => { const sp = document.createElement("span"); sp.className = "ph in"; sp.textContent = t; narr.appendChild(sp); phrases.push(sp); };
/* The whole sentence is laid out from the start, so the line never shifts sideways; each phrase resolves in place when its moment comes
   (Relay's focus reveal: out of a blur, with a soft mask sweeping in reading order). */
const narrSet = async (parts) => {
  phrases.forEach((sp) => sp.classList.add("gone")); await wait(280);
  fluid(() => { narr.textContent = ""; phrases = []; parts.forEach((t) => addPhrase(t)); phrases.forEach((sp, k) => { if (k) sp.classList.remove("in"); }); narr._i = 1; fit(); });
  narr.setAttribute("aria-label", parts.join(" ")); narr._parts = parts;
};
const narrNext = () => { phrases.forEach((sp, k) => { if (k < narr._i) sp.classList.add("seen"); }); const sp = phrases[narr._i++]; if (sp) sp.classList.add("in"); };

/* Big lines rise out of a mask, a line at a time (Calder Venn's hero rule). */
const setLines = (host, text, { delay = 0, stagger = 150 } = {}) => {
  host.textContent = "";
  const sr = document.createElement("span"); sr.setAttribute("style", SEO_STYLE); sr.textContent = text; host.appendChild(sr);
  const holder = document.createElement("span"); holder.setAttribute("aria-hidden", "true");
  holder.style.cssText = "display:flex;flex-wrap:wrap;justify-content:center;column-gap:.24em"; host.appendChild(holder);
  const inners = text.split(" ").map((word) => {
    const wrap = document.createElement("span"); wrap.className = "line-word";
    const inner = document.createElement("span"); inner.style.cssText = "display:inline-block;opacity:0;transform:translate3d(0,110%,0)"; inner.textContent = word;
    wrap.appendChild(inner); holder.appendChild(wrap); return inner;
  });
  const tops = [], out = [];
  inners.forEach((inner) => {
    const top = inner.parentElement.offsetTop;
    let i = tops.findIndex((v) => Math.abs(v - top) < 3);
    if (i < 0) { tops.push(top); i = tops.length - 1; out.push({ spring: new Spring(0, { tension: 90, friction: 22 }), els: [] }); }
    out[i].els.push(inner);
  });
  out.forEach((line, i) => {
    line.spring.onChange((v) => line.els.forEach((n) => { n.style.opacity = String(Math.min(1, v * 1.25)); n.style.transform = `translate3d(0,${(1 - v) * 110}%,0)`; }));
    line.spring.start(1, { delay: delay + i * stagger });
  });
  return out;
};
let lines = [];
const say = (text, { dim = false, delay = 0 } = {}) => { lines = setLines(big, text, { delay }); veil.className = dim ? "on" : "soft"; };
const clear = () => { lines.forEach((line) => line.spring.start(0, { config: { duration: 380, easing: easings.easeInCubic } })); under.className = "off"; veil.className = ""; return wait(400); };

/* The index rule: counts what exists right now. */
const p = new Spring(0, { tension: 70, friction: 26, clamp: true });
p.onChange((v) => { fill.style.transform = `scaleX(${Math.min(1, v / peak)})`; countEl.textContent = String(Math.round(v)).padStart(2, "0"); });
const rowT = new Spring(1);
rowT.onChange((v) => { row.style.opacity = String(1 - v); row.style.transform = `translate3d(0, ${v * 1.5}rem, 0)`; });
const rowShow = (label) => { if (label) rowLabel.textContent = label; rowT.start(0, { config: { duration: 450, easing: easings.easeOutCubic } }); };
const rowHide = () => rowT.start(1, { config: { duration: 450, easing: easings.easeInCubic } });

/* The options */
const makeCard = (i, variant = 0, lite = false, delay = 0) => {
  const b = document.createElement("div"); b.className = "card in" + (LAYOUTS[i].feel === "bold" ? " bold" : "") + (lite ? " lite" : ""); b.dataset.i = String(i); b.style.animationDelay = delay + "ms";
  const svg = S("svg", { viewBox: "0 0 320 200", "aria-hidden": "true", class: "still" });
  const k = new Kit(svg, rng(seed + i * 7919 + variant * 104729), 0, i);
  k.tags = [[LAYOUTS[i].what, !!sel.what], [LAYOUTS[i].aud, !!sel.aud], [LAYOUTS[i].feel, !!sel.feel]];
  LAYOUTS[i].f(k, topic); b.appendChild(svg); shown(b); return b;
};
const lightTags = () => cards.forEach((c) => c.querySelectorAll("tspan[data-k]").forEach((t) => { if (sel[["what", "aud", "feel"][+t.dataset.k]]) t.setAttribute("fill", "#fff"); }));
const fit = () => {
  const n = cards.length; if (!n) return;
  const W = mid.clientWidth, H = mid.clientHeight - narr.offsetHeight - parseFloat(getComputedStyle(mid).rowGap || 28) - 46;
  const gap = n > 12 ? 8 : Math.max(8, Math.min(16, W * 0.012));
  const cap = n === 1 ? 540 : n <= 2 ? 380 : n <= 6 ? 290 : n <= 12 ? 226 : 180;
  let best = 0, cols = 1;
  for (let c = 1; c <= n; c++) { const r = Math.ceil(n / c), cw = Math.min((W - gap * (c - 1)) / c, ((H - gap * (r - 1)) / r) * 1.6); if (cw > best + .5) { best = cw; cols = c; } }
  grid.style.setProperty("--gap", gap + "px");
  grid.style.gridTemplateColumns = `repeat(${cols}, ${Math.max(40, Math.min(best, cap)).toFixed(1)}px)`;
};
addEventListener("resize", () => { if (cards.length) fluid(fit); });
const floodTo = (n) => fluid(() => { let j = 0; while (cards.length < n) { const k = cards.length, c = makeCard(k % 12, 1 + Math.floor(k / 12), true, 120 + j++ * 24); grid.appendChild(c); cards.push(c); } fit(); });
const keepOnly = async (stay) => {
  const go = cards.filter((c) => !stay.includes(c));
  go.forEach((c) => { c.classList.remove("in", "shown", "dimmed", "match"); c.classList.add("gone"); });
  stay.forEach((c) => c.classList.remove("dimmed", "match"));
  await wait(280);
  fluid(() => { go.forEach((c) => c.remove()); cards = stay; lightTags(); fit(); });
  p.start(stay.length);
};
const label = (s) => {
  s = s.trim().replace(/\s+/g, " ").replace(/[.!?]+$/, "")
    .replace(/^(please\s+)?(can you\s+|could you\s+)?(build|make|create|design|give|show)\s+(me\s+|us\s+)?/i, "").replace(/^(a|an|the)\s+/i, "")
    .replace(/^(dashboard|app|tool|tracker|report)\b\s*/i, "").replace(/^(for|about|on|of|to track|that tracks|to)\s+/i, "").replace(/^(a|an|the)\s+/i, "");
  if (!s) s = "Dashboard";
  s = s.charAt(0).toUpperCase() + s.slice(1);
  return s.length > 20 ? s.slice(0, 19) + "…" : s;
};
/* A decision. The tray floats over the options; pointing at an answer shows which options it keeps before you commit. */
const decide = ([key, options, ask]) => new Promise((res) => {
  tray.textContent = ""; tray.className = "";
  if (ask) { const q = document.createElement("span"); q.className = "ask"; q.textContent = ask; tray.appendChild(q); }
  const rowEl = document.createElement("div"); rowEl.className = "optrow"; tray.appendChild(rowEl); tray.dataset.below = cards.length < 3 ? "1" : "0";
  const preview = (val) => cards.forEach((c) => { const L = LAYOUTS[+c.dataset.i]; const m = val == null || !L || L[key] === val; c.classList.toggle("dimmed", !m); c.classList.toggle("match", val != null && m); });
  let done = false;
  const btns = options.map((o) => {
    const b = document.createElement("button"); b.type = "button"; b.className = "opt"; b.textContent = o[1];
    b.addEventListener("pointerenter", () => { if (!done) preview(o[0]); }); b.addEventListener("focus", () => { if (!done) preview(o[0]); });
    b.addEventListener("pointerleave", () => { if (!done) preview(null); }); b.addEventListener("blur", () => { if (!done) preview(null); });
    b.addEventListener("click", async () => {
      if (done) return; done = true; preview(o[0]);
      btns.forEach((x) => x.classList.add(x === b ? "picked" : "passed"));
      sel[key] = o[0];
      setTimeout(() => { tray.className = "gone"; }, REDUCED ? 0 : 420);
      setTimeout(() => { tray.textContent = ""; tray.className = ""; res(o[0]); }, REDUCED ? 0 : 640);
    });
    rowEl.appendChild(b); return b;
  });
  tray.className = "in";
  if (matchMedia("(hover: hover) and (pointer: fine)").matches) btns[0].focus({ preventScroll: true }), preview(null);
});
/* The other ending: not a dashboard. One answer, in the same thin-line kit, that changes with who it is for and how it reaches them. */
const AUDWORD = { leader: "leader", team: "team", customer: "customer" };
const drawAnswer = (b) => {
  const svg = b.firstChild; svg.textContent = ""; const add = (n, a, txt) => { const e = S(n, a); if (txt != null) e.textContent = txt; svg.appendChild(e); return e; };
  add("text", { x: 18, y: 28, "font-size": 11.5, "font-weight": 500, fill: "#f2f2f2" }, topic);
  const tg = add("text", { x: 302, y: 28, "font-size": 8, "text-anchor": "end", "letter-spacing": ".07em" });
  [["answer", true], [sel.aud ? AUDWORD[sel.aud] : "who", !!sel.aud], [sel.how ? (sel.how === "push" ? "told" : "asked") : "how", !!sel.how]].forEach((t, j) => { const ts = S("tspan", { fill: t[1] ? "#fff" : "rgba(242,242,242,.4)" }); ts.textContent = (j ? "  \u00b7  " : "") + t[0].toUpperCase(); tg.appendChild(ts); });
  if (sel.how === "push") { add("circle", { cx: 22, cy: 58, r: 4, fill: "#f24d12" }); add("circle", { cx: 22, cy: 58, r: 8, fill: "none", stroke: "rgba(242,77,18,.45)", "stroke-width": 1 }); add("rect", { x: 38, y: 55.5, width: 46, height: 5, rx: 2.5, fill: "rgba(242,242,242,.5)" }); }
  const y0 = sel.how === "push" ? 78 : 66;
  add("rect", { x: 18, y: y0, width: 232, height: 13, rx: 6.5, fill: "rgba(242,242,242,.94)" });
  add("rect", { x: 18, y: y0 + 21, width: 164, height: 13, rx: 6.5, fill: "rgba(242,242,242,.94)" });
  add("path", { d: `M18 ${y0 + 70} c22 -4 30 -18 52 -14 s26 12 44 2 s20 -18 34 -20`, fill: "none", stroke: "#f24d12", "stroke-width": 1.6, "stroke-linecap": "round" });
  add("circle", { cx: 148, cy: y0 + 38, r: 3, fill: "#f24d12" });
  add("rect", { x: 172, y: y0 + 46, width: 112, height: 4.5, rx: 2.25, fill: "rgba(242,242,242,.38)" });
  add("rect", { x: 172, y: y0 + 57, width: 84, height: 4.5, rx: 2.25, fill: "rgba(242,242,242,.26)" });
  if (sel.how === "pull") { add("rect", { x: 18, y: 166, width: 284, height: 22, rx: 11, fill: "rgba(255,255,255,.06)", stroke: "rgba(255,255,255,.28)", "stroke-width": 1 }); add("rect", { x: 30, y: 174.5, width: 92, height: 5, rx: 2.5, fill: "rgba(242,242,242,.4)" }); add("circle", { cx: 290, cy: 177, r: 7, fill: "#f2f2f2" }); }
};
const answerCard = () => { const b = document.createElement("div"); b.className = "card in answer"; b.appendChild(S("svg", { viewBox: "0 0 320 200", "aria-hidden": "true", class: "still" })); drawAnswer(b); shown(b); return b; };
const matchSel = (c) => { const L = LAYOUTS[+c.dataset.i]; return (!sel.what || L.what === sel.what) && (!sel.aud || L.aud === sel.aud) && (!sel.feel || L.feel === sel.feel); };

/* The sequence */
let started = false, ended = false;
const unlock = () => { document.documentElement.classList.remove("locked"); skip.hidden = true; };
const finish = (keptIdx) => {
  ended = true; grid.textContent = ""; cards = []; narr.textContent = ""; phrases = []; tray.textContent = ""; openBox.textContent = ""; work.hidden = true; rowT.set(1);
  promptEl.textContent = ""; fine.textContent = ""; mid.classList.remove("lift");
  mine.textContent = ""; if (keptIdx != null) { const c = keptIdx === "answer" ? answerCard() : makeCard(keptIdx); c.classList.remove("in"); mine.appendChild(c); mine.classList.add("on"); }
  const sub = document.createElement("p"); sub.className = "sub"; sub.textContent = "A perspective on the evolving role of design, the people behind it and what we can create together.";
  const cue = document.createElement("a"); cue.className = "cue"; cue.href = "#pov"; cue.innerHTML = 'Scroll <svg width="12" height="16" viewBox="0 0 12 16" aria-hidden="true"><path d="M6 1v13M1 9l5 5 5-5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  cue.addEventListener("click", (e) => { e.preventDefault(); document.getElementById("pov").scrollIntoView({ behavior: REDUCED ? "auto" : "smooth" }); });
  const again = document.createElement("button"); again.type = "button"; again.className = "pill"; again.textContent = "Start over";
  again.addEventListener("click", () => { run++; scrollTo({ top: 0 }); quiet(clear().catch(() => {}).then(() => open())); });
  again.className = "cue quiet"; stage.classList.add("titled");
  let tr = story.querySelector(".rule"); if (!tr) { tr = document.createElement("div"); tr.className = "rule"; tr.innerHTML = '<span class="mark">01</span><span class="line"></span><span class="pages">Pages 01\u201303</span>'; story.insertBefore(tr, big); }
  const acts = document.createElement("div"); acts.className = "tacts"; acts.append(cue, again);
  under.textContent = ""; under.append(sub, acts);
  say("Designing for Tomorrow.", { delay: 100 }); under.className = "live";
  unlock();
};
const open = async () => {
  stage.classList.remove("titled"); { const tr = story.querySelector(".rule"); if (tr) tr.remove(); }
  started = false; ended = false; sel = {}; peak = 12; grid.textContent = ""; cards = []; mine.classList.remove("on"); rowT.set(1); p.set(0); work.hidden = true; tray.textContent = "";
  promptEl.textContent = ""; fine.textContent = ""; big.textContent = ""; under.textContent = ""; mid.classList.remove("out"); mid.classList.add("lift"); veil.className = "soft";
  document.documentElement.classList.add("locked"); skip.hidden = false;
  const bridge = document.createElement("p"); bridge.className = "bridge"; bridge.appendChild(document.createTextNode("See for yourself."));
  const form = document.createElement("form"); form.className = "composer"; form.autocomplete = "off";
  const input = document.createElement("input"); input.maxLength = 70; input.placeholder = "Build me a dashboard for…"; input.setAttribute("aria-label", "Build me a dashboard for");
  const sendBtn = document.createElement("button"); sendBtn.className = "send"; sendBtn.type = "submit"; sendBtn.setAttribute("aria-label", "Send");
  sendBtn.innerHTML = '<svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><path d="M9 15V3M4 8l5-5 5 5" fill="none" stroke="#0c0c0c" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  form.append(input, sendBtn);
  form.addEventListener("submit", (e) => { e.preventDefault(); const v = input.value.trim(); if (!v) { input.focus(); return; } quiet(send(v)); });
  const chips = document.createElement("div"); chips.className = "chips";
  TOPICS.forEach((t) => { const b = document.createElement("button"); b.type = "button"; b.className = "pill"; b.textContent = "A dashboard for " + t; b.addEventListener("click", () => quiet(send("Build me a dashboard for " + t))); chips.appendChild(b); });
  openBox.className = ""; openBox.hidden = false; openBox.textContent = ""; openBox.append(bridge, form, chips);
  [bridge, form, chips].forEach((n, i) => { n.style.animationDelay = 700 + i * 140 + "ms"; });
  narr.textContent = ""; phrases = []; narr._parts = S1; addPhrase(S1[0]); phrases[0].style.animationDuration = "1.1s"; phrases[0].style.animationDelay = "250ms";
  await wait(1900);
  if (!started && matchMedia("(hover: hover) and (pointer: fine)").matches) input.focus({ preventScroll: true });
};
const send = async (text) => {
  if (started) return; started = true;
  topic = label(text); seed = 0; for (let c = 0; c < topic.length; c++) seed = (seed * 31 + topic.charCodeAt(c)) | 0;
  /* the invitation leaves; the sentence stays and makes room as the twelve arrive under it */
  openBox.className = "gone"; veil.className = ""; await wait(300);
  promptEl.textContent = "“" + text + "”";
  fine.textContent = "Illustration. The options are composed on this page from a kit of parts, not live AI.";
  fluid(() => {
    openBox.hidden = true; openBox.textContent = ""; work.hidden = false; mid.classList.remove("lift");
    cards = LAYOUTS.map((L, i) => { const c = makeCard(i, 0, false, 260 + i * 80); grid.appendChild(c); return c; }); fit();
  });
  rowShow("Options");
  for (let k = 1; k <= 12; k++) { await wait(k === 1 ? 420 : 80); p.set(k); }
  await wait(1500);
  rowHide(); say("Making gets easier.", { dim: true });
  await wait(2800);

  /* more things, faster: the flood rises with the words */
  clear(); await wait(160); rowShow(); await narrSet(S2);
  await wait(1900);
  narrNext(); peak = 48; floodTo(24); p.start(24);
  await wait(2000);
  narrNext(); floodTo(48); p.start(48);
  await wait(2200);

  /* better decisions: the flood recedes as the sentence turns, then three decisions on the work itself */
  peak = 12; narrSet(S3); await keepOnly(cards.slice(0, 12));
  await wait(1900);
  /* the first decision is whether the thing asked for is the thing needed */
  narrNext(); await wait(700);
  let last;
  if (await decide(NEED) === "answer") {
    await keepOnly([]); const ans = answerCard(); fluid(() => { grid.appendChild(ans); cards = [ans]; fit(); }); p.start(1);
    await wait(1300);
    narrNext(); await wait(700); await decide(WHY); drawAnswer(ans);
    await wait(900);
    narrNext(); await wait(700); await decide(HOW); drawAnswer(ans); rowLabel.textContent = "Kept"; last = "answer";
  } else {
    await wait(900);
    narrNext(); await wait(700); await decide(WHY); keepOnly(cards.filter(matchSel));
    await wait(900);
    narrNext(); await wait(700); await decide(WHAT); await keepOnly(cards.filter(matchSel).slice(0, 1)); rowLabel.textContent = "Kept"; last = +cards[0].dataset.i;
  }
  await wait(2400);
  rowHide(); phrases.forEach((sp) => sp.classList.add("gone")); say("Judgment matters more.", { dim: true });
  await wait(3000);

  /* isn't disappearing, it's evolving: into the title */
  clear(); await wait(160); await narrSet(S4);
  await wait(2300);
  narrNext();
  await wait(2200);
  mid.classList.add("out"); await wait(420); mid.classList.remove("out");
  finish(last);
};
skip.addEventListener("click", () => { run++; started = true; lines.forEach((l) => l.spring.set(0)); veil.className = ""; finish(null); });
quiet(open());

/* each chapter has its own light: the same Occultation, re-coloured. 01 and 08 are the supplied palette. */
const PAL = { "01": ["#0b0503", "#2a0f06", "#f24d12", "#3a86a8", "#ffe2bb"], "02": ["#0b0703", "#2a1a06", "#f29a12", "#3a9ea8", "#fff0c4"], "03": ["#0b0405", "#2a0810", "#f2364f", "#7a5aa8", "#ffd9d2"],
  "04": ["#0a040a", "#280a26", "#d93ad0", "#3a6aa8", "#ffd9f6"], "05": ["#07040c", "#180c30", "#7d52f2", "#3aa8a0", "#e4dcff"], "06": ["#04060c", "#0a1630", "#2f72f2", "#3ac0b0", "#d6e6ff"],
  "07": ["#04080a", "#08222a", "#12b8c8", "#a88a3a", "#d9fbff"], "08": ["#0b0503", "#2a0f06", "#f24d12", "#3a86a8", "#ffe2bb"] };
const PKEYS = ["bgColor", "colorA", "colorB", "colorC", "colorD"];
const hx3 = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const toHex = (v) => "#" + v.map((x) => Math.max(0, Math.min(255, Math.round(x))).toString(16).padStart(2, "0")).join("");
let palNow = PKEYS.map((k) => hx3(CONFIG[k])), palRaf = 0;
window.__ground = (n) => {
  const to = (PAL[n] || PAL["01"]).map(hx3), from = palNow.map((v) => v.slice()), t0 = performance.now(); cancelAnimationFrame(palRaf);
  const step = (t) => { const k = Math.min(1, (t - t0) / 1600), e = k * k * (3 - 2 * k);
    PKEYS.forEach((key, i) => { palNow[i] = from[i].map((v, c) => v + (to[i][c] - v) * e); CONFIG[key] = toHex(palNow[i]); });
    try { applyConfig(); } catch (err) { return; }
    if (k < 1) palRaf = requestAnimationFrame(step); };
  palRaf = requestAnimationFrame(step);
};
