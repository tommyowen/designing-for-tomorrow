/* VIBE Hub — store and selectors.
   apply(event) is the only way state changes. Selectors are pure and read state only,
   so the same functions can run on the server if the projection moves there. */
(function(){
const V = window.Vibe;
const IDLE_MS = 120000;   // no events for 2 minutes = idle

function blank(id){
  return {id, presence:'offline', lastTs:0, app:null, tasks:[], build:null,
          calls:0, inTok:0, outTok:0, cost:0, agentCalls:0, stepTok:{}};
}

V.createStore = function(laptopIds){
  const s = {
    since:null, connected:false, received:0, dropped:0,
    laptops:new Map(laptopIds.map(id=>[id, blank(id)])),
    feed:[], sent:[], series:[],
    totals:{calls:0, inTok:0, outTok:0, cost:0},
    byModel:Object.fromEntries(V.MODEL_ORDER.map(m=>[m,{calls:0, cost:0}])),
    version:0,
  };
  const subs = new Set();
  const FEED_MAX = 300;

  function log(e, detail){
    s.feed.unshift({ts:e.ts, laptopId:e.laptopId, type:e.type, detail});
    if(s.feed.length>FEED_MAX) s.feed.length = FEED_MAX;
  }

  function apply(e){
    s.received++;
    if(!V.validate(e) || !s.laptops.has(e.laptopId)){ s.dropped++; s.version++; notify(); return false; }
    const l = s.laptops.get(e.laptopId);
    l.lastTs = Math.max(l.lastTs, e.ts);
    switch(e.type){
      case 'presence': l.presence = e.state; log(e, e.state==='online'?'Online':'Offline'); break;
      case 'app.open': case 'app.focus': l.app = e.app; if(l.presence==='offline') l.presence='online'; log(e, e.app); break;
      case 'app.event': log(e, e.app+' · '+e.name); break;
      case 'email.received': l.tasks.push(e.taskId); log(e, e.taskId); break;
      case 'build.start': l.build = {id:e.buildId, startTs:e.ts, steps:{}, autonomy:null, done:false}; log(e, 'Build started'); break;
      case 'build.step': {
        if(!l.build) l.build = {id:e.buildId, startTs:e.ts, steps:{}, autonomy:null, done:false};
        const def = V.STEPS.find(x=>x.id===e.step);
        l.build.steps[e.step] = {model:e.model, decisive: e.decisive===undefined ? def.decisive : !!e.decisive};
        log(e, def.label+' · '+V.MODELS[e.model].label); break;
      }
      case 'build.autonomy': if(l.build){ l.build.autonomy = e.level; } log(e, V.AUTONOMY[e.level].label); break;
      case 'build.done': if(l.build) l.build.done = true; log(e, 'Build complete'); break;
      case 'llm.call': {
        const c = V.costOf(e.model, e.inTok, e.outTok);
        l.calls++; l.inTok += e.inTok; l.outTok += e.outTok; l.cost += c;
        if(e.trigger==='agent') l.agentCalls++;
        const st = l.stepTok[e.step] || (l.stepTok[e.step] = {inTok:0, outTok:0, n:0});
        st.inTok += e.inTok; st.outTok += e.outTok; st.n++;
        { const bm = s.byModel[e.model]; if(bm){ bm.calls++; bm.cost += c; } }
        s.totals.calls++; s.totals.inTok += e.inTok; s.totals.outTok += e.outTok; s.totals.cost += c;
        log(e, V.MODELS[e.model].label+' · '+V.STEPS.find(x=>x.id===e.step).label); break;
      }
    }
    s.version++; notify(); return true;
  }

  function markSent(taskId, to, ts){ s.sent.push({taskId, to, ts}); s.version++; notify(); }
  function sample(ts){ s.series.push({ts, cost:s.totals.cost, calls:s.totals.calls}); if(s.series.length>720) s.series.shift(); }
  function notify(){ subs.forEach(f=>f(s)); }

  return {state:s, apply, markSent, sample, subscribe:f=>{subs.add(f); return ()=>subs.delete(f);}};
};

/* ---------- selectors ---------- */
const sel = V.select = {};

sel.status = (l, now)=> l.presence==='offline' ? 'offline' : (now - l.lastTs > IDLE_MS ? 'idle' : 'online');

sel.stepsDone = l => l.build ? Object.keys(l.build.steps).length : 0;

/** Cost and tokens of one full run of this build, using observed tokens per call where seen. */
sel.perRun = l => {
  if(!l.build) return {cost:0, tok:0};
  let cost=0, tok=0;
  for(const [step, cfg] of Object.entries(l.build.steps)){
    const seen = l.stepTok[step];
    const t = seen && seen.n ? {inTok:seen.inTok/seen.n, outTok:seen.outTok/seen.n} : V.STEP_TOKENS[step];
    cost += V.costOf(cfg.model, t.inTok, t.outTok); tok += t.inTok + t.outTok;
  }
  return {cost, tok};
};

sel.yearly = (l, runsPerDay)=>{
  const r = sel.perRun(l), k = runsPerDay * V.ASSUMPTIONS.workDays;
  return {cost:r.cost*k, tok:r.tok*k};
};

const median = a => { if(!a.length) return 0; const b=[...a].sort((x,y)=>x-y), m=b.length>>1; return b.length%2 ? b[m] : (b[m-1]+b[m])/2; };

/** Builds with at least three steps set are the ones worth projecting. */
sel.projectable = s => [...s.laptops.values()].filter(l => sel.stepsDone(l) >= 3);

sel.yearlyDist = (s, runsPerDay)=>{
  const rows = sel.projectable(s).map(l=>({id:l.id, ...sel.yearly(l, runsPerDay)})).sort((a,b)=>a.cost-b.cost);
  return {rows, median:median(rows.map(r=>r.cost)), medianTok:median(rows.map(r=>r.tok)),
          low:rows[0]||null, high:rows[rows.length-1]||null};
};

sel.kpis = (s, now, runsPerDay)=>{
  const ls = [...s.laptops.values()];
  return {
    total: ls.length,
    online: ls.filter(l=>sel.status(l,now)!=='offline').length,
    started: ls.filter(l=>l.build).length,
    done: ls.filter(l=>l.build && l.build.done).length,
    steps: ls.reduce((a,l)=>a+sel.stepsDone(l),0),
    calls: s.totals.calls, inTok: s.totals.inTok, outTok: s.totals.outTok, cost: s.totals.cost,
    yearly: sel.yearlyDist(s, runsPerDay),
  };
};

/** Lane per point so close dots stack instead of overlapping (max 3 lanes). */
sel.lanes = (rows, max, gapPct)=>{
  const last = [-1e9,-1e9,-1e9];
  return rows.map(r=>{ const x = max ? r.cost/max*100 : 0; let ln = last.findIndex(v=>x-v>=gapPct); if(ln<0) ln = last.indexOf(Math.min(...last)); last[ln] = x; return ln; });
};

/** For each step: how many builds chose each model, and how many marked it decisive. */
sel.routing = s => V.STEPS.map(st=>{
  const m = {haiku:0, sonnet:0, opus:0}; let decisive=0, n=0;
  for(const l of s.laptops.values()){
    const c = l.build && l.build.steps[st.id]; if(!c) continue;
    m[c.model]++; n++; if(c.decisive) decisive++;
  }
  return {step:st, models:m, n, decisive};
});

sel.autonomy = s => {
  const a = {shadow:0, recommend:0, auto:0}; let unset=0;
  for(const l of s.laptops.values()) if(l.build){ l.build.autonomy ? a[l.build.autonomy]++ : unset++; }
  return {counts:a, unset};
};

/** At most two things worth the facilitator's attention, most urgent first. */
sel.nudges = (s, now, briefTs, runsPerDay)=>{
  const out = [], ls = [...s.laptops.values()];
  const off = ls.filter(l=>sel.status(l,now)==='offline');
  if(briefTs && off.length) out.push({id:off[0].id, text: off.length===1 ? `Laptop ${off[0].id} is offline.` : `${off.length} laptops are offline.`});
  if(briefTs && now - briefTs > 300000){
    const idle = ls.filter(l=>!l.build && sel.status(l,now)!=='offline');
    if(idle.length) out.push({id:idle[0].id, text: idle.length===1 ? `Laptop ${idle[0].id} hasn’t started.` : `${idle.length} laptops haven’t started.`, task:true});
  }
  const allOpus = ls.find(l=>sel.stepsDone(l)===5 && Object.values(l.build.steps).every(c=>c.model==='opus'));
  if(allOpus) out.push({id:allOpus.id, text:`Laptop ${allOpus.id} runs Opus on every step.`});
  return out.slice(0,2);
};

/** Everything the room screen needs, in one serialisable object. */
sel.screenData = (s, now, runsPerDay, artifact)=>{
  const buildsById = {}, laptops = [];
  for(const l of s.laptops.values()){
    if(l.build) buildsById[l.id] = {id:l.id, steps:l.build.steps, autonomy:l.build.autonomy, yearly:sel.yearly(l, runsPerDay).cost};
    laptops.push({id:l.id, status:sel.status(l, now), calls:l.calls, done:!!(l.build && l.build.done),
      steps:V.STEPS.map(st=>{ const c = l.build && l.build.steps[st.id]; return c ? c.model : null; })});
  }
  return {kpis:sel.kpis(s, now, runsPerDay), routing:sel.routing(s), autonomy:sel.autonomy(s), runsPerDay, artifact, buildsById, laptops,
          series:s.series.slice(-60).map(p=>p.cost).concat([s.totals.cost]), calls:s.series.slice(-40).map(p=>p.calls).concat([s.totals.calls]),
          story:sel.story(s, now, runsPerDay), now};
};

/** One plain sentence per page: what is happening right now. */
sel.story = (s, now, runsPerDay)=>{
  const k = sel.kpis(s, now, runsPerDay), r = sel.routing(s), a = sel.autonomy(s), y = k.yearly;
  const top = st => { const m = V.MODEL_ORDER.reduce((x,m)=> r[st].models[m] > r[st].models[x] ? m : x, 'haiku'); return r[st].n ? V.MODELS[m].label : null; };
  const assess = top(2), decide = top(3);
  const head = !s.sent.length
    ? (k.online===k.total ? `All ${k.total} laptops are in.` : `${k.online} of ${k.total} laptops are in.`)
    : !k.started ? 'The brief is out. Nobody has started yet.'
    : k.done===k.total ? `All ${k.total} builds are finished.`
    : `${k.started} of ${k.total} laptops are building.`;
  const lines = [];
  if(!s.sent.length) lines.push({k:'wait', t:'Nothing has been sent yet. The build starts with the brief.'});
  if(k.started) lines.push({k:'steps', t:`${k.steps} of ${k.total*5} steps are set${k.done?`, and ${k.done} builds are finished`:''}.`});
  if(assess && decide) lines.push({k:'models', t: assess===decide ? `Most builds trust ${assess} with the decisive steps.` : `Most builds use ${assess} to assess and ${decide} to decide.`});
  if(a.counts.auto) lines.push({k:'auto', t: a.counts.auto===1 ? '1 build acts on its own.' : `${a.counts.auto} builds act on their own.`});
  if(y.rows.length) lines.push({k:'cost', t:`A typical build would cost ${V.fmt.usd(y.median)} a year.`});
  return {head, lines:lines.slice(0,3)};
};

/* ---------- formatting ---------- */
const f = V.fmt = {};
f.int = n => Math.round(n).toLocaleString('en-US');
f.tok = n => n>=1e9 ? (n/1e9).toFixed(1)+'B' : n>=1e6 ? (n/1e6).toFixed(1)+'M' : n>=1e3 ? (n/1e3).toFixed(n>=1e4?0:1)+'k' : String(Math.round(n));
f.usd = n => n>=1000 ? '$'+(n/1000).toFixed(n>=1e4?0:1)+'k' : n>=100 ? '$'+Math.round(n) : '$'+n.toFixed(2);
f.clock = ts => { const d=new Date(ts); return String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0'); };
f.ago = (ts, now) => { const m=Math.floor((now-ts)/60000); return m<1 ? 'just now' : m+' min ago'; };
})();
