// engine.js: the agent runtime core. One file, two hosts:
//   server.mjs runs it with the real Claude API (live) or the scripted model (rehearsal);
//   the browser runs it with the scripted model when the page is opened as a file (on-device rehearsal).
// The rules live here, so they're identical everywhere: checkpoints really pause, nothing approves itself,
// only an agent's builder can decide, and hard limits are enforced in code.
(function () {
'use strict';
function createEngine(o) {
  const { catalog, emit, sleep, uuid } = o, { BLUEPRINTS, MODELS, PALETTE } = catalog;
  const MAX_TURNS = 40, agents = new Map(), approvals = new Map();
  const str = (v, n) => (typeof v === 'string' ? v.trim().slice(0, n) : '');
  const out = ev => { ev.at = Date.now(); emit(ev); };
  const pubAgent = a => ({ id: a.id, name: a.name, color: a.color, colony: a.colony, useCase: a.useCase, model: a.model,
    state: a.state, note: a.note, waiting: a.waiting, score: a.score, log: a.log.slice(-40) });
  const pubApproval = p => ({ id: p.id, agent: p.agent, action: p.action, preview: p.preview, reasons: p.reasons, status: p.status, note: p.note });
  function setState(a, state, note = '') { a.state = state; a.note = note; out({ type: 'state', agent: a.id, state, note }); }
  function log(a, kind, text, extra = {}) { const e = { t: Date.now(), kind, text, ...extra }; a.log.push(e); if (a.log.length > 200) a.log.shift(); out({ type: 'log', agent: a.id, entry: e }); }

  // Turn an attendee's build into a runnable agent. The engine decides; the browser only proposes.
  function assemble(spec, owner) {
    const bp = BLUEPRINTS[spec && spec.useCase];
    if (!bp || typeof bp.world !== 'function') throw new Error('That use case can be built, but it can’t run yet: it needs practice data and tools.');
    const has = (list, id) => Array.isArray(list) && list.includes(id);
    const youOwn = new Set(bp.tasks.filter(t => (t.locked ? t.owner === 'human' : has(spec.youOwn, t.id))).map(t => t.id));
    const tools = bp.tools.filter(t => t.kind !== 'check' && has(spec.tools, t.id) && !(t.task && youOwn.has(t.task)));
    const forced = new Set(bp.tasks.filter(t => t.forces && youOwn.has(t.id)).map(t => t.forces));
    const checkpoints = bp.checkpoints.filter(c => has(spec.checkpoints, c.id) || forced.has(c.id)).map(c => (c.rule
      ? { ...c, rule: { ...c.rule, value: Math.min(c.rule.max, Math.max(c.rule.min, Math.round(+(spec.ruleValues || {})[c.id] || c.rule.value))) } } : c));
    if (checkpoints.some(c => c.kind === 'check-fails')) tools.push(bp.tools.find(t => t.kind === 'check'));
    const never = bp.never.filter(n => has(spec.never, n.id)), knowledge = bp.knowledge.filter(k => has(spec.knowledge, k.id));
    const model = MODELS.some(m => m.id === spec.model) ? spec.model : bp.model;
    const goal = str(spec.mission && spec.mission.goal, 400) || bp.mission.goal;
    const doneWhen = (Array.isArray(spec.mission && spec.mission.doneWhen) ? spec.mission.doneWhen : bp.mission.doneWhen).map(s => str(s, 200)).filter(Boolean).slice(0, 6);
    const voice = (catalog.VOICES || []).find(v => v.id === spec.voice) || null, houseRule = str(spec.houseRule, 160);
    const system = [str(spec.instructions, 3000) || bp.instructions, `Your goal: ${goal}`,
      doneWhen.length ? `You are done when: ${doneWhen.join('; ')}.` : '',
      knowledge.length ? 'Knowledge you can use:\n\n' + knowledge.map(k => `## ${k.label}\n${k.text}`).join('\n\n') : 'You have no reference documents.',
      never.length ? 'Hard limits. The system enforces these and blocks any action that breaks them:\n' + never.map(n => '- ' + n.label).join('\n') : '',
      checkpoints.length ? 'Some actions pause until a person approves them. If a person rejects an action, do not retry it.' : '',
      checkpoints.some(c => c.kind === 'check-fails') ? bp.checkPrompt : '',
      voice ? `How to write: ${voice.prompt}` : '',
      houseRule ? `A rule from the person who built you. Follow it unless it breaks a hard limit: ${houseRule}` : ''].filter(Boolean).join('\n\n');
    return { bp, owner, colony: bp.colony, useCase: spec.useCase, model, system, never, checkpoints, tools, voice: voice && voice.id,
      toolIds: new Set(tools.map(t => t.id)), toolDefs: tools.map(t => ({ name: t.id, description: t.desc, input_schema: t.schema })),
      name: str(spec.robot && spec.robot.name, 24).replace(/[<>]/g, '') || bp.names[0],
      color: PALETTE.includes(spec.robot && spec.robot.color) ? spec.robot.color : PALETTE[0] };
  }

  async function callModel(a, messages) {
    if (o.mode === 'rehearsal') { await sleep(o.fast ? 5 : 700 + Math.random() * 900); return a.bp.rehearse(a.world, a.memo, a.toolIds, a); }
    return o.callLive(a, messages, note => setState(a, 'working', note));
  }

  async function run(a) {
    setState(a, 'working', 'Starting');
    const messages = [{ role: 'user', content: a.bp.kickoff }];
    let last = '';
    for (let turn = 0; turn < MAX_TURNS && !a.stopped; turn++) {
      const res = await callModel(a, messages);
      if (a.stopped) return;
      const content = Array.isArray(res.content) ? res.content : [];
      messages.push({ role: 'assistant', content });
      const text = content.filter(b => b.type === 'text').map(b => b.text).join(' ').trim();
      if (text) { last = text; log(a, 'thought', text.slice(0, 280)); }
      const uses = content.filter(b => b.type === 'tool_use');
      if (!uses.length) break;
      const results = [];
      for (const u of uses) { results.push({ type: 'tool_result', tool_use_id: u.id, ...(await useTool(a, u)) }); if (a.stopped) return; }
      messages.push({ role: 'user', content: results });
    }
    if (a.stopped) return;
    a.score = a.bp.score(a.world);
    setState(a, 'done', last.slice(0, 280));
    out({ type: 'done', agent: a.id, score: a.score, summary: last.slice(0, 600) });
  }

  async function useTool(a, u) {
    const t = a.tools.find(x => x.id === u.name), input = u.input && typeof u.input === 'object' ? u.input : {}, key = input[a.bp.itemKey];
    const fail = (text, msg) => { (a.memo.failed = a.memo.failed || {})[key] = true; log(a, 'blocked', text, { tool: u.name }); return { content: msg, is_error: true }; };
    if (!t) return fail(`Tried a tool it doesn’t have (${u.name})`, `The tool ${u.name} isn’t available to you.`);
    // 1. Hard limits, enforced here whatever the model says
    for (const g of a.never) { const why = g.guard && a.bp.guards[g.guard] && a.bp.guards[g.guard](a.world, input, u.name);
      if (why) return fail(`A hard limit stopped it: ${g.label}`, `Blocked by a hard limit: ${g.label}. ${why}`); }
    // 2. Checkpoints: every reason this action needs a person
    const reasons = [];
    for (const c of a.checkpoints) {
      if (c.tool !== u.name) continue;
      if (c.kind === 'before-action') reasons.push('You asked to approve every one of these.');
      if (c.kind === 'rule' && +input[c.rule.field] > c.rule.value) reasons.push(c.label.replace('{v}', c.rule.value.toLocaleString('en-US')) + '.');
      if (c.kind === 'check-fails') { const f = a.bp.checkFails(a.world, input);
        if (f === null) return { content: 'Run confidence_check for this item first, then try again.', is_error: true };
        if (f.length) reasons.push('Its confidence check failed: ' + f.join('; ') + '.'); }
    }
    // 3. Pause for real: nothing below runs until the agent's builder decides
    if (reasons.length) {
      const d = await askHuman(a, t, input, reasons);
      if (a.stopped) return { content: 'Stopped by a person.', is_error: true };
      if (d.status === 'rejected') { (a.memo.failed = a.memo.failed || {})[key] = true;
        log(a, 'rejected', `You rejected: ${d.preview}${d.note ? ` (“${d.note}”)` : ''}`, { tool: t.id });
        return { content: `A person rejected this action${d.note ? `, saying: "${d.note}"` : ''}. ${a.bp.onReject}` }; }
      log(a, 'approved', `You approved: ${d.preview}`, { tool: t.id });
    }
    setState(a, 'working', t.label);
    out({ type: 'tool', agent: a.id, tool: t.id, label: t.label, site: t.site });
    const r = a.bp.run[t.id](a.world, input);
    log(a, 'step', r.summary, { tool: t.id });
    return { content: JSON.stringify(r.data) };
  }

  // No timeout. A checkpoint that approves itself teaches the opposite of the lesson.
  function askHuman(a, t, input, reasons) {
    return new Promise(resolve => {
      const ap = { id: 'ap_' + uuid().slice(0, 8), agent: a.id, owner: a.owner, action: t.label,
        preview: a.bp.preview(a.world, t.id, input), reasons, status: 'pending', resolve };
      approvals.set(ap.id, ap); a.waiting = ap.id;
      setState(a, 'waiting_on_you', ap.preview);
      log(a, 'waiting', `Waiting on you: ${ap.preview}`, { tool: t.id });
      out({ type: 'approval', approval: pubApproval(ap) });
    });
  }

  function launch(spec, owner) {
    owner = str(owner, 64); if (!owner) return [400, 'Missing owner.'];
    if (agents.size >= (o.maxAgents || 120)) return [503, 'The colony is full for this session.'];
    let a;
    try { a = { id: 'ag_' + uuid().slice(0, 8), ...assemble(spec, owner), memo: {}, log: [], state: 'starting', note: '', waiting: null, score: null, stopped: false }; }
    catch (e) { return [400, e.message]; }
    a.world = a.bp.world(); agents.set(a.id, a);
    out({ type: 'spawn', agent: pubAgent(a) });
    run(a).catch(e => { log(a, 'error', e.message); setState(a, 'failed', e.message.slice(0, 200)); });
    return [200, { id: a.id, mode: o.mode }];
  }

  function decide(id, owner, decision, note) {
    const ap = approvals.get(id);
    if (!ap) return [404, 'No such request.'];
    if (ap.status !== 'pending') return [409, 'This request was already decided.'];
    if (ap.owner !== str(owner, 64)) return [403, 'Only the person who built this agent can decide.'];
    if (decision !== 'approve' && decision !== 'reject') return [400, 'Decision must be approve or reject.'];
    ap.status = decision === 'approve' ? 'approved' : 'rejected'; ap.note = str(note, 200);
    const a = agents.get(ap.agent);
    if (a) { a.waiting = null; setState(a, 'working', ap.status === 'approved' ? 'Approved, carrying on' : 'Rejected, adjusting'); }
    out({ type: 'decision', approval: pubApproval(ap) });
    ap.resolve({ status: ap.status, note: ap.note, preview: ap.preview });
    return [200, { ok: true }];
  }

  function stop(id, owner) {
    const a = agents.get(id);
    if (!a) return [404, 'No such agent.'];
    if (a.owner !== str(owner, 64)) return [403, 'Only its builder can stop it.'];
    if (!a.stopped) {
      a.stopped = true;
      const ap = a.waiting && approvals.get(a.waiting);
      if (ap && ap.status === 'pending') { ap.status = 'rejected'; ap.note = 'Agent stopped'; out({ type: 'decision', approval: pubApproval(ap) }); ap.resolve({ status: 'rejected' }); }
      a.waiting = null; setState(a, 'stopped', 'Stopped by its builder');
    }
    return [200, { ok: true }];
  }

  const snapshot = () => ({ type: 'snapshot', mode: o.mode, agents: [...agents.values()].map(pubAgent),
    approvals: [...approvals.values()].filter(x => x.status === 'pending').map(pubApproval) });
  const _peek = id => { const a = agents.get(id); return a && { system: a.system, voice: a.voice }; };   // tests only
  return { launch, decide, stop, snapshot, size: () => agents.size, _peek };
}
globalThis.VIBE_ENGINE = { createEngine };
})();
