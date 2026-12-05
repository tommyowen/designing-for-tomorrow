/* VIBE OS Room Screen — "Gnomon" animated WebGL2 gradient background.
   Plain WebGL2: one fullscreen triangle, one fragment shader. The shader and engine are the
   supplied Gnomon source verbatim; only the wrapper (a factory with start/stop/setConfig) is ours.
   To recolour, change a preset's CONFIG — never the shader. */
(function(){
const V = window.Vibe = window.Vibe || {};

/* Presets. 'mint' is the supplied settings exactly; colorA and colorC were softened (from #4fd3a0 / #d3feeb) so the mint reads as a hint, not a wash. 'ember' is the same settings
   from the shipped Gnomon CONFIG with only the five colours swapped for PwC black + orange. */
V.GRADIENTS = {
  mint: { tone:'light', config:{
    bgColor:'#eff6ff', colorA:'#b9e4cf', colorB:'#ffcda8', colorC:'#eef6ef', colorD:'#fff5ed',
    scale:0.2, speed:0.33, angle:3, sweep:0.05, drift:0.09,
    sourceFar:0.5, sourceSoft:0.55, sourceStretch:1.3, ring:0, keyAmt:0.75, floorAmt:0.22,
    radiusA:0.35, radiusB:0.28, spread:0.85, contact:0.2, decay:0.15, shadowAmt:0.5,
    grain:0.07, grainAnim:0, dither:1.4, vignette:0.08, edgeCrush:0,
    cursor:1, pointerRadius:0.1, pointerShadow:0.45, glow:0.08, parallax:0.003, maxDpr:1 } },
  ember: { tone:'dark', config:{
    bgColor:'#050505', colorA:'#0c0d0e', colorB:'#3d1404', colorC:'#fd5108', colorD:'#ffb38a',
    scale:1, speed:0.33, angle:3.93, sweep:0.1, drift:0.2,
    sourceFar:1, sourceSoft:0.34, sourceStretch:4.6, ring:0, keyAmt:1.4, floorAmt:0.015,
    radiusA:0.3, radiusB:0.24, spread:0.4, contact:0.06, decay:0.5, shadowAmt:0.45,
    grain:0.05, grainAnim:0, dither:1.2, vignette:0.3, edgeCrush:0.72,
    cursor:1, pointerRadius:0.2, pointerShadow:0.55, glow:0.2, parallax:0.005, maxDpr:1 } },
};

const VERT = `#version 300 es
void main() {
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

const FRAG = `#version 300 es
precision highp float;
out vec4 fragColor;

uniform vec2  iResolution;
uniform float iTime;
uniform vec2  iMouse;
uniform float uScale;
uniform vec2  iLag;
uniform vec2  iTail;
uniform float iEnergy;
uniform float iIntro;

uniform vec3  uBgColor, uColorA, uColorB, uColorC, uColorD;
uniform float uSpeed, uAngle, uSweep, uDrift;
uniform float uSourceFar, uSourceSoft, uKeyAmt, uFloorAmt;
uniform float uSourceStretch;
uniform float uRing;
uniform float uRadiusA, uRadiusB, uSpread, uContact, uDecay, uShadowAmt;
uniform float uGrain, uDither, uVignette, uEdgeCrush;
uniform float uPointerRadius, uPointerShadow, uGlow, uParallax;

float hash1(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

vec3 ramp4(float t) {
  vec3 c = mix(uColorA, uColorB, smoothstep(0.00, 0.38, t));
  c = mix(c, uColorC, smoothstep(0.34, 0.74, t));
  c = mix(c, uColorD, smoothstep(0.70, 1.00, t));
  return c;
}

float triDither(vec2 fc) { return (hash1(fc) + hash1(fc + 17.0) - 1.0) / 255.0; }

float shade(vec2 p, vec2 c, float r, vec2 dir, vec2 nrm) {
  float along  = dot(p - c, dir);
  float across = dot(p - c, nrm);
  float w = max(1e-3, r + uSpread * max(0.0, along));
  float pen = exp(-(across * across) / (w * w));
  float start = smoothstep(-uContact, uContact, along);
  float far = exp(-max(0.0, along) * uDecay);
  return pen * start * far * (r / w);
}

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
  uv *= uScale;
  vec2 iM = iMouse * uScale;
  float t = iTime * uSpeed;

  vec2 p  = uv - iM * uParallax;
  vec2 ml = iLag - iM * uParallax;

  float a = uAngle + sin(t * 0.13) * uSweep;
  vec2 dir = vec2(cos(a), sin(a));
  vec2 nrm = vec2(-dir.y, dir.x);

  vec2 src = -dir * uSourceFar;
  vec2 ds = p - src;
  float sd = length(vec2(dot(ds, dir) / max(0.05, uSourceStretch), dot(ds, nrm))) - uRing;
  float key = uKeyAmt * exp(-(sd * sd) / max(1e-4, uSourceSoft * uSourceSoft));
  float lit = key + uFloorAmt;

  vec2 ca = vec2(sin(t * 0.19) * 0.5, cos(t * 0.23) * 0.34) + vec2(-0.3, 0.15) * uDrift;
  vec2 cb = vec2(cos(t * 0.27 + 2.4) * 0.45, sin(t * 0.17 + 1.2) * 0.4) + vec2(0.4, -0.2) * uDrift;

  float charge = (0.4 + 0.6 * iEnergy) * iIntro;
  float sh = shade(p, ca, uRadiusA, dir, nrm)
           + shade(p, cb, uRadiusB, dir, nrm)
           + shade(p, ml, uPointerRadius, dir, nrm) * uPointerShadow * iIntro;

  lit *= 1.0 - uShadowAmt * clamp(sh, 0.0, 1.0);

  vec2 dm = p - ml;
  lit += exp(-dot(dm, dm) / max(1e-4, uPointerRadius * uPointerRadius * 6.0)) * uGlow * charge;

  vec3 col = ramp4(clamp(lit, 0.0, 1.0));
  col = mix(col, uBgColor, 0.16 * dot(uv, uv));

  { vec2 q = abs(gl_FragCoord.xy / iResolution * 2.0 - 1.0);
    col *= 1.0 - uEdgeCrush * smoothstep(0.35, 1.0, max(q.x, q.y)); }

  col *= 1.0 - uVignette * dot(uv, uv);
  { float hgL = clamp(dot(col, vec3(0.299, 0.587, 0.114)), 0.0, 1.0);
    col += houseGrain(gl_FragCoord.xy) * uGrain * mix(1.0, 4.0 * hgL * (1.0 - hgL), 0.6); }
  col += triDither(gl_FragCoord.xy) * uDither;

  fragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}`;

const hexToVec3 = h => { const n = parseInt(h.slice(1), 16); return [(n>>16&255)/255, (n>>8&255)/255, (n&255)/255]; };

/* Returns null when WebGL2 is unavailable; the caller keeps the CSS ambient backdrop. */
V.createGradient = function(canvas, opts){
  opts = opts || {};
  const gl = canvas.getContext('webgl2', { alpha:false, antialias:false, depth:false, stencil:false, powerPreference:'high-performance' });
  if(!gl) return null;
  const compile = (type, src)=>{ const sh = gl.createShader(type); gl.shaderSource(sh, src); gl.compileShader(sh);
    if(!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh)); return sh; };
  const program = gl.createProgram();
  gl.attachShader(program, compile(gl.VERTEX_SHADER, VERT));
  gl.attachShader(program, compile(gl.FRAGMENT_SHADER, FRAG));
  gl.linkProgram(program);
  if(!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  gl.bindVertexArray(gl.createVertexArray());

  const LOC = {};
  const loc = n => (n in LOC ? LOC[n] : (LOC[n] = gl.getUniformLocation(program, n)));
  const u1f = (n, v) => gl.uniform1f(loc(n), v);
  const u2f = (n, x, y) => gl.uniform2f(loc(n), x, y);
  const u3c = (n, hex) => { const c = hexToVec3(hex); gl.uniform3f(loc(n), c[0], c[1], c[2]); };

  let CONFIG = {};
  /* maxScale lets small embeds (hub preview, rail mirror) render below the 1× cap. */
  const dprCap = () => Math.min(CONFIG.maxDpr, opts.maxScale || CONFIG.maxDpr);
  function resize(){
    const dpr = Math.min(window.devicePixelRatio || 1, dprCap());
    const w = Math.max(1, Math.round(innerWidth * dpr)), h = Math.max(1, Math.round(innerHeight * dpr));
    if(canvas.width !== w || canvas.height !== h){ canvas.width = w; canvas.height = h; }
    gl.viewport(0, 0, w, h); gl.useProgram(program); u2f('iResolution', w, h);
  }
  function applyConfig(){
    gl.useProgram(program);
    for(const k in CONFIG){
      if(k === 'maxDpr') continue;
      const n = 'u' + k[0].toUpperCase() + k.slice(1);
      if(typeof CONFIG[k] === 'string') u3c(n, CONFIG[k]); else u1f(n, CONFIG[k]);
    }
    resize();
  }
  let resizeQueued = false;
  addEventListener('resize', ()=>{ if(resizeQueued) return; resizeQueued = true; requestAnimationFrame(()=>{ resizeQueued = false; resize(); }); }, {passive:true});

  const P = { tx:0, ty:0, hx:0, hy:0, mx:0, my:0, sx:0, sy:0, e:0 };
  let seeded = false;
  const aim = e => {
    const a = innerWidth / innerHeight;
    P.tx = (e.clientX / innerWidth - 0.5) * a;
    P.ty = (0.5 - e.clientY / innerHeight);
    if(!seeded){ seeded = true; P.hx = P.mx = P.sx = P.tx; P.hy = P.my = P.sy = P.ty; }
  };
  addEventListener('pointermove', aim, {passive:true});
  addEventListener('pointerdown', aim, {passive:true});

  let running = false, raf = 0, prevT = performance.now(), clock = 0, intro = 0;
  function frame(now){
    raf = requestAnimationFrame(frame);
    const raw = now - prevT; prevT = now;
    if(document.hidden) return;
    const dt = raw > 50 ? 0.05 : raw < 4.167 ? 0.004167 : raw * 0.001;
    clock += dt;
    const kh = 1 - Math.exp(-5.6 * dt), km = 1 - Math.exp(-2.4 * dt), ks = 1 - Math.exp(-1.15 * dt);
    P.hx += (P.tx - P.hx) * kh; P.hy += (P.ty - P.hy) * kh;
    P.mx += (P.hx - P.mx) * km; P.my += (P.hy - P.my) * km;
    P.sx += (P.mx - P.sx) * ks; P.sy += (P.my - P.sy) * ks;
    const ex = P.hx - P.sx, ey = P.hy - P.sy;
    const want = Math.min(Math.sqrt(ex * ex + ey * ey) * 5.5, 1);
    P.e += (want - P.e) * (1 - Math.exp(-(want > P.e ? 4.5 : 0.42) * dt));
    intro += ((seeded ? 1 : 0) - intro) * (1 - Math.exp(-3.0 * dt));
    u1f('iTime', clock); u1f('iIntro', intro); u1f('iEnergy', P.e);
    P.rest === undefined ? (P.rest = { x:P.tx, y:P.ty }) : 0;
    if(!CONFIG.cursor){ P.tx = P.rest.x; P.ty = P.rest.y; }
    u2f('iMouse', P.hx, P.hy); u2f('iLag', P.mx, P.my); u2f('iTail', P.sx, P.sy);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  return {
    setConfig(c){ CONFIG = Object.assign({}, c); applyConfig(); gl.drawArrays(gl.TRIANGLES, 0, 3); },
    start(){ if(running) return; running = true; prevT = performance.now(); raf = requestAnimationFrame(frame); },
    stop(){ running = false; cancelAnimationFrame(raf); },
  };
};
})();
