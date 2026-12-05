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
    const on = (i) => { btns.forEach((b, k) => { b.classList.toggle("on", k === i); b.setAttribute("aria-pressed", String(k === i)); }); rects.forEach((r, k) => r.classList.toggle("on", k === i)); zoom.style.transform = `scale(${S[i]})`; };
    btns.forEach((b, i) => { const go = () => { touched = true; on(i); }; b.addEventListener("click", go); b.addEventListener("pointerenter", go); b.addEventListener("focus", go); });
    on(0);
    if (!REDUCED) { let done = false; inView(root, (v) => { if (!v || done) return; done = true; [1, 2, 0].forEach((k, j) => setTimeout(() => !touched && on(k), 1100 + j * 1700)); }, { threshold: .5 }); }
  });

  /* 10: more than one example */
  $$("[data-fb]").forEach((root) => {
    const F = JSON.parse(root.dataset.fb), [prev, next] = $$(".pg button", root), ix = root.querySelector(".ix"), qa = root.querySelector(".a q"), qb = root.querySelector(".b q"), body = root.querySelector(".fb2");
    let i = 0;
    const show = () => { body.classList.remove("swap"); void body.offsetWidth; qa.textContent = F[i][0]; qb.textContent = F[i][1]; ix.textContent = (i + 1) + " / " + F.length; body.classList.add("swap"); };
    prev.addEventListener("click", () => { i = (i + F.length - 1) % F.length; show(); }); next.addEventListener("click", () => { i = (i + 1) % F.length; show(); }); show();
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
