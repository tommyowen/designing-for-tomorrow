/* VIBE Hub — simulated telemetry source. DEMO ONLY.
   Implements the same interface the real source must: subscribe(fn), send(cmd), now().
   Replace with a WebSocket/SSE client that emits contract.js events and accepts task.send. */
(function(){
const V = window.Vibe;

function mulberry32(a){return function(){a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}

const H='haiku', S='sonnet', O='opus';
/* how each kind of participant tends to build */
const PERSONAS = {
  balanced: {models:[H,H,S,S,H], level:'recommend', start:[40,110],  gap:[50,110], loops:2},
  cautious: {models:[H,H,S,H,H], level:'shadow',    start:[70,150],  gap:[70,140], loops:1},
  power:    {models:[S,S,O,O,S], level:'auto',      start:[25,70],   gap:[40,90],  loops:4},
  maximal:  {models:[O,O,O,O,O], level:'auto',      start:[30,80],   gap:[45,100], loops:3},
  fast:     {models:[H,S,S,S,H], level:'recommend', start:[15,40],   gap:[30,60],  loops:2},
  stall:    {models:[H,H,S,S,H], level:'recommend', start:null,      gap:[60,120], loops:1},
  late:     {models:[H,S,S,S,H], level:'recommend', start:[30,60],   gap:[40,80],  loops:2, arrive:[360,540]},
  blip:     {models:[S,S,S,O,H], level:'auto',      start:[40,90],   gap:[50,100], loops:3, blip:true},
};
const MIX = ['balanced','power','cautious','balanced','fast','balanced','maximal','power','cautious','stall','balanced','power',
             'late','balanced','cautious','power','fast','balanced','blip','maximal','stall','cautious','power','balanced'];
const APPS = ['VIBE Builder','Outlook','Teams','Excel'];

V.createSim = function({count=24, seed=20261028, speed=10}={}){
  const rnd = mulberry32(seed);
  const r = (a,b)=> a + rnd()*(b-a);
  const ids = Array.from({length:count},(_,i)=>String(i+1).padStart(2,'0'));
  const t0 = Date.now();
  let elapsed = 0, last = performance.now(), timer = null, sp = speed;
  const q = [], subs = new Set();
  const L = new Map(ids.map((id,i)=>[id,{id, p:PERSONAS[MIX[i%MIX.length]], online:false, pending:[], build:null, step:0}]));

  const now = ()=> t0 + elapsed;
  const at = (sec, fn)=>{ q.push({t:elapsed+sec*1000, fn}); q.sort((a,b)=>a.t-b.t); };
  const emit = e => subs.forEach(f=>f(e));
  const ev = (type, l, extra)=> emit(Object.assign({type, laptopId:l.id, ts:now()}, extra));

  function online(l){
    if(l.online) return;
    l.online = true; ev('presence', l, {state:'online'}); ev('app.open', l, {app:'VIBE Builder'});
    l.pending.splice(0).forEach(t=>deliver(l,t));
    ambient(l);
  }
  function ambient(l){
    at(r(45,140), ()=>{ if(!l.online) return;
      ev('app.focus', l, {app: APPS[Math.floor(rnd()*APPS.length)]});
      if(l.build && rnd()<.35) ev('app.event', l, {app:'VIBE Builder', name: rnd()<.5?'build.saved':'build.tested'});
      ambient(l); });
  }
  function deliver(l, t){
    if(!l.online){ l.pending.push(t); return; }
    at(r(1,4), ()=>{ ev('email.received', l, {taskId:t.taskId}); ev('app.focus', l, {app:'Outlook'}); });
    at(r(12,40), ()=> ev('app.focus', l, {app:'VIBE Builder'}));
    if(t.brief && !l.build){
      const s = l.p.start || (t.direct ? [15,30] : null);
      if(s) at(r(s[0],s[1]), ()=>startBuild(l));
    } else if(t.direct && !l.build){
      at(r(15,30), ()=>startBuild(l));
    } else if(l.build){
      at(r(20,60), ()=>{ const st = V.STEPS[Math.min(l.step,5)-1] || V.STEPS[0]; calls(l, st.id, l.build.steps[st.id]||l.p.models[0], 2); });
      if(t.taskId==='wrap' && l.build.level) at(r(30,90), ()=>{
        const next = l.build.level==='auto' && rnd()<.4 ? 'recommend' : l.build.level==='shadow' && rnd()<.5 ? 'recommend' : null;
        if(next){ l.build.level = next; ev('build.autonomy', l, {buildId:l.build.id, level:next}); }
      });
    }
  }
  function startBuild(l){
    if(l.build) return;
    l.build = {id:'b'+l.id, steps:{}, level:null}; l.step = 0;
    ev('build.start', l, {buildId:l.build.id});
    nextStep(l);
  }
  function nextStep(l){
    at(r(l.p.gap[0], l.p.gap[1]), ()=>{
      if(!l.online){ nextStep(l); return; }
      const st = V.STEPS[l.step], model = l.p.models[l.step];
      const decisive = rnd()<.15 ? !st.decisive : st.decisive;
      l.build.steps[st.id] = model; l.step++;
      ev('build.step', l, {buildId:l.build.id, step:st.id, model, decisive});
      calls(l, st.id, model, l.p.loops);
      if(l.step===4){ l.build.level = l.p.level; at(r(5,20), ()=> ev('build.autonomy', l, {buildId:l.build.id, level:l.p.level})); }
      if(l.step<5) nextStep(l);
      else at(r(20,50), ()=>{ ev('build.done', l, {buildId:l.build.id}); testRuns(l); });
    });
  }
  function calls(l, step, model, loops){
    const base = V.STEP_TOKENS[step], n = 1 + Math.floor(rnd()*loops);
    for(let i=0;i<n;i++) at(3 + i*r(2,8), ()=>{
      if(!l.online) return;
      const j = r(.6,1.4), big = model==='opus' ? 1.2 : 1;
      ev('llm.call', l, {buildId:l.build.id, step, model, trigger: i===0?'human':'agent',
        inTok:Math.round(base.inTok*j), outTok:Math.round(base.outTok*j*big)});
    });
  }
  function testRuns(l){
    at(r(70,200), ()=>{ if(l.online) V.STEPS.forEach(st=>calls(l, st.id, l.build.steps[st.id], 1)); testRuns(l); });
  }

  /* opening schedule */
  ids.forEach(id=>{
    const l = L.get(id);
    at(l.p.arrive ? r(...l.p.arrive) : r(4,150), ()=>online(l));
    if(l.p.blip) at(r(900,1200), ()=>{ l.online=false; ev('presence', l, {state:'offline'}); at(r(120,240), ()=>online(l)); });
  });
  /* a few malformed events, as a real network produces */
  [600,1500,2400].forEach(t=> at(t+r(0,200), ()=> emit({type:'llm.call', laptopId:'', ts:now()})));

  function tick(){
    const t = performance.now(); elapsed += (t-last)*sp; last = t;
    while(q.length && q[0].t <= elapsed) q.shift().fn();
  }
  return {
    ids, startedAt:t0, now,
    subscribe(f){ subs.add(f); return ()=>subs.delete(f); },
    start(){ if(!timer){ last = performance.now(); timer = setInterval(tick, 100); } },
    stop(){ clearInterval(timer); timer = null; },
    setSpeed(x){ tick(); sp = x; },
    /** fast-forward in half-second steps, so follow-on events schedule as they would live */
    advance(sec){ const end = elapsed + sec*1000; while(elapsed < end){ elapsed = Math.min(end, elapsed+500); while(q.length && q[0].t <= elapsed) q.shift().fn(); } last = performance.now(); },
    /** hub → telemetry service */
    send(cmd){
      if(cmd.type!=='task.send') return;
      const sc = V.ARTIFACTS[cmd.artifact] || Object.values(V.ARTIFACTS)[0];
      const task = sc.tasks.find(t=>t.id===cmd.taskId);
      const targets = cmd.to==='all' ? ids : [cmd.to];
      targets.forEach(id=> deliver(L.get(id), {taskId:cmd.taskId, brief:!!(task&&task.brief), direct:cmd.to!=='all'}));
    },
  };
};
})();
