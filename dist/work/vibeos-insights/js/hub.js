/* VIBE OS Insights — facilitator controller.
   Data flow:  source (sim.js today, VIBE OS telemetry later) → store.apply → selectors → render
               controls → source.send (tasks) and link (room screen). */
(function(){
const V = window.Vibe, F = V.fmt, sel = V.select;
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const esc = t => String(t).replace(/[&<>"]/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const CHEV = '<svg viewBox="0 0 28 28" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M10 6l8 8-8 8"/></svg>';
const PAGES = {overview:'Overview', laptops:'Laptops', models:'Models', autonomy:'Autonomy', cost:'Cost', activity:'Activity', screen:'Room screen', tasks:'Tasks'};

const ui = {
  artifact:Object.keys(V.ARTIFACTS)[0], page:'overview', sort:{k:'id', dir:1}, feed:'all', lfilter:'all', runs:V.ASSUMPTIONS.runsPerDay,
  staged:{scene:'welcome'}, program:null, task:'brief', to:'all', toId:null, sheet:null, briefTs:null, speed:10,
  theme: document.documentElement.dataset.theme || 'dark',
  bg: (()=>{ try{ return localStorage.getItem('vibe-screen-bg') || 'ambient'; }catch(e){ return 'ambient'; } })(),
};
let sim, store, link, dirty = true, lastSample = 0, lastPush = 0, oRun = null, deployedAt = 0;
const stepsSeen = new Map();

/* ---------- primitives ---------- */
function ctaBuild(b){ const t = b.textContent.trim();
  b.innerHTML = `<span class="lbl">${esc(t)}</span><span class="ink" aria-hidden="true"><span class="ilbl"><span class="it">${esc(t)}</span><span class="chev">${CHEV}</span></span></span>`; }
function ctaLabel(b, t){ const l = b.querySelector('.lbl'); if(l.textContent===t) return; l.textContent = t; b.querySelector('.it').textContent = t; }
$$('.cta').forEach(ctaBuild);

function seg(el, value, onPick){
  const sync = ()=>{ const on = el.querySelector(`button[data-v="${el.dataset.value}"]`), th = el.querySelector('.thumb');
    el.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed', b===on));
    if(on && th){ th.style.left = on.offsetLeft+'px'; th.style.width = on.offsetWidth+'px'; } };
  el.dataset.value = value; sync();
  el.addEventListener('click', e=>{ const b = e.target.closest('button'); if(!b) return; el.dataset.value = b.dataset.v; sync(); onPick && onPick(b.dataset.v); });
  el._sync = sync; return el;
}
function tween(el, to, fmt){
  const from = el._v === undefined ? to : el._v; el._v = to;
  if(from===to){ el.textContent = fmt(to); return; }
  const t0 = performance.now(); cancelAnimationFrame(el._r);
  const step = t=>{ const p = Math.min(1,(t-t0)/500), e = 1-Math.pow(1-p,3); el.textContent = fmt(from+(to-from)*e); if(p<1) el._r = requestAnimationFrame(step); };
  el._r = requestAnimationFrame(step);
}
const set = (el, html)=>{ if(el._h!==html){ el.innerHTML = html; el._h = html; } };
const txt = (el, t)=>{ if(el.textContent!==t) el.textContent = t; };
let toastT;
function toast(msg){ $('#toastMsg').textContent = msg; $('#toast').classList.add('show'); clearTimeout(toastT); toastT = setTimeout(()=>$('#toast').classList.remove('show'), 2600); }

/* ---------- session ---------- */
function boot(){
  if(sim) sim.stop();
  sim = V.createSim({speed:ui.speed});         // ← swap for the VIBE OS telemetry source
  store = V.createStore(sim.ids);
  store.state.since = sim.startedAt; store.state.connected = true; deployedAt = sim.startedAt - 6*60000;
  sim.subscribe(e=>store.apply(e));
  store.subscribe(()=>{ dirty = true; });
  Object.assign(ui, {staged:{scene:'welcome'}, program:null, task:'brief', to:'all', toId:null, briefTs:null});
  stepsSeen.clear(); lastSample = 0; sim.start();
  if(link){ link.setProgram(null); link.setStaged(ui.staged); }
  closeSheet(); dirty = true;
}
const now = ()=> sim.now();
const art = ()=> V.ARTIFACTS[ui.artifact];
const task = id => art().tasks.find(t=>t.id===id);
const label = id => (V.SCENES.find(s=>s.id===id)||{}).label;
const lap = id => store.state.laptops.get(id);
const onAir = id => ui.program && ui.program.scene===id;
const Cap = s => s[0].toUpperCase()+s.slice(1);

function sendTask(taskId, to){
  sim.send({type:'task.send', taskId, to, artifact:ui.artifact});
  store.markSent(taskId, to, now());
  if(task(taskId).brief && to==='all' && !ui.briefTs) ui.briefTs = now();
  toast(to==='all' ? `Sent to all ${sim.ids.length} laptops` : `Sent to Laptop ${to}`);
}
function pushScene(sc){
  ui.program = sc; ui.staged = sc;
  link.setProgram(sc); link.setStaged(sc); pushData(true);
  toast(link.liveCount() ? `${label(sc.scene)} is on the room screen` : `${label(sc.scene)} is set. Open the room screen to show it.`);
  dirty = true;
}
function stage(sc){ ui.staged = sc; link.setStaged(sc); dirty = true; }
function pushData(force){
  const t = performance.now(); if(!force && t-lastPush < 500) return; lastPush = t;
  link.setData(sel.screenData(store.state, now(), ui.runs, ui.artifact));
}
function go(page){
  if(!PAGES[page]) return;
  ui.page = page;
  $$('.page').forEach(p=>{ const on = p.id==='p-'+page; p.hidden = !on; if(on){ p.classList.remove('enter'); void p.offsetWidth; p.classList.add('enter'); } });
  $$('#nav button').forEach(b=> b.dataset.page===page ? b.setAttribute('aria-current','page') : b.removeAttribute('aria-current'));
  requestAnimationFrame(()=>{ $$('.seg').forEach(s=>s._sync && s._sync()); fitFrames(); });
  scrollTo({top:0}); dirty = true;
}

/* ---------- render ---------- */
function render(){
  const s = store.state, t = now(), k = sel.kpis(s, t, ui.runs), a = art();
  if(t - lastSample >= 60000){ store.sample(t); lastSample = t; }

  /* chrome */
  set($('#crumb'), `${esc(a.name)} <b>/ ${PAGES[ui.page]}</b>`);
  txt($('#artMeta'), `${a.version} · deployed ${F.clock(deployedAt)} · ${a.room}`);
  set($('#health'), `<span class="badge"><span class="dot ok breathe"></span>Live</span>
    <span class="badge"><b>${k.online}</b>&nbsp;of ${k.total} online</span>
    <span class="badge"><b>${s.dropped}</b>&nbsp;dropped</span>
    <span class="badge">Since ${F.clock(s.since)}</span>`);
  txt($('#nLap'), `${k.online}/${k.total}`);
  const live = link.liveCount();
  $('#nScr').className = live ? 'live' : ''; txt($('#nScr'), live ? 'On' : '');
  const sentIds = new Set(s.sent.map(x=>x.taskId)); txt($('#nTask'), `${sentIds.size}/${a.tasks.length}`);
  txt($('#mirrorLbl'), ui.program ? `On the room screen: ${label(ui.program.scene)}` : 'Nothing on the room screen yet');
  $$('[data-show]').forEach(b=>{ const on = onAir(b.dataset.show); b.disabled = on; ctaLabel(b, on ? 'On the room screen' : 'Show on room screen'); });

  ({overview:rOverview, laptops:rLaptops, models:rModels, autonomy:rAutonomy, cost:rCost, activity:rFeed, screen:rScreen, tasks:rTasks})[ui.page](s, t, k);
  if(ui.page!=='overview') rTiles(s, t, true);   // keep step counts current for the pulse
  if(ui.sheet) rSheet(s, t);
  pushData(false);
}

function rOverview(s, t, k){
  const st = sel.story(s, t, ui.runs);
  txt($('#oHead'), st.head);
  const ul = $('#oLines'), keys = st.lines.map(l=>l.k);
  [...ul.children].forEach(li=>{ if(!keys.includes(li.dataset.k)) li.remove(); });
  st.lines.forEach((l,i)=>{ let li = ul.querySelector(`[data-k="${l.k}"]`);
    if(!li){ li = document.createElement('li'); li.dataset.k = l.k; li.className = 'new'; }
    if(ul.children[i]!==li) ul.insertBefore(li, ul.children[i] || null);
    txt(li, l.t); });
  const cta = !s.sent.some(x=>x.taskId==='brief') ? {label:'Send the brief', run:()=>sendTask('brief','all')}
    : !onAir('pulse') ? {label:'Show the pulse on screen', run:()=>pushScene({scene:'pulse'})}
    : {label:'Show every build on screen', run:()=>pushScene({scene:'room'})};
  ctaLabel($('#oCta'), cta.label); oRun = cta.run;
  set($('#nudges'), sel.nudges(s, t, ui.briefTs, ui.runs).map(n=>`<li><button data-open="${n.id}"><span class="dot"></span>${esc(n.text)}<span class="dim">Open</span></button></li>`).join(''));

  tween($('#kB'), k.started, F.int); txt($('#kBt'), ` / ${k.total}`);
  txt($('#kBs'), k.done ? `${k.done} complete` : 'None complete yet');
  tween($('#kS'), k.steps, F.int); txt($('#kSt'), ` / ${k.total*5}`);
  txt($('#kSs'), k.started ? `${(k.steps/k.started).toFixed(1)} of 5 per build` : 'Five steps per build');
  tween($('#kC'), k.calls, F.int); txt($('#kCs'), `${F.tok(k.inTok)} in · ${F.tok(k.outTok)} out`);
  tween($('#kSp'), k.cost, F.usd); txt($('#kSps'), `Since ${F.clock(s.since)}`);
  if(k.yearly.rows.length){ tween($('#kY'), k.yearly.median, F.usd); txt($('#kYs'), `Median · ${F.usd(k.yearly.low.cost)} to ${F.usd(k.yearly.high.cost)}`); }
  else { $('#kY').textContent = '–'; $('#kY')._v = undefined; txt($('#kYs'), 'Needs 3 steps set'); }
  rTiles(s, t, false);
}

function rTiles(s, t, quiet){
  const box = $('#tiles');
  for(const l of s.laptops.values()){
    const n0 = stepsSeen.get(l.id), n1 = sel.stepsDone(l); stepsSeen.set(l.id, n1);
    if(quiet) continue;
    let el = box.querySelector(`[data-tile="${l.id}"]`);
    if(!el){ el = document.createElement('button'); el.className = 'tile'; el.dataset.tile = l.id; el.dataset.open = l.id; box.appendChild(el); }
    const st = sel.status(l, t), n = sel.stepsDone(l), steps = l.build ? l.build.steps : {};
    const h = `<span class="top"><span>${l.id}</span><span class="dot ${st==='online'?'ok':st==='offline'?'bad':''}"></span></span>
      <span class="cells">${V.STEPS.map(x=>{ const c = steps[x.id]; return `<i${c?` style="background:var(--m-${c.model})"`:''}></i>`; }).join('')}</span>
      <span class="s">${!l.build ? (st==='offline'?'Offline':'Not started') : l.build.done ? 'Finished' : n+' of 5 steps'}</span>`;
    set(el, h); el.classList.toggle('off', st==='offline');
    if(n0!==undefined && n1 > n0){ el.classList.remove('ping'); void el.offsetWidth; el.classList.add('ping'); }
  }
}

function rowOf(l, t){
  const st = sel.status(l, t), steps = l.build ? l.build.steps : {}, n = sel.stepsDone(l);
  const cells = V.STEPS.map(x=>{ const c = steps[x.id]; return `<i${c?` class="${c.decisive?'d':''}" style="background:var(--m-${c.model})"`:''} title="${x.label}${c?': '+V.MODELS[c.model].label:''}"></i>`; }).join('');
  const au = l.build && l.build.autonomy;
  return `<td><b>Laptop ${l.id}</b></td>
    <td><span class="st"><span class="dot ${st==='online'?'ok':st==='offline'?'bad':''}"></span>${Cap(st)}</span></td>
    <td class="muted">${l.app ? esc(l.app) : '–'}</td>
    <td><span class="pipe-s"><span class="cells">${cells}</span><span>${l.build ? n+'/5' : 'Not started'}</span></span></td>
    <td>${au ? `<span class="chip"><i style="background:var(--a-${au})"></i>${V.AUTONOMY[au].label}</span>` : '<span class="dim">–</span>'}</td>
    <td class="r">${F.int(l.calls)}</td>
    <td class="r muted">${l.calls ? F.tok(l.inTok)+' · '+F.tok(l.outTok) : '–'}</td>
    <td class="r">${n>=3 ? F.usd(sel.yearly(l, ui.runs).cost) : '<span class="dim">–</span>'}</td>
    <td class="go">›</td>`;
}
function rLaptops(s, t, k){
  const ls = [...s.laptops.values()], off = ls.filter(l=>sel.status(l,t)==='offline').length, idle = ls.filter(l=>!l.build && sel.status(l,t)!=='offline').length;
  txt($('#lHead'), `${k.online} of ${k.total} online, ${k.started} building.`);
  txt($('#lSub'), [off ? `${off} offline.` : 'Nobody is offline.', s.sent.length && idle ? `${idle} haven’t started.` : '', 'Open a laptop to see its build.'].filter(Boolean).join(' '));
  const key = {id:l=>+l.id, build:l=>sel.stepsDone(l)+(l.build&&l.build.done?.5:0), calls:l=>l.calls, year:l=>sel.stepsDone(l)>=3?sel.yearly(l,ui.runs).cost:-1}[ui.sort.k];
  ls.sort((a,b)=>(key(a)-key(b))*ui.sort.dir || (+a.id - +b.id));
  const need = l=> sel.status(l,t)!=='online' || (s.sent.length && !l.build);
  const show = {all:()=>true, need, building:l=>l.build && !l.build.done, done:l=>l.build && l.build.done}[ui.lfilter];
  $$('#lFilter button').forEach(b=>{ const f = {all:()=>true, need, building:l=>l.build && !l.build.done, done:l=>l.build && l.build.done}[b.dataset.v]; const em = b.querySelector('em'); if(em) txt(em, String(ls.filter(f).length)); });
  $('#lFilter')._sync && $('#lFilter')._sync();
  const tb = $('#rows');
  ls.forEach(l=>{
    let tr = tb.querySelector(`tr[data-id="${l.id}"]`);
    if(!tr){ tr = document.createElement('tr'); tr.dataset.id = l.id; }
    const h = rowOf(l, t), sig = `${sel.status(l,t)}|${sel.stepsDone(l)}|${l.build&&l.build.autonomy}|${l.build&&l.build.done}`;
    if(tr._h!==h){ tr.innerHTML = h; tr._h = h; }
    if(tr._sig!==undefined && tr._sig!==sig){ tr.classList.remove('flash'); void tr.offsetWidth; tr.classList.add('flash'); }
    tr._sig = sig;
    tr.hidden = !show(l);
    tb.appendChild(tr);
  });
  $$('.tbl th button').forEach(b=>{ b.dataset.sort===ui.sort.k ? b.setAttribute('aria-sort', ui.sort.dir>0?'ascending':'descending') : b.removeAttribute('aria-sort'); });
}

function topModel(x){ return x.n ? V.MODEL_ORDER.reduce((a,m)=> x.models[m] > x.models[a] ? m : a, 'haiku') : null; }
function rModels(s){
  const r = sel.routing(s), agent = [...s.laptops.values()].reduce((x,l)=>x+l.agentCalls,0), share = s.totals.calls ? Math.round(agent/s.totals.calls*100) : 0;
  const as = topModel(r[2]), de = topModel(r[3]);
  txt($('#mHead'), !as ? 'No steps are set yet.' : as===de ? `Most builds trust ${V.MODELS[as].label} with the decisive steps.` : `Most builds use ${V.MODELS[as].label} to assess and ${V.MODELS[de].label} to decide.`);
  txt($('#mSub'), s.totals.calls ? `${share}% of model calls came from agents looping on their own, not from people.` : 'Model choices appear here as each step is set.');
  set($('#mBody'), `<div class="grid2">
    <section class="card"><div class="card-h"><h2 class="t-title">Models per step</h2><span class="t-caption">Builds that set each step</span></div><div class="card-b">
      ${r.map(x=>`<div class="mrow"><span class="lab">${x.step.label}${x.n && x.decisive*2>=x.n?'<em>Decisive</em>':''}</span>
        <div class="stack">${V.MODEL_ORDER.map(m=>`<span style="flex-grow:${x.models[m]};background:var(--m-${m})" title="${V.MODELS[m].label}: ${x.models[m]}"></span>`).join('')}</div>
        <span class="n">${x.n} builds</span></div>`).join('')}
      <div class="legend" style="margin-top:var(--s4)">${V.MODEL_ORDER.map(m=>`<span><i style="background:var(--m-${m})"></i>${V.MODELS[m].label}</span>`).join('')}</div>
    </div></section>
    <div class="col">
    <section class="card"><div class="card-h"><h2 class="t-title">Calls and spend by model</h2><span class="t-caption">${F.int(s.totals.calls)} calls</span></div><div class="card-b">
      ${V.MODEL_ORDER.map(m=>{ const b = s.byModel[m], p = s.totals.calls ? b.calls/s.totals.calls*100 : 0; return `<div class="brow"><span class="lab"><i style="background:var(--m-${m})"></i>${V.MODELS[m].label}</span>
        <div class="bar"><span style="width:${p}%;background:var(--m-${m})"></span></div><span class="n">${F.int(b.calls)}</span><b>${F.usd(b.cost)}</b></div>`; }).join('')}
    </div></section>
    <section class="card"><div class="card-h"><h2 class="t-title">Who made the calls</h2></div><div class="card-b">
      <div class="big sm"><b>${share}%</b><span>by agents looping on their own</span></div>
      <div class="stack" style="height:14px"><span style="flex-grow:${100-share};background:var(--m-haiku)"></span><span style="flex-grow:${share};background:var(--accent)"></span></div>
      <div class="legend" style="margin-top:var(--s3)"><span><i style="background:var(--m-haiku)"></i>People · ${F.int(s.totals.calls-agent)}</span><span><i style="background:var(--accent)"></i>Agents · ${F.int(agent)}</span></div>
    </div></section></div></div>`);
}

function rAutonomy(s){
  const a = sel.autonomy(s), c = a.counts, tot = c.shadow+c.recommend+c.auto;
  txt($('#aHead'), !tot ? 'No build has chosen how far it may act.' : c.auto ? `${c.auto} ${c.auto===1?'build acts':'builds act'} on ${c.auto===1?'its':'their'} own.` : 'Every build waits for a person.');
  txt($('#aSub'), tot ? `${c.recommend} recommend and wait for approval. ${c.shadow} only watch.${a.unset?` ${a.unset} haven’t chosen.`:''}` : 'Autonomy is usually set after the decide step.');
  const ids = lv => [...s.laptops.values()].filter(l=>l.build && l.build.autonomy===lv).map(l=>l.id);
  set($('#aBody'), `<section class="card"><div class="card-h"><h2 class="t-title">How far builds may act</h2><span class="t-caption">${tot} of ${s.laptops.size} chosen</span></div><div class="card-b">
      ${V.AUTONOMY_ORDER.map(lv=>{ const l = ids(lv); return `<div class="arow"><span><span class="t-label">${V.AUTONOMY[lv].label}</span><span class="t-caption">${V.AUTONOMY[lv].hint}</span></span>
        <div class="amain"><div class="bar"><span style="width:${tot?c[lv]/tot*100:0}%;background:var(--a-${lv})"></span></div>
        <div class="who">${l.map(id=>`<button data-open="${id}">Laptop ${id}</button>`).join('') || '<span class="t-caption">None yet</span>'}</div></div><b>${c[lv]}</b></div>`; }).join('')}
    </div></section>`);
}

function rCost(s, t, k){
  const y = k.yearly, max = y.high ? y.high.cost : 1;
  txt($('#cHead'), y.rows.length ? `A typical build would cost ${F.usd(y.median)} a year.` : 'Yearly cost appears once builds have three steps.');
  txt($('#cSub'), y.rows.length>1 ? `Cheapest is Laptop ${y.low.id} at ${F.usd(y.low.cost)}. Most expensive is Laptop ${y.high.id} at ${F.usd(y.high.cost)}.` : `${F.usd(s.totals.cost)} spent in this session so far.`);
  set($('#cMain'), y.rows.length ? `<div class="big"><b>${F.usd(y.median)}</b><span>median of ${y.rows.length} builds, ${F.tok(y.medianTok)} tokens</span></div>
    <div class="strip"><div class="axis"></div>${(ln=>y.rows.map((r,i)=>`<span class="pt ${r===y.high?'hi':r===y.low?'lo':''}" style="left:${r.cost/max*100}%;top:${12+ln[i]*15}px" title="Laptop ${r.id}: ${F.usd(r.cost)}"></span>`).join(''))(sel.lanes(y.rows,max,2.2))}
      <span class="tag" style="left:0"><b>${F.usd(y.low.cost)}</b> cheapest</span><span class="tag rt" style="left:100%"><b>${F.usd(y.high.cost)}</b> most expensive</span></div>`
    : `<p class="muted" style="margin:var(--s4) 0">No build has three steps set yet.</p>`);
  txt($('#cAssume'), `${ui.runs} runs a day, ${V.ASSUMPTIONS.workDays} working days, list prices. Tokens per step come from each build’s own test calls.`);
  const opusN = l => Object.values(l.build.steps).filter(c=>c.model==='opus').length;
  set($('#cTop'), [...y.rows].reverse().slice(0,5).map(r=>{ const l = lap(r.id); return `<li data-open="${r.id}"><div><b>Laptop ${r.id}</b><br><span>${opusN(l)} of ${sel.stepsDone(l)} steps on Opus${l.build.autonomy?' · '+V.AUTONOMY[l.build.autonomy].label:''}</span></div><b>${F.usd(r.cost)}</b></li>`; }).join('') || '<li class="dim">None yet</li>');
  const ser = s.series.concat([{ts:t, cost:s.totals.cost}]), cmax = Math.max(...ser.map(p=>p.cost), .01), t0 = ser[0].ts, tw = Math.max(t - t0, 1);
  const pts = ser.map(p=>[((p.ts-t0)/tw*300).toFixed(1), (70-p.cost/cmax*64).toFixed(1)]);
  $('#cPath').setAttribute('d', pts.map((p,i)=>`${i?'L':'M'}${p[0]},${p[1]}`).join(' '));
  $('#cArea').setAttribute('d', pts.map((p,i)=>`${i?'L':'M'}${p[0]},${p[1]}`).join(' ')+` L300,72 L0,72 Z`);
  txt($('#cSpent'), `${F.usd(s.totals.cost)} · ${F.int(s.totals.calls)} calls`);
}

const FEED = {apps:['presence','app.open','app.focus','app.event'], builds:['build.start','build.step','build.autonomy','build.done'], models:['llm.call'], tasks:['email.received']};
function rFeed(s){
  txt($('#fSub'), `${F.int(s.received)} events since ${F.clock(s.since)}. ${s.dropped} dropped as invalid.`);
  const rows = s.feed.filter(e=>ui.feed==='all' || FEED[ui.feed].includes(e.type)).slice(0,100);
  set($('#feed'), rows.map(e=>`<li><span class="tm">${F.clock(e.ts)}</span><span class="who" data-open="${e.laptopId}">Laptop ${e.laptopId}</span><span class="ty mono">${e.type}</span>
    <span class="dt">${esc(e.type==='email.received' ? (task(e.detail)||{}).subject || e.detail : e.detail)}</span></li>`).join('') || '<li class="dim">Nothing yet</li>');
}

function candidates(s){ return [...s.laptops.values()].filter(l=>l.build).map(l=>l.id); }
function rScreen(s){
  const live = link.liveCount(), same = V.sameScene(ui.staged, ui.program);
  txt($('#sHead'), ui.program ? `${label(ui.program.scene)} is on the room screen.` : 'Nothing is on the room screen yet.');
  txt($('#sSub'), live ? 'The room screen is open. Choose a scene, check the preview, then put it on.' : 'Open the room screen and drag it to the projector. It goes full screen with F.');
  $('#pv').classList.toggle('live', same); $('#pv').classList.toggle('staged', !same);
  txt($('#pvTag'), same ? 'On screen' : 'Preview'); $('#pvTag').classList.toggle('accent', same);
  set($('#scenes'), V.SCENES.map(sc=>`<button data-scene="${sc.id}" aria-pressed="${ui.staged.scene===sc.id}" class="${onAir(sc.id)?'onair':''}">${sc.label}</button>`).join(''));
  const need = (V.SCENES.find(x=>x.id===ui.staged.scene)||{}).needs || 0, ids = candidates(s);
  $('#pick').hidden = !need;
  if(need){
    const opts = cur => ids.map(id=>`<option value="${id}"${id===cur?' selected':''}>Laptop ${id}</option>`).join('') || '<option value="">No builds yet</option>';
    set($('#pick'), Array.from({length:need},(_,i)=>`<label class="select"><select data-slot="${i}" aria-label="Laptop ${i+1}">${opts((ui.staged.ids||[])[i])}</select></label>`).join(need>1?'<span>and</span>':''));
  }
  const ready = !need || ((ui.staged.ids||[]).filter(Boolean).length===need);
  $('#push').disabled = same || !ready;
  ctaLabel($('#push'), same ? 'On screen now' : !ready ? 'Pick a build first' : `Put ${label(ui.staged.scene).toLowerCase()} on screen`);
}
function rTasks(s){
  const a = art(), sentIds = new Set(s.sent.map(x=>x.taskId));
  txt($('#tSub'), `${a.tasks.length} tasks ship with ${a.name} ${a.version}. ${sentIds.size} sent.`);
  set($('#tasks'), a.tasks.map(tk=>{ const sent = s.sent.filter(x=>x.taskId===tk.id), last = sent[sent.length-1];
    return `<li><button data-task="${tk.id}" aria-pressed="${ui.task===tk.id}"><span class="sj">${esc(tk.subject)}</span><span class="fr">${esc(tk.from)} · ${esc(tk.role)}</span>${last?`<span class="chip accent">Sent ${F.clock(last.ts)}</span>`:''}</button></li>`; }).join(''));
  if(!$('#toId')._h){ $('#toId').innerHTML = [...s.laptops.keys()].map(id=>`<option value="${id}">Laptop ${id}</option>`).join(''); $('#toId')._h = 1; }
  if(ui.toId) $('#toId').value = ui.toId;
  $('#toPick').hidden = ui.to!=='one';
  ctaLabel($('#send'), ui.to==='all' ? 'Send to everyone' : `Send to Laptop ${$('#toId').value}`);
  set($('#sentLog'), [...s.sent].reverse().map(x=>`<li><span>${esc(task(x.taskId).subject)}</span><span>${x.to==='all'?'Everyone':'Laptop '+x.to} · ${F.clock(x.ts)}</span></li>`).join('') || '<li class="dim">Nothing sent yet</li>');
}

/* ---------- laptop sheet ---------- */
function openSheet(id){ ui.sheet = id; $('#sheet').classList.add('on'); $('#scrim').classList.add('on'); $('#sheet').setAttribute('aria-hidden','false'); $('#sheet')._h = null; dirty = true; }
function closeSheet(){ ui.sheet = null; $('#sheet').classList.remove('on'); $('#scrim').classList.remove('on'); $('#sheet').setAttribute('aria-hidden','true'); }
function rSheet(s, t){
  const l = lap(ui.sheet); if(!l) return;
  const st = sel.status(l, t), steps = l.build ? l.build.steps : {}, n = sel.stepsDone(l), yr = sel.yearly(l, ui.runs);
  const au = l.build && l.build.autonomy, share = l.calls ? Math.round(l.agentCalls/l.calls*100) : 0;
  const mine = s.feed.filter(e=>e.laptopId===l.id).slice(0,5);
  set($('#sheet'), `<div class="sh-h"><div><p class="t-caption">${Cap(st)}${l.app?' · in '+esc(l.app):''}</p><h2 class="t-headline grad">Laptop ${l.id}</h2></div><button class="x" data-close aria-label="Close">✕</button></div>
  <div class="sh-b">
    <div><h4>Their build in ${esc(art().name)}</h4>
      <div class="mock"><div class="bar"><i></i><i></i><i></i>&nbsp;VIBE OS</div>
        <ol>${V.STEPS.map((x,i)=>{ const c = steps[x.id];
          return `<li class="${c?'':'off'}"><span class="ix">${i+1}</span><span>${x.label}${c&&c.decisive?' <span class="chip accent" style="height:20px">Decisive</span>':''}</span>${c?`<span class="chip"><i style="background:var(--m-${c.model})"></i>${V.MODELS[c.model].label}</span>`:'<span class="dim t-caption">Not set</span>'}</li>`; }).join('')}</ol>
        <div class="auto"><span>Autonomy</span>${au?`<span class="chip"><i style="background:var(--a-${au})"></i>${V.AUTONOMY[au].label}</span>`:'<span class="dim t-caption">Not set</span>'}</div>
      </div>
      <p class="t-caption" style="margin-top:var(--s2)">Rebuilt from telemetry. Not a screen capture.</p>
    </div>
    <div class="nums">
      <div><b>${F.int(l.calls)}</b><span>Model calls, ${share}% by agents</span></div>
      <div><b>${F.tok(l.inTok)} · ${F.tok(l.outTok)}</b><span>Tokens in · out</span></div>
      <div><b>${F.usd(l.cost)}</b><span>Spent so far</span></div>
      <div><b>${n>=3?F.usd(yr.cost):'–'}</b><span>${n>=3?`Per year, ${F.tok(yr.tok)} tokens`:'Per year, needs 3 steps'}</span></div>
    </div>
    <div><h4>Tasks received</h4><ul class="mini">${l.tasks.map(id=>`<li><span>${esc((task(id)||{}).subject||id)}</span></li>`).join('') || '<li class="dim">None yet</li>'}</ul></div>
    <div><h4>Latest activity</h4><ul class="mini">${mine.map(e=>`<li><span><span class="mono">${e.type}</span> ${esc(e.type==='email.received'?'':e.detail)}</span><span>${F.clock(e.ts)}</span></li>`).join('') || '<li class="dim">Nothing yet</li>'}</ul></div>
    <div class="sh-act">
      <button class="cta" data-spot="${l.id}"${l.build?'':' disabled'}>Spotlight on screen</button>
      <button class="gbtn" data-taskto="${l.id}">Send a task</button>
    </div>
  </div>`);
  $$('#sheet .cta').forEach(b=>{ if(!b.querySelector('.ink')) ctaBuild(b); });
}

/* ---------- events ---------- */
document.addEventListener('click', e=>{
  const q = s => e.target.closest(s);
  let b;
  if((b = q('[data-page]'))) return go(b.dataset.page);
  if((b = q('[data-open]'))) return openSheet(b.dataset.open);
  if((b = q('#rows tr'))) return openSheet(b.dataset.id);
  if(q('[data-close]') || e.target===$('#scrim')) return closeSheet();
  if((b = q('[data-show]'))) return pushScene({scene:b.dataset.show});
  if((b = q('[data-scene]'))){ const sc = V.SCENES.find(x=>x.id===b.dataset.scene), ids = candidates(store.state);
    const y = sel.kpis(store.state, now(), ui.runs).yearly;
    const pre = sc.needs===2 ? (y.rows.length>1 ? [y.low.id, y.high.id] : ids.slice(0,2)) : sc.needs===1 ? [ (y.high||{}).id || ids[0] ] : undefined;
    return stage(Object.assign({scene:sc.id}, pre ? {ids:pre.filter(Boolean)} : {})); }
  if((b = q('[data-task]'))){ ui.task = b.dataset.task; dirty = true; return; }
  if((b = q('[data-sort]'))){ const k = b.dataset.sort; ui.sort = {k, dir: ui.sort.k===k ? -ui.sort.dir : (k==='id'?1:-1)}; dirty = true; return; }
  if((b = q('[data-spot]'))){ closeSheet(); return pushScene({scene:'spotlight', ids:[b.dataset.spot]}); }
  if((b = q('[data-taskto]'))){ closeSheet(); ui.to = 'one'; ui.toId = b.dataset.taskto; $('#toSeg').dataset.value = 'one'; go('tasks'); $('#toSeg')._sync(); return; }
});
document.addEventListener('change', e=>{
  if(e.target.matches('#pick select')){ const ids = [...(ui.staged.ids||[])]; ids[+e.target.dataset.slot] = e.target.value; stage(Object.assign({}, ui.staged, {ids})); }
  if(e.target.id==='toId'){ ui.toId = e.target.value; dirty = true; }
  if(e.target.id==='artifact'){ ui.artifact = e.target.value; boot(); toast(`Showing insights for ${art().name}`); }
});
document.addEventListener('keydown', e=>{ if(e.key==='Escape' && ui.sheet) closeSheet(); });
$('#oCta').addEventListener('click', ()=> oRun && oRun());
$('#push').addEventListener('click', ()=> pushScene(ui.staged));
$('#send').addEventListener('click', ()=>{ sendTask(ui.task, ui.to==='all' ? 'all' : $('#toId').value); });
const openScr = ()=>{ if(!link.open()) toast('Allow pop-ups to open the room screen'); setTimeout(()=>{ dirty = true; }, 400); };
$('#openScreen').addEventListener('click', openScr); $('#openScreen2').addEventListener('click', openScr);
$('#restart').addEventListener('click', ()=>{ boot(); toast('Demo restarted'); });

/* ---------- start ---------- */
$('#artifact').innerHTML = Object.entries(V.ARTIFACTS).map(([id,a])=>`<option value="${id}">${esc(a.name)}</option>`).join('');
link = V.createLink(); link.attachPreview($('#pvFrame')); link.attachMirror($('#mirror')); link.setTheme(ui.theme); link.setBg(ui.bg);
seg($('#bgSeg'), ui.bg, v=>{ ui.bg = v; try{ localStorage.setItem('vibe-screen-bg', v); }catch(e){} link.setBg(v); toast(v==='ambient' ? 'Room screen background: ambient' : `Room screen background: ${v} gradient`); });
seg($('#theme'), ui.theme, v=>{ ui.theme = v; document.documentElement.dataset.theme = v; try{ localStorage.setItem('vibe-theme', v); }catch(e){} link.setTheme(v); });
seg($('#speed'), String(ui.speed), v=>{ ui.speed = +v; sim.setSpeed(+v); });
seg($('#feedFilter'), 'all', v=>{ ui.feed = v; dirty = true; });
seg($('#lFilter'), 'all', v=>{ ui.lfilter = v; dirty = true; });
seg($('#runsSeg'), String(ui.runs), v=>{ ui.runs = +v; dirty = true; pushData(true); });
seg($('#toSeg'), 'all', v=>{ ui.to = v==='one' ? 'one' : 'all'; if(v==='one' && !ui.toId) ui.toId = $('#toId').value; dirty = true; });
boot();
const fitFrames = ()=>{ [['#pv','#pvFrame'],['.mframe','#mirror']].forEach(([w,f])=>{ const el = $(w); if(el.clientWidth) $(f).style.transform = `scale(${el.clientWidth/1920})`; }); };
new ResizeObserver(()=>{ fitFrames(); $$('.seg').forEach(s=>s._sync && s._sync()); }).observe(document.body);
go('overview');
setInterval(()=>{ if(dirty){ dirty = false; render(); } }, 250);
setInterval(()=>{ dirty = true; }, 1000);   // clocks and idle states move even without events

/* test hook — lets a headless browser fast-forward the demo */
window.__hub = {ui, get store(){return store}, get sim(){return sim}, render, pushScene, sendTask, openSheet, stage, go};
})();
