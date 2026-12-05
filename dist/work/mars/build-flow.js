/* Vibe Mars: the agent build flow.
   Colony → problem → Frame, Delegate, Equip, Model, Checkpoints, Limits → robot → review → launch.
   One build record (S.spec) is the single source of truth: the screens write to it, the canvas is drawn from it,
   and the server runs it. The browser only proposes; the server re-checks everything before it runs. */
(function () {
'use strict';
const ONLINE = /^https?:$/.test(location.protocol);
const $ = id => document.getElementById(id);
const V = () => window.VIBE || {};
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = n => Number(n).toLocaleString('en-US');
const ss = { get(k, d) { try { const v = sessionStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } },
  set(k, v) { try { sessionStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode: ownership lasts for this page only */ } } };
const OWNER = ss.get('vibe.owner', null) || (() => { const v = crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2) + Date.now().toString(36); ss.set('vibe.owner', v); return v; })();
const MINE = new Set(ss.get('vibe.mine', []));
const X_SVG = '<svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M2 2l8 8M10 2l-8 8" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>';
const EFFORT = { light: 'Light', medium: 'Medium', complex: 'Complex Build' };
const KIND = { rule: 'A rule hands this one to you.',
  'check-fails': 'A quick yes/no check before it acts. Any “no” comes to you.',
  'before-action': 'It asks before every one of these.' };
const STATE = { starting: 'Getting ready', working: 'Working', waiting_on_you: 'Waiting on you', done: 'Finished', failed: 'Stopped by an error', stopped: 'Stopped' };
const PHASES = ['Colony', 'Problem', 'Build', 'Robot', 'Deploy'];
// [[term]] or [[term|shown as]] becomes a tap-to-define word, so every bit of jargon is explained where it appears.
const STAGES = [
  { id: 'colony', phase: 'Colony', title: 'Where will your agent work?', why: 'Each colony has its own problems. Pick the one closest to your world.', scene: true },
  { id: 'useCase', phase: 'Problem', title: 'Which problem will it take on?', why: 'Start with a problem people feel. The technology can wait.', scene: true },
  { id: 'frame', phase: 'Build', stage: 'Frame', title: 'What’s the job?', why: 'An [[agent]] can’t tell when it’s finished unless you tell it.' },
  { id: 'delegate', phase: 'Build', stage: 'Delegate', title: 'Who does what?', why: 'Hand over the tasks. Keep the judgement calls.' },
  { id: 'equip', phase: 'Build', stage: 'Instruct', title: 'What can it use?', why: 'It can only act with the [[tool|tools]] you give it, and only knows what you let it read.' },
  { id: 'model', phase: 'Build', stage: 'Instruct', title: 'How hard should it think?', why: 'Deeper thinking is slower and costs more. Routine work rarely needs it.' },
  { id: 'checkpoints', phase: 'Build', stage: 'Govern', title: 'How much can it decide on its own?', why: 'This is where you stay in charge. A [[checkpoint]] really pauses it until you decide.' },
  { id: 'never', phase: 'Build', stage: 'Govern', title: 'What should it never do?', why: 'A [[guardrail|hard limit]] the system enforces beats one you only ask for.' },
  { id: 'robot', phase: 'Robot', title: 'Make it yours', why: 'This is how you’ll spot your agent in the colony, and how everyone knows it’s yours.', scene: true },
  { id: 'review', phase: 'Deploy', title: 'Ready to deploy?', why: 'If you can explain what it does in one breath, it’s ready.' }];
const TERM = { agent: 'Agent', tool: 'Tool', knowledge: 'Knowledge', instructions: 'Instructions', model: 'Model', checkpoint: 'Checkpoint',
  escalation: 'Escalation', check: 'Confidence check', guardrail: 'Hard limit', handoff: 'Handoff' };
// The one dial that matters most: how much it does before asking you.
const AUTONOMY = [
  { id: 'ask', label: 'Check with me first', line: 'It asks before every risky step.' },
  { id: 'balanced', label: 'Ask when it matters', line: 'It asks about big or uncertain calls.' },
  { id: 'act', label: 'Act, then tell me', line: 'It never stops. You see what it did afterwards.' }];
const NODE_STAGE = { trigger: 'frame', agent: 'frame', outcome: 'frame', you: 'delegate', kb: 'equip', tool: 'equip', gate: 'checkpoints' };
const S = { mode: 'guided', i: 0, max: 0, colony: null, spec: null, canvasOpen: false, cat: null, rt: null, layout: {}, sel: null,
  edges: [], scale: 1, runs: new Map(), approvals: new Map(), runSel: null, err: '', runErr: '', def: null };
const ix = id => STAGES.findIndex(s => s.id === id);

async function api(path, body) {
  const r = await fetch(path, body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ owner: OWNER, ...body }) } : { cache: 'no-store' });
  const d = await r.json().catch(() => ({})); if (!r.ok) throw new Error(d.error || `Request failed (${r.status})`); return d; }

/* ---------- The build record ---------- */
const bpOf = sp => S.cat.blueprints[sp.useCase];
function freshSpec(uc) {
  const bp = S.cat.blueprints[uc.id];
  return { colony: uc.colony, useCase: uc.id, mission: { goal: bp.mission.goal, doneWhen: [...bp.mission.doneWhen], measure: bp.mission.measure },
    owners: Object.fromEntries(bp.tasks.map(t => [t.id, t.owner])), tools: bp.tools.filter(t => t.default && t.kind !== 'handoff').map(t => t.id),
    knowledge: bp.knowledge.filter(k => k.default).map(k => k.id), instructions: { ...bp.instructions },
    models: Object.fromEntries(Object.entries(bp.models).map(([k, m]) => [k, m.id])),
    checkpoints: bp.checkpoints.filter(c => c.default).map(c => c.id),
    ruleValues: Object.fromEntries(bp.checkpoints.filter(c => c.rule).map(c => [c.id, c.rule.value])),
    never: bp.never.filter(n => n.default).map(n => n.id), robot: { name: bp.names[0], color: S.cat.palette[0] },
    autonomy: 'balanced', target: bp.target ? bp.target.value : null, houseRule: '', voice: S.cat.voices[0].id, greeting: '', move: null };
}
// A tool follows its task: give the task to another agent and the tool moves with it; keep the task yourself and the tool is gone.
const toolAgent = (sp, t) => { const o = t.task && sp.owners[t.task]; return o && o !== 'human' ? o : t.agent; };
// The same derivation the engine makes, so the canvas and the review show exactly what will run.
function effective(sp) {
  const bp = bpOf(sp), you = new Set(bp.tasks.filter(t => sp.owners[t.id] === 'human').map(t => t.id));
  const forced = new Set(bp.tasks.filter(t => t.forces && you.has(t.id)).map(t => t.forces));
  const modelOf = id => S.cat.models.find(m => m.id === sp.models[id]);
  return { bp, you, forced, team: bp.team, modelOf, model: modelOf('a1'), handoffs: bp.tools.filter(t => t.kind === 'handoff'),
    tools: bp.tools.filter(t => t.kind !== 'check' && t.kind !== 'handoff' && sp.tools.includes(t.id) && !(t.task && you.has(t.task))).map(t => ({ ...t, agent: toolAgent(sp, t) })),
    cps: bp.checkpoints.filter(c => sp.checkpoints.includes(c.id) || forced.has(c.id)), knowledge: bp.knowledge.filter(k => sp.knowledge.includes(k.id)),
    never: bp.never.filter(n => sp.never.includes(n.id)) };
}
const ucOf = sp => S.cat.useCases.find(u => u.id === sp.useCase);
const robotName = (sp, k) => (k ? `${sp.robot.name} ${k + 1}` : sp.robot.name);
// What the engine receives. It re-checks all of it.
const wire = sp => ({ colony: sp.colony, useCase: sp.useCase, mission: sp.mission, youOwn: Object.keys(sp.owners).filter(k => sp.owners[k] === 'human'),
  tools: sp.tools, knowledge: sp.knowledge, instructions: sp.instructions.a1, model: sp.models.a1, checkpoints: sp.checkpoints,
  ruleValues: sp.ruleValues, never: sp.never, robot: sp.robot, voice: sp.voice, houseRule: sp.houseRule });
// Autonomy sets the checkpoints. Fine-tuning them by hand (Builder) makes it Custom.
function autonomyCps(sp, id) { const bp = bpOf(sp), def = bp.checkpoints.filter(c => c.default).map(c => c.id);
  if (id === 'act') return []; if (id === 'ask') return [...new Set([...def, ...bp.checkpoints.filter(c => c.kind === 'before-action').map(c => c.id)])]; return def; }
const fill = (label, v) => label.replace('{v}', fmt(v));
// How many items in the practice batch a threshold would catch, so a slider shows its consequence before you deploy.
function caught(c, v) { const s = c.sample; if (!s) return null; const hit = s.values.filter(x => (s.op === '<' ? x < v : s.op === '>=' ? x >= v : x > v)).length;
  return `${hit === 0 ? 'None' : hit} of ${s.noun} would come to you.`; }
const cpLabel = (c, sp) => c.label.replace('{v}', fmt(sp.ruleValues[c.id] ?? (c.rule ? c.rule.value : 0)));
function valid(id = STAGES[S.i].id) {
  const sp = S.spec;
  switch (id) {
    case 'colony': return !!S.colony;
    case 'useCase': return !!sp;
    case 'frame': return !!sp.mission.goal.trim() && sp.mission.doneWhen.some(d => d.trim());
    case 'equip': return effective(sp).tools.length > 0;
    case 'checkpoints': return true;   // "Act, then tell me" is a real choice; the screen warns instead of blocking
    case 'robot': return !!sp.robot.name.trim();
    case 'review': return !ucOf(sp).runnable || S.rt !== 'offline';   // build-only agents stand by; runnable ones need a runtime
    default: return true;
  }
}
function changedFromDefaults(sp) {
  const d = freshSpec(ucOf(sp)), out = [], J = JSON.stringify, same = (a, b) => J([...a].sort()) === J([...b].sort());
  if (sp.mission.goal !== d.mission.goal) out.push('the goal');
  if (J(sp.mission.doneWhen.filter(Boolean)) !== J(d.mission.doneWhen)) out.push('what done looks like');
  if (sp.mission.measure !== d.mission.measure) out.push('how success is measured');
  if (J(sp.owners) !== J(d.owners)) out.push('who does what');
  if (!same(sp.tools, d.tools)) out.push('its tools');
  if (!same(sp.knowledge, d.knowledge)) out.push('what it can read');
  if (J(sp.instructions) !== J(d.instructions)) out.push('its instructions');
  if (J(sp.models) !== J(d.models)) out.push(Object.keys(sp.models).length > 1 ? 'the models' : 'the model');
  if (!same(sp.checkpoints, d.checkpoints) || J(sp.ruleValues) !== J(d.ruleValues)) out.push('where it stops for you');
  if (!same(sp.never, d.never)) out.push('its hard limits');
  if (sp.target !== d.target) out.push('the target');
  if (sp.houseRule.trim()) out.push('a rule of your own');
  if (sp.voice !== d.voice) out.push('its personality');
  return out;
}

/* ---------- Shell ---------- */
function shell() {
  if ($('bf')) return;
  const el = document.createElement('div'); el.id = 'bf'; el.hidden = true; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Build an agent');
  el.innerHTML = `<div class="bf-top panel"><div class="bf-title-bar"><span class="t">Build an agent</span></div>
    <ol class="bf-rail" id="bfRail" aria-label="Steps"></ol>
    <div class="bf-seg" role="group" aria-label="Mode"><button type="button" class="btn" data-act="mode" data-v="guided">Guided</button><button type="button" class="btn" data-act="mode" data-v="builder">Builder</button></div>
    <button class="icon" type="button" data-act="close" aria-label="Close the build">${X_SVG}</button></div>
    <section class="bf-steps panel" id="bfSteps" aria-live="polite"></section>
    <section class="bf-canvas" aria-label="Your agent, as you build it"><div class="bf-cbar"><span class="lbl" id="bfCanvasLbl"></span><div class="bf-palette" id="bfPalette"></div>
      <button type="button" class="btn" data-act="canvas" id="bfCanvasBtn" hidden>Open canvas</button></div>
      <div class="bf-view" id="bfView"><div class="bf-world" id="bfWorld"><svg class="bf-edges" id="bfEdges" aria-hidden="true"></svg></div></div></section>`;
  document.body.appendChild(el);
  el.addEventListener('click', onClick); el.addEventListener('input', onInput); el.addEventListener('change', onChange);
  $('bfView').addEventListener('pointerdown', onNodeDown);
  $('bfView').addEventListener('keydown', e => { const n = e.target.closest('.bf-node'); if (n && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); nodeClick(n.dataset.node); } });
  addEventListener('resize', () => { if (!el.hidden) fit(); });
  addEventListener('keydown', e => { if (e.key === 'Escape' && !el.hidden) close(); });
}

// Where agents run: a server (live or rehearsal) when the page is served; this device (rehearsal) when it's opened as a file.
// Either way the same engine rules apply, because both hosts run engine.js.
const RT = { kind: 'none', engine: null, es: null };
const local = (fn, ...args) => { const [code, data] = RT.engine[fn](...args); if (code !== 200) throw new Error(typeof data === 'string' ? data : data.error); return data; };
RT.launch = spec => (RT.kind === 'local' ? local('launch', spec, OWNER) : api('/api/agents', { spec }));
RT.decide = (id, decision, note) => (RT.kind === 'local' ? local('decide', id, OWNER, decision, note) : api(`/api/approvals/${id}`, { decision, note }));
RT.stop = id => (RT.kind === 'local' ? local('stop', id, OWNER) : api(`/api/agents/${id}/stop`, {}));
async function detect() {
  if (RT.kind !== 'none') return;
  if (ONLINE) { try { const [cat, st] = await Promise.all([api('/api/catalog'), api('/api/status')]); S.cat = cat; S.rt = st.mode; RT.kind = 'server'; connect(); return; } catch { /* no server: try this device */ } }
  if (window.VIBE_CATALOG && window.VIBE_ENGINE) {
    S.cat = window.VIBE_CATALOG.clientCatalog(); S.rt = 'local'; RT.kind = 'local';
    RT.engine = window.VIBE_ENGINE.createEngine({ catalog: window.VIBE_CATALOG, mode: 'rehearsal', emit: ev => setTimeout(() => handle(ev), 0),
      sleep: ms => new Promise(r => setTimeout(r, ms)), uuid: () => (crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2) + Date.now().toString(36)) });
    V().quietCrew?.();
  }
}
async function open(colony) {
  shell(); await detect();
  if (RT.kind === 'none') return offline(ONLINE ? 'down' : 'file');
  if (typeof colony === 'string' && S.cat.colonies.some(c => c.id === colony)) {
    if (S.colony !== colony) { S.colony = colony; S.spec = null; S.layout = {}; S.max = 1; }
    S.i = 1; S.max = Math.max(S.max, 1);
  }
  $('bf').hidden = false; document.body.classList.add('building'); V().deselect?.(); closeRun(); enter();
}
function close() { const bf = $('bf'); if (bf) bf.hidden = true; document.body.classList.remove('building'); V().callouts?.(null); V().clearPreview?.(); }
function offline(kind) {
  const bf = $('bf'); bf.hidden = false; bf.classList.add('scene'); bf.classList.remove('open'); document.body.classList.add('building');
  $('bfRail').innerHTML = '';
  $('bfSteps').innerHTML = '<div class="bf-scroll">' + (kind === 'file'
    ? `<div class="bf-kicker">Missing files</div><h2 class="t-title-l">Open the page from its folder</h2>
       <p class="bf-concept">The build flow needs catalog.js, engine.js and build-flow.js next to this page. Unzip the whole folder, then open mars-colony-poc.html from inside it.</p>`
    : `<div class="bf-kicker">Agent runtime</div><h2 class="t-title-l">The runtime isn’t answering</h2>
       <p class="bf-concept">Check that the server is still running, then reload the page.</p><code class="bf-code">node server.mjs --rehearsal</code>`) + '</div>'
    + '<div class="bf-nav"><span></span><button class="btn solid" type="button" data-act="close">Close</button></div>';
}

function enter() {
  const st = STAGES[S.i], bf = $('bf'); S.max = Math.max(S.max, S.i); S.err = ''; S.def = null;
  bf.classList.toggle('scene', !!st.scene); bf.classList.toggle('open', S.canvasOpen && S.mode === 'builder' && !st.scene);
  renderTop(); renderSteps(); if (!st.scene) drawCanvas(); scene(st.id);
}
function renderTop() {
  $('bfRail').innerHTML = PHASES.map(ph => {
    const idxs = STAGES.map((s, i) => (s.phase === ph ? i : -1)).filter(i => i >= 0), first = idxs[0], last = idxs[idxs.length - 1];
    const now = STAGES[S.i].phase === ph, reach = first < 2 || (S.spec && (S.mode === 'builder' || first <= S.max));
    const go = now ? S.i : Math.max(first, Math.min(last, S.mode === 'builder' ? last : S.max));
    const dots = idxs.length > 1 ? `<span class="bf-dots" aria-hidden="true">${idxs.map(i => `<i class="${i === S.i ? 'now' : i <= S.max ? 'done' : ''}"></i>`).join('')}</span>` : '';
    return `<li><button type="button" data-act="rail" data-v="${go}" class="${now ? 'now' : first <= S.max ? 'done' : ''}" ${reach ? '' : 'disabled'} ${now ? 'aria-current="step"' : ''}>${ph}${dots}</button></li>`;
  }).join('');
  for (const b of document.querySelectorAll('#bf [data-act="mode"]')) { b.classList.toggle('on', b.dataset.v === S.mode); b.setAttribute('aria-pressed', String(b.dataset.v === S.mode)); }
  const cb = $('bfCanvasBtn'); cb.hidden = S.mode !== 'builder'; cb.textContent = S.canvasOpen ? 'Close canvas' : 'Open canvas'; cb.classList.toggle('on', S.canvasOpen);
  $('bfCanvasLbl').textContent = S.mode === 'builder' && S.canvasOpen ? 'Drag parts, add or remove them' : 'Your agent, as you build it';
}

/* ---------- Screens ---------- */
const defs = s => esc(s).replace(/\[\[(\w+)(?:\|([^\]]+))?\]\]/g, (_, t, l) => `<button type="button" class="bf-def" data-act="def" data-v="${t}" aria-expanded="${S.def === t}">${l || t}</button>`);
const effortTag = u => `<span class="bf-effort"><i class="lv lv-${u.effort}" aria-hidden="true"></i>${EFFORT[u.effort]}</span>`;
const help = (id, text, f, val, max) => `<span class="bf-help" id="${id}"><span>${esc(text)}</span><span class="bf-count" data-count="${f}" aria-hidden="true">${(val || '').length}/${max}</span></span>`;
const moveOf = sp => sp.move || (S.cat.voices.find(v => v.id === sp.voice) || {}).move || 'wave';
const chips = (act, list, on) => `<div class="bf-chips">${list.map(x => `<button type="button" class="bf-chip${x === on ? ' on' : ''}" data-act="${act}" data-v="${esc(x)}">${esc(x)}</button>`).join('')}</div>`;
const BODY = {
  colony: () => S.cat.colonies.map(c => `<button type="button" class="bf-card${S.colony === c.id ? ' on' : ''}" data-act="colony" data-v="${c.id}" aria-pressed="${S.colony === c.id}">
    <span class="bf-card-t"><span class="bf-dot" style="background:${c.hex}"></span>${esc(c.name)}</span><span class="bf-card-d">${esc(c.brief)}</span>
    <span class="bf-chips">${c.problems.map(p => `<span class="bf-chip">${esc(p)}</span>`).join('')}</span></button>`).join(''),
  useCase: () => S.cat.useCases.filter(u => u.colony === S.colony).map(u => `<button type="button" class="bf-card${S.spec && S.spec.useCase === u.id ? ' on' : ''}" data-act="usecase" data-v="${u.id}" aria-pressed="${!!(S.spec && S.spec.useCase === u.id)}">
    <span class="bf-card-t">${esc(u.problem)}</span>
    <span class="bf-meta">${effortTag(u)}<span>${u.agents === 1 ? 'One agent' : u.agents + ' agents'}</span>${u.runnable ? '<span class="bf-runs">Runs today</span>' : ''}</span></button>`).join(''),
  frame: () => { const sp = S.spec, m = sp.mission, bp = bpOf(sp), b = S.mode === 'builder', t = bp.target;
    return `<label class="bf-field"><span class="bf-label">The goal</span><textarea rows="2" data-f="mission.goal">${esc(m.goal)}</textarea></label>
      <div class="bf-field"><span class="bf-label">It’s done when</span>${m.doneWhen.map((d, i) => `<input data-f="mission.doneWhen.${i}" value="${esc(d)}" aria-label="Done when, ${i + 1}">`).join('')}
        ${b && m.doneWhen.length < 5 ? '<button type="button" class="bf-chip" data-act="addDone">Add another</button>' : ''}</div>
      ${t ? `<div class="bf-decide"><span class="bf-label">How good is good enough?</span>
        <div class="bf-stepper"><button type="button" class="icon" data-act="target" data-v="-1" aria-label="Lower the target" ${sp.target <= t.min ? 'disabled' : ''}>−</button>
          <output aria-live="polite">${fmt(sp.target)}</output><button type="button" class="icon" data-act="target" data-v="1" aria-label="Raise the target" ${sp.target >= t.max ? 'disabled' : ''}>+</button></div>
        <p class="bf-impact" data-target>${esc(fill(t.label, sp.target))}.${ucOf(sp).runnable ? ' You’ll see how it did after the run.' : ''}</p></div>` : ''}
      ${b ? `<label class="bf-field"><span class="bf-label">Measured by</span><input data-f="mission.measure" value="${esc(m.measure)}"></label>` : ''}`; },
  delegate: () => { const sp = S.spec, e = effective(sp), team = e.team, roleOf = id => (team.find(a => a.id === id) || {}).role;
    const notes = e.bp.tasks.filter(t => t.ifYou && e.you.has(t.id)).map(t => `<p class="bf-note">${esc(t.ifYou)}</p>`).join('');
    if (team.length === 1) {
      const list = human => e.bp.tasks.filter(t => human === e.you.has(t.id)).map(t => `<li class="bf-task">${esc(t.label)}${t.locked
        ? `<span class="bf-hint">${human ? 'Always yours' : 'Always the agent’s'}</span>`
        : `<button type="button" class="btn" data-act="move" data-v="${t.id}">${human ? 'Hand it over' : 'Keep it'}</button>`}</li>`).join('');
      return `<div class="bf-cols"><div><span class="bf-label">Your agent</span><ul class="bf-tasks">${list(false)}</ul></div><div><span class="bf-label">You</span><ul class="bf-tasks">${list(true)}</ul></div></div>${notes}`;
    }
    const opts = t => [...team.map(a => [a.id, a.role]), ['human', 'You']].map(([v, l]) => `<option value="${v}"${sp.owners[t.id] === v ? ' selected' : ''}>${esc(l)}</option>`).join('');
    const group = owner => `<div class="bf-group"><span class="bf-label">${owner === 'human' ? 'You' : esc(roleOf(owner))}</span><ul class="bf-tasks">${e.bp.tasks.filter(t => sp.owners[t.id] === owner).map(t =>
      `<li class="bf-task">${esc(t.label)}${t.locked ? `<span class="bf-hint">${owner === 'human' ? 'Always yours' : 'Stays here'}</span>`
        : `<label class="bf-who"><span class="bf-hint">Who does it</span><select data-owner="${t.id}">${opts(t)}</select></label>`}</li>`).join('') || '<li class="bf-hint">Nothing yet</li>'}</ul></div>`;
    return `<p class="bf-lede">${team.length} agents, one job. Each does its part, then ${defs('[[handoff|hands its work]]')} to the next: ${e.handoffs.map(h => `${esc(roleOf(h.agent))} to ${esc(roleOf(h.to))}`).join(', ')}.</p>
      ${[...team.map(a => a.id), 'human'].map(group).join('')}${notes}`; },
  equip: () => { const sp = S.spec, e = effective(sp), b = S.mode === 'builder', team = e.team, multi = team.length > 1;
    const row = t => { const off = t.task && e.you.has(t.task);
      return `<label class="bf-opt"><input type="checkbox" data-list="tools" value="${t.id}" ${sp.tools.includes(t.id) && !off ? 'checked' : ''} ${off ? 'disabled' : ''}>
        <span><span class="bf-opt-t">${esc(t.label)}${t.risky ? '<span class="bf-tag">Takes action</span>' : ''}</span><span class="bf-hint">${esc(off ? 'You kept this task, so no agent can do it.' : t.desc)}</span></span></label>`; };
    const all = e.bp.tools.filter(t => t.kind !== 'check' && t.kind !== 'handoff');
    const tools = multi ? team.map(a => { const l = all.filter(t => toolAgent(sp, t) === a.id); return l.length ? `<span class="bf-sublabel">${esc(a.role)}</span>${l.map(row).join('')}` : ''; }).join('') : all.map(row).join('');
    const kbs = e.bp.knowledge.map(k => `<label class="bf-opt"><input type="checkbox" data-list="knowledge" value="${k.id}" ${sp.knowledge.includes(k.id) ? 'checked' : ''}><span><span class="bf-opt-t">${esc(k.label)}</span></span></label>`).join('');
    const instr = team.map(a => b
      ? `<label class="bf-field">${multi ? `<span class="bf-sublabel">${esc(a.role)}</span>` : ''}<textarea rows="${multi ? 4 : 6}" data-f="instructions.${a.id}" aria-label="Instructions${multi ? ', ' + esc(a.role) : ''}">${esc(sp.instructions[a.id])}</textarea></label>`
      : `<details class="bf-more"><summary>Read ${multi ? 'the ' + esc(a.role.toLowerCase()) + '’s' : 'its'} instructions</summary><p>${esc(sp.instructions[a.id])}</p></details>`).join('');
    return `<section class="bf-sec"><span class="bf-label">Tools</span>${tools}</section>
      <section class="bf-sec"><span class="bf-label">What it can read</span>${kbs}</section>
      <section class="bf-sec"><span class="bf-label">${defs('[[instructions|Instructions]]')}</span>${instr}</section>
      <div class="bf-decide"><div class="bf-field"><label class="bf-label" for="bfRule">Add a rule of your own <span class="bf-hint">Optional</span></label>
        <input id="bfRule" data-f="houseRule" maxlength="140" value="${esc(sp.houseRule)}" placeholder="${esc(e.bp.ruleHint || 'e.g. Always explain your reason in one line.')}" autocomplete="off" enterkeyhint="done" aria-describedby="bfRuleHelp">
        ${help('bfRuleHelp', 'One sentence works best.', 'houseRule', sp.houseRule, 140)}</div>
        <p class="bf-impact">It goes straight into its instructions.${S.rt === 'local' || S.rt === 'rehearsal' ? ' The rehearsal stand-in can’t read it, but a live agent will.' : ''}</p></div>`; },
  model: () => { const sp = S.spec, bp = bpOf(sp), team = bp.team, dots = n => '●'.repeat(n) + '○'.repeat(3 - n), label = id => S.cat.models.find(m => m.id === id).label;
    if (team.length === 1) return S.cat.models.map(m => `<label class="bf-card bf-model${sp.models.a1 === m.id ? ' on' : ''}"><input type="radio" name="bfModel" value="${m.id}" data-f="models.a1" ${sp.models.a1 === m.id ? 'checked' : ''}>
      <span class="bf-card-t">${esc(m.label)}${m.id === bp.models.a1.id ? '<span class="bf-rec">Recommended</span>' : ''}</span><span class="bf-card-d">${esc(m.line)}</span>
      <span class="bf-meter"><span>Speed ${dots(m.speed)}</span><span>Cost ${dots(m.cost)}</span><span class="bf-hint">${esc(m.name)}</span></span>
      ${m.id === bp.models.a1.id ? `<span class="bf-hint">${esc(bp.models.a1.why)}</span>` : ''}</label>`).join('');
    return '<p class="bf-lede">Each agent can think at a different depth. Put the deep thinking where the hard calls are.</p>' + team.map(a => { const rec = bp.models[a.id];
      return `<div class="bf-group"><span class="bf-label">${esc(a.role)}</span><span class="bf-hint">We’d pick ${esc(label(rec.id).toLowerCase())}: ${esc(rec.why.charAt(0).toLowerCase() + rec.why.slice(1))}</span>
        <div class="bf-seg2" role="radiogroup" aria-label="${esc(a.role)}">${S.cat.models.map(m => `<label class="${sp.models[a.id] === m.id ? 'on' : ''}"><input type="radio" name="bfModel-${a.id}" value="${m.id}" data-f="models.${a.id}" ${sp.models[a.id] === m.id ? 'checked' : ''}><span title="${esc(m.label)}">${esc(m.short || m.label)}</span></label>`).join('')}</div></div>`; }).join(''); },
  checkpoints: () => { const sp = S.spec, e = effective(sp), b = S.mode === 'builder', rule = e.cps.find(c => c.kind === 'rule' && c.rule);
    const dial = `<div class="bf-dial" role="radiogroup" aria-label="How much it decides on its own">${AUTONOMY.map(o => `<label class="bf-dialopt${sp.autonomy === o.id ? ' on' : ''}">
      <input type="radio" name="bfAuto" value="${o.id}" data-auto ${sp.autonomy === o.id ? 'checked' : ''}><span class="bf-dial-t">${esc(o.label)}${o.id === 'balanced' ? '<span class="bf-rec">Recommended</span>' : ''}</span><span class="bf-hint">${esc(o.line)}</span></label>`).join('')}</div>`;
    const custom = sp.autonomy === 'custom' ? '<p class="bf-hint">Custom: you’ve fine-tuned the checkpoints yourself.</p>' : '';
    const threshold = rule ? `<div class="bf-decide"><span class="bf-label" data-cplabel="${rule.id}">${esc(cpLabel(rule, sp))}</span>
      <input type="range" min="${rule.rule.min}" max="${rule.rule.max}" step="${rule.rule.step}" value="${sp.ruleValues[rule.id]}" data-rule="${rule.id}" aria-label="Escalation threshold">
      ${rule.sample ? `<p class="bf-impact" data-caught="${rule.id}">${esc(caught(rule, sp.ruleValues[rule.id]))}</p>` : ''}</div>` : '';
    const none = !e.cps.length ? '<p class="bf-warn">It won’t stop for anything. Only its hard limits hold it back. Watch what happens.</p>' : '';
    const list = e.bp.checkpoints.map(c => { const forced = e.forced.has(c.id), on = forced || sp.checkpoints.includes(c.id);
      return b ? `<label class="bf-opt"><input type="checkbox" data-list="checkpoints" value="${c.id}" ${on ? 'checked' : ''} ${forced ? 'disabled' : ''}><span><span class="bf-opt-t">${esc(cpLabel(c, sp))}</span><span class="bf-hint">${esc(KIND[c.kind])}${forced ? ' On because you kept that task.' : ''}</span></span></label>`
        : on ? `<li>${esc(cpLabel(c, sp))}</li>` : ''; }).join('');
    return dial + custom + threshold + none + (b ? `<section class="bf-sec"><span class="bf-label">Fine-tune its checkpoints</span>${list}</section>`
      : e.cps.length ? `<details class="bf-more"><summary>Where exactly it stops</summary><ul>${list}</ul></details>` : ''); },
  never: () => { const sp = S.spec, bp = bpOf(sp);
    return bp.never.map(n => `<label class="bf-opt"><input type="checkbox" data-list="never" value="${n.id}" ${sp.never.includes(n.id) ? 'checked' : ''}>
      <span><span class="bf-opt-t">${esc(n.label)}</span><span class="bf-hint">${n.guard ? 'The system blocks this, whatever it tries.' : 'It simply has no way to do this.'}</span></span></label>`).join(''); },
  robot: () => { const sp = S.spec, bp = bpOf(sp), n = bp.team.length, voice = S.cat.voices.find(v => v.id === sp.voice), noName = !sp.robot.name.trim();
    return `<div class="bf-field"><label class="bf-label" for="bfName">${n > 1 ? 'Team name' : 'Name'}</label>
        <input id="bfName" data-f="robot.name" maxlength="20" value="${esc(sp.robot.name)}" autocomplete="off" spellcheck="false" enterkeyhint="done" aria-describedby="bfNameHelp" aria-invalid="${noName}">
        ${help('bfNameHelp', 'Pick one below, or type your own.', 'robot.name', sp.robot.name, 20)}
        <span class="bf-fielderr" id="bfNameErr" ${noName ? '' : 'hidden'}>Give ${n > 1 ? 'them' : 'it'} a name to carry on.</span>
        ${chips('name', bp.names, sp.robot.name)}</div>
      <div class="bf-field"><span class="bf-label" id="bfColLbl">Colour</span><div class="bf-swatches" role="group" aria-labelledby="bfColLbl">${S.cat.palette.map(c => `<button type="button" class="bf-sw${c === sp.robot.color ? ' on' : ''}" data-act="color" data-v="${c}" style="background:${c}" aria-label="Colour ${c}" aria-pressed="${c === sp.robot.color}"></button>`).join('')}</div></div>
      <div class="bf-field"><span class="bf-label" id="bfVoiceLbl">Personality</span><span class="bf-hint">It shapes how ${n > 1 ? 'they write' : 'it writes'}, and how ${n > 1 ? 'they head' : 'it heads'} out.</span>
        <div class="bf-dial" role="radiogroup" aria-labelledby="bfVoiceLbl">${S.cat.voices.map(v => `<label class="bf-dialopt${sp.voice === v.id ? ' on' : ''}"><input type="radio" name="bfVoice" value="${v.id}" data-voice ${sp.voice === v.id ? 'checked' : ''}>
          <span class="bf-dial-t">${esc(v.label)}</span><span class="bf-hint">${esc(v.line)}</span></label>`).join('')}</div></div>
      <div class="bf-field"><span class="bf-label" id="bfMoveLbl">Walk-out move</span><span class="bf-hint">What ${n > 1 ? 'they do' : 'it does'} at the door before heading off. Tap one to see it.</span>
        <div class="bf-chips bf-chips-lg" role="group" aria-labelledby="bfMoveLbl">${(S.cat.moves || []).map(m => `<button type="button" class="bf-chip${moveOf(sp) === m.id ? ' on' : ''}" data-act="dance" data-v="${m.id}" aria-pressed="${moveOf(sp) === m.id}">${esc(m.label)}</button>`).join('')}</div></div>
      <div class="bf-field"><label class="bf-label" for="bfGreet">What does it say on the way out? <span class="bf-hint">Optional</span></label>
        <input id="bfGreet" data-f="greeting" maxlength="60" value="${esc(sp.greeting)}" placeholder="e.g. ${esc(voice.greetings[0])}" autocomplete="off" enterkeyhint="done" aria-describedby="bfGreetHelp">
        ${help('bfGreetHelp', 'Leave it blank and it says the example.', 'greeting', sp.greeting, 60)}
        <span class="bf-sublabel">Or pick one</span>${chips('greet', voice.greetings, sp.greeting)}</div>
      ${n > 1 ? `<p class="bf-hint">Your ${n} robots share the colour: ${bp.team.map((a, k) => esc(robotName(sp, k))).join(', ')}.</p>` : ''}`; },
  review: () => { const sp = S.spec, e = effective(sp), changed = changedFromDefaults(sp), uc = ucOf(sp), multi = e.team.length > 1, lower = s => s.charAt(0).toLowerCase() + s.slice(1);
    const risky = e.tools.filter(t => t.risky && !e.cps.some(c => c.tool === t.id)), auto = AUTONOMY.find(o => o.id === sp.autonomy);
    const rows = [
      ['Does', esc(sp.mission.goal)],
      [multi ? 'Team' : 'Works with', multi ? e.team.map((a, k) => `${esc(robotName(sp, k))} (${esc(lower(a.role))}, ${esc(lower(e.modelOf(a.id).label))})`).join('; ') : `${e.tools.map(t => esc(lower(t.label))).join(', ')}. Thinks ${esc(lower(e.model.label))}.`],
      ['Stops for you', e.cps.length ? e.cps.map(c => esc(lower(cpLabel(c, sp)))).join('; ') : 'Never. It acts, then tells you.'],
      ['Never', e.never.length ? e.never.map(n => esc(lower(n.label.replace(/^Never /, '')))).join('; ') : 'No hard limits.'],
      bpOf(sp).target ? ['Aims for', esc(lower(fill(bpOf(sp).target.label, sp.target)))] : null,
      sp.houseRule.trim() ? ['Your rule', esc(sp.houseRule.trim())] : null].filter(Boolean);
    return `<div class="bf-pass"><div class="bf-pass-h"><span class="bf-pass-dot" style="background:${sp.robot.color}"></span><div><div class="bf-pass-n">${esc(sp.robot.name)}</div>
        <div class="bf-hint">${esc(S.cat.colonies.find(c => c.id === sp.colony).name)} colony</div></div><span class="bf-tag bf-tag-n">${esc(auto ? auto.label : 'Custom checkpoints')}</span></div>
      <dl>${rows.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>
      <p class="bf-hint">${changed.length ? 'You changed ' + esc(changed.join(', ')) + '.' : 'You kept every default.'}</p></div>
      ${risky.map(t => `<p class="bf-warn">“${esc(t.label)}” has no checkpoint, so ${multi ? 'its agent' : 'it'} can do this without asking you.</p>`).join('')}
      ${!uc.runnable ? '<p class="bf-note">Its practice run isn’t ready yet, so it’ll head out and stand by in the colony.</p>' : S.rt === 'local' || S.rt === 'rehearsal' ? '<p class="bf-note">Rehearsal: a scripted stand-in plays the model. Your checkpoints and limits are real.</p>' : ''}
      ${S.rt === 'offline' ? '<p class="bf-warn">The runtime has no API key, so deploying is off. Ask your facilitator.</p>' : ''}
      <button type="button" class="bf-deploy" id="bfDeploy" data-act="deploy" style="--agent:${sp.robot.color}" ${valid() ? '' : 'disabled'}>Deploy ${esc(sp.robot.name)}</button>`; } };

function renderSteps() {
  const st = STAGES[S.i], last = S.i === STAGES.length - 1, a = document.activeElement, box = $('bfSteps');
  const key = a && box.contains(a) ? (a.dataset.list ? `[data-list="${a.dataset.list}"][value="${a.value}"]` : a.dataset.act ? `[data-act="${a.dataset.act}"]${a.dataset.v ? `[data-v="${a.dataset.v}"]` : ''}` : a.name ? `[name="${a.name}"][value="${a.value}"]` : null) : null;
  const prev = box.querySelector('.bf-scroll'), keep = prev && S.lastStep === st.id ? prev.scrollTop : 0; S.lastStep = st.id;
  box.innerHTML = `<div class="bf-scroll"><header class="bf-head">${st.stage ? `<span class="bf-kicker">${st.stage}</span>` : ''}<h2 class="bf-title">${esc(st.title)}</h2><p class="bf-why">${defs(st.why)}</p>
      ${S.def ? `<p class="bf-defbox" role="note"><b>${esc(TERM[S.def])}</b>${esc(S.cat.glossary[S.def])}</p>` : ''}</header>
    <div class="bf-body">${BODY[st.id]()}</div>
    ${S.err ? `<p class="bf-err" role="alert">${esc(S.err)}</p>` : ''}</div>
    <div class="bf-nav">${S.i ? '<button class="btn" type="button" data-act="back">Back</button>' : '<span></span>'}${last ? '' : `<button class="btn solid" type="button" data-act="next" id="bfNext" ${valid() ? '' : 'disabled'}>Next</button>`}</div>`;
  const sc = box.querySelector('.bf-scroll'); sc.scrollTop = keep; edge(sc); sc.addEventListener('scroll', () => edge(sc), { passive: true });
  if (key) { const n = box.querySelector(key); if (n) n.focus({ preventScroll: true }); }
}
// A hairline over the pinned footer only while there's more to scroll
const edge = sc => sc.parentElement.classList.toggle('more', sc.scrollTop + sc.clientHeight < sc.scrollHeight - 2);
const updateNext = () => { const b = $('bfNext') || $('bfDeploy'); if (b) b.disabled = !valid(); };

/* ---------- Events ---------- */
function onClick(e) {
  const b = e.target.closest('[data-act]'); if (!b || b.disabled) return;
  const v = b.dataset.v, sp = S.spec;
  switch (b.dataset.act) {
    case 'close': return close();
    case 'mode': S.mode = v; if (v === 'guided') S.canvasOpen = false; return S.cat && $('bfRail').innerHTML ? enter() : undefined;
    case 'back': if (S.i > 0) { S.i--; enter(); } return;
    case 'next': if (!valid() || S.i === STAGES.length - 1) return; S.i++; return enter();
    case 'deploy': if (valid()) deploy(); return;
    case 'def': S.def = S.def === v ? null : v; return renderSteps();
    case 'target': { const t = bpOf(sp).target; sp.target = Math.min(t.max, Math.max(t.min, sp.target + (+v) * t.step)); renderSteps(); return drawCanvas(); }
    case 'greet': sp.greeting = v; return renderSteps();
    case 'dance': sp.move = v; renderSteps(); return scene('robot', true);
    case 'rail': S.i = +v; return enter();
    case 'colony': if (S.colony !== v) { S.colony = v; S.spec = null; S.max = 0; S.layout = {}; } renderTop(); renderSteps(); return scene('colony');
    case 'usecase': if (!sp || sp.useCase !== v) { S.spec = freshSpec(S.cat.useCases.find(u => u.id === v)); S.max = 1; S.layout = {}; } renderTop(); renderSteps(); return scene('useCase');
    case 'move': sp.owners[v] = sp.owners[v] === 'human' ? 'a1' : 'human'; renderSteps(); return drawCanvas();
    case 'addDone': sp.mission.doneWhen.push(''); renderSteps(); return;
    case 'name': sp.robot.name = v; renderSteps(); return scene('robot');
    case 'color': sp.robot.color = v; renderSteps(); return scene('robot');
    case 'canvas': S.canvasOpen = !S.canvasOpen; return enter();
    case 'add': { const l = b.dataset.list; if (!sp[l].includes(v)) sp[l].push(v); renderSteps(); return drawCanvas(); }
    case 'remove': return removeNode(b.dataset.node);
  }
}
function setPath(o, path, val) { const k = path.split('.'); let t = o; for (let i = 0; i < k.length - 1; i++) t = t[k[i]]; t[k[k.length - 1]] = val; }
function onInput(e) {
  const t = e.target;
  if (t.dataset.f && t.type !== 'radio') { setPath(S.spec, t.dataset.f, t.value); updateNext(); drawSoon();
    const c = $('bfSteps').querySelector(`[data-count="${t.dataset.f}"]`); if (c && t.maxLength > 0) { c.textContent = `${t.value.length}/${t.maxLength}`; c.classList.toggle('near', t.value.length >= t.maxLength - 5); }
    if (t.dataset.f === 'robot.name') { const bad = !t.value.trim(), er = $('bfNameErr'); t.setAttribute('aria-invalid', bad); if (er) er.hidden = !bad; scene('robot'); } }
  else if (t.dataset.rule) { S.spec.ruleValues[t.dataset.rule] = +t.value;
    const c = bpOf(S.spec).checkpoints.find(x => x.id === t.dataset.rule), l = $('bfSteps').querySelector(`[data-cplabel="${t.dataset.rule}"]`), k = $('bfSteps').querySelector(`[data-caught="${t.dataset.rule}"]`);
    if (l) l.textContent = cpLabel(c, S.spec); if (k) k.textContent = caught(c, +t.value); drawSoon(); }
}
function onChange(e) {
  const t = e.target;
  if (t.dataset.owner) { S.spec.owners[t.dataset.owner] = t.value; renderSteps(); return drawCanvas(); }
  if (t.dataset.auto !== undefined && t.checked) { S.spec.autonomy = t.value; S.spec.checkpoints = autonomyCps(S.spec, t.value); renderSteps(); return drawCanvas(); }
  if (t.dataset.voice !== undefined && t.checked) { const sp = S.spec, was = S.cat.voices.find(x => x.id === sp.voice), now = S.cat.voices.find(x => x.id === t.value);
    if (was.greetings.includes(sp.greeting)) sp.greeting = '';   // a suggestion gives way to the new personality's; their own words stay
    sp.voice = t.value; renderSteps(); return scene('robot', !sp.move); }
  if (t.dataset.list) { const sp = S.spec, l = sp[t.dataset.list]; sp[t.dataset.list] = t.checked ? [...new Set([...l, t.value])] : l.filter(x => x !== t.value);
    if (t.dataset.list === 'checkpoints') { const same = id => JSON.stringify([...autonomyCps(sp, id)].sort()) === JSON.stringify([...sp.checkpoints].sort()); sp.autonomy = AUTONOMY.map(o => o.id).find(same) || 'custom'; }
    renderSteps(); drawCanvas(); }
  else if (t.type === 'radio' && t.dataset.f) { setPath(S.spec, t.dataset.f, t.value); renderSteps(); drawCanvas(); }
}
let drawT = 0; const drawSoon = () => { clearTimeout(drawT); drawT = setTimeout(drawCanvas, 220); };

/* ---------- 3D scene for each screen ---------- */
function scene(id, play) {
  const v = V();
  if (id === 'colony') { v.clearPreview?.(); v.callouts?.(null); return S.colony ? v.goColony?.(S.colony) : v.view?.('overview', 2.4); }
  if (id === 'useCase') { v.clearPreview?.(); v.goColony?.(S.colony);
    return v.callouts?.(S.cat.useCases.filter(u => u.colony === S.colony).map(u => ({ colony: u.colony, site: u.site, text: u.short, on: S.spec?.useCase === u.id }))); }
  v.callouts?.(null);
  if (id === 'robot') v.preview?.({ colony: S.spec.colony, name: S.spec.robot.name || '…', color: S.spec.robot.color, count: bpOf(S.spec).team.length, voice: S.spec.voice, move: moveOf(S.spec), play: !!play });
}

/* ---------- Canvas: drawn from the build record. Node ids are stable, so a decision animates a node in or updates it. ---------- */
function graph() {
  const sp = S.spec, e = effective(sp), at = S.mode === 'builder' ? 99 : S.i, reach = id => at >= ix(id), nodes = [], edges = [];
  const team = e.team, named = reach('robot'), aid = id => 'agent:' + id, multi = team.length > 1;
  nodes.push({ id: 'trigger', kind: 'trigger', x: 0, y: 0, w: 200, icon: '↯', title: e.bp.trigger });
  team.forEach((a, k) => nodes.push({ id: aid(a.id), kind: 'agent', x: 270, y: k * 200, w: 250, color: named ? sp.robot.color : null, icon: '◆',
    title: named ? robotName(sp, k) : a.role + ' agent', lines: !multi ? [sp.mission.goal] : named ? [a.role] : k === 0 ? [sp.mission.goal] : [],
    badges: [reach('model') && e.modelOf(a.id).label, reach('equip') && 'Instructions set', reach('never') && k === 0 && `${e.never.length} hard limit${e.never.length === 1 ? '' : 's'}`].filter(Boolean) }));
  nodes.push({ id: 'outcome', kind: 'outcome', x: 1010, y: 0, w: 230, icon: '✓', title: 'Done when', lines: [...sp.mission.doneWhen.filter(d => d.trim()).slice(0, 2), 'Measured by: ' + sp.mission.measure] });
  edges.push(['trigger', aid(team[0].id)]);
  for (const h of e.handoffs) if (reach('delegate')) edges.push([aid(h.agent), aid(h.to), 'handoff']);
  for (const a of team) if (!multi || !reach('delegate') ? a === team[0] : !e.handoffs.some(h => h.agent === a.id)) edges.push([aid(a.id), 'outcome']);
  let bottom = 150;
  if (reach('equip')) {
    e.knowledge.forEach((k, i) => { nodes.push({ id: 'kb:' + k.id, kind: 'knowledge', x: 0, y: 150 + i * 86, w: 200, icon: '¶', title: k.label, removable: true });
      for (const a of team) edges.push(['kb:' + k.id, aid(a.id), 'kb']); });
    const gates = new Map();
    if (reach('checkpoints')) for (const c of e.cps) { if (!gates.has(c.tool)) gates.set(c.tool, []); gates.get(c.tool).push(c); }
    const ordered = team.flatMap(a => e.tools.filter(t => t.agent === a.id));
    ordered.forEach((t, i) => {
      const y = 150 + i * 96, id = 'tool:' + t.id, g = gates.get(t.id); bottom = y + 96;
      nodes.push({ id, kind: 'tool', x: 790, y, w: 200, icon: t.kind === 'act' ? '→' : '⌕', title: t.label, removable: true,
        lines: [multi ? (team.find(a => a.id === t.agent) || {}).role : null, t.risky && (g || !reach('checkpoints')) ? 'Takes real action' : null].filter(Boolean),
        warn: t.risky && reach('checkpoints') && !g ? 'No checkpoint: acts without asking you' : '' });
      if (g) { const gid = 'gate:' + t.id;
        nodes.push({ id: gid, kind: 'gate', x: 560, y, w: 190, icon: '!', title: 'Stops for you', lines: g.map(c => cpLabel(c, sp)), removable: true });
        edges.push([aid(t.agent), gid, 'gate'], [gid, id, 'gate'], [gid, 'you', 'you']); }
      else edges.push([aid(t.agent), id]);
    });
  }
  if (reach('delegate')) nodes.push({ id: 'you', kind: 'you', x: 560, y: Math.max(bottom + 14, (team.length - 1) * 200 + 160, 300), w: 190, icon: 'Y', title: 'You',
    lines: e.bp.tasks.filter(t => e.you.has(t.id)).map(t => t.label).slice(0, 4) });
  const has = id => nodes.some(n => n.id === id);
  return { nodes, edges: edges.filter(([a, b]) => has(a) && has(b)) };
}
function nodeHTML(n) {
  const icon = n.color ? `<span class="ni" style="background:${n.color}"></span>` : `<span class="ni">${esc(n.icon)}</span>`;
  const rm = S.mode === 'builder' && S.canvasOpen && n.removable ? `<button type="button" class="nx" data-act="remove" data-node="${esc(n.id)}" aria-label="Remove ${esc(n.title)}">×</button>` : '';
  return `${rm}<div class="nh">${icon}<span>${esc(n.title)}</span></div>${(n.lines || []).map(l => `<div class="nl">${esc(l)}</div>`).join('')}${n.warn ? `<div class="nl risk">${esc(n.warn)}</div>` : ''}${n.badges && n.badges.length ? `<div class="nb">${n.badges.map(b => `<span>${esc(b)}</span>`).join('')}</div>` : ''}`;
}
function drawCanvas() {
  if (!S.spec || !$('bf') || $('bf').hidden || STAGES[S.i].scene) return;
  const g = graph(), world = $('bfWorld'), seen = new Set();
  for (const n of g.nodes) {
    seen.add(n.id);
    let el = world.querySelector(`.bf-node[data-node="${CSS.escape(n.id)}"]`); const html = nodeHTML(n);
    if (!el) { el = document.createElement('div'); el.className = 'bf-node k-' + n.kind + ' enter'; el.dataset.node = n.id; el.tabIndex = 0; el.setAttribute('role', 'button');
      el.innerHTML = html; el._h = html; world.appendChild(el); el.addEventListener('animationend', () => el.classList.remove('enter', 'pulse')); }
    else if (el._h !== html) { el.innerHTML = html; el._h = html; el.classList.remove('pulse'); void el.offsetWidth; el.classList.add('pulse'); }
    el.classList.toggle('sel', S.sel === n.id);
    const p = S.layout[n.id] || n; el._x = p.x; el._y = p.y; el.style.width = n.w + 'px'; el.style.transform = `translate(${p.x}px,${p.y}px)`; el.setAttribute('aria-label', n.title);
  }
  for (const el of world.querySelectorAll('.bf-node')) if (el.dataset.node && !seen.has(el.dataset.node)) { el.classList.add('leave'); el.dataset.node = ''; setTimeout(() => el.remove(), 320); }
  S.edges = g.edges; palette(); requestAnimationFrame(() => { drawEdges(); fit(); });
}
function geo(id) { const el = $('bfWorld').querySelector(`.bf-node[data-node="${CSS.escape(id)}"]`); return el && { x: el._x, y: el._y, w: el.offsetWidth, h: el.offsetHeight }; }
function drawEdges() {
  $('bfEdges').innerHTML = S.edges.map(([a, b, k]) => { const A = geo(a), B = geo(b); if (!A || !B) return '';
    if (k === 'handoff') { const skip = B.y - A.y > 260, x1 = skip ? A.x + 16 : A.x + A.w / 2, x2 = skip ? B.x + 16 : B.x + B.w / 2, y1 = A.y + A.h, y2 = B.y, c = skip ? -80 : 0;
      return `<path class="handoff" d="M${x1},${y1} C${x1 + c},${y1 + 50} ${x2 + c},${y2 - 50} ${x2},${y2}"/>`; }
    if (k === 'you') { const x1 = A.x + A.w / 2, y1 = A.y + A.h, x2 = B.x + B.w / 2, y2 = B.y; return `<path class="you" d="M${x1},${y1} C${x1},${y1 + 36} ${x2},${y2 - 36} ${x2},${y2}"/>`; }
    const x1 = A.x + A.w, y1 = A.y + 19, x2 = B.x, y2 = B.y + 19, dx = Math.max(36, (x2 - x1) / 2);
    return `<path class="${k || ''}" d="M${x1},${y1} C${x1 + dx},${y1} ${x2 - dx},${y2} ${x2},${y2}"/>`; }).join('');
}
function fit() {
  const view = $('bfView'), world = $('bfWorld'); let w = 1, h = 1;
  for (const el of world.querySelectorAll('.bf-node')) if (el.dataset.node) { w = Math.max(w, el._x + el.offsetWidth); h = Math.max(h, el._y + el.offsetHeight); }
  const pad = 28, vw = Math.max(50, view.clientWidth - pad * 2), vh = Math.max(50, view.clientHeight - pad * 2), s = Math.min(1, vw / w, vh / h);
  S.scale = s; world.style.width = w + 'px'; world.style.height = h + 'px';
  world.style.transform = `translate(${pad + Math.max(0, (vw - w * s) / 2)}px,${pad + Math.max(0, (vh - h * s) / 2)}px) scale(${s})`;
  const svg = $('bfEdges'); svg.setAttribute('width', w); svg.setAttribute('height', h); svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
}
function onNodeDown(e) {
  const el = e.target.closest('.bf-node'); if (!el || !el.dataset.node || e.target.closest('[data-act]')) return;
  const id = el.dataset.node, sx = e.clientX, sy = e.clientY, ox = el._x, oy = el._y, drag = S.mode === 'builder' && S.canvasOpen; let moved = false;
  el.setPointerCapture(e.pointerId);
  const mv = ev => { if (!drag) return; const dx = (ev.clientX - sx) / S.scale, dy = (ev.clientY - sy) / S.scale;
    if (!moved && Math.hypot(dx, dy) < 4) return; moved = true; el.style.transition = 'none';
    S.layout[id] = { x: Math.round(ox + dx), y: Math.round(oy + dy) }; el._x = S.layout[id].x; el._y = S.layout[id].y; el.style.transform = `translate(${el._x}px,${el._y}px)`; drawEdges(); };
  const up = () => { el.removeEventListener('pointermove', mv); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up); el.style.transition = '';
    if (moved) fit(); else nodeClick(id); };
  el.addEventListener('pointermove', mv); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
}
// Clicking a node opens the screen where that decision was made. Guided users can only revisit screens they've seen.
function nodeClick(id) {
  const target = ix(NODE_STAGE[id.split(':')[0]] || 'frame'); S.sel = id;
  if (S.mode === 'guided' && target > S.max) return drawCanvas();
  if (target !== S.i) { S.i = target; enter(); } else drawCanvas();
}
function removeNode(id) {
  const [k, v] = id.split(':'), sp = S.spec;
  if (k === 'tool') sp.tools = sp.tools.filter(x => x !== v);
  else if (k === 'kb') sp.knowledge = sp.knowledge.filter(x => x !== v);
  else if (k === 'gate') sp.checkpoints = sp.checkpoints.filter(c => bpOf(sp).checkpoints.find(x => x.id === c).tool !== v);
  S.sel = null; renderSteps(); drawCanvas();
}
// Builder palette: only parts the runtime can actually run for this use case. Nothing here is decorative.
function palette() {
  const el = $('bfPalette'); if (!(S.mode === 'builder' && S.canvasOpen && S.spec)) { el.innerHTML = ''; return; }
  const sp = S.spec, bp = bpOf(sp), items = [
    ...bp.tools.filter(t => t.kind !== 'check' && !sp.tools.includes(t.id)).map(t => ['tools', t.id, 'Tool: ' + t.label]),
    ...bp.knowledge.filter(k => !sp.knowledge.includes(k.id)).map(k => ['knowledge', k.id, 'Knowledge: ' + k.label]),
    ...bp.checkpoints.filter(c => !sp.checkpoints.includes(c.id)).map(c => ['checkpoints', c.id, 'Checkpoint: ' + cpLabel(c, sp)]),
    ...bp.never.filter(n => !sp.never.includes(n.id)).map(n => ['never', n.id, 'Limit: ' + n.label])];
  el.innerHTML = items.length ? items.map(([l, id, t]) => `<button type="button" class="bf-chip" data-act="add" data-list="${l}" data-v="${id}">+ ${esc(t)}</button>`).join('')
    : '<span class="lbl">Every part this use case can run is on the canvas.</span>';
}

/* ---------- Launch ---------- */
// Deploy: the build folds away, the station door opens, and your agent heads out to work.
async function deploy() {
  const sp = S.spec, uc = ucOf(sp), bp = bpOf(sp), btn = $('bfDeploy');
  if (btn) { btn.disabled = true; btn.textContent = 'Deploying…'; }
  let id = null;
  try {
    if (uc.runnable) { ({ id } = await RT.launch(wire(sp))); MINE.add(id); ss.set('vibe.mine', [...MINE]);
      S.runs.set(id, { id, name: sp.robot.name, color: sp.robot.color, colony: sp.colony, state: 'starting', note: '', log: [], measure: sp.mission.measure,
        target: bp.target ? { label: bp.target.label, value: sp.target } : null }); }
  } catch (err) { S.err = err.message; renderSteps(); return; }
  const bf = $('bf'); bf.classList.add('deploying'); V().callouts?.(null);
  const say = sp.greeting.trim() || S.cat.voices.find(v => v.id === sp.voice).greetings[0];
  V().deploy?.({ id, greeting: say, voice: sp.voice, move: moveOf(sp), standby: !uc.runnable, site: uc.site });
  setTimeout(() => { bf.hidden = true; bf.classList.remove('deploying'); document.body.classList.remove('building'); }, 600);
  const name = sp.robot.name;
  Object.assign(S, { spec: null, colony: null, i: 0, max: 0, layout: {}, sel: null, def: null });
  updateMine();
  // Let the walk-out play before any panel appears.
  setTimeout(() => (id ? openRun(id) : note(`${name} is standing by. Its practice run comes next.`)), 5800);
}
function note(text) {
  const tb = $('toasts'); if (!tb) return; const el = document.createElement('div'); el.className = 'toast panel';
  el.innerHTML = `<i class="bar" style="background:var(--ink3)"></i><div><p>${esc(text)}</p></div><span></span>`; tb.appendChild(el); setTimeout(() => el.remove(), 7000);
}

/* ---------- Run panel: what your agent is doing, and the approvals it's waiting on ---------- */
function runShell() {
  if ($('bfRun')) return;
  const el = document.createElement('aside'); el.className = 'hud panel bf-run'; el.id = 'bfRun'; el.hidden = true; el.setAttribute('aria-live', 'polite'); document.body.appendChild(el);
  el.addEventListener('click', async e => {
    const b = e.target.closest('[data-run]'); if (!b) return; const act = b.dataset.run; S.runErr = '';
    if (act === 'close') return closeRun();
    if (act === 'find') return V().find?.(S.runSel);
    if (act === 'pick') { S.runSel = b.dataset.v; renderRun(); return V().find?.(b.dataset.v); }
    b.disabled = true;
    try {
      if (act === 'stop') await RT.stop(S.runSel);
      if (act === 'approve' || act === 'reject') await RT.decide(b.dataset.v, act, el.querySelector('#bfNote')?.value || '');
    } catch (err) { S.runErr = err.message; b.disabled = false; renderRun(); }
  });
}
function openRun(id) { runShell(); S.runSel = id; $('bfRun').hidden = false; const ins = $('ins'); if (ins && !ins.hidden) V().deselect?.(); renderRun(); }
function closeRun() { const el = $('bfRun'); if (el) el.hidden = true; S.runSel = null; }
function renderRun() {
  const el = $('bfRun'); if (!el || el.hidden) return; const r = S.runs.get(S.runSel); if (!r) return;
  if (el.contains(document.activeElement) && document.activeElement.id === 'bfNote') return;   // don't wipe a note mid-typing
  const mine = MINE.has(r.id), ap = [...S.approvals.values()].find(p => p.agent === r.id && p.status === 'pending');
  const col = S.cat && S.cat.colonies.find(c => c.id === r.colony), others = [...MINE].filter(id => id !== r.id && S.runs.has(id));
  const hm = ts => { const d = new Date(ts); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); };
  const sc = r.score, wrong = sc ? sc.rows.filter(x => !x.ok) : [];
  el.innerHTML = `<div class="head"><div><div class="lbl"><i class="cdot" style="background:${esc(r.color)}"></i>${esc(col ? col.name + ' colony' : 'Colony')}${mine ? ', built by you' : ''}</div><div class="t-title-l">${esc(r.name)}</div></div>
      <button class="icon" type="button" data-run="close" aria-label="Close">${X_SVG}</button></div>
    <div class="state"><i class="dot" style="background:${r.state === 'waiting_on_you' ? 'var(--attn)' : r.state === 'done' ? 'var(--go)' : esc(r.color)}"></i>${esc(STATE[r.state] || r.state)}${r.note && r.state !== 'waiting_on_you' && r.state !== 'done' ? `: ${esc(r.note)}` : ''}</div>
    ${ap ? `<div class="ask"><div class="lbl">${mine ? 'Needs your approval' : 'Waiting on its builder'}</div><p>${esc(ap.preview)}</p><ul>${ap.reasons.map(x => `<li>${esc(x)}</li>`).join('')}</ul>
      ${mine ? `<textarea id="bfNote" rows="2" placeholder="Optional: tell the agent why" aria-label="Note to the agent"></textarea>
        <div class="bt"><button class="btn solid" type="button" data-run="approve" data-v="${ap.id}">Approve</button><button class="btn" type="button" data-run="reject" data-v="${ap.id}">Reject</button></div>` : ''}</div>` : ''}
    ${sc ? `<div class="bf-score"><b>Handled ${sc.correct} of ${sc.total} ${esc(sc.unit)} the way ${esc(sc.judge)} would</b>${r.target ? `You aimed for ${esc(fill(r.target.label, r.target.value).replace(/^At least /, 'at least '))}. ${sc.correct >= r.target.value ? 'It hit your target.' : 'It fell short of your target.'}` : ''}
      ${wrong.length ? `<ul>${wrong.map(x => `<li>${esc(x.id)}: it chose to ${esc(sc.verbs[x.got] || x.got)}; ${esc(sc.judge)} would ${esc(sc.verbs[x.expected])}.</li>`).join('')}</ul>` : ''}</div>` : ''}
    ${S.runErr ? `<p class="bf-err" role="alert">${esc(S.runErr)}</p>` : ''}
    <div class="lbl" style="margin-top:14px">What it’s been doing</div>
    <ol class="bf-log">${r.log.slice(-10).reverse().map(x => `<li class="k-${esc(x.kind)}"><span>${hm(x.t)}</span>${esc(x.text)}</li>`).join('') || '<li><span></span>Starting up</li>'}</ol>
    <div class="foot"><button class="btn" type="button" data-run="find">Show me</button>${mine && !['done', 'failed', 'stopped'].includes(r.state) ? '<button class="btn" type="button" data-run="stop">Stop it</button>' : ''}
      ${others.map(id => `<button class="btn" type="button" data-run="pick" data-v="${id}">${esc(S.runs.get(id).name)}</button>`).join('')}</div>`;
}
// Approvals stay on screen until you decide. They never time out.
function toast(ap) {
  const tb = $('toasts'); if (!tb || tb.querySelector(`[data-ap="${ap.id}"]`)) return; const r = S.runs.get(ap.agent);
  const el = document.createElement('div'); el.className = 'toast panel'; el.dataset.ap = ap.id;
  el.innerHTML = `<i class="bar" style="background:${esc(r ? r.color : '#FD5108')}"></i><div><div class="lbl">${esc(r ? r.name : 'Your agent')} is waiting on you</div><p>${esc(ap.preview)}</p></div><button class="btn solid" type="button">Review</button>`;
  el.querySelector('button').addEventListener('click', () => { openRun(ap.agent); V().find?.(ap.agent); });
  tb.appendChild(el);
}
const dropToast = id => { const el = document.querySelector(`#toasts [data-ap="${id}"]`); if (el) el.remove(); };

/* ---------- Live events from the runtime: every robot in the shared colony ---------- */
function connect() {
  if (RT.es) return; const es = RT.es = new EventSource('/api/events');
  es.onmessage = m => { let ev; try { ev = JSON.parse(m.data); } catch { return; } handle(ev); };
}
function handle(ev) {
  const v = V();
  if (ev.type === 'snapshot') { S.rt = ev.mode; v.quietCrew?.(); for (const a of ev.agents) upsert(a);
    for (const p of ev.approvals) { S.approvals.set(p.id, p); if (MINE.has(p.agent)) toast(p); }
    setTimeout(() => { for (const p of ev.approvals) v.realEvent?.(p.agent, { type: 'approval' }); }, 500); updateMine(); return; }
  const id = ev.agent || (ev.approval && ev.approval.agent), r = S.runs.get(id);
  if (ev.type === 'spawn') upsert(ev.agent);
  else if (ev.type === 'state' && r) { r.state = ev.state; r.note = ev.note; v.realEvent?.(id, ev); }
  else if (ev.type === 'log' && r) { r.log.push(ev.entry); if (r.log.length > 120) r.log.shift(); }
  else if (ev.type === 'tool') v.realEvent?.(id, ev);
  else if (ev.type === 'approval') { S.approvals.set(ev.approval.id, ev.approval); if (r) r.state = 'waiting_on_you'; if (MINE.has(id)) toast(ev.approval); v.realEvent?.(id, { type: 'approval' }); }
  else if (ev.type === 'decision') { S.approvals.set(ev.approval.id, ev.approval); dropToast(ev.approval.id); v.realEvent?.(id, { type: 'decision' }); }
  else if (ev.type === 'done' && r) { r.state = 'done'; r.score = ev.score; v.realEvent?.(id, ev); }
  if (S.runSel === id) renderRun();
  updateMine();
}
function upsert(a) {
  let r = S.runs.get(a.id);
  if (!r) { r = { id: a.id, name: a.name, color: a.color, colony: a.colony, state: a.state, note: a.note, log: a.log || [], score: a.score }; S.runs.set(a.id, r); }
  else Object.assign(r, { state: a.state, note: a.note, score: a.score || r.score, log: a.log && a.log.length ? a.log : r.log });
  // Give a just-launched robot time to be claimed by launchReal, so your own robot isn't spawned twice.
  setTimeout(() => { const v = V(); if (!v.hasReal?.(a.id)) v.spawnReal?.({ id: a.id, name: a.name, color: a.color, colony: a.colony, mine: MINE.has(a.id), state: r.state }); }, 450);
}
function updateMine() {
  const live = [...MINE].filter(id => S.runs.has(id)), bb = $('bBuild'), row = $('mineRow');
  if (bb) bb.textContent = live.length ? 'Build another agent' : 'Build an agent';
  if (!row) return; row.hidden = !live.length; if (!live.length) return;
  const id = live[live.length - 1], r = S.runs.get(id), waiting = [...S.approvals.values()].some(p => p.agent === id && p.status === 'pending');
  $('mineDot').style.background = waiting ? 'var(--attn)' : r.state === 'done' ? 'var(--go)' : r.color;
  $('mineText').textContent = `${r.name} ${waiting ? 'is waiting on you' : r.state === 'done' ? 'has finished' : r.state === 'stopped' || r.state === 'failed' ? 'has stopped' : 'is working'}`;
  $('mineText').style.color = waiting ? 'var(--attn)' : '';
}

function init() {
  const bb = $('bBuild'), bm = $('bMine');
  if (bb) { bb.addEventListener('click', () => { bb.classList.remove('glow'); ss.set('vibe.seen', true); open(); }); if (!ss.get('vibe.seen', false)) bb.classList.add('glow'); }
  if (bm) bm.addEventListener('click', () => { const ids = [...MINE].filter(id => S.runs.has(id)); const id = ids[ids.length - 1]; if (id) { openRun(id); V().find?.(id); } });
  detect();
  window.VIBE_FLOW = { open, openRun, isMine: id => MINE.has(id),
    _test: { S, BODY, freshSpec, effective, graph, valid, changedFromDefaults, wire, autonomyCps, caught, STAGES, RT, detect, handle, deploy, renderSteps } };   // for test-flow.mjs
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
