// ---------------------------------------------------------------------------
// System layer behaviour: chapter light, drawn paths that keep moving, altitude zoom, examples, film
// ---------------------------------------------------------------------------
(() => {
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const REDUCED = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const inView = (el, fn, opts) => new IntersectionObserver((es) => es.forEach((e) => fn(e.isIntersecting, e)), opts || { threshold: .35 }).observe(el);

  /* each chapter has its own light: the ground and the reading surface shift together */
  const GROUND = { "01": "#0c0806", "02": "#0c0905", "03": "#0d0607", "04": "#0b060b", "05": "#08060d", "06": "#05080d", "07": "#050a0c", "08": "#0c0806" };
  let chNow = "01";
  const gio = new IntersectionObserver((es) => es.forEach((e) => { if (!e.isIntersecting) return; const n = e.target.dataset.ch; if (n === chNow) return; chNow = n; document.documentElement.style.setProperty("--ground", GROUND[n] || GROUND["01"]); if (window.__ground) window.__ground(n); }), { rootMargin: "-45% 0px -50% 0px" });
  $$("[data-ch]").forEach((n) => gio.observe(n));

  /* 08: one frame, three altitudes. Choosing a level moves the view to it. */
  $$("[data-alt]").forEach((root) => {
    const rects = $$(".frames rect", root), zoom = root.querySelector(".zoom"), btns = $$(".alist button", root), S = [1, 1.62, 4.3];
    let touched = false;
    const on = (i) => { btns.forEach((b, k) => { b.classList.toggle("on", k === i); b.setAttribute("aria-pressed", String(k === i)); }); rects.forEach((r, k) => r.classList.toggle("on", k === i)); root.dataset.lv = String(i); zoom.style.transform = `scale(${S[i]})`; };
    btns.forEach((b, i) => { const go = () => { touched = true; on(i); }; b.addEventListener("click", go); b.addEventListener("pointerenter", go); b.addEventListener("focus", go); });
    on(0);
    if (!REDUCED) { let done = false; inView(root, (v) => { if (!v || done) return; done = true; [1, 2, 0].forEach((k, j) => setTimeout(() => !touched && on(k), 1100 + j * 1700)); }, { threshold: .5 }); }
  });

  /* 10: more than one example */
  $$("[data-fb]").forEach((root) => {
    const F = JSON.parse(root.dataset.fb), [prev, next] = $$(".pg button", root), ix = root.querySelector(".ix"), qa = root.querySelector(".a q"), qb = root.querySelector(".b q"), body = root.querySelector(".fb2");
    let i = 0;
    const show = () => { body.classList.remove("swap"); void body.offsetWidth; qa.textContent = ""; const sp = document.createElement("span"); sp.textContent = F[i][0]; qa.appendChild(sp); qb.textContent = F[i][1]; ix.textContent = (i + 1) + " / " + F.length; body.classList.add("swap"); };
    prev.addEventListener("click", () => { i = (i + F.length - 1) % F.length; show(); }); next.addEventListener("click", () => { i = (i + 1) % F.length; show(); });
    /* the first strike plays when the figure is reached, not when the page loads */
    show(); body.classList.remove("swap"); { let done = false; inView(root, (v) => { if (!v || done) return; done = true; show(); }, { rootMargin: "0px 0px -34% 0px", threshold: 0 }); }
  });

  /* 15: on a phone the detail is a half sheet over the list (tap outside, the close button, or swipe it down) */
  $$("[data-library]").forEach((root) => {
    const d = root.querySelector(".capd"), home = d.parentNode, mq = matchMedia("(max-width:760px)");
    const scrim = document.createElement("div"); scrim.className = "sheetscrim"; document.body.appendChild(scrim);
    const x = document.createElement("button"); x.type = "button"; x.className = "sheetx"; x.setAttribute("aria-label", "Close"); x.textContent = "\u00d7";
    const close = () => { d.classList.remove("open"); scrim.classList.remove("on"); d.style.translate = ""; };
    const place = () => { close(); if (mq.matches) { d.classList.add("sheet"); document.body.appendChild(d); } else { d.classList.remove("sheet"); home.appendChild(d); x.remove(); } };
    place(); mq.addEventListener("change", place);
    $$(".capb", root).forEach((b) => b.addEventListener("click", () => { if (!mq.matches) return; d.appendChild(x); d.scrollTop = 0; d.classList.add("open"); scrim.classList.add("on"); }));
    scrim.addEventListener("click", close); x.addEventListener("click", close); addEventListener("keydown", (e) => { if (e.key === "Escape") close(); });
    let y0 = null;
    d.addEventListener("pointerdown", (e) => { if (mq.matches && d.scrollTop <= 0) y0 = e.clientY; });
    d.addEventListener("pointermove", (e) => { if (y0 == null) return; const dy = e.clientY - y0; if (dy > 0) { d.style.transition = "none"; d.style.translate = "0 " + dy + "px"; } });
    const up = (e) => { if (y0 == null) return; const dy = e.clientY - y0; y0 = null; d.style.transition = ""; if (dy > 70) close(); else d.style.translate = ""; };
    d.addEventListener("pointerup", up); d.addEventListener("pointercancel", up);
  });

  /* Strigil: the supplied WebGL2 gradient behind the stage. Shader and CONFIG are as supplied, untouched.
     Two things are adapted to live inside a section instead of a whole page, and nothing else:
     the drawing buffer follows the canvas box (not the window), and the pointer is measured against that box.
     The blur is not on the canvas: a frosted layer above it does that, so the canvas itself carries no CSS filter. */
  const STRIGIL = {
    "bgColor": "#0a0806", "colorA": "#1e1712", "colorB": "#c9743d", "colorC": "#4a7896", "colorD": "#f6ede0",
    "scale": 0.2, "speed": 0.33, "flow": 0.12, "warp": 2.2, "warpScale": 1.5, "roughness": 0.45, "lacunarity": 2.15,
    "angle": -0.62, "fan": 0.4, "smear": 1.25, "taper": 0.78, "blockiness": 1.6, "stripes": 11, "contrast": 1.8, "midpoint": 0.66,
    "glow": 0.22, "grain": 0.046, "grainAnim": 0, "dither": 1.02, "vignette": 0.24, "cursor": 0,
    "pointerRadius": 0.84, "pointerCurl": 0.58, "pointerLift": 0.16, "parallax": 0.004, "maxDpr": 1
  };
  const STRIGIL_VERT = `#version 300 es
void main() {
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;
  const STRIGIL_FRAG = `#version 300 es
precision highp float;
out vec4 fragColor;

uniform vec2  iResolution;
uniform float iTime;
uniform vec2  iMouse;

uniform vec3  uBg, uColorA, uColorB, uColorC, uColorD;
uniform float uScale, uSpeed, uFlow, uWarp, uWarpScale, uRoughness, uLacunarity;
uniform float uAngle, uFan, uSmear, uTaper, uBlockiness, uStripes;
uniform float uContrast, uMidpoint, uGlow, uGrain, uDither, uVignette;
uniform float uPointerRadius, uPointerCurl, uPointerLift, uParallax;

#define OCTAVES 4

vec2 hash2(vec2 p) {
  p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)));
  return -1.0 + 2.0 * fract(sin(p) * 43758.5453123);
}

float snoise(vec2 p) {
  const float K1 = 0.366025404, K2 = 0.211324865;
  vec2 i = floor(p + (p.x + p.y) * K1);
  vec2 a = p - i + (i.x + i.y) * K2;
  float m = step(a.y, a.x);
  vec2 o = vec2(m, 1.0 - m);
  vec2 b = a - o + K2;
  vec2 c = a - 1.0 + 2.0 * K2;
  vec3 h = max(0.5 - vec3(dot(a, a), dot(b, b), dot(c, c)), 0.0);
  vec3 n = h * h * h * h * vec3(dot(a, hash2(i)), dot(b, hash2(i + o)), dot(c, hash2(i + 1.0)));
  return dot(n, vec3(70.0));
}

float fbm(vec2 p) {
  float v = 0.0, amp = 0.5;
  for (int i = 0; i < OCTAVES; i++) {
    v += amp * snoise(p);
    p *= uLacunarity;
    amp *= uRoughness;
  }
  return v;
}

vec3 ramp4(float t) {
  vec3 c = mix(uColorA, uColorB, smoothstep(0.00, 0.36, t));
  c = mix(c, uColorC, smoothstep(0.32, 0.70, t));
  c = mix(c, uColorD, smoothstep(0.66, 1.00, t));
  return c;
}

float triDither(vec2 fc) {
  float a = fract(sin(dot(fc, vec2(12.9898, 78.233))) * 43758.5453);
  float b = fract(sin(dot(fc + 17.0, vec2(12.9898, 78.233))) * 43758.5453);
  return (a + b - 1.0) / 255.0;
}

vec2 rot(vec2 v, float a) { float c = cos(a), s = sin(a); return vec2(c * v.x - s * v.y, s * v.x + c * v.y); }

#define TAPS 5

/* the thing being smeared. Blocky on purpose — a blur of something smooth is
   just something smooth again */
float base(vec2 q, float t, vec2 kv) {
  float n = fbm(q * uWarpScale + vec2(0.0, t * uFlow));
  float v = sin(dot(q, kv) + n * uWarp * 2.2 + t * 0.25);
  return 0.5 + 0.5 * tanh(v * uBlockiness);
}


// ---- house grain. ONE look across the collection: an integer hash (no sin() streaks),
// triangular so it reads as film rather than static, weighted into the midtones so it
// never crusts a black or a white. Static by default; uGrainAnim re-seeds it 24×/s.
uniform float uGrainAnim;
float houseGrain(vec2 fc) {
  uvec2 q = uvec2(fc) * uvec2(1597334677u, 3812015801u)
          + uint(floor(iTime * 24.0 * uGrainAnim)) * 2654435769u;
  uint n = q.x ^ q.y; n = n * 1664525u + 1013904223u; n ^= n >> 16u; n *= 2246822519u; n ^= n >> 13u;
  float a = float(n & 0xffffu) / 65535.0;
  n *= 3266489917u; n ^= n >> 16u;
  float b = float(n & 0xffffu) / 65535.0;
  return a + b - 1.0;
}
void main() {
  vec2 uv = (gl_FragCoord.xy - 0.5 * iResolution) / iResolution.y;
  float t = iTime * uSpeed;

  vec2 d = uv - iMouse;
  float near = exp(-dot(d, d) / max(1e-4, uPointerRadius * uPointerRadius));

  vec2 p = (uv - iMouse * uParallax) * uScale;

  // the drag axis turns across the frame, and turns again around the cursor
  float ang = uAngle + uv.y * uFan + near * uPointerCurl;
  vec2 dir = vec2(cos(ang), sin(ang));

  /* the wave vector runs ACROSS the drag. Smearing along the stripes only
     softens them — the field has to vary fastest in the direction it is pulled */
  vec2 kv = vec2(-dir.y, dir.x) * uStripes;

  float acc = 0.0, wsum = 0.0;
  for (int i = 0; i < TAPS; i++) {
    float k = float(i) / float(TAPS - 1);
    float w = mix(1.0, 1.0 - uTaper, k);            // the trail fades behind
    acc += base(p - dir * k * uSmear, t, kv) * w;
    wsum += w;
  }
  float f = acc / max(0.001, wsum);
  f = clamp((f - uMidpoint) * uContrast + 0.5 + near * uPointerLift, 0.0, 1.0);

  vec3 col = uColorA;
  col = mix(col, uColorC, smoothstep(0.10, 0.52, f) * 0.9);
  col = mix(col, uColorB, smoothstep(0.56, 0.90, f));
  col = mix(col, uColorD, smoothstep(0.90, 1.00, f) * 0.45);
  col += uColorD * uGlow * pow(f, 5.0);
  col = mix(uBg, col, 0.94);

  col *= 1.0 - uVignette * dot(uv, uv);
  { float hgL = clamp(dot(col, vec3(0.299, 0.587, 0.114)), 0.0, 1.0);
    col += houseGrain(gl_FragCoord.xy) * uGrain * mix(1.0, 4.0 * hgL * (1.0 - hgL), 0.6); }
  col += triDither(gl_FragCoord.xy) * uDither;

  fragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
`;
  const strigil = (canvas) => {
    if (!canvas) return; const CONFIG = STRIGIL;
    const gl = canvas.getContext("webgl2", { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: "high-performance" });
    if (!gl) { canvas.style.display = "none"; return; }
    const compile = (type, src) => { const sh = gl.createShader(type); gl.shaderSource(sh, src); gl.compileShader(sh); if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh)); return sh; };
    let program;
    try { program = gl.createProgram(); gl.attachShader(program, compile(gl.VERTEX_SHADER, STRIGIL_VERT)); gl.attachShader(program, compile(gl.FRAGMENT_SHADER, STRIGIL_FRAG)); gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program)); } catch (e) { canvas.style.display = "none"; return; }
    gl.useProgram(program); gl.bindVertexArray(gl.createVertexArray());
    const LOC = {}, loc = (n) => (n in LOC ? LOC[n] : (LOC[n] = gl.getUniformLocation(program, n)));
    const u1f = (n, v) => gl.uniform1f(loc(n), v), u2f = (n, x, y) => gl.uniform2f(loc(n), x, y);
    const u3c = (n, hex) => { const v = parseInt(hex.slice(1), 16); gl.uniform3f(loc(n), ((v >> 16) & 255) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255); };
    const resize = () => { const dpr = Math.min(window.devicePixelRatio || 1, CONFIG.maxDpr), w = Math.max(1, Math.round(canvas.clientWidth * dpr)), h = Math.max(1, Math.round(canvas.clientHeight * dpr));
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; } gl.viewport(0, 0, w, h); gl.useProgram(program); u2f("iResolution", w, h); };
    u3c("uBg", CONFIG.bgColor); u3c("uColorA", CONFIG.colorA); u3c("uColorB", CONFIG.colorB); u3c("uColorC", CONFIG.colorC); u3c("uColorD", CONFIG.colorD);
    ["scale", "speed", "flow", "warp", "warpScale", "roughness", "lacunarity", "angle", "fan", "smear", "taper", "blockiness", "stripes", "contrast", "midpoint", "glow", "grain", "grainAnim", "dither", "vignette", "pointerRadius", "pointerCurl", "pointerLift", "parallax"]
      .forEach((k) => u1f("u" + k[0].toUpperCase() + k.slice(1), CONFIG[k]));
    resize();
    let resizeQueued = false; const queue = () => { if (resizeQueued) return; resizeQueued = true; requestAnimationFrame(() => { resizeQueued = false; resize(); }); };
    addEventListener("resize", queue, { passive: true }); if (window.ResizeObserver) new ResizeObserver(queue).observe(canvas);
    const mouse = { x: 0, y: 0, ax: 0, ay: 0, tx: 0, ty: 0 };
    /* ambient only: the field never follows the pointer (Tom) */
    let visible = false; new IntersectionObserver((es) => { visible = es[0].isIntersecting; }, { threshold: 0 }).observe(canvas);
    let prevT = performance.now(), clock = 0;
    const frame = (now) => { requestAnimationFrame(frame);
      const raw = now - prevT; prevT = now; if (!visible || document.hidden) return;
      const ms = raw > 50 ? 50 : raw < 4.167 ? 4.167 : raw, s = ms > 36.7 ? 2.2 : ms * 0.06; clock += ms * 0.001;
      const kLead = 0.105 * s, kBody = 0.043 * s;
      mouse.ax += (mouse.tx - mouse.ax) * kLead; mouse.ay += (mouse.ty - mouse.ay) * kLead; mouse.x += (mouse.ax - mouse.x) * kBody; mouse.y += (mouse.ay - mouse.y) * kBody;
      u1f("iTime", clock);
      if (mouse.rest === undefined) mouse.rest = { x: mouse.tx, y: mouse.ty };
      if (!CONFIG.cursor) { mouse.tx = mouse.rest.x; mouse.ty = mouse.rest.y; }
      u2f("iMouse", mouse.x, mouse.y); gl.drawArrays(gl.TRIANGLES, 0, 3); };
    u1f("iTime", 0); u2f("iMouse", 0, 0); gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (!REDUCED) requestAnimationFrame(frame);   /* reduced motion: the one still frame above is all there is */
  };

  /* 22: the work as a deck. Each card sits at its distance from the chosen one; names, arrows, the cards and the arrow keys all move it. */
  $$("[data-reel]").forEach((root) => {
    const list = root.querySelector(".rl-list"), names = $$("button", list), cards = $$(".rl-card", root), panes = $$(".rl-pane", root), [prev, next] = $$(".rl-nav button", root), ix = root.querySelector(".rl-ix"), n = cards.length;
    /* the stage runs the full width of the screen, whatever column the page gives it */
    const bleed = () => { root.style.marginLeft = "0px"; root.style.width = ""; const w = document.documentElement.clientWidth, l = root.getBoundingClientRect().left; root.style.width = w + "px"; root.style.marginLeft = -l + "px"; };
    bleed(); addEventListener("resize", bleed); if (window.ResizeObserver) new ResizeObserver(bleed).observe(root.parentElement);
    let i = 0;
    const set = (k) => { i = Math.max(0, Math.min(n - 1, k)); list.style.setProperty("--i", String(i));
      names.forEach((b, j) => { b.classList.toggle("on", j === i); b.setAttribute("aria-pressed", String(j === i)); });
      cards.forEach((c, j) => { c.style.setProperty("--o", String(j - i)); c.style.setProperty("--a", String(Math.abs(j - i))); c.classList.toggle("on", j === i); c.classList.toggle("far", Math.abs(j - i) > 1); c.style.removeProperty("--tx"); c.style.removeProperty("--ty"); c.classList.remove("tilt"); });
      panes.forEach((p, j) => p.classList.toggle("on", j === i)); prev.disabled = i === 0; next.disabled = i === n - 1; ix.textContent = String(i + 1).padStart(2, "0") + " / " + String(n).padStart(2, "0"); };
    names.forEach((b, j) => b.addEventListener("click", () => set(j)));
    cards.forEach((c, j) => c.addEventListener("click", () => { if (j !== i) set(j); }));
    prev.addEventListener("click", () => set(i - 1)); next.addEventListener("click", () => set(i + 1));
    root.addEventListener("keydown", (e) => { if (e.key === "ArrowDown" || e.key === "ArrowRight") { e.preventDefault(); set(i + 1); names[i].focus({ preventScroll: true }); } else if (e.key === "ArrowUp" || e.key === "ArrowLeft") { e.preventDefault(); set(i - 1); names[i].focus({ preventScroll: true }); } });
    /* the chosen card leans a few degrees toward the pointer */
    if (!REDUCED && matchMedia("(hover: hover) and (pointer: fine)").matches) { const deck = root.querySelector(".reel-d");
      deck.addEventListener("pointermove", (e) => { const c = cards[i], r = deck.getBoundingClientRect(); c.classList.add("tilt"); c.style.setProperty("--ty", (((e.clientX - r.left) / r.width - .5) * 10).toFixed(2) + "deg"); c.style.setProperty("--tx", (((e.clientY - r.top) / r.height - .5) * -8).toFixed(2) + "deg"); });
      deck.addEventListener("pointerleave", () => { const c = cards[i]; c.classList.remove("tilt"); c.style.removeProperty("--tx"); c.style.removeProperty("--ty"); }); }
    set(0);
    strigil(root.querySelector(".rl-gl"));
  });

  /* figures move only while they are on screen */
  $$(".fig").forEach((f) => inView(f, (v) => f.classList.toggle("live", v), { rootMargin: "0px 0px -34% 0px", threshold: 0 }));

  /* 03: once the paths have drawn, a point travels the chosen one, start to finish */
  $$(".f03 .sg.exp").forEach((sg) => {
    const p = sg.querySelector("path.pick"); if (!p || REDUCED) return;
    const dot = document.createElement("i"); dot.className = "trav"; sg.appendChild(dot); let done = false;
    inView(sg, (v) => { if (!v || done) return; done = true; const len = p.getTotalLength(), t0 = performance.now() + 2400, dur = 1700;
      const tick = (t) => { let k = (t - t0) / dur; if (k < 0) return requestAnimationFrame(tick); if (k >= 1) { dot.style.opacity = "0"; return; } k = k < .5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2; const pt = p.getPointAtLength(len * k); dot.style.left = pt.x + "%"; dot.style.top = pt.y + "%"; dot.style.opacity = "1"; requestAnimationFrame(tick); };
      requestAnimationFrame(tick); }, { threshold: .6 });
  });

  /* 14: a packet travels the loop. Each node lights as it passes, and the centre keeps a notch for every lap. */
  $$("[data-loop]").forEach((root) => {
    const orb = root.querySelector(".orb"), nodes = $$("b", root), ticks = $$(".nt line", root); if (REDUCED) return;
    let a = 0, last = 0, vis = false, q = 0;
    const step = (t) => { if (!vis) { last = 0; return; } if (last) a += (t - last) / 10000; last = t; const g = a * 2 * Math.PI; orb.setAttribute("cx", (200 + 150 * Math.sin(g)).toFixed(2)); orb.setAttribute("cy", (200 - 150 * Math.cos(g)).toFixed(2));
      const k = Math.floor(a * 4 + .05); if (k !== q) { q = k; const n = nodes[k % 4]; n.classList.add("hit"); setTimeout(() => n.classList.remove("hit"), 900); if (k % 4 === 0) { const tk = ticks[(k / 4 - 1) % 12]; if (tk) tk.classList.add("on"); } }
      requestAnimationFrame(step); };
    inView(root, (v) => { const was = vis; vis = v; if (v && !was) requestAnimationFrame(step); }, { threshold: .3 });
  });

  /* every segmented control: the selection is one glass thumb that slides to the choice (Relay's tabs), instead of a fill that jumps */
  $$(".seg").forEach((sg) => {
    const btns = $$("button", sg); if (!btns.length) return;
    const th = document.createElement("i"); th.className = "thumb"; th.setAttribute("aria-hidden", "true"); sg.insertBefore(th, sg.firstChild);
    const place = () => { const i = btns.findIndex((b) => b.getAttribute("aria-pressed") === "true"); sg.style.setProperty("--i", String(Math.max(0, i))); if (i < 0) { th.style.opacity = "0"; return; } const b = btns[i]; th.style.opacity = "1"; th.style.width = b.offsetWidth + "px"; th.style.height = b.offsetHeight + "px"; th.style.transform = `translate(${b.offsetLeft}px,${b.offsetTop}px)`; };
    new MutationObserver(place).observe(sg, { attributes: true, subtree: true, attributeFilter: ["aria-pressed"] });
    if (window.ResizeObserver) new ResizeObserver(place).observe(sg);
    place(); sg.classList.add("slid");
  });

  /* phone: tap the chapter count to jump to any chapter */
  (() => { const chap = document.getElementById("chap"); if (!chap) return; const mq = matchMedia("(max-width:760px)"), links = $$("a", chap);
    const scrim = document.createElement("div"); scrim.id = "chapscrim"; const menu = document.createElement("nav"); menu.id = "chapm"; menu.setAttribute("aria-label", "Jump to a chapter");
    menu.innerHTML = links.map((a) => '<a href="' + a.getAttribute("href") + '" data-ch="' + a.dataset.ch + '"><b>' + a.dataset.ch + "</b><span>" + a.querySelector(".lb").textContent + "</span></a>").join("");
    document.body.append(scrim, menu);
    const close = () => { menu.classList.remove("on"); scrim.classList.remove("on"); chap.setAttribute("aria-expanded", "false"); };
    const open = () => { $$("a", menu).forEach((m) => m.setAttribute("aria-current", String(links.some((a) => a.dataset.ch === m.dataset.ch && a.getAttribute("aria-current") === "true")))); menu.classList.add("on"); scrim.classList.add("on"); chap.setAttribute("aria-expanded", "true"); };
    chap.addEventListener("click", (e) => { if (!mq.matches) return; e.preventDefault(); menu.classList.contains("on") ? close() : open(); });
    menu.addEventListener("click", (e) => { if (e.target.closest("a")) close(); }); scrim.addEventListener("click", close);
    addEventListener("keydown", (e) => { if (e.key === "Escape") close(); }); mq.addEventListener("change", close); })();

  /* film: pick a size for the screen, play only while visible, poster until the first frame */
  $$("video.bgv").forEach((v) => {
    let set = false;
    inView(v, (vis) => {
      if (REDUCED) return;
      if (vis && !set) { set = true; v.src = innerWidth * (devicePixelRatio || 1) > 1000 ? "media/chair-1440.mp4" : "media/chair-800.mp4"; v.muted = true; }
      if (vis) { const p = v.play(); if (p && p.catch) p.catch(() => { const go = () => { if (!v.paused) return; const q = v.play(); if (q && q.catch) q.catch(() => {}); }; addEventListener("touchend", go, { once: true, passive: true }); addEventListener("click", go, { once: true }); }); } else v.pause();
    }, { threshold: .05 });
  });
})();
