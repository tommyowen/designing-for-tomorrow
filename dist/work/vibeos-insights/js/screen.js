/* VIBE OS Room Screen — renders whatever the hub sends. Holds no state of its own.
   Each scene mounts once and returns an update(d) function, so live data animates in place
   (gauges sweep, cells pop, flows reroute) instead of the scene re-entering. */
(function(){
const V = window.Vibe, F = V.fmt;
const role = new URLSearchParams(location.search).get('role') || 'live';
const $ = s => document.querySelector(s);
const esc = t => String(t).replace(/[&<>"]/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
document.documentElement.classList.add(role);
let current = null, data = null, key = null, layer = null, update = null;

/* ---------- 16:9 stage ---------- */
function fit(){ const k = role==='live' ? Math.min(innerWidth/1920, innerHeight/1080) : 1; $('#stage').style.transform = `translate(-50%,-50%) scale(${k})`; }
addEventListener('resize', fit); new ResizeObserver(fit).observe(document.documentElement); fit();

/* ---------- helpers ---------- */
function count(el, v, fmt){
  fmt = fmt || F.int; if(!el) return;
  const from = el._v === undefined ? 0 : el._v; el._v = v;
  if(from===v){ el.textContent = fmt(v); return; }
  const t0 = performance.now(), D = 1200; cancelAnimationFrame(el._r);
  const st = t=>{ const p = Math.min(1,(t-t0)/D), e = p>=1 ? 1 : 1-Math.pow(2,-10*p); el.textContent = fmt(from+(v-from)*e); if(p<1) el._r = requestAnimationFrame(st); };
  el._r = requestAnimationFrame(st);
}
const q = (root, s) => root.querySelector(s), qa = (root, s) => [...root.querySelectorAll(s)];
const mc = m => m ? `var(--m-${m})` : 'var(--track)';
const arc = (r, a0, a1)=>{ const p = a => [Math.cos(a)*r, Math.sin(a)*r]; const [x0,y0] = p(a0), [x1,y1] = p(a1);
  return `M${x0.toFixed(2)},${y0.toFixed(2)} A${r},${r} 0 ${a1-a0>Math.PI?1:0} 1 ${x1.toFixed(2)},${y1.toFixed(2)}`; };
const head = (eyebrow, title, lede) => `<p class="eyebrow r"><span class="dot live breathe"></span>${eyebrow}</p>
  <h2 class="h2 grad r" style="--i:1;margin-top:16px" data-h>${title||''}</h2>${lede!==undefined?`<p class="lede r" style="--i:2" data-l>${lede}</p>`:''}`;

/* ---------- scenes ---------- */
const S = {};

S.welcome = root=>{
  root.classList.add('welcome');
  const nodes = Array.from({length:24},(_,i)=>{ const a = i/24*Math.PI*2 - Math.PI/2, x = 360+Math.cos(a)*300, y = 360+Math.sin(a)*300;
    return `<circle class="halo" data-h="${i}" cx="${x}" cy="${y}" r="13"/><circle class="node" data-n="${i}" cx="${x}" cy="${y}" r="13"/>`; }).join('');
  root.innerHTML = `<div class="copy"><p class="eyebrow r"><span class="dot live breathe"></span>Live in VIBE OS</p>
      <h1 class="h1 grad r" style="--i:1" data-goal></h1><p class="lede r" style="--i:2" data-name></p></div>
    <div class="const r" style="--i:3"><svg viewBox="0 0 720 720"><circle class="orbit" cx="360" cy="360" r="300"/><circle class="orbit2" cx="360" cy="360" r="236"/><g class="spin">${nodes}</g></svg>
      <div class="core"><b class="num" data-c>0</b><span data-of></span></div></div>`;
  const was = [];
  return d=>{
    const a = V.ARTIFACTS[d.artifact];
    q(root,'[data-goal]').textContent = a.goal; q(root,'[data-name]').textContent = `${a.name} ${a.version}`;
    count(q(root,'[data-c]'), d.kpis.online); q(root,'[data-of]').textContent = `of ${d.kpis.total} laptops connected`;
    d.laptops.forEach((l,i)=>{ const n = q(root,`[data-n="${i}"]`); if(!n) return; const on = l.status!=='offline';
      n.classList.toggle('on', on && !l.steps.some(Boolean)); n.classList.toggle('built', on && l.steps.some(Boolean));
      if(on && !was[i]){ const h = q(root,`[data-h="${i}"]`); h.classList.remove('go'); void h.getBoundingClientRect(); h.classList.add('go'); }
      was[i] = on; });
  };
};

S.pulse = root=>{
  const C = 2*Math.PI*130;
  root.innerHTML = head('The room, live','','') + `<div class="quad">
    <div class="inst glass r" style="--i:2"><span class="cap">Builds started</span>
      <div class="gwrap gauge"><svg viewBox="0 0 300 300" style="transform:rotate(-90deg)"><circle class="trk" cx="150" cy="150" r="130"/><circle class="val" cx="150" cy="150" r="130" stroke-dasharray="${C}" stroke-dashoffset="${C}"/></svg>
        <span class="v num"><span data-b>0</span><small data-bt></small></span></div><span class="cap" data-bs></span></div>
    <div class="inst glass r" style="--i:3"><span class="cap">Steps set</span><span class="v num" data-s>0</span>
      <div class="cells24">${Array.from({length:120},()=>'<i></i>').join('')}</div></div>
    <div class="inst glass r" style="--i:4"><span class="cap">Model calls</span><span class="v num" data-c>0</span>
      <div class="bars">${Array.from({length:24},()=>'<i style="height:4px"></i>').join('')}</div></div>
    <div class="inst glass r" style="--i:5"><span class="cap">Spent so far</span><span class="v num" data-sp>$0</span>
      <svg class="area" viewBox="0 0 330 200" preserveAspectRatio="none" style="width:100%;height:200px"><defs><linearGradient id="gArea" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#fd5108" stop-opacity=".45"/><stop offset="1" stop-color="#fd5108" stop-opacity="0"/></linearGradient></defs><path class="f"/><path class="l draw"/></svg></div>
  </div>`;
  const cells = qa(root,'.cells24 i'), bars = qa(root,'.bars i'), prev = [];
  return d=>{
    const k = d.kpis;
    q(root,'[data-h]').textContent = d.story.head; q(root,'[data-l]').textContent = (d.story.lines[0]||{}).t || '';
    count(q(root,'[data-b]'), k.started); q(root,'[data-bt]').textContent = ` / ${k.total}`;
    q(root,'[data-bs]').textContent = k.done ? `${k.done} finished` : 'None finished yet';
    q(root,'.gauge .val').style.strokeDashoffset = C*(1 - (k.total ? k.started/k.total : 0));
    count(q(root,'[data-s]'), k.steps);
    d.laptops.forEach((l,i)=> l.steps.forEach((m,j)=>{ const c = cells[i*5+j]; if(!c) return; const key = i*5+j;
      if(m && prev[key]!==m){ c.style.background = mc(m); c.classList.remove('pop'); void c.offsetWidth; c.classList.add('pop'); } prev[key] = m; }));
    count(q(root,'[data-c]'), k.calls);
    const cs = d.calls, deltas = cs.slice(1).map((v,i)=>Math.max(0, v-cs[i])).slice(-24), dm = Math.max(1, ...deltas);
    bars.forEach((b,i)=>{ const v = deltas[deltas.length-24+i]; b.style.height = (v===undefined ? 4 : 4 + v/dm*196)+'px'; });
    count(q(root,'[data-sp]'), k.cost, F.usd);
    const ser = d.series, sm = Math.max(.01, ...ser), n = Math.max(1, ser.length-1);
    const pts = ser.map((v,i)=>`${(i/n*330).toFixed(1)},${(196 - v/sm*180).toFixed(1)}`);
    q(root,'.area .l').setAttribute('d', 'M'+pts.join(' L')); q(root,'.area .f').setAttribute('d', 'M'+pts.join(' L')+' L330,200 L0,200 Z');
  };
};

S.room = root=>{
  const gap = .16, seg = (Math.PI*2)/5;
  root.innerHTML = head('Every build','Every build, live','') + `<div class="ring24">${Array.from({length:24},(_,i)=>`<div class="lap glass r" style="--i:${2+Math.floor(i/8)}" data-lap="${i}">
    <svg viewBox="-66 -66 132 132">${Array.from({length:5},(_,j)=>`<path class="seg5" d="${arc(52, j*seg - Math.PI/2 + gap/2, (j+1)*seg - Math.PI/2 - gap/2)}"/>`).join('')}</svg>
    <b></b><span></span></div>`).join('')}</div>`;
  const seen = [];
  return d=>{
    const k = d.kpis; q(root,'[data-l]').textContent = `${k.started} building · ${k.done} finished · ${k.steps} of ${k.total*5} steps set`;
    d.laptops.forEach((l,i)=>{ const el = q(root,`[data-lap="${i}"]`); if(!el) return;
      qa(el,'.seg5').forEach((p,j)=> p.style.stroke = mc(l.steps[j]));
      el.querySelector('b').textContent = l.id;
      el.querySelector('span').textContent = l.status==='offline' ? 'Offline' : l.done ? 'Finished' : l.steps.some(Boolean) ? `${l.steps.filter(Boolean).length} of 5` : 'Not started';
      el.classList.toggle('off', l.status==='offline'); el.classList.toggle('done', l.done);
      const n = l.steps.filter(Boolean).length;
      if(seen[i]!==undefined && n > seen[i]){ el.classList.remove('ping'); void el.offsetWidth; el.classList.add('ping'); } seen[i] = n; });
  };
};

S.routing = root=>{
  const W = 1680, X1 = 300, X2 = 1360, NW = 22, H = 600, G = 22;
  root.innerHTML = head('Models','Where the room put its models','') + `<div class="flow r" style="--i:3"><svg viewBox="0 0 ${W} 640"><g data-ribs></g><g data-streams></g><g data-nodes></g><g data-labels></g></svg></div>`;
  const ribs = q(root,'[data-ribs]'), streams = q(root,'[data-streams]'), nodes = q(root,'[data-nodes]'), labels = q(root,'[data-labels]');
  const NS = 'http://www.w3.org/2000/svg';
  const el = (g, tag, id, cls)=>{ let e = g.querySelector(`[data-id="${id}"]`); if(!e){ e = document.createElementNS(NS, tag); e.dataset.id = id; if(cls) e.setAttribute('class', cls); g.appendChild(e); } return e; };
  return d=>{
    const r = d.routing, N = r.reduce((a,x)=>a+x.n,0);
    const tot = Object.fromEntries(V.MODEL_ORDER.map(m=>[m, r.reduce((a,x)=>a+x.models[m],0)]));
    const k = N ? (H - G*4)/N : 0;
    const top = topOf(r);
    q(root,'[data-l]').textContent = !N ? 'Model choices flow in as each step is set.' : top;
    /* left (steps) and right (models) node positions */
    let y = 20; const L = r.map(x=>{ const o = {y, h:Math.max(2, x.n*k)}; y += o.h + G; return o; });
    const gR = N ? (H - N*k)/(V.MODEL_ORDER.length-1) : (H-6)/2;
    y = 20; const R = {}; V.MODEL_ORDER.forEach(m=>{ R[m] = {y, h:Math.max(2, tot[m]*k)}; y += R[m].h + gR; });
    const lOff = L.map(o=>o.y), rOff = Object.fromEntries(V.MODEL_ORDER.map(m=>[m, R[m].y]));
    r.forEach((x,i)=> V.MODEL_ORDER.forEach(m=>{
      const h = x.models[m]*k, y1 = lOff[i], y2 = rOff[m]; lOff[i] += h; rOff[m] += h;
      const xm = (X1+NW+X2)/2, a = X1+NW, b = X2;
      const p = h>0 ? `M${a},${y1} C${xm},${y1} ${xm},${y2} ${b},${y2} L${b},${y2+h} C${xm},${y2+h} ${xm},${y1+h} ${a},${y1+h} Z` : `M${a},${y1} C${xm},${y1} ${xm},${y2} ${b},${y2} L${b},${y2} C${xm},${y2} ${xm},${y1} ${a},${y1} Z`;
      const rb = el(ribs,'path',`${i}${m}`,'rib'); rb.style.d = `path("${p}")`; rb.style.fill = mc(m);
      const c1 = y1+h/2, c2 = y2+h/2, sp = el(streams,'path',`${i}${m}`,'stream');
      sp.style.d = `path("M${a},${c1} C${xm},${c1} ${xm},${c2} ${b},${c2}")`; sp.style.stroke = mc(m); sp.style.strokeWidth = h>0 ? Math.max(3, Math.min(9, h*.35)) : 0;
      sp.style.animationDuration = (2.8 - Math.min(1.6, h/60)) + 's';
    }));
    r.forEach((x,i)=>{ const n = el(nodes,'rect',`l${i}`,'fnode'); n.setAttribute('x', X1); n.setAttribute('width', NW); n.style.y = L[i].y+'px'; n.style.height = L[i].h+'px'; n.style.fill = 'var(--fg)';
      const t = el(labels,'text',`lt${i}`,'flab'); t.setAttribute('x', X1-28); t.setAttribute('text-anchor','end'); t.setAttribute('y', 0); t.style.transform = `translateY(${L[i].y+L[i].h/2+4}px)`; t.textContent = x.step.label;
      const s = el(labels,'text',`ls${i}`, x.n && x.decisive*2>=x.n ? 'fdec' : 'fsub'); s.setAttribute('x', X1-28); s.setAttribute('text-anchor','end'); s.style.transform = `translateY(${L[i].y+L[i].h/2+34}px)`;
      s.setAttribute('class', x.n && x.decisive*2>=x.n ? 'fdec' : 'fsub'); s.textContent = x.n && x.decisive*2>=x.n ? 'Decisive' : `${x.n} builds`; });
    V.MODEL_ORDER.forEach(m=>{ const n = el(nodes,'rect',`r${m}`,'fnode'); n.setAttribute('x', X2); n.setAttribute('width', NW); n.style.y = R[m].y+'px'; n.style.height = R[m].h+'px'; n.style.fill = mc(m);
      const t = el(labels,'text',`rt${m}`,'flab'); t.setAttribute('x', X2+NW+28); t.style.transform = `translateY(${R[m].y+R[m].h/2+4}px)`; t.textContent = V.MODELS[m].label;
      const s = el(labels,'text',`rs${m}`,'fsub'); s.setAttribute('x', X2+NW+28); s.style.transform = `translateY(${R[m].y+R[m].h/2+34}px)`; s.textContent = N ? `${Math.round(tot[m]/N*100)}% of steps` : '–'; });
  };
};
function topOf(r){
  const top = x => x.n ? V.MODEL_ORDER.reduce((a,m)=> x.models[m] > x.models[a] ? m : a, 'haiku') : null;
  const as = top(r[2]), de = top(r[3]);
  if(!as) return 'Model choices flow in as each step is set.';
  return as===de ? `Most builds trust ${V.MODELS[as].label} with the decisive steps.` : `Most builds use ${V.MODELS[as].label} to assess and ${V.MODELS[de].label} to decide.`;
}

S.autonomy = root=>{
  root.classList.add('auto');
  const C = 2*Math.PI*250;
  root.innerHTML = `<div class="donut r" style="--i:1"><svg viewBox="0 0 640 640"><circle cx="320" cy="320" r="250" style="stroke:var(--track)"/>
      ${V.AUTONOMY_ORDER.map(lv=>`<circle data-seg="${lv}" cx="320" cy="320" r="250" style="stroke:var(--a-${lv})" stroke-dasharray="0 ${C}"/>`).join('')}</svg>
      <div class="core"><b class="num" data-c>0</b><span data-cs></span></div></div>
    <div class="lvls"><div class="r" style="--i:0">${head('Autonomy','How far the room lets agents act')}</div>
      ${[...V.AUTONOMY_ORDER].reverse().map((lv,i)=>`<div class="lv r" style="--i:${i+2}"><b class="num" data-lv="${lv}">0</b><div><strong>${V.AUTONOMY[lv].label}</strong><span>${V.AUTONOMY[lv].hint}</span><div class="dots" data-dots="${lv}"></div></div></div>`).join('')}</div>`;
  return d=>{
    const c = d.autonomy.counts, tot = c.shadow+c.recommend+c.auto; let off = 0;
    V.AUTONOMY_ORDER.forEach(lv=>{ const len = tot ? c[lv]/tot*C : 0, s = q(root,`[data-seg="${lv}"]`);
      s.setAttribute('stroke-dasharray', `${Math.max(0,len-6)} ${C}`); s.setAttribute('stroke-dashoffset', -off); off += len;
      count(q(root,`[data-lv="${lv}"]`), c[lv]);
      const dots = q(root,`[data-dots="${lv}"]`); if(dots.children.length!==c[lv]) dots.innerHTML = Array.from({length:c[lv]},(_,i)=>`<i style="background:var(--a-${lv});animation-delay:${i*40}ms"></i>`).join(''); });
    count(q(root,'[data-c]'), c.auto); q(root,'[data-cs]').textContent = tot ? (c.auto===1 ? 'build acts on its own' : 'builds act on their own') : 'Not chosen yet';
  };
};

S.cost = root=>{
  const W = 1680;
  root.innerHTML = head('Yearly cost','') + `<div class="costhead r" style="--i:2"><b class="num" data-m>$0</b><span data-ms></span></div>
    <div class="swarm r" style="--i:3"><div class="axis"></div><div data-ticks></div><div data-pts></div><div class="med" data-med><span>Median</span></div><div data-labs></div></div>
    <p class="cap r" style="--i:4" data-as></p>`;
  return d=>{
    const y = d.kpis.yearly, rows = y.rows;
    q(root,'[data-h]').textContent = rows.length ? 'What one build would cost a year' : 'Yearly cost appears once builds have three steps';
    if(!rows.length){ q(root,'[data-m]').textContent = '–'; q(root,'.swarm').style.opacity = .3; return; }
    q(root,'.swarm').style.opacity = 1;
    const max = y.high.cost || 1, ln = V.select.lanes(rows, max, 2.4);
    count(q(root,'[data-m]'), y.median, F.usd);
    q(root,'[data-ms]').textContent = `median per build, ${F.tok(y.medianTok)} tokens a year, across ${rows.length} builds`;
    q(root,'[data-ticks]').innerHTML = [0,.25,.5,.75,1].map(f=>`<span class="tick" style="left:${f*W}px">${F.usd(f*max)}</span>`).join('');
    const pts = q(root,'[data-pts]');
    rows.forEach((r,i)=>{ let p = pts.querySelector(`[data-id="${r.id}"]`);
      if(!p){ p = document.createElement('span'); p.dataset.id = r.id; p.style.animationDelay = (i*60)+'ms'; pts.appendChild(p); }
      p.className = 'pt' + (r===y.high ? ' hi' : r===y.low ? ' lo' : '');
      p.style.left = (r.cost/max*W)+'px'; p.style.top = (242 - ln[i]*40)+'px'; });
    q(root,'[data-med]').style.left = (y.median/max*W)+'px';
    q(root,'[data-labs]').innerHTML = `<span class="lab" style="left:${Math.max(90, y.low.cost/max*W)}px"><b>${F.usd(y.low.cost)}</b>Cheapest · Laptop ${y.low.id}</span>`+
      (rows.length>1 ? `<span class="lab" style="left:${Math.min(W-130, W)}px"><b>${F.usd(y.high.cost)}</b>Most expensive · Laptop ${y.high.id}</span>` : '');
    q(root,'[data-as]').textContent = `${d.runsPerDay} runs a day, ${V.ASSUMPTIONS.workDays} working days, list prices.`;
  };
};

function pipe(b, small){
  return `<div class="pipe">${V.STEPS.map((st,i)=>{ const c = b.steps[st.id], nxt = V.STEPS[i+1] && b.steps[V.STEPS[i+1].id];
    const node = c ? `<div class="pnode glass" style="--mc:var(--m-${c.model})"><span class="k">${i+1} · ${st.label}</span><b>${V.MODELS[c.model].label}</b><em>${c.decisive?'Decisive':'&nbsp;'}</em></div>`
                   : `<div class="pnode glass empty"><span class="k">${i+1} · ${st.label}</span><b>Not set</b><em>&nbsp;</em></div>`;
    const link = i<4 ? `<div class="link"><svg viewBox="0 0 76 30" preserveAspectRatio="none"><line x1="0" y1="15" x2="76" y2="15" style="stroke:${nxt?mc(nxt.model):'var(--track)'};${nxt?'':'animation:none;stroke-dasharray:none;stroke-width:2'}"/></svg></div>` : '';
    return node + link; }).join('')}</div>`;
}
S.spotlight = (root, d0, ids)=>{
  root.classList.add('spot');
  root.innerHTML = head('Spotlight', `Laptop ${ids[0]}’s build`) + `<div class="r" style="--i:2;margin-top:auto" data-p></div>
    <div class="spotmeta r" style="--i:3"><span class="chipl" data-a></span><div class="yr" style="text-align:right"><b class="num" data-y>$0</b><span>per year at ${d0.runsPerDay} runs a day</span></div></div>`;
  return d=>{
    const b = d.buildsById[ids[0]]; if(!b) return;
    const h = pipe(b); const p = q(root,'[data-p]'); if(p._h!==h){ p.innerHTML = h; p._h = h; }
    q(root,'[data-a]').innerHTML = b.autonomy ? `<i style="background:var(--a-${b.autonomy})"></i>${V.AUTONOMY[b.autonomy].label} · ${V.AUTONOMY[b.autonomy].hint}` : 'Autonomy not set yet';
    count(q(root,'[data-y]'), b.yearly, F.usd);
  };
};
S.compare = (root, d0, ids)=>{
  root.innerHTML = head('Compare','Same artifact, two builds') + `<div class="cmp">${ids.map((id,i)=>`<div class="cmprow r" style="--i:${i+2}"><div><h3>Laptop ${id}</h3><div data-p="${i}"></div></div>
      <div class="cbar"><span class="cap" data-a="${i}"></span><b class="num" data-y="${i}">$0</b><div class="track"><i data-w="${i}" style="width:0"></i></div></div></div>`).join('')}
    <p class="verdict r" style="--i:4" data-v></p></div>`;
  return d=>{
    const bs = ids.map(id=>d.buildsById[id]); if(bs.some(x=>!x)) return;
    const max = Math.max(...bs.map(b=>b.yearly), .01);
    bs.forEach((b,i)=>{ const h = pipe(b), p = q(root,`[data-p="${i}"]`); if(p._h!==h){ p.innerHTML = h; p._h = h; }
      q(root,`[data-a="${i}"]`).textContent = (b.autonomy ? V.AUTONOMY[b.autonomy].label : 'Autonomy not set') + ' · per year';
      count(q(root,`[data-y="${i}"]`), b.yearly, F.usd);
      const w = q(root,`[data-w="${i}"]`); w.style.width = (b.yearly/max*100)+'%'; w.style.background = b.yearly===max ? 'var(--accent)' : 'var(--m-haiku)'; });
    const [a,b] = bs, lo = a.yearly<=b.yearly ? a : b, hi = lo===a ? b : a, x = lo.yearly ? hi.yearly/lo.yearly : 0;
    q(root,'[data-v]').innerHTML = x>=1.1 ? `Laptop ${hi.id} would cost <b>${x.toFixed(1)}×</b> more a year than Laptop ${lo.id}.` : 'They would cost about the same to run.';
  };
};
S.blank = root=>{ root.innerHTML = `<div class="blank"><img class="logo lg-dark" src="assets/pwc-logo-dark.svg" alt="PwC"><img class="logo lg-light" src="assets/pwc-logo-light.svg" alt="PwC"></div>`; return ()=>{}; };

/* ---------- scene switching: blur the old one out, the new one in ---------- */
function render(){
  if(!data) return;
  const program = current || {scene:'blank'};   // connected but nothing pushed yet: logo only
  $('#wait').classList.add('gone');
  const a = V.ARTIFACTS[data.artifact];
  $('#art').textContent = program.scene==='blank' ? '' : `${a.name} ${a.version}`;
  $('#room').textContent = a.room; $('#clock').textContent = F.clock(data.now);
  const ids = program.ids || [], k = program.scene + '|' + ids.join(',');
  if(k!==key){
    if(ids.some(id=>!data.buildsById[id])) return;          // wait until the builds exist
    key = k;
    if(layer){ const old = layer; old.classList.remove('in'); old.classList.add('out'); setTimeout(()=>old.remove(), 700); }
    layer = document.createElement('div'); layer.className = 'scene in';
    $('#scenes').appendChild(layer);
    update = (S[program.scene] || S.blank)(layer, data, ids);
  }
  update(data);
}

/* ---------- background: 'ambient' (CSS bloom + embers) or a Gnomon gradient preset ---------- */
let hubTheme = document.documentElement.dataset.theme, bg = 'ambient', grad;
function applyTone(){
  const p = V.GRADIENTS[bg];
  document.documentElement.dataset.theme = grad && p ? p.tone : hubTheme;   // a light gradient needs dark type, and vice versa
}
function applyBg(next){
  bg = V.GRADIENTS[next] ? next : 'ambient';
  if(bg!=='ambient' && grad===undefined){
    try{ grad = V.createGradient($('#gl'), {maxScale: role==='live' ? 1 : role==='preview' ? .5 : .25}); }catch(e){ console.warn('Gradient unavailable', e); grad = null; }
  }
  const on = bg!=='ambient' && !!grad;
  if(on){ grad.setConfig(V.GRADIENTS[bg].config); grad.start(); } else if(grad) grad.stop();
  document.documentElement.classList.toggle('bg-gradient', on);
  applyTone();
}

function onMsg(m){
  if(!m || m.src!=='vibe-hub') return;
  if(m.theme){ hubTheme = m.theme; applyTone(); }
  if(m.bg) applyBg(m.bg);
  if(m.kind==='program'){ current = m.scene; render(); }
  if(m.kind==='data'){ data = m.data; render(); }
}
addEventListener('message', e=> onMsg(e.data));
let bc = null; try{ if(role==='live' && 'BroadcastChannel' in window) bc = new BroadcastChannel('vibe-room-a'); }catch(e){}
if(bc) bc.onmessage = e=> onMsg(e.data);
const hello = {src:'vibe-screen', kind:'hello', role};
const host = window.opener || (window.parent!==window ? window.parent : null);
if(host) try{ host.postMessage(hello,'*'); }catch(e){}
if(bc) bc.postMessage(hello);

/* ---------- full screen, idle cursor ---------- */
if(role==='live'){
  let idleT;
  const wake = ()=>{ document.body.classList.add('awake'); document.body.classList.remove('idle'); clearTimeout(idleT);
    idleT = setTimeout(()=>{ document.body.classList.remove('awake'); if(document.fullscreenElement) document.body.classList.add('idle'); }, 2500); };
  const toggle = ()=> document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen().catch(()=>{});
  addEventListener('mousemove', wake); addEventListener('dblclick', toggle);
  addEventListener('keydown', e=>{ if(e.key==='f' || e.key==='F') toggle(); wake(); });
  $('#fs').addEventListener('click', toggle);
  document.addEventListener('fullscreenchange', ()=>{ $('#fs span').textContent = document.fullscreenElement ? 'Exit full screen' : 'Full screen'; });
  wake();

  /* embers: slow orange motes drifting up through the bloom */
  const cv = $('#embers'), cx = cv.getContext('2d'); let W, H, P = [];
  const size = ()=>{ const r = devicePixelRatio||1; W = cv.width = innerWidth*r; H = cv.height = innerHeight*r; };
  size(); addEventListener('resize', size);
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  for(let i=0;i<70;i++) P.push({x:Math.random(), y:Math.random(), r:.6+Math.random()*1.8, v:.00012+Math.random()*.0004, t:Math.random()*6});
  const tick = ()=>{ cx.clearRect(0,0,W,H); if(bg!=='ambient' && grad){ requestAnimationFrame(tick); return; }
    const light = document.documentElement.dataset.theme==='light', r = devicePixelRatio||1;
    P.forEach(p=>{ if(!reduce){ p.y -= p.v; p.t += .02; } if(p.y<-.02){ p.y = 1.02; p.x = Math.random(); }
      const a = (light?.25:.55) * (.5+.5*Math.sin(p.t));
      cx.beginPath(); cx.arc(p.x*W + Math.sin(p.t*.7)*8*r, p.y*H, p.r*r, 0, Math.PI*2); cx.fillStyle = `rgba(253,81,8,${a.toFixed(3)})`; cx.fill(); });
    requestAnimationFrame(tick); };
  tick();
}
})();
