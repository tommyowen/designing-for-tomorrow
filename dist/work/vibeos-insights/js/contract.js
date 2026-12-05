/* VIBE Hub — data contract.
   Everything the hub shows is derived from the events below. Nothing here holds prompt or
   output text: the hub is presence + telemetry only, no inputs retained.
   Plain script (no modules) so the files open straight from disk. */
(function(){
const V = window.Vibe = window.Vibe || {};

/** The five steps every build is made of. `decisive` is the default; a participant can change it. */
V.STEPS = [
  {id:'ingest', label:'Ingest', decisive:false},
  {id:'enrich', label:'Enrich', decisive:false},
  {id:'assess', label:'Assess', decisive:true},
  {id:'decide', label:'Decide', decisive:true},
  {id:'act',    label:'Act',    decisive:false},
];

/** Price per million tokens, Anthropic list price (Oct 2026). */
V.MODELS = {
  haiku:  {label:'Haiku',  id:'claude-haiku-5-5',  inPerM:0.10, outPerM:0.50},
  sonnet: {label:'Sonnet', id:'claude-sonnet-5-5', inPerM:2.00, outPerM:10.00},
  opus:   {label:'Opus',   id:'claude-opus-5-5',   inPerM:4.00, outPerM:20.00},
};
V.MODEL_ORDER = ['haiku','sonnet','opus'];

/** How far a build may act without a person. */
V.AUTONOMY = {
  shadow:    {label:'Shadow',    hint:'Watches, never acts'},
  recommend: {label:'Recommend', hint:'Suggests, a person approves'},
  auto:      {label:'Auto',      hint:'Acts on its own'},
};
V.AUTONOMY_ORDER = ['shadow','recommend','auto'];

/** Yearly projection. Shown on screen next to every yearly number. */
V.ASSUMPTIONS = {runsPerDay:20, workDays:250};
V.RUNS_OPTIONS = [5,20,100];

/** Tokens a single run of one step uses, before any test calls are seen. */
V.STEP_TOKENS = {
  ingest:{inTok:6000, outTok:600},  enrich:{inTok:9000, outTok:1200},
  assess:{inTok:12000,outTok:1800}, decide:{inTok:8000, outTok:900},
  act:   {inTok:4000, outTok:700},
};

/** Artifacts deployed in VIBE OS. Insights always belong to one deployed artifact.
    Tasks ship with the artifact; the first is the brief that starts the build. */
V.ARTIFACTS = {
  'exchange-triage':{
    name:'Exchange alert triage', version:'v3', room:'Room A',
    goal:'Build an agent that triages suspicious mailbox alerts.',
    tasks:[
      {id:'brief', from:'Dana Ortiz',  role:'Head of Security Operations', subject:'Triage tonight’s exchange alerts', brief:true},
      {id:'ioc',   from:'Sam Patel',   role:'Threat Intelligence',         subject:'New indicators just came in'},
      {id:'board', from:'Alex Morgan', role:'Chief Risk Officer',          subject:'The board wants a one-page summary'},
      {id:'alone', from:'Dana Ortiz',  role:'Head of Security Operations', subject:'What would you let it do alone?'},
    ]},
  'close-accelerator':{
    name:'Month-end close accelerator', version:'v1', room:'Room A',
    goal:'Build an agent that finds what slows the month-end close.',
    tasks:[
      {id:'brief', from:'Jordan Lee',  role:'Finance Director', subject:'Find what slows our close', brief:true},
      {id:'late',  from:'Priya Rao',   role:'Controller',       subject:'Two entities are late again'},
      {id:'cfo',   from:'Chris Wong',  role:'CFO',              subject:'I need the top three fixes by Friday'},
      {id:'alone', from:'Jordan Lee',  role:'Finance Director', subject:'What would you let it do alone?'},
    ]},
};

/** Scenes the room screen can show. `needs` = how many laptops the scene asks for. */
V.SCENES = [
  {id:'welcome',   label:'Welcome',     needs:0},
  {id:'pulse',     label:'Live pulse',  needs:0},
  {id:'room',      label:'Every build', needs:0},
  {id:'routing',   label:'Models',      needs:0},
  {id:'autonomy',  label:'Autonomy',    needs:0},
  {id:'cost',      label:'Yearly cost', needs:0},
  {id:'spotlight', label:'Spotlight',   needs:1},
  {id:'compare',   label:'Compare',     needs:2},
  {id:'blank',     label:'Blank',       needs:0},
];

/* ---------------------------------------------------------------------------
   Inbound events (telemetry → hub). Every event has {type, laptopId, ts}.
   ts is epoch milliseconds. Anything that fails validate() is dropped and counted.

   presence        {state:'online'|'offline'}
   app.open        {app}                         an application launched
   app.focus       {app}                         an application came to the front
   app.event       {app, name}                   a named in-app action, e.g. 'build.saved'
   email.received  {taskId}                      a facilitator task landed in the inbox
   build.start     {buildId}
   build.step      {buildId, step, model, decisive}   a step was configured (or changed)
   build.autonomy  {buildId, level}
   llm.call        {buildId, step, model, inTok, outTok, trigger:'human'|'agent'}
   build.done      {buildId}

   Outbound commands (hub → telemetry service)
   task.send       {taskId, to:'all'|laptopId}
   --------------------------------------------------------------------------- */
const req = {
  'presence':['state'], 'app.open':['app'], 'app.focus':['app'], 'app.event':['app','name'],
  'email.received':['taskId'], 'build.start':['buildId'],
  'build.step':['buildId','step','model'], 'build.autonomy':['buildId','level'],
  'llm.call':['buildId','step','model','inTok','outTok'], 'build.done':['buildId'],
};
V.EVENT_TYPES = Object.keys(req);

V.validate = function(e){
  if(!e || typeof e!=='object' || !req[e.type]) return false;
  if(typeof e.laptopId!=='string' || !e.laptopId || typeof e.ts!=='number') return false;
  for(const k of req[e.type]) if(e[k]===undefined || e[k]===null || e[k]==='') return false;
  if(e.model && !V.MODELS[e.model]) return false;
  if(e.step && !V.STEPS.some(s=>s.id===e.step)) return false;
  if(e.level && !V.AUTONOMY[e.level]) return false;
  if(e.type==='presence' && !['online','offline'].includes(e.state)) return false;
  return true;
};

V.costOf = (model,inTok,outTok)=> (inTok*V.MODELS[model].inPerM + outTok*V.MODELS[model].outPerM)/1e6;
})();
