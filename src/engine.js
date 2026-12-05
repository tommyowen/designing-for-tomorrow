const REDUCED = matchMedia("(prefers-reduced-motion: reduce)").matches;
const MOTION = !REDUCED;
const SEO_STYLE = "position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0;pointer-events:none;user-select:none";
const NS = "http://www.w3.org/2000/svg";

// ---------------------------------------------------------------------------
// Occultation: shader and engine as supplied, with the supplied parameter values.
// ---------------------------------------------------------------------------
const CONFIG = {
  bgColor: "#0b0503", colorA: "#2a0f06", colorB: "#f24d12", colorC: "#3a86a8", colorD: "#ffe2bb",
  scale: 1, speed: 0.33, flow: 0.16, warpScale: 0.8, roughness: 0.44, lacunarity: 2.05,
  discX: 0.52, discY: 0.26, discR: 0.62, edgeWobble: 0.055, rimWidth: 0.032, rimGain: 1.45, rimBase: 0.16, core: 0.22,
  mediumFall: 2.2, mediumGain: 0.85, haze: 0.3, contrast: 1.1, midpoint: 0.5, glow: 0.16, grain: 0, grainAnim: 0,
  dither: 1.1, vignette: 0.26, cursor: 1, pointerRadius: 0.9, pointerLight: 1, pointerLift: 0.14, parallax: 0.0017, maxDpr: 1,
};
const hexToVec3 = (hex) => { const v = parseInt(hex.slice(1), 16); return [((v >> 16) & 255) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255]; };
try { (() => {
const canvas = document.getElementById('gl')
const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' })
if (!gl) throw new Error('no webgl2')

const VERT = `#version 300 es
void main() {
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`

/* ====== THE SHADER — ⭐ the only part that changes between gradients ======
   OCCULTATION — a dark body in front of a light, and the rim that gets
      round it.
   
      The whole image is one signed distance to a circle, used three times: for the
      body (inside, where nothing survives), for the rim (a gaussian in |distance|,
      so it is exactly zero-width at the limb) and for the medium outside (an
      exponential in the same distance, which is what makes the halo hug the edge
      instead of floating around it).
   
      The rim is not uniform. Its brightness carries the dot product between the
      direction out from the centre and the direction toward the light, so only the
      part of the limb facing the source burns — that single term is the difference
      between an eclipse and a ring.
   
      The limb is wobbled by a noise sampled on the DIRECTION vector rather than on
      the plane, which makes the perturbation purely angular: the body stays a body
      and its edge still reads as an edge, where a plane-sampled noise would dent
      the circle into a blob.
   
      The pointer is the light source, behind. Moving it slides the crescent around
      the limb, and the two-pole follower means the burn keeps travelling for a
      beat after the hand has stopped.
   ====================================================================== */
const FRAG = `#version 300 es
precision highp float;
out vec4 fragColor;

uniform vec2  iResolution;
uniform float iTime;
uniform vec2  iMouse;

uniform vec3  uBg, uColorA, uColorB, uColorC, uColorD;
uniform float uScale, uSpeed, uFlow, uWarpScale, uRoughness, uLacunarity;
uniform float uDiscX, uDiscY, uDiscR, uEdgeWobble;
uniform float uRimWidth, uRimGain, uRimBase, uCore, uMediumFall, uMediumGain, uHaze;
uniform float uContrast, uMidpoint, uGlow, uGrain, uDither, uVignette;
uniform float uPointerRadius, uPointerLight, uPointerLift, uParallax;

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

  vec2 c = vec2(uDiscX, uDiscY) + iMouse * uParallax;
  vec2 v = (uv - c) * uScale;
  float len = length(v) + 1e-4;
  vec2 n = v / len;                                  // guarded — never normalize(0)

  /* the wobble is a sum of harmonics of the ANGLE — purely angular, and smooth
     all the way round. Sampling a noise on the direction vector instead walks
     across noise cells and the limb comes out polygonal. */
  float ang = atan(n.y, n.x);
  float wob = (sin(ang * 3.0 + t * 0.55) * 0.55
             + sin(ang * 5.0 - t * 0.37) * 0.30
             + sin(ang * 8.0 + t * 0.23) * 0.15) * uEdgeWobble;
  float sd = len - (uDiscR + wob);

  // the light sits behind the body, and the cursor carries it
  vec2 lv = iMouse * uPointerLight - c;
  vec2 ld = lv / (length(lv) + 1e-4);
  float facing = dot(n, ld);

  float rim = exp(-abs(sd) / max(1e-3, uRimWidth)) * (uRimBase + (1.0 - uRimBase) * max(0.0, facing));
  float medium = exp(-max(0.0, sd) * uMediumFall);
  float mist = fbm(uv * uWarpScale * 2.0 + vec2(-t * 0.06, t * 0.05)) * 0.5 + 0.5;
  medium *= 1.0 - uHaze + uHaze * mist;

  float d2 = dot(uv - iMouse, uv - iMouse);
  float near = exp(-d2 / max(1e-4, uPointerRadius * uPointerRadius));

  vec3 col = uColorA;
  col = mix(col, uColorC, clamp(medium * uMediumGain * uContrast, 0.0, 1.0));
  col += uColorB * rim * uRimGain;
  col += uColorD * pow(rim, 3.0) * uCore;
  col += uColorD * uGlow * medium * medium * (0.3 + 0.7 * max(0.0, facing));
  col += uColorC * near * uPointerLift * medium;

  col *= 0.70 + 0.60 * uMidpoint;
  float inside = 1.0 - smoothstep(-max(0.004, uRimWidth * 1.4), 0.0, sd);
  col = mix(col, uBg, inside * 0.96);

  col *= 1.0 - uVignette * dot(uv, uv);
  { float hgL = clamp(dot(col, vec3(0.299, 0.587, 0.114)), 0.0, 1.0);
    col += houseGrain(gl_FragCoord.xy) * uGrain * mix(1.0, 4.0 * hgL * (1.0 - hgL), 0.6); }
  col += triDither(gl_FragCoord.xy) * uDither;

  fragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
`

function compile(type, src) {
  const sh = gl.createShader(type)
  gl.shaderSource(sh, src)
  gl.compileShader(sh)
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh))
  return sh
}

const program = gl.createProgram()
gl.attachShader(program, compile(gl.VERTEX_SHADER, VERT))
gl.attachShader(program, compile(gl.FRAGMENT_SHADER, FRAG))
gl.linkProgram(program)
if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program))
gl.useProgram(program)
gl.bindVertexArray(gl.createVertexArray())

const LOC = {}
const loc = n => (n in LOC ? LOC[n] : (LOC[n] = gl.getUniformLocation(program, n)))
const u1f = (n, v) => gl.uniform1f(loc(n), v)
const u2f = (n, x, y) => gl.uniform2f(loc(n), x, y)
const u3c = (n, hex) => { const c = hexToVec3(hex); gl.uniform3f(loc(n), c[0], c[1], c[2]) }

/* ====== CONFIG → UNIFORMS ====== */
function applyConfig() {
  gl.useProgram(program)
  u3c('uBg', CONFIG.bgColor)
  u3c('uColorA', CONFIG.colorA)
  u3c('uColorB', CONFIG.colorB)
  u3c('uColorC', CONFIG.colorC)
  u3c('uColorD', CONFIG.colorD)
  u1f('uScale', CONFIG.scale)
  u1f('uSpeed', CONFIG.speed)
  u1f('uFlow', CONFIG.flow)
  u1f('uWarpScale', CONFIG.warpScale)
  u1f('uRoughness', CONFIG.roughness)
  u1f('uLacunarity', CONFIG.lacunarity)
  u1f('uDiscX', CONFIG.discX)
  u1f('uDiscY', CONFIG.discY)
  u1f('uDiscR', CONFIG.discR)
  u1f('uEdgeWobble', CONFIG.edgeWobble)
  u1f('uRimWidth', CONFIG.rimWidth)
  u1f('uRimGain', CONFIG.rimGain)
  u1f('uRimBase', CONFIG.rimBase)
  u1f('uCore', CONFIG.core)
  u1f('uMediumFall', CONFIG.mediumFall)
  u1f('uMediumGain', CONFIG.mediumGain)
  u1f('uHaze', CONFIG.haze)
  u1f('uContrast', CONFIG.contrast)
  u1f('uMidpoint', CONFIG.midpoint)
  u1f('uGlow', CONFIG.glow)
  u1f('uGrain', CONFIG.grain)
  u1f('uGrainAnim', CONFIG.grainAnim)
  u1f('uDither', CONFIG.dither)
  u1f('uVignette', CONFIG.vignette)
  u1f('uPointerRadius', CONFIG.pointerRadius)
  u1f('uPointerLight', CONFIG.pointerLight)
  u1f('uPointerLift', CONFIG.pointerLift)
  u1f('uParallax', CONFIG.parallax)
  resize()
}

/* ====== RESIZE ====== */
let dpr = 1
function resize() {
  dpr = Math.min(window.devicePixelRatio || 1, CONFIG.maxDpr)
  const w = Math.max(1, Math.round(innerWidth * dpr))
  const h = Math.max(1, Math.round(innerHeight * dpr))
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h }
  gl.viewport(0, 0, w, h)
  gl.useProgram(program)
  u2f('iResolution', w, h)
}
/* Coalesced to one resize per frame. A window drag or a phone rotation fires resize far
   faster than the display refreshes, and every raw call reallocates the drawing buffer and
   re-uploads iResolution — that burst is the hitch you feel while dragging an edge. */
let resizeQueued = false
addEventListener('resize', () => {
  if (resizeQueued) return
  resizeQueued = true
  requestAnimationFrame(() => { resizeQueued = false; resize() })
}, { passive: true })

/* ====== POINTER (a handful of scalars — the only per-frame CPU maths allowed) ====== */
const mouse = { x: 0, y: 0, ax: 0, ay: 0, tx: 0, ty: 0 }
/* One handler for both events, and it does exactly one job: write the target. Everything
   that moves is integrated in the render loop, so a flick that fires forty events inside a
   single frame costs the same as one that fires one — and a touch now aims on contact
   instead of staying dead until the first drag. */
const aim = e => {
  const a = innerWidth / innerHeight
  mouse.tx = (e.clientX / innerWidth - 0.5) * a
  mouse.ty = (0.5 - e.clientY / innerHeight)
}
addEventListener('pointermove', aim, { passive: true })
addEventListener('pointerdown', aim, { passive: true })

/* ====== RENDER LOOP ====== */
/* The loop does exactly four things: step the pointer followers by elapsed time, upload two uniforms,
   draw one triangle, tick the fps readout. Everything else is the shader's job. */

let visible = true
new IntersectionObserver(es => { visible = es[0].isIntersecting }, { threshold: 0 }).observe(canvas)

const t0 = performance.now()
let prevT = t0, clock = 0, fpsT = t0, fpsN = 0
function frame(now) {
  requestAnimationFrame(frame)

  /* PACING — one clamped clock drives everything below it.
     `ms` is the real frame interval pinned to [4.17, 50] and `s` is that interval measured
     in 60 Hz frames, so every ease and every spring in this loop advances by elapsed TIME
     rather than by frame count — the same follow-lag on a 60, 120 or 144 Hz panel instead
     of a chase that doubles in speed when the monitor does. The upper clamp on `s` is what
     stops a dropped frame or a GC pause from flinging the chain across the screen in one
     step, and it sits low enough that no damping term can ever overshoot into a wobble.
     The shader clock is accumulated from the SAME clamped interval instead of read off the
     wall clock — rAF stops in a background tab but wall time does not, and handing the
     shader that gap is exactly what makes a field lurch on the way back. Clamped, an
     alt-tab costs a pause and never a jump. */
  const raw = now - prevT
  prevT = now
  if (!visible || document.hidden) return
  const ms = raw > 50 ? 50 : raw < 4.167 ? 4.167 : raw
  const s = ms > 36.7 ? 2.2 : ms * 0.06
  clock += ms * 0.001

  /* Two poles, not one. A single lerp can only decelerate INTO its target: a direction
     change hinges on a corner and the tail of every move reads as dead weight. A quick lead
     node feeding a slower body swings through the turn and coasts for a beat after the hand
     stops — the field chases the cursor instead of hanging off it. Both rates scale with
     `s`, so the lag is the same at 60 Hz and at 144. */
  const kLead = 0.105 * s, kBody = 0.043 * s
  mouse.ax += (mouse.tx - mouse.ax) * kLead
  mouse.ay += (mouse.ty - mouse.ay) * kLead
  mouse.x  += (mouse.ax - mouse.x)  * kBody
  mouse.y  += (mouse.ay - mouse.y)  * kBody

  u1f('iTime', clock)
  /* cursor 0: the hand is ignored and the pointer eases back to where it rested — the
     gradient goes fully ambient. Nothing else changes, so it can be flipped live. */
  if (mouse.rest === undefined) mouse.rest = { x: mouse.tx, y: mouse.ty }
  if (!CONFIG.cursor) { mouse.tx = mouse.rest.x; mouse.ty = mouse.rest.y }
  u2f('iMouse', mouse.x, mouse.y)
  gl.drawArrays(gl.TRIANGLES, 0, 3)

  fpsN++
  if (now - fpsT > 500) {
    fpsT = now; fpsN = 0
  }
}

applyConfig()
gl.drawArrays(gl.TRIANGLES, 0, 3)        // one draw before the reveal, so we never fade onto a blank canvas
if (MOTION) requestAnimationFrame(frame)
})(); } catch (e) { const c = document.getElementById("gl"); if (c) c.remove(); }

// ---------------------------------------------------------------------------
// Calder Venn: springs (as shipped)
// ---------------------------------------------------------------------------
const easings = {
  linear: (x) => x,
  easeInCubic: (x) => x * x * x,
  easeOutCubic: (x) => 1 - Math.pow(1 - x, 3),
  easeInOutCubic: (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2),
  easeInOutSine: (x) => -(Math.cos(Math.PI * x) - 1) / 2,
};
const DEFAULT = { tension: 170, friction: 26 };
const activeSprings = new Set();
let springRaf = 0;
const springLoop = () => {
  const now = performance.now();
  for (const spring of [...activeSprings]) {
    try { spring._advance(now); } catch (error) { console.error("[spring] threw:", error); activeSprings.delete(spring); }
  }
  springRaf = activeSprings.size ? requestAnimationFrame(springLoop) : 0;
};
const wake = () => { if (!springRaf) springRaf = requestAnimationFrame(springLoop); };
class Spring {
  constructor(value = 0, config = DEFAULT) {
    this.value = value;
    this.velocity = 0;
    this.config = config;
    this.listeners = new Set();
    this.anim = null;
  }
  get() { return this.value; }
  onChange(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  _emit() { for (const fn of this.listeners) fn(this.value); }
  set(value) {
    this.anim = null;
    activeSprings.delete(this);
    this.velocity = 0;
    if (value === this.value) return;
    this.value = value;
    this._emit();
  }
  stop() { this.anim = null; activeSprings.delete(this); this.velocity = 0; }
  /** start(to, { config, delay, onRest, immediate }) — a new start replaces the running one. */
  start(to, { config = this.config, delay = 0, onRest, immediate = false } = {}) {
    if (REDUCED || immediate) {
      if (delay > 0 && !REDUCED) {
        this.anim = { to, config: { duration: 0 }, startAt: performance.now() + delay, onRest, began: false };
        activeSprings.add(this);
        wake();
        return;
      }
      this.set(to);
      if (onRest) onRest();
      return;
    }
    this.anim = { to, config, startAt: performance.now() + delay, onRest, began: false };
    activeSprings.add(this);
    wake();
  }
  _advance(now) {
    const a = this.anim;
    if (!a) { activeSprings.delete(this); return; }
    if (now < a.startAt) return;
    if (!a.began) {
      a.began = true;
      a.from = this.value;
      a.last = a.startAt;
      if (a.from === a.to && this.velocity === 0) { this._finish(a); return; }
    }
    const c = a.config;
    if (c.duration !== undefined) {
      const t = c.duration > 0 ? Math.min(1, (now - a.startAt) / c.duration) : 1;
      this.value = t >= 1 ? a.to : a.from + (a.to - a.from) * (c.easing || easings.linear)(t);
    } else {
      const tension = c.tension ?? 170;
      const friction = c.friction ?? 26;
      const mass = c.mass ?? 1;
      const precision = c.precision ?? (a.from === a.to ? 0.005 : Math.min(1, Math.abs(a.to - a.from) * 0.001));
      const steps = Math.ceil(Math.min(64, now - a.last));
      a.last = now;
      let pos = this.value;
      let vel = this.velocity;
      const dir = Math.sign(a.to - pos);
      for (let i = 0; i < steps; i++) {
        const springForce = -tension * 0.000001 * (pos - a.to);
        const dampingForce = -friction * 0.001 * vel;
        vel += (springForce + dampingForce) / mass;
        pos += vel;
        if (c.clamp && dir !== 0 && Math.sign(a.to - pos) !== dir) { pos = a.to; vel = 0; break; }
      }
      this.velocity = vel;
      this.value = pos;
      if (Math.abs(vel) < precision / 10 && Math.abs(a.to - pos) < precision) { this.value = a.to; this.velocity = 0; }
    }
    this._emit();
    if (this.value === a.to && this.anim === a && (c.duration !== undefined || this.velocity === 0)) this._finish(a);
  }
  _finish(a) {
    this.anim = null;
    this.velocity = 0;
    activeSprings.delete(this);
    if (a.onRest) a.onRest();
  }
}


// ---------------------------------------------------------------------------
// The kit: thin-line parts every option is composed from. Shapes only, no numbers,
// so nothing reads as a real metric.
// ---------------------------------------------------------------------------
const T = { ink: "rgba(255,255,255,.92)", mute: "rgba(255,255,255,.3)", soft: "rgba(255,255,255,.1)", line: "rgba(255,255,255,.18)", acc: "#f24d12", acc2: "#ffe2bb" };
const rng = (s) => () => { s |= 0; s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const S = (n, a) => { const e = document.createElementNS(NS, n); for (const k in a) e.setAttribute(k, a[k]); return e; };
class Kit {
  constructor(svg, R, base, idx) { this.g = svg; this.R = R; this.base = base; this.i = 0; this.idx = idx; }
  add(e, c) { e.setAttribute("class", c || "p"); e.style.animationDelay = this.base + this.i++ * 34 + "ms"; this.g.appendChild(e); return e; }
  ln(x1, y1, x2, y2, st, w, c) { return this.add(S("line", { x1, y1, x2, y2, stroke: st, "stroke-width": w || 1, "stroke-linecap": "round" }), c); }
  cell(x, y, w, h) { return this.add(S("rect", { x: x + .5, y: y + .5, width: w, height: h, rx: 7, fill: "rgba(255,255,255,.03)", stroke: T.line })); }
  head(s) {
    const t = S("text", { x: 18, y: 28, "font-size": 11.5, "font-weight": 500, fill: T.ink }); t.textContent = s; this.add(t);
    const n = S("text", { x: 302, y: 28, "font-size": 8, "text-anchor": "end", "letter-spacing": ".07em" }); n.setAttribute("class", "p mono");
    (this.tags || []).forEach((tg, j) => { const ts = S("tspan", { fill: tg[1] ? "#fff" : T.mute, "data-k": j }); ts.textContent = (j ? " \u00B7 " : "") + tg[0].toUpperCase(); n.appendChild(ts); });
    n.style.animationDelay = this.base + this.i++ * 34 + "ms"; this.g.appendChild(n);
    this.ln(18, 40.5, 302, 40.5, T.soft);
  }
  kpi(x, y, w, h) { this.cell(x, y, w, h); this.ln(x + 10, y + 13, x + 10 + w * .36, y + 13, T.mute, 2); this.ln(x + 10, y + h - 13, x + 10 + w * (.3 + this.R() * .32), y + h - 13, T.ink, 5); }
  bars(x, y, w, h, n) { this.ln(x, y + h + .5, x + w, y + h + .5, T.line); const hi = (this.R() * n) | 0; for (let i = 0; i < n; i++) { const v = .22 + this.R() * .78, bx = x + (i + .5) * w / n; this.add(S("rect", { x: bx - 2.5, y: y + h * (1 - v), width: 5, height: h * v, rx: 1.5, fill: i === hi ? T.acc : T.mute }), "gr"); } }
  spark(x, y, w, h) {
    const n = 10; let d = "", lx = 0, ly = 0;
    for (let i = 0; i < n; i++) { const v = Math.max(.06, Math.min(.94, .14 + .66 * i / (n - 1) + (this.R() - .5) * .3)); lx = x + w * i / (n - 1); ly = y + h * (1 - v); d += (i ? "L" : "M") + lx.toFixed(1) + " " + ly.toFixed(1); }
    this.ln(x, y + h + .5, x + w, y + h + .5, T.line);
    this.add(S("path", { d, fill: "none", stroke: T.acc, "stroke-width": 1.6, "stroke-linecap": "round", "stroke-linejoin": "round", pathLength: 1 }), "dr");
    this.add(S("circle", { cx: lx, cy: ly, r: 3, fill: T.acc2 }));
  }
  donut(cx, cy, r) {
    const f = .38 + this.R() * .42, an = f * Math.PI * 2;
    this.add(S("circle", { cx, cy, r, fill: "none", stroke: T.soft, "stroke-width": 3 }));
    this.add(S("path", { d: `M${cx} ${cy - r}A${r} ${r} 0 ${f > .5 ? 1 : 0} 1 ${(cx + r * Math.sin(an)).toFixed(1)} ${(cy - r * Math.cos(an)).toFixed(1)}`, fill: "none", stroke: T.acc, "stroke-width": 3, "stroke-linecap": "round", pathLength: 1 }), "dr");
  }
  rows(x, y, w, n, gap) { for (let i = 0; i < n; i++) { this.add(S("circle", { cx: x + 2.5, cy: y + i * gap, r: 2, fill: i === 0 ? T.acc : T.mute })); this.ln(x + 12, y + i * gap, x + 12 + (w - 12) * (.4 + this.R() * .6), y + i * gap, T.line, 2.5); } }
  prog(x, y, w, n, gap) { for (let i = 0; i < n; i++) { this.ln(x, y + i * gap, x + w, y + i * gap, T.soft, 3); this.ln(x, y + i * gap, x + w * (.22 + this.R() * .7), y + i * gap, i % 2 ? T.acc2 : T.acc, 3); } }
  kan(x, y, w, h) {
    const cw = (w - 16) / 3;
    for (let c = 0; c < 3; c++) {
      const cx = x + c * (cw + 8); this.cell(cx, y, cw, h); this.ln(cx + 10, y + 12, cx + 10 + cw * .34, y + 12, T.mute, 2);
      const n = 1 + ((this.R() * 3) | 0);
      for (let k = 0; k < n; k++) { this.add(S("rect", { x: cx + 7, y: y + 24 + k * 28, width: cw - 14, height: 22, rx: 5, fill: T.soft })); this.ln(cx + 14, y + 35 + k * 28, cx + 14 + (cw - 28) * (.45 + this.R() * .5), y + 35 + k * 28, k === 0 && c === 1 ? T.acc : T.mute, 2.5); }
    }
  }
  time(x, y, w, n) { this.ln(x, y, x + w, y, T.line); const d = (this.R() * (n - 1)) | 0; for (let i = 0; i < n; i++) { const cx = x + w * i / (n - 1); this.add(S("circle", { cx, cy: y, r: 3.5, fill: i <= d ? T.acc : "#1a100c", stroke: i <= d ? T.acc : T.mute })); this.ln(cx - 11, y + 16, cx + 11, y + 16, T.line, 2.5); } }
  heat(x, y, c, r, s) { for (let j = 0; j < r; j++) for (let i = 0; i < c; i++) { const e = S("rect", { x: x + i * (s + 3.5), y: y + j * (s + 3.5), width: s, height: s, rx: 2, fill: T.acc, opacity: (.08 + this.R() * .82).toFixed(2) }); e.setAttribute("class", "p"); e.style.animationDelay = this.base + (this.i + i + j) * 20 + "ms"; this.g.appendChild(e); } this.i += 6; }
  big(x, y, w) { this.ln(x + 4, y + 8, x + w, y + 8, T.ink, 9); this.add(S("path", { d: `M${x + w + 16} ${y + 13}l6 -9l6 9z`, fill: T.acc })); this.ln(x + 1, y + 28, x + w * 1.25, y + 28, T.mute, 2); }
}
const LAYOUTS = [
  { name: "headline", aud: "leader", f: (k, s) => { k.head(s); k.big(18, 60, 84); k.spark(18, 112, 284, 66); } },
  { name: "board", aud: "team", f: (k, s) => { k.head(s); k.kan(18, 52, 284, 130); } },
  { name: "progress", aud: "customer", f: (k, s) => { k.head(s); k.big(18, 58, 62); k.prog(18, 122, 284, 3, 24); } },
  { name: "scorecard", aud: "leader", f: (k, s) => { k.head(s); k.kpi(18, 52, 88, 50); k.kpi(116, 52, 88, 50); k.kpi(214, 52, 88, 50); k.donut(48, 150, 22); k.rows(96, 128, 206, 4, 15); } },
  { name: "table", aud: "team", f: (k, s) => { k.head(s); k.rows(18, 58, 170, 9, 15); k.bars(212, 62, 90, 116, 6); } },
  { name: "timeline", aud: "customer", f: (k, s) => { k.head(s); k.time(30, 72, 260, 5); k.rows(18, 124, 284, 4, 17); } },
  { name: "trend", aud: "leader", f: (k, s) => { k.head(s); k.spark(18, 56, 184, 122); k.kpi(220, 54, 82, 58); k.kpi(220, 122, 82, 58); } },
  { name: "operations", aud: "team", f: (k, s) => { k.head(s); for (let i = 0; i < 4; i++) k.kpi(18 + i * 72, 52, 66, 42); k.bars(18, 110, 150, 68, 9); k.rows(186, 114, 116, 5, 15); } },
  { name: "status", aud: "customer", f: (k, s) => { k.head(s); k.donut(160, 108, 42); k.ln(120, 172, 200, 172, T.mute, 2.5); } },
  { name: "signal", aud: "leader", f: (k, s) => { k.head(s); k.donut(74, 116, 44); k.rows(156, 84, 146, 3, 26); k.ln(156, 164, 232, 164, T.acc, 3); } },
  { name: "heatmap", aud: "team", f: (k, s) => { k.head(s); k.heat(18, 54, 10, 7, 14); k.rows(210, 60, 92, 8, 16); } },
  { name: "steps", aud: "customer", f: (k, s) => { k.head(s); for (let i = 0; i < 3; i++) { const x = 18 + i * 97; k.cell(x, 52, 90, 128); k.add(S("circle", { cx: x + 18, cy: 74, r: 6, fill: i === 0 ? T.acc : "none", stroke: i === 0 ? T.acc : T.mute })); k.ln(x + 12, 100, x + 70, 100, T.ink, 4); k.ln(x + 12, 116, x + 58, 116, T.mute, 2); k.ln(x + 12, 128, x + 66, 128, T.mute, 2); } } },
];

