// ---------------------------------------------------------------------------
// The hub: reveal on scroll, chapter index, and the handful of sections that open up
// ---------------------------------------------------------------------------
(() => {
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add("seen"); io.unobserve(e.target); } }), { rootMargin: "0px 0px -12% 0px", threshold: .08 });
  $$("[data-r]").forEach((n, i) => { n.style.transitionDelay = (n.dataset.r || 0) * 90 + "ms"; io.observe(n); });
  /* chapter index */
  const links = $$("#chap a");
  const cio = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) links.forEach((a) => a.setAttribute("aria-current", String(a.dataset.ch === e.target.dataset.ch))); }), { rootMargin: "-45% 0px -50% 0px" });
  $$("[data-ch]").forEach((n) => cio.observe(n));

  /* a segmented control that swaps a panel */
  const seg = (root, render, start = 0) => {
    const btns = $$(".seg button", root), panel = root.querySelector(".panel");
    const pick = (i) => { btns.forEach((b, k) => b.setAttribute("aria-pressed", String(k === i))); panel.classList.remove("swap"); void panel.offsetWidth; render(i, panel); panel.classList.add("swap"); };
    btns.forEach((b, i) => b.addEventListener("click", () => pick(i))); pick(start); return pick;
  };
  const kv = (pairs) => { const dl = document.createElement("dl"); dl.className = "kv"; pairs.forEach(([k, v]) => { const dt = document.createElement("dt"); dt.textContent = k; const dd = document.createElement("dd"); dd.textContent = v; dl.append(dt, dd); }); return dl; };
  const text = (tag, cls, t) => { const e = document.createElement(tag); if (cls) e.className = cls; e.textContent = t; return e; };

  /* 08 layers */
  $$(".layers").forEach((root) => { const planes = $$(".stack i", root), btns = $$(".lay button", root); const on = (i) => { planes.forEach((p, k) => p.classList.toggle("on", k === i)); btns.forEach((b, k) => b.classList.toggle("on", k === i)); }; btns.forEach((b, i) => { b.addEventListener("pointerenter", () => on(i)); b.addEventListener("focus", () => on(i)); b.addEventListener("click", () => on(i)); }); on(0); });
  /* 11 levels, 13 stages */
  $$("[data-levels]").forEach((root) => { const L = JSON.parse(root.dataset.levels); seg(root, (i, p) => { p.textContent = ""; p.append(text("p", "q", L[i][1]), kv([["Who and when", L[i][2]], ["Key questions", L[i][3]]])); }); });
  $$("[data-stages]").forEach((root) => { const D = JSON.parse(root.dataset.stages); seg(root, (i, p) => { p.textContent = ""; p.append(text("p", "q", D[i][1]), kv([["Criteria", D[i][2]], ["Avoid", D[i][3]]])); }); });

  /* 15 library */
  const CAPS = window.CAPS, PRI = { "pilot-proposed": ["Proposed pilot", "pilot"], "next-priority": ["Next priority", "next"], "future-opportunity": ["Future opportunity", ""] };
  $$("[data-library]").forEach((root) => {
    const detail = root.querySelector(".capd"), btns = $$(".capb", root);
    const show = (id) => {
      const c = CAPS.find((x) => x.id === id); btns.forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.id === id)));
      detail.classList.remove("swap"); void detail.offsetWidth; detail.textContent = "";
      const h = document.createElement("h6"); h.append(document.createTextNode(c.name)); const t = text("span", "tag" + (c.priority !== "future-opportunity" ? " hot" : ""), PRI[c.priority][0]); h.append(t, text("span", "tag", c.family));
      detail.append(h, kv([["Solves", c.solves], ["When", c.when], ["Audience", c.audience], ["Status", "Not confirmed live"]])); detail.classList.add("swap");
    };
    btns.forEach((b) => b.addEventListener("click", () => show(b.dataset.id)));
    const fb = $$(".seg button", root); fb.forEach((b) => b.addEventListener("click", () => { fb.forEach((x) => x.setAttribute("aria-pressed", String(x === b))); const f = b.dataset.f; btns.forEach((c) => c.classList.toggle("fade", f !== "all" && c.dataset.p !== f)); }));
    show("why-build");
  });

  /* 16 / 17 the model: the same thirty objects in three arrangements */
  const FAM = ["Think", "Create", "Communicate", "Evaluate", "Scale"];
  const hash = (i, k) => { const x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return x - Math.floor(x); };
  const CAPTION = { A: ["A / Fragmented", "individual Skills, multiple tools and outputs."], B: ["B / Monolithic", "everything loaded together; can be difficult to focus, test and maintain."], C: ["C / Composable", "understands intent, selects specialist knowledge, one contextual response."] };
  const SCN = [
    ["Explore an idea", "I'm considering a new product idea. Help me understand whether it's worth pursuing.", ["Problem Framing", "Why Build", "Scope Challenge"], "challenge problem, identify assumptions and explore value before committing to a build."],
    ["Refine an experience", "Help me pressure-test this conversational prototype. The visual direction isn't final.", ["UX Crit", "UX Copy", "Agent Experience Crit"], "interaction, clarity, AI behavior, trust and recovery without premature visual polish."],
    ["Prepare for release", "We're preparing this experience for a client session. What should we validate?", ["Accessibility Check", "Brand Check", "System Check", "Release Check"], "applicable quality checks and outstanding risks requiring human validation."],
  ];
  $$("[data-model]").forEach((root) => {
    const box = root.querySelector(".model"), svg = box.querySelector("svg"), cap = root.querySelector(".mcap"), NSV = "http://www.w3.org/2000/svg";
    const perFam = {}; const nodes = CAPS.map((c, i) => { const f = FAM.indexOf(c.family); perFam[f] = (perFam[f] || 0) + 1; const d = document.createElement("i"); d.className = "nd"; d.dataset.n = c.name; box.appendChild(d); return { d, c, i, f, j: perFam[f] - 1 }; });
    FAM.forEach((f, k) => { const h = text("span", "famh", f); h.style.left = 26 + k * 12 + "%"; box.appendChild(h); });
    const intent = text("span", "end", "Intent"); intent.style.cssText = "left:9%;top:52%"; const resp = text("span", "end resp", "One contextual response"); resp.style.cssText = "left:88%;top:52%"; box.append(intent, resp);
    const pos = (n, mode) => mode === "A" ? [8 + (n.i % 6) * 16.4 + (hash(n.i, 1) - .5) * 6, 14 + Math.floor(n.i / 6) * 18 + (hash(n.i, 2) - .5) * 8]
      : mode === "B" ? [38.5 + (n.i % 6) * 4.6, 28 + Math.floor(n.i / 6) * 11] : [26 + n.f * 12, 17 + n.j * 10.5];
    let active = [];
    const lines = () => { svg.textContent = ""; if (box.dataset.mode !== "C") return; nodes.filter((n) => active.includes(n.c.name)).forEach((n) => { const [x, y] = pos(n, "C"); [[9, 52, x, y], [x, y, 88, 52]].forEach(([a, b, c2, d2]) => { const l = document.createElementNS(NSV, "line"); l.setAttribute("x1", a); l.setAttribute("y1", b); l.setAttribute("x2", c2); l.setAttribute("y2", d2); svg.appendChild(l); requestAnimationFrame(() => l.classList.add("on")); }); }); };
    const setMode = (mode) => { box.dataset.mode = mode; nodes.forEach((n) => { const [x, y] = pos(n, mode); n.d.style.left = x + "%"; n.d.style.top = y + "%"; n.d.classList.toggle("on", mode === "C" && active.includes(n.c.name)); }); lines(); };
    svg.setAttribute("viewBox", "0 0 100 100"); svg.setAttribute("preserveAspectRatio", "none");
    if (root.dataset.model === "abc") {
      active = SCN[0][2];
      const btns = $$(".seg button", root); let auto = true;
      const pick = (m) => { btns.forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.m === m))); setMode(m); cap.textContent = ""; cap.append(text("strong", "", CAPTION[m][0]), document.createTextNode(CAPTION[m][1].charAt(0).toUpperCase() + CAPTION[m][1].slice(1))); };
      btns.forEach((b) => b.addEventListener("click", () => { auto = false; pick(b.dataset.m); })); pick("A");
      new IntersectionObserver((es, o) => { if (!es[0].isIntersecting) return; o.disconnect(); if (matchMedia("(prefers-reduced-motion: reduce)").matches) { pick("C"); return; } setTimeout(() => auto && pick("B"), 2600); setTimeout(() => auto && pick("C"), 5200); }, { threshold: .5 }).observe(box);
    } else {
      const btns = $$(".seg button", root), out = root.querySelector(".scn");
      const pick = (i) => { btns.forEach((b, k) => b.setAttribute("aria-pressed", String(k === i))); active = SCN[i][2]; setMode("C"); out.classList.remove("swap"); void out.offsetWidth; out.textContent = ""; const q = text("q", "", SCN[i][1]); const acts = document.createElement("div"); acts.className = "acts"; SCN[i][2].forEach((a) => acts.appendChild(text("span", "tag hot", a))); out.append(q, acts, kv([["Output focus", SCN[i][3]]])); out.classList.add("swap"); };
      btns.forEach((b, i) => b.addEventListener("click", () => pick(i))); pick(0);
    }
  });

  /* 22 live prototype */
  const live = document.getElementById("live");
  $$("[data-live]").forEach((b) => b.addEventListener("click", () => { live.querySelector("iframe").src = b.dataset.live; live.querySelector(".t").textContent = b.dataset.title; live.classList.add("on"); live.querySelector("button").focus(); }));
  const shut = () => { live.classList.remove("on"); live.querySelector("iframe").removeAttribute("src"); };
  live.querySelector("button").addEventListener("click", shut); addEventListener("keydown", (e) => { if (e.key === "Escape" && live.classList.contains("on")) shut(); });
})();
