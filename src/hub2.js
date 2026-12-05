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

  /* 22: the work as a deck. Each card sits at its distance from the chosen one; names, arrows, the cards and the arrow keys all move it. */
  $$("[data-reel]").forEach((root) => {
    const list = root.querySelector(".rl-list"), names = $$("button", list), cards = $$(".rl-card", root), panes = $$(".rl-pane", root), [prev, next] = $$(".rl-nav button", root), ix = root.querySelector(".rl-ix"), amb = $$(".rl-amb i", root), n = cards.length;
    /* the stage runs the full width of the screen, whatever column the page gives it */
    const bleed = () => { root.style.marginLeft = "0px"; root.style.width = ""; const w = document.documentElement.clientWidth, l = root.getBoundingClientRect().left; root.style.width = w + "px"; root.style.marginLeft = -l + "px"; };
    bleed(); addEventListener("resize", bleed); if (window.ResizeObserver) new ResizeObserver(bleed).observe(root.parentElement);
    let i = 0;
    const set = (k) => { i = Math.max(0, Math.min(n - 1, k)); list.style.setProperty("--i", String(i));
      names.forEach((b, j) => { b.classList.toggle("on", j === i); b.setAttribute("aria-pressed", String(j === i)); });
      cards.forEach((c, j) => { c.style.setProperty("--o", String(j - i)); c.style.setProperty("--a", String(Math.abs(j - i))); c.classList.toggle("on", j === i); c.classList.toggle("far", Math.abs(j - i) > 1); c.style.removeProperty("--tx"); c.style.removeProperty("--ty"); c.classList.remove("tilt"); });
      panes.forEach((p, j) => p.classList.toggle("on", j === i)); amb.forEach((a, j) => a.classList.toggle("on", j === i)); prev.disabled = i === 0; next.disabled = i === n - 1; ix.textContent = String(i + 1).padStart(2, "0") + " / " + String(n).padStart(2, "0"); };
    names.forEach((b, j) => b.addEventListener("click", () => set(j)));
    cards.forEach((c, j) => c.addEventListener("click", () => { if (j !== i) set(j); }));
    prev.addEventListener("click", () => set(i - 1)); next.addEventListener("click", () => set(i + 1));
    root.addEventListener("keydown", (e) => { if (e.key === "ArrowDown" || e.key === "ArrowRight") { e.preventDefault(); set(i + 1); names[i].focus({ preventScroll: true }); } else if (e.key === "ArrowUp" || e.key === "ArrowLeft") { e.preventDefault(); set(i - 1); names[i].focus({ preventScroll: true }); } });
    /* the chosen card leans a few degrees toward the pointer */
    if (!REDUCED && matchMedia("(hover: hover) and (pointer: fine)").matches) { const deck = root.querySelector(".reel-d");
      deck.addEventListener("pointermove", (e) => { const c = cards[i], r = deck.getBoundingClientRect(); c.classList.add("tilt"); c.style.setProperty("--ty", (((e.clientX - r.left) / r.width - .5) * 10).toFixed(2) + "deg"); c.style.setProperty("--tx", (((e.clientY - r.top) / r.height - .5) * -8).toFixed(2) + "deg"); });
      deck.addEventListener("pointerleave", () => { const c = cards[i]; c.classList.remove("tilt"); c.style.removeProperty("--tx"); c.style.removeProperty("--ty"); }); }
    set(0);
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

  /* film: pick a size for the screen, play only while visible, poster until the first frame */
  $$("video.bgv").forEach((v) => {
    let set = false;
    inView(v, (vis) => {
      if (REDUCED) return;
      if (vis && !set) { set = true; v.src = innerWidth * (devicePixelRatio || 1) > 1000 ? "media/chair-1440.mp4" : "media/chair-800.mp4"; v.muted = true; }
      if (vis) { const p = v.play(); if (p && p.catch) p.catch(() => {}); } else v.pause();
    }, { threshold: .05 });
  });
})();
