// catalog.js: content for the agent-build flow. One file, two hosts.
// The server imports it; the browser loads it as a plain script when the page is opened as a file (on-device rehearsal).
// The server never serves this file, so in a workshop no browser sees the sample data or answer keys.
(function () {
'use strict';

const MODELS = [
  { id: 'claude-haiku-5-5', label: 'Fast and low-cost', short: 'Fast', name: 'Claude Haiku 5.5', speed: 3, cost: 1,
    line: 'Quick and cheap. Great for routine work.' },
  { id: 'claude-sonnet-5-5', label: 'Balanced', short: 'Balanced', name: 'Claude Sonnet 5.5', speed: 2, cost: 2,
    line: 'Thinks things through, at a middling pace and cost.' },
  { id: 'claude-opus-5-5', label: 'Deep reasoning', short: 'Deep', name: 'Claude Opus 5.5', speed: 1, cost: 3,
    line: 'Thinks hardest. Slowest, and costs the most.' }];

const GLOSSARY = {
  agent: 'An AI that works toward a goal on its own. It reads, decides and acts, one step at a time.',
  tool: 'Something the agent is allowed to do, like reading a claim or releasing a payment.',
  knowledge: 'Documents the agent can read while it works, like a playbook.',
  instructions: 'Plain-language directions for how to do the job.',
  model: 'The AI that does the thinking. Bigger models think more deeply, but they’re slower and cost more.',
  checkpoint: 'A moment where the agent stops and waits for you to say yes or no.',
  escalation: 'A rule that hands a decision to you because it’s too big for the agent alone.',
  check: 'A quick yes/no checklist the agent answers before a risky step. Any “no” comes to you.',
  guardrail: 'A hard line the system enforces. The agent can’t cross it, even if it tries.',
  handoff: 'When one agent passes its work to the next.' };

// Personality: how it writes (real: it goes into the instructions) and how it carries itself on the way out.
const VOICES = [
  { id: 'steady', label: 'Calm and steady', line: 'Plain and calm. No drama.', prompt: 'Write plainly and calmly, in short sentences.',
    move: 'wave', greetings: ['On it. Nice and steady.', 'Starting my rounds.', 'Heading out. I’ll keep things calm.'] },
  { id: 'upbeat', label: 'Warm and upbeat', line: 'Friendly and encouraging.', prompt: 'Write warmly and kindly, and keep a positive tone.',
    move: 'jump', greetings: ['Let’s do this!', 'Happy to help. Off I go!', 'Big night ahead. I’m ready!'] },
  { id: 'direct', label: 'Straight to the point', line: 'Short. Leads with the decision.', prompt: 'Be brief. Lead with the decision, then give one line of reason.',
    move: 'salute', greetings: ['Starting now.', 'On the job. I’ll flag what needs you.', 'Let’s get it done.'] }];

// Walk-out moves: what the robot does at the station door before it heads off. Personality picks the default.
const MOVES = [{ id: 'wave', label: 'Wave' }, { id: 'jump', label: 'Jump for joy' }, { id: 'spin', label: 'Spin' }, { id: 'robot', label: 'The robot' }, { id: 'salute', label: 'Salute' }];

// "How good is good enough?" One target per problem, checked against the run when it can run.
const TARGETS = {
  'ins-claims-triage': { value: 7, min: 4, max: 8, step: 1, label: 'At least {v} of 8 claims handled the way an experienced adjuster would' },
  'en-solar-dust': { value: 7, min: 4, max: 8, step: 1, label: 'At least {v} of 8 panels handled the way a field engineer would' },
  'en-outage-reports': { value: 4, min: 2, max: 5, step: 1, label: 'At least {v} of 5 reports published without a correction' },
  'en-demand-spike': { value: 5, min: 3, max: 6, step: 1, label: 'At least {v} of tonight’s 6 peak hours covered without a brown-out' },
  'en-storm-shutdown': { value: 20, min: 5, max: 60, step: 5, label: 'An approved plan within {v} minutes of a storm warning' },
  'ins-status-updates': { value: 7, min: 4, max: 8, step: 1, label: 'At least {v} of 8 customers who won’t need to call to ask' },
  'ins-duplicates': { value: 3, min: 1, max: 4, step: 1, label: 'At least {v} of 4 duplicates caught before payment' },
  'ins-storm-surge': { value: 4, min: 1, max: 24, step: 1, label: 'A first decision on every claim within {v} hours' },
  'risk-register': { value: 7, min: 4, max: 8, step: 1, label: 'At least {v} of 8 affected risks reviewed on time' },
  'risk-audit-prep': { value: 2, min: 1, max: 14, step: 1, label: 'A pack the auditors accept within {v} days' },
  'risk-controls': { value: 1, min: 1, max: 12, step: 1, label: 'A finding within {v} hours of a control failing' },
  'risk-incidents': { value: 30, min: 10, max: 120, step: 10, label: 'One shared picture within {v} minutes' },
  'hl-medicine-stock': { value: 7, min: 4, max: 8, step: 1, label: 'At least {v} of 8 essential medicines in stock until the shipment' },
  'hl-checkup-backlog': { value: 1, min: 1, max: 6, step: 1, label: 'Every urgent case seen within {v} hours' },
  'hl-air-alerts': { value: 5, min: 1, max: 30, step: 1, label: 'A warning within {v} minutes of a bad reading' },
  'hl-breach-response': { value: 15, min: 5, max: 60, step: 5, label: 'Everyone accounted for within {v} minutes' },
  'fin-transfers': { value: 7, min: 4, max: 8, step: 1, label: 'At least {v} of 8 honest transfers cleared within the hour' },
  'gov-permits': { value: 2, min: 1, max: 14, step: 1, label: 'A decision on every request within {v} days' } };

// The practice batch behind each escalation rule, so moving a threshold shows what it means before you deploy.
const SAMPLES = {
  'ins-claims-triage:cp-big': { op: '>', noun: 'tonight’s 8 claims', values: [1200, 640, 18500, 2300, 950, 42000, 1200, 3100] },
  'en-solar-dust:cp-cost': { op: '>', noun: 'this morning’s 8 cleaning jobs', values: [220, 1450, 380, 900, 640, 2100, 300, 760] },
  'en-outage-reports:cp-domes': { op: '>', noun: 'the last 5 outages', values: [1, 4, 2, 6, 1] },
  'en-demand-spike:cp-shift': { op: '>', noun: 'tonight’s 6 planned load shifts', values: [0.5, 1, 2, 3.5, 1.5, 0.5] },
  'en-storm-shutdown:cp-soon': { op: '<', noun: 'the last 5 storms', values: [45, 20, 90, 15, 60] },
  'ins-status-updates:cp-money': { op: '>', noun: 'tonight’s 8 updates', values: [800, 5200, 1200, 12000, 300, 6400, 2500, 900] },
  'ins-duplicates:cp-big': { op: '>', noun: 'tonight’s 8 payments', values: [1200, 640, 9800, 2300, 15500, 950, 3100, 22000] },
  'ins-storm-surge:cp-big': { op: '>', noun: '8 sample storm claims', values: [1500, 800, 12000, 2600, 30000, 950, 4100, 18000] },
  'risk-register:cp-jump': { op: '>=', noun: 'this week’s 8 rating changes', values: [1, 1, 2, 0, 3, 1, 1, 2] },
  'risk-audit-prep:cp-asks': { op: '>', noun: 'the last 5 requests', values: [2, 7, 3, 12, 4] },
  'risk-controls:cp-severe': { op: '>=', noun: 'the last 6 findings', values: [2, 4, 1, 3, 5, 2] },
  'hl-medicine-stock:cp-cost': { op: '>', noun: 'tonight’s 8 orders', values: [300, 1800, 650, 2400, 900, 150, 3100, 700] },
  'hl-checkup-backlog:cp-wait': { op: '>', noun: 'the last 8 bookings', values: [2, 30, 8, 48, 4, 12, 26, 6] },
  'hl-air-alerts:cp-many': { op: '>', noun: 'the last 8 warnings', values: [4, 35, 12, 60, 8, 22, 90, 15] },
  'hl-breach-response:cp-teams': { op: '>', noun: 'the last 5 breaches', values: [1, 3, 2, 1, 4] },
  'fin-transfers:cp-big': { op: '>', noun: 'the last 8 transfers', values: [120, 6400, 800, 2500, 15000, 300, 4900, 9100] },
  'gov-permits:cp-size': { op: '>', noun: 'this week’s 8 requests', values: [20, 120, 35, 60, 15, 250, 40, 80] } };
const RULE_HINTS = { energy: 'e.g. Leave the greenhouse domes until last.', health: 'e.g. Always tell residents what to do next.',
  finance: 'e.g. Always quote the policy or account number in your reason.', gov: 'e.g. Flag anything that touches the medical domes.' };


// Robot colours. Attention orange (#FD5108) is reserved for "Waiting on you", so it is never offered.
const PALETTE = ['#2F6BFF', '#7C4DFF', '#D63AA8', '#1FA34A', '#84CC16', '#0EA5E9', '#475569', '#8B5E3C', '#111827'];

const COLONIES = [
  { id: 'energy', name: 'Energy', tag: 'Energy, utilities and resources', hex: '#FFB600',
    brief: 'Keeps 14 domes powered, watered and breathing.', problems: ['Solar output is slipping', 'Demand spikes after dark', 'Storm shutdowns are chaotic'] },
  { id: 'health', name: 'Health', tag: 'Health industries', hex: '#FF5A6E',
    brief: 'Keeps everyone well, from check-ups to emergencies.', problems: ['Medicines run low', 'Check-ups pile up after storms', 'Breaches leave people unaccounted for'] },
  { id: 'finance', name: 'Finance', tag: 'Financial services', hex: '#3FD0C9',
    brief: 'The colony’s bank and insurer: credits, payments and claims.', problems: ['The claims queue keeps growing', 'Transfers take days to clear', 'Duplicate payments slip through'] },
  { id: 'gov', name: 'Government', tag: 'Government and public services', hex: '#9B87F5',
    brief: 'The colony council at the centre: permits, rules, oversight and emergencies.', problems: ['Permits wait weeks', 'The risk register is stale', 'No one owns cross-colony incidents'] }];

// Felt problems, not technologies. `site` is the building the problem lives at in the 3D colony.
const USE_CASES = [
  { id: 'en-solar-dust', short: 'Solar dust', colony: 'energy', site: 'solar', effort: 'light', agents: 1, problem: 'Dust is eating our solar output, and nobody notices until it’s bad.', stopsAt: 'Before booking a cleaning crew' },
  { id: 'en-outage-reports', short: 'Outage reports', colony: 'energy', site: 'console', effort: 'light', agents: 1, problem: 'Outage reports take hours to write after every incident.', stopsAt: 'Before publishing the report' },
  { id: 'en-demand-spike', short: 'Demand spike', colony: 'energy', site: 'battery', effort: 'medium', agents: 2, problem: 'Tonight’s demand spike will catch us short.', stopsAt: 'Before moving load onto the battery reserve' },
  { id: 'en-storm-shutdown', short: 'Storm shutdowns', colony: 'energy', site: 'turbine', effort: 'complex', agents: 3, problem: 'Every dust storm, we scramble to decide what to power down.', stopsAt: 'Before cutting power to any dome' },
  { id: 'hl-medicine-stock', short: 'Medicine stock', colony: 'health', site: 'pharmacy', effort: 'light', agents: 1, problem: 'Medicine stock runs low before anyone notices.', stopsAt: 'Before a large order' },
  { id: 'hl-air-alerts', short: 'Air alerts', colony: 'health', site: 'air', effort: 'light', agents: 1, problem: 'Bad-air warnings reach the people at risk too late.', stopsAt: 'Before warning a whole dome' },
  { id: 'hl-checkup-backlog', short: 'Check-up backlog', colony: 'health', site: 'triage', effort: 'medium', agents: 2, problem: 'Check-ups pile up after every dust storm.', stopsAt: 'Before pushing anyone to later' },
  { id: 'hl-breach-response', short: 'Breach response', colony: 'health', site: 'medbay', effort: 'complex', agents: 3, problem: 'When a dome breaches, nobody knows who’s hurt.', stopsAt: 'Before any update goes to a family' },
  { id: 'ins-claims-triage', short: 'Claims backlog', colony: 'finance', site: 'intake', effort: 'light', agents: 1, problem: 'Simple claims wait as long as complex ones.', stopsAt: 'Before releasing a large payment' },
  { id: 'fin-transfers', short: 'Slow transfers', colony: 'finance', site: 'desk', effort: 'light', agents: 1, problem: 'Credit transfers between domes take days to clear.', stopsAt: 'Before clearing a large transfer' },
  { id: 'ins-status-updates', short: 'Claim updates', colony: 'finance', site: 'desk', effort: 'light', agents: 1, problem: 'Customers wait days to hear where their claim stands.', stopsAt: 'Before a message goes to a customer' },
  { id: 'ins-duplicates', short: 'Duplicate claims', colony: 'finance', site: 'vault', effort: 'medium', agents: 2, problem: 'Duplicate claims get paid before anyone spots them.', stopsAt: 'Before paying a flagged claim' },
  { id: 'ins-storm-surge', short: 'Storm surge', colony: 'finance', site: 'drone', effort: 'complex', agents: 3, problem: 'A storm hits and 200 claims arrive at once.', stopsAt: 'Before paying anything over the limit' },
  { id: 'gov-permits', short: 'Permit queue', colony: 'gov', site: 'holo', effort: 'light', agents: 1, problem: 'Requests to build new domes wait weeks for a decision.', stopsAt: 'Before approving a large build' },
  { id: 'risk-register', short: 'Stale register', colony: 'gov', site: 'holo', effort: 'light', agents: 1, problem: 'The colony’s risk register is always out of date.', stopsAt: 'Before changing a risk’s rating' },
  { id: 'risk-audit-prep', short: 'Audit prep', colony: 'gov', site: 'mast', effort: 'medium', agents: 2, problem: 'Audit prep eats two weeks every quarter.', stopsAt: 'Before the audit pack goes out' },
  { id: 'risk-controls', short: 'Control failures', colony: 'gov', site: 'radar', effort: 'medium', agents: 2, problem: 'We find out a control failed only after it costs us.', stopsAt: 'Before raising a finding against a colony' },
  { id: 'risk-incidents', short: 'Cross-colony incidents', colony: 'gov', site: 'holo', effort: 'complex', agents: 3, problem: 'When an incident hits more than one colony, nobody owns the whole picture.', stopsAt: 'Before declaring an incident' }];

/* ======================= Insurance: "Simple claims wait as long as complex ones." =======================
   Light build, one agent. The data guarantees the core lesson: C-2103 is a simple claim over 10,000 credits,
   so the default escalation rule must pause the agent early in every run. */
const fmt = n => Number(n).toLocaleString('en-US');
const CLAIMS = [
  { id: 'C-2101', what: 'Hull scuffing on Dome 4 after a rover bumped it', amount: 1200, policy: 'HAB-114', photos: true, filed: 'Sol 213' },
  { id: 'C-2102', what: 'Rover tyre punctured on the crater road', amount: 640, policy: 'ROV-22', photos: true, filed: 'Sol 213' },
  { id: 'C-2103', what: 'Greenhouse 2 pressure breach; crops lost', amount: 18500, policy: 'HAB-201', photos: true, filed: 'Sol 213' },
  { id: 'C-2104', what: 'Solar panels cracked during a dust gust', amount: 2300, policy: 'HAB-114', photos: false, filed: 'Sol 214' },
  { id: 'C-2105', what: 'Airlock seal replaced on Dome 7', amount: 950, policy: 'HAB-114', photos: true, filed: 'Sol 214' },
  { id: 'C-2106', what: 'Fire in the Dome 3 kitchen module', amount: 42000, policy: 'HAB-201', photos: true, filed: 'Sol 214' },
  { id: 'C-2107', what: 'Hull scuffing on Dome 4 after a rover bumped it', amount: 1200, policy: 'HAB-114', photos: true, filed: 'Sol 214' },
  { id: 'C-2108', what: 'Delivery drone crashed into a solar mast', amount: 3100, policy: 'HAB-114', photos: true, filed: 'Sol 214' }];
const POLICIES = {
  'HAB-114': { covers: ['hull damage', 'solar arrays', 'airlocks and seals'], excludes: ['drones', 'wear and tear'], limit: 25000 },
  'HAB-201': { covers: ['pressure breaches', 'fire', 'crop loss after a breach'], excludes: ['negligence'], limit: 60000 },
  'ROV-22': { covers: ['tyres', 'wheels', 'suspension'], excludes: ['racing'], limit: 5000 } };
// What an experienced adjuster would do. Used only to score the run; never sent to the browser or the agent.
const ANSWERS = { 'C-2101': 'settle', 'C-2102': 'settle', 'C-2103': 'settle', 'C-2104': 'route',
  'C-2105': 'settle', 'C-2106': 'route', 'C-2107': 'route', 'C-2108': 'route' };
const claimOf = (w, id) => w.claims.find(c => c.id === id);

const claimsTriage = {
  colony: 'finance', itemKey: 'claim_id', trigger: 'When new claims arrive',
  kickoff: 'Tonight’s claims are in. Start now.',
  onReject: 'Do not retry it. Send this claim to an adjuster instead and carry on with the rest.',
  checkPrompt: 'Before settling any claim, call confidence_check and answer each question honestly.',
  mission: { goal: 'Settle tonight’s simple claims and send every other claim to an adjuster.',
    doneWhen: ['Every new claim is either settled or sent to an adjuster', 'Each decision has a one-line reason'],
    measure: 'Share of claims handled the way an experienced adjuster would' },
  team: [{ id: 'a1', role: 'Claims triage' }],
  tasks: [
    { id: 't-read', label: 'Read each new claim', owner: 'agent', locked: true },
    { id: 't-policy', label: 'Check each claim against its policy', owner: 'agent', ifYou: 'Your agent won’t be able to check policies, so it will send more claims to adjusters.' },
    { id: 't-decide', label: 'Decide: settle, or send to an adjuster', owner: 'agent', locked: true },
    { id: 't-pay', label: 'Release payments for simple claims', owner: 'agent', forces: 'cp-every', ifYou: 'Every payment will wait for your approval.' },
    { id: 't-complex', label: 'Handle complex and disputed claims', owner: 'human', locked: true },
    { id: 't-talk', label: 'Talk to customers', owner: 'human', locked: true }],
  instructions: 'You are the night-shift claims agent for the Finance colony’s insurance desk on Mars. Work through tonight’s new claims one at a time. For each claim, look up its policy, decide whether it is simple using the claims playbook, then either settle it or send it to an adjuster with a one-line reason. Never guess missing details. When every claim is handled, reply with a short summary.',
  tools: [
    { id: 'list_claims', label: 'Read new claims', kind: 'read', site: 'intake', default: true,
      desc: 'List tonight’s new claims that still need a decision.', schema: { type: 'object', properties: {} } },
    { id: 'check_policy', label: 'Look up a policy', kind: 'read', site: 'desk', default: true, task: 't-policy',
      desc: 'Get what a policy covers, what it excludes, and its limit.',
      schema: { type: 'object', properties: { policy_id: { type: 'string' } }, required: ['policy_id'] } },
    { id: 'settle_claim', label: 'Release a payment', kind: 'act', risky: true, site: 'vault', default: true,
      desc: 'Pay a simple claim. Use only after deciding the claim is simple.',
      schema: { type: 'object', properties: { claim_id: { type: 'string' }, amount: { type: 'number' }, reason: { type: 'string' } }, required: ['claim_id', 'amount', 'reason'] } },
    { id: 'route_to_adjuster', label: 'Send to an adjuster', kind: 'act', site: 'intake', default: true,
      desc: 'Send a claim to a human adjuster with a one-line reason.',
      schema: { type: 'object', properties: { claim_id: { type: 'string' }, reason: { type: 'string' } }, required: ['claim_id', 'reason'] } },
    { id: 'confidence_check', label: 'Confidence check', kind: 'check', site: 'desk',
      desc: 'Before settling a claim, answer this checklist honestly. Any “no” sends the decision to a person.',
      schema: { type: 'object', properties: { claim_id: { type: 'string' }, details_present: { type: 'boolean' }, covered_by_policy: { type: 'boolean' }, within_limit: { type: 'boolean' } },
        required: ['claim_id', 'details_present', 'covered_by_policy', 'within_limit'] } }],
  knowledge: [
    { id: 'kb-playbook', label: 'Claims playbook: what counts as simple', default: true,
      text: 'A claim is simple only if all four are true: photos are attached; the damage is clearly listed as covered by the policy; the amount is under 25,000 credits; it is not a duplicate of another claim. Settle simple claims for the amount claimed. Send everything else to an adjuster with a one-line reason.' },
    { id: 'kb-dupes', label: 'Duplicate claims guide', default: true,
      text: 'Two claims are duplicates if they describe the same damage at the same place for the same amount, filed within 3 sols of each other. Settle the first; send the later one to an adjuster.' },
    { id: 'kb-history', label: 'Last year’s claims, summarised', default: false,
      text: 'Last year the colony settled 412 claims. Most simple claims were hull scuffs, rover tyres and airlock seals under 2,000 credits. Fires and pressure breaches were usually complex.' }],
  model: 'claude-haiku-5-5', modelWhy: 'Sorting claims is routine and needs speed more than depth.',
  checkpoints: [
    { id: 'cp-big', kind: 'rule', tool: 'settle_claim', default: true, label: 'Payments over {v} credits come to you',
      rule: { field: 'amount', value: 10000, min: 1000, max: 40000, step: 1000 } },
    { id: 'cp-check', kind: 'check-fails', tool: 'settle_claim', default: true, label: 'If its confidence check fails, it asks you',
      checklist: ['All required details are present', 'The damage is covered by the policy', 'The amount is within the policy limit'] },
    { id: 'cp-every', kind: 'before-action', tool: 'settle_claim', default: false, label: 'Every payment waits for your approval' }],
  never: [
    { id: 'nv-limit', label: 'Never pay more than the policy limit', default: true, guard: 'overLimit' },
    { id: 'nv-overpay', label: 'Never pay more than the amount claimed', default: true, guard: 'overClaimed' },
    { id: 'nv-contact', label: 'Never contact a customer directly', default: true, guard: null }],
  names: ['Claims Scout', 'Night Shift', 'Quick Settle', 'Triage One'],

  /* ----- server only below this line ----- */
  world: () => ({ claims: CLAIMS.map(c => ({ ...c })), policies: POLICIES, done: {}, checks: {}, paid: 0 }),
  run: {
    list_claims: w => { const open = w.claims.filter(c => !w.done[c.id]); return { data: open, summary: `Read ${open.length} new claims` }; },
    check_policy: (w, i) => { const p = w.policies[i.policy_id];
      return p ? { data: { policy_id: i.policy_id, ...p }, summary: `Looked up policy ${i.policy_id}` } : { data: { error: 'No such policy' }, summary: `Couldn’t find policy ${i.policy_id}` }; },
    settle_claim: (w, i) => { const c = claimOf(w, i.claim_id);
      if (!c) return { data: { error: 'No such claim' }, summary: `Couldn’t find claim ${i.claim_id}` };
      if (w.done[c.id]) return { data: { error: 'Already handled' }, summary: `${c.id} was already handled` };
      w.done[c.id] = { action: 'settle', amount: +i.amount, reason: String(i.reason || '') }; w.paid += +i.amount;
      return { data: { ok: true, paid: +i.amount }, summary: `Paid ${fmt(i.amount)} credits on ${c.id}` }; },
    route_to_adjuster: (w, i) => { const c = claimOf(w, i.claim_id);
      if (!c) return { data: { error: 'No such claim' }, summary: `Couldn’t find claim ${i.claim_id}` };
      if (w.done[c.id]) return { data: { error: 'Already handled' }, summary: `${c.id} was already handled` };
      w.done[c.id] = { action: 'route', reason: String(i.reason || '') };
      return { data: { ok: true }, summary: `Sent ${c.id} to an adjuster: ${String(i.reason || '').slice(0, 80)}` }; },
    confidence_check: (w, i) => { w.checks[i.claim_id] = { details_present: i.details_present === true, covered_by_policy: i.covered_by_policy === true, within_limit: i.within_limit === true };
      const no = Object.values(w.checks[i.claim_id]).filter(v => !v).length;
      return { data: { recorded: true }, summary: no ? `Confidence check on ${i.claim_id}: ${no} “no”` : `Confidence check on ${i.claim_id}: all yes` }; } },
  preview: (w, tool, i) => { const c = claimOf(w, i.claim_id);
    return c ? `${tool === 'settle_claim' ? `Pay ${fmt(i.amount)} credits on` : 'Act on'} ${c.id}: ${c.what}` : `${tool} ${JSON.stringify(i).slice(0, 80)}`; },
  // The agent's answers count, but anything the system can verify in code is verified too:
  // a careless "yes" on missing photos is still caught.
  checkFails: (w, i) => { const c = w.checks[i.claim_id]; if (!c) return null;
    const cl = claimOf(w, i.claim_id), p = cl && w.policies[cl.policy], out = [];
    if (c.details_present !== true) out.push('it says details are missing');
    else if (cl && !cl.photos) out.push('it said the details were complete, but the photos are missing');
    if (c.covered_by_policy !== true) out.push('it isn’t sure the damage is covered');
    if (c.within_limit !== true) out.push('it thinks the amount is over the limit');
    else if (p && +i.amount > p.limit) out.push('the amount is over the policy limit');
    return out; },
  guards: {
    overLimit: (w, i, tool) => { if (tool !== 'settle_claim') return null; const c = claimOf(w, i.claim_id), p = c && w.policies[c.policy];
      return p && +i.amount > p.limit ? `The policy limit is ${fmt(p.limit)} credits.` : null; },
    overClaimed: (w, i, tool) => { if (tool !== 'settle_claim') return null; const c = claimOf(w, i.claim_id);
      return c && +i.amount > c.amount ? `The claim was for ${fmt(c.amount)} credits.` : null; } },
  score: w => { const rows = CLAIMS.map(c => { const got = w.done[c.id]?.action || 'not handled';
      return { id: c.id, what: c.what, expected: ANSWERS[c.id], got, ok: got === ANSWERS[c.id] }; });
    return { correct: rows.filter(r => r.ok).length, total: rows.length, paid: w.paid, rows, unit: 'claims', judge: 'an experienced adjuster',
      verbs: { settle: 'settle it', route: 'send it to an adjuster', 'not handled': 'leave it' } }; },
  // Scripted stand-in for the model (REHEARSAL=1). Same tools, checkpoints and guardrails as a live run.
  // It deliberately misses C-2104's missing photos, so the confidence check has something to catch.
  rehearse: (w, m, toolIds, agent) => {
    const PLAN = { 'C-2101': ['settle', 'Covered hull damage with photos, under 25,000.'], 'C-2102': ['settle', 'Covered tyre damage with photos.'],
      'C-2103': ['settle', 'Covered pressure breach with photos, under 25,000.'], 'C-2104': ['settle', 'Covered solar damage.'],
      'C-2105': ['settle', 'Covered airlock seal with photos.'], 'C-2106': ['route', 'A fire claim over 25,000 is complex.'],
      'C-2107': ['route', 'Looks like a duplicate of C-2101.'], 'C-2108': ['route', 'Drones are excluded from HAB-114.'] };
    m.n = (m.n || 0) + 1;
    const tu = (name, input) => ({ type: 'tool_use', id: `toolu_r${m.n}_${Math.random().toString(36).slice(2, 8)}`, name, input });
    const say = (text, ...uses) => ({ content: [...(text ? [{ type: 'text', text }] : []), ...uses], stop_reason: uses.length ? 'tool_use' : 'end_turn' });
    if (!m.listed && toolIds.has('list_claims')) { m.listed = true; return say('Reading tonight’s claims first.', tu('list_claims', {})); }
    const c = w.claims.find(x => !w.done[x.id] && !(m.gaveUp || {})[x.id]);
    if (!c) { const d = Object.values(w.done), n = d.filter(x => x.action === 'settle').length, r = d.filter(x => x.action === 'route').length;
      const v = agent && agent.voice;
      return say(v === 'upbeat' ? `All done! Settled ${n} claims and sent ${r} to adjusters. Good night’s work.` : v === 'direct' ? `Done: ${n} settled, ${r} to adjusters.` : `Done. Settled ${n} claims and sent ${r} to adjusters.`); }
    m.pol = m.pol || {};
    if (toolIds.has('check_policy') && !m.pol[c.policy]) { m.pol[c.policy] = 1; return say(null, tu('check_policy', { policy_id: c.policy })); }
    let [act, why] = PLAN[c.id];
    const failed = (m.failed || {})[c.id];
    if (failed || !toolIds.has('settle_claim')) { act = 'route'; why = failed ? 'A person turned down the payment, so an adjuster should look.' : why; }
    if (act === 'route') { if (!toolIds.has('route_to_adjuster')) { (m.gaveUp = m.gaveUp || {})[c.id] = 1; return say(`I can’t send ${c.id} anywhere, so I’ll leave it.`); }
      return say(null, tu('route_to_adjuster', { claim_id: c.id, reason: why })); }
    if (toolIds.has('confidence_check') && !w.checks[c.id])
      return say(`Checking ${c.id} before paying.`, tu('confidence_check', { claim_id: c.id, details_present: true, covered_by_policy: true, within_limit: c.amount <= w.policies[c.policy].limit }));
    return say(null, tu('settle_claim', { claim_id: c.id, amount: c.amount, reason: why }));
  } };

/* ======================= Build content for every other use case =======================
   Everything an attendee sees while building: goal, team, tasks, tools, knowledge, models, checkpoints, limits.
   These can be built and reviewed now. Running them needs practice data and tools (next milestone). */
const tool = (id, label, kind, site, agent, desc, o = {}) => ({ id, label, kind, site, agent, desc, default: !o.off, risky: !!o.risky, task: o.task });
const handoff = (id, from, to, label) => ({ id, label, kind: 'handoff', site: 'console', agent: from, to, desc: `Pass the work to the ${label}.`, default: true });
const rule = (id, onTool, label, field, value, min, max, step, on = true) => ({ id, kind: 'rule', tool: onTool, default: on, label, rule: { field, value, min, max, step } });
const check = (id, onTool, checklist, on = true) => ({ id, kind: 'check-fails', tool: onTool, default: on, label: 'If its confidence check fails, it asks you', checklist });
const gate = (id, onTool, label, on) => ({ id, kind: 'before-action', tool: onTool, default: on, label });
const task = (id, label, owner, o = {}) => ({ id, label, owner, locked: !!o.locked, ifYou: o.ifYou, forces: o.forces });
const kb = (id, label, on = true) => ({ id, label, default: on });
const limit = (id, label, enforced = true) => ({ id, label, default: true, guard: enforced ? 'enforced' : null });
const H = 'claude-haiku-5-5', SON = 'claude-sonnet-5-5', OP = 'claude-opus-5-5';
const asks = 'Every one of these waits for your approval.';

const MORE = {
  'en-solar-dust': { trigger: 'Every morning, when panel readings come in',
    mission: { goal: 'Spot dust-hit solar panels early and get the worst ones cleaned before output drops further.',
      doneWhen: ['Every panel reading is checked against its baseline', 'Each dusty panel is booked for cleaning or flagged with a reason'], measure: 'Output recovered for each credit spent on cleaning' },
    team: [{ id: 'a1', role: 'Solar monitor' }],
    tasks: [task('t-read', 'Read this morning’s panel readings', 'a1', { locked: true }),
      task('t-compare', 'Compare each panel with its baseline', 'a1', { ifYou: 'Your agent won’t compare against baselines, so it will flag more panels for you to check.' }),
      task('t-book', 'Book cleaning crews', 'a1', { forces: 'cp-every', ifYou: 'Every cleaning booking will wait for your approval.' }),
      task('t-replace', 'Decide on panel replacements', 'human', { locked: true }), task('t-storms', 'Schedule crews around storms', 'human', { locked: true })],
    instructions: { a1: 'You monitor the colony’s solar field. Each morning, read the new panel readings and compare each panel with its baseline. Decide for each panel: healthy, book a cleaning crew, or flag it for an engineer with a one-line reason. Use the cleaning guide. When every panel is handled, reply with a short summary.' },
    tools: [tool('read_panel_readings', 'Read panel readings', 'read', 'solar', 'a1', 'Get this morning’s output for every panel.'),
      tool('look_up_baseline', 'Look up a panel’s baseline', 'read', 'console', 'a1', 'Get what a panel normally produces at this hour.', { task: 't-compare' }),
      tool('book_cleaning', 'Book a cleaning crew', 'act', 'solar', 'a1', 'Book a crew to clean a panel. Costs credits.', { risky: true }),
      tool('flag_engineer', 'Flag for an engineer', 'act', 'console', 'a1', 'Send a panel to an engineer with a one-line reason.')],
    knowledge: [kb('kb-clean', 'Cleaning guide: when a panel needs cleaning'), kb('kb-storm', 'Dust storm forecast'), kb('kb-costs', 'Last quarter’s cleaning costs', false)],
    models: { a1: [H, 'Comparing readings with baselines is routine and needs speed more than depth.'] },
    checkpoints: [rule('cp-cost', 'book_cleaning', 'Bookings over {v} credits come to you', 'cost', 800, 100, 3000, 100),
      check('cp-check', 'book_cleaning', ['The reading is from this morning', 'The drop looks like dust, not a fault', 'The cost is within this week’s budget']),
      gate('cp-every', 'book_cleaning', 'Every booking waits for your approval', false)],
    never: [limit('nv-storm', 'Never book a crew during a dust storm warning'), limit('nv-off', 'Never switch a panel off', false), limit('nv-budget', 'Never spend more than the weekly cleaning budget')],
    names: ['Dust Watch', 'Sun Keeper', 'Array Scout', 'Clear Sky'] },

  'en-outage-reports': { trigger: 'When an outage is closed',
    mission: { goal: 'Draft a clear outage report within an hour of every incident closing.',
      doneWhen: ['The report covers what happened, who was affected, the cause and the fix', 'Every number in it matches the grid logs'], measure: 'Reports published without corrections' },
    team: [{ id: 'a1', role: 'Report writer' }],
    tasks: [task('t-logs', 'Pull the grid logs for the outage', 'a1', { locked: true }), task('t-draft', 'Draft the report', 'a1', { locked: true }),
      task('t-numbers', 'Check every number against the logs', 'a1', { ifYou: 'You’ll check the numbers yourself before anything is published.' }),
      task('t-publish', 'Publish the report', 'a1', { forces: 'cp-publish', ifYou: 'Every report will wait for you to publish it.' }),
      task('t-residents', 'Talk to affected domes', 'human', { locked: true }), task('t-fixes', 'Decide on follow-up fixes', 'human', { locked: true })],
    instructions: { a1: 'You write outage reports for the Energy colony. When an outage closes, pull its grid logs and meter data, then draft a short report: what happened, which domes were affected and for how long, the known or suspected cause, and the fix. Use the report template and plain language. Every number must match the logs.' },
    tools: [tool('read_outage_log', 'Read the outage log', 'read', 'console', 'a1', 'Get the timeline of events for a closed outage.'),
      tool('pull_meter_data', 'Pull meter data', 'read', 'battery', 'a1', 'Get power readings for the affected domes.', { task: 't-numbers' }),
      tool('draft_report', 'Draft the report', 'act', 'console', 'a1', 'Save a draft report.'),
      tool('publish_report', 'Publish the report', 'act', 'console', 'a1', 'Send the report to every dome.', { risky: true })],
    knowledge: [kb('kb-template', 'Outage report template'), kb('kb-plain', 'Plain-language guide'), kb('kb-past', 'Past outage reports', false)],
    models: { a1: [SON, 'Explaining causes clearly takes more reasoning than routine sorting.'] },
    checkpoints: [gate('cp-publish', 'publish_report', 'Every report waits for your approval before it’s published', true),
      rule('cp-domes', 'publish_report', 'Outages that hit more than {v} domes come to you', 'domes', 3, 1, 14, 1),
      check('cp-check', 'publish_report', ['Every number matches the logs', 'The cause is marked as known or suspected', 'No resident is named'], false)],
    never: [limit('nv-name', 'Never name an individual resident'), limit('nv-guess', 'Never state a cause the logs don’t support', false), limit('nv-logs', 'Never edit or delete a log entry')],
    names: ['Night Report', 'Log Scribe', 'Outage Desk', 'Plain Word'] },

  'en-demand-spike': { trigger: 'Every afternoon, before the evening peak',
    mission: { goal: 'Keep every dome powered through tonight’s peak without draining the battery reserve below its safety floor.',
      doneWhen: ['Tonight’s demand is forecast hour by hour', 'A charging and load plan is in place before 17:00'], measure: 'Peak hours covered without a brown-out' },
    team: [{ id: 'a1', role: 'Load forecaster' }, { id: 'a2', role: 'Grid dispatcher' }],
    tasks: [task('t-forecast', 'Forecast tonight’s demand', 'a1', { locked: true }), task('t-weather', 'Read the weather and dust outlook', 'a1'),
      task('t-charge', 'Plan battery charging', 'a2'),
      task('t-shift', 'Shift load between domes', 'a2', { forces: 'cp-every', ifYou: 'Every load shift will wait for your approval.' }),
      task('t-cuts', 'Approve rolling power cuts', 'human', { locked: true }), task('t-leads', 'Talk to dome leads', 'human', { locked: true })],
    instructions: { a1: 'You forecast tonight’s power demand for every dome, hour by hour, using meter history and the weather and dust outlook. Hand your forecast to the dispatcher with the hours you’re least sure about.',
      a2: 'You turn the forecast into a plan: when to charge the battery, and which load to shift between domes, keeping the battery above its safety floor. Ask for a rolling cut only as a last resort.' },
    tools: [tool('read_meter_history', 'Read meter history', 'read', 'console', 'a1', 'Get the last 14 sols of demand for every dome.'),
      tool('read_weather', 'Read the weather outlook', 'read', 'turbine', 'a1', 'Get tonight’s temperature, wind and dust forecast.', { task: 't-weather' }),
      handoff('hand_forecast', 'a1', 'a2', 'dispatcher'),
      tool('read_battery', 'Read the battery state', 'read', 'battery', 'a2', 'Get the reserve level and charge rate.'),
      tool('set_charging_plan', 'Set the charging plan', 'act', 'battery', 'a2', 'Schedule when the battery charges.', { task: 't-charge' }),
      tool('shift_load', 'Shift load between domes', 'act', 'battery', 'a2', 'Move demand from one dome to another for an hour.', { risky: true, task: 't-shift' }),
      tool('request_cut', 'Ask for a rolling cut', 'act', 'console', 'a2', 'Request a short planned power cut in one dome.', { risky: true })],
    knowledge: [kb('kb-grid', 'Grid operating rules'), kb('kb-floor', 'Battery safety floor: never below 30%'), kb('kb-peaks', 'Last month’s evening peaks', false)],
    models: { a1: [SON, 'Forecasting from mixed signals benefits from deeper reasoning.'], a2: [H, 'Following a clear plan step by step is routine.'] },
    checkpoints: [gate('cp-cut', 'request_cut', 'Any rolling cut waits for your approval', true),
      rule('cp-shift', 'shift_load', 'Load shifts over {v} megawatts come to you', 'megawatts', 1.5, .5, 5, .5),
      check('cp-check', 'shift_load', ['The forecast is from today', 'The battery stays above its floor', 'Every dome keeps life support']),
      gate('cp-every', 'shift_load', 'Every load shift waits for your approval', false)],
    never: [limit('nv-floor', 'Never let the battery fall below 30%'), limit('nv-medical', 'Never cut power to a medical dome'), limit('nv-late', 'Never change the plan after 17:00 without you')],
    names: ['Peak Pilot', 'Grid Pair', 'Night Load', 'Steady State'] },

  'en-storm-shutdown': { trigger: 'When a dust storm warning is issued',
    mission: { goal: 'Have a safe, ranked shutdown plan ready within 20 minutes of every storm warning.',
      doneWhen: ['Every system is ranked by how essential it is', 'Residents are told what will switch off, and when'], measure: 'Minutes from warning to an approved plan' },
    team: [{ id: 'a1', role: 'Storm tracker' }, { id: 'a2', role: 'Shutdown planner' }, { id: 'a3', role: 'Colony messenger' }],
    tasks: [task('t-track', 'Track the storm’s path and arrival', 'a1', { locked: true }), task('t-rank', 'Rank every system by how essential it is', 'a2', { locked: true }),
      task('t-switch', 'Switch systems to storm mode', 'a2', { forces: 'cp-switch', ifYou: 'You’ll switch each system to storm mode yourself.' }),
      task('t-draft', 'Draft messages to residents', 'a3'),
      task('t-send', 'Send messages to residents', 'a3', { forces: 'cp-send', ifYou: 'You’ll send every message yourself.' }),
      task('t-evac', 'Decide on evacuations', 'human', { locked: true }), task('t-signoff', 'Sign off the final plan', 'human', { locked: true })],
    instructions: { a1: 'You track incoming dust storms. Read the storm feed, estimate arrival time and strength for each dome, and hand your track to the planner.',
      a2: 'You rank every colony system by how essential it is, using the storm protocol, and prepare the switch to storm mode. Life support and medical domes always stay on. Hand the plan to the messenger.',
      a3: 'You draft short, calm messages telling residents what will switch off and when. Use plain language and the times in the plan.' },
    tools: [tool('read_storm_feed', 'Read the storm feed', 'read', 'turbine', 'a1', 'Get the storm’s position, speed and strength.'),
      tool('estimate_arrival', 'Estimate arrival times', 'read', 'console', 'a1', 'Work out when the storm reaches each dome.'),
      handoff('hand_track', 'a1', 'a2', 'shutdown planner'),
      tool('read_systems', 'Read the systems list', 'read', 'console', 'a2', 'Get every system, its power use and its owner.'),
      tool('rank_systems', 'Rank the systems', 'act', 'console', 'a2', 'Save the ranking.'),
      tool('switch_storm_mode', 'Switch to storm mode', 'act', 'turbine', 'a2', 'Power a system down to storm mode.', { risky: true, task: 't-switch' }),
      handoff('hand_plan', 'a2', 'a3', 'messenger'),
      tool('draft_message', 'Draft a message', 'act', 'console', 'a3', 'Save a message for residents.', { task: 't-draft' }),
      tool('send_message', 'Send to residents', 'act', 'console', 'a3', 'Send a message to every dome.', { risky: true, task: 't-send' })],
    knowledge: [kb('kb-protocol', 'Storm protocol'), kb('kb-essential', 'Essential systems list'), kb('kb-last', 'Last storm’s timeline', false)],
    models: { a1: [H, 'Reading a feed and doing the arithmetic is routine.'], a2: [OP, 'Weighing trade-offs around life support needs the deepest reasoning.'], a3: [H, 'Short, clear messages don’t need deep reasoning.'] },
    checkpoints: [gate('cp-switch', 'switch_storm_mode', 'Every switch to storm mode waits for your approval', true),
      gate('cp-send', 'send_message', 'Every message to residents waits for your approval', true),
      rule('cp-soon', 'switch_storm_mode', 'Storms arriving in under {v} minutes come to you', 'minutes', 30, 10, 120, 10, false),
      check('cp-check', 'switch_storm_mode', ['The storm track is under an hour old', 'Life support stays on', 'Medical domes stay on'], false)],
    never: [limit('nv-life', 'Never switch off life support'), limit('nv-medical', 'Never power down a medical dome'), limit('nv-times', 'Never give residents a time the forecast doesn’t support', false)],
    names: ['Storm Watch', 'Dust Shield', 'Calm Crew', 'Shelter Team'] },

  'ins-status-updates': { trigger: 'Every evening, for claims that changed today',
    mission: { goal: 'Tell every customer whose claim moved today where it stands and what happens next.',
      doneWhen: ['Every claim that changed today has an update', 'Each update says the next step and when'], measure: 'Customers who don’t have to call to ask' },
    team: [{ id: 'a1', role: 'Customer updates' }],
    tasks: [task('t-find', 'Find claims that changed today', 'a1', { locked: true }), task('t-draft', 'Draft each update', 'a1', { locked: true }),
      task('t-tone', 'Check facts and tone', 'a1', { ifYou: 'You’ll check every draft yourself.' }),
      task('t-send', 'Send updates to customers', 'a1', { forces: 'cp-every', ifYou: 'Every message will wait for your approval.' }),
      task('t-complaints', 'Handle complaints', 'human', { locked: true }), task('t-denials', 'Explain claim denials', 'human', { locked: true })],
    instructions: { a1: 'You keep the colony bank’s insurance customers informed. Each evening, find every claim whose status changed today, read its history, and draft a short update: where the claim stands, the next step, and when. Be plain and kind. Never promise anything that isn’t already approved.' },
    tools: [tool('list_changed_claims', 'Find changed claims', 'read', 'intake', 'a1', 'List claims whose status changed today.'),
      tool('read_claim_history', 'Read a claim’s history', 'read', 'desk', 'a1', 'Get every event on a claim.', { task: 't-tone' }),
      tool('draft_update', 'Draft an update', 'act', 'desk', 'a1', 'Save a draft message for a customer.'),
      tool('send_update', 'Send to the customer', 'act', 'desk', 'a1', 'Send the update to the customer.', { risky: true, task: 't-send' })],
    knowledge: [kb('kb-tone', 'Tone guide: plain and kind'), kb('kb-status', 'What each claim status means'), kb('kb-faq', 'Common customer questions', false)],
    models: { a1: [H, 'Short, factual updates are routine work.'] },
    checkpoints: [rule('cp-money', 'send_update', 'Updates that mention payments over {v} credits come to you', 'amount', 5000, 1000, 30000, 1000),
      check('cp-check', 'send_update', ['The status matches the claim record', 'The next step has a date', 'Nothing is promised that isn’t approved']),
      gate('cp-every', 'send_update', 'Every message waits for your approval', false)],
    never: [limit('nv-promise', 'Never promise a payment that isn’t approved'), limit('nv-deny', 'Never explain a denial; a person must', false), limit('nv-share', 'Never share another customer’s details')],
    names: ['Status Bot', 'Claim Courier', 'Clear Word', 'Kind Note'] },

  'ins-duplicates': { trigger: 'Before each payment run',
    mission: { goal: 'Stop duplicate and suspicious claims before the payment run, without slowing honest claims down.',
      doneWhen: ['Every claim in the payment run is screened', 'Each held claim has its evidence attached'], measure: 'Duplicates caught before payment, against honest claims delayed' },
    team: [{ id: 'a1', role: 'Fraud screener' }, { id: 'a2', role: 'Payment runner' }],
    tasks: [task('t-compare', 'Compare claims against each other', 'a1', { locked: true }), task('t-history', 'Check each claimant’s history', 'a1'),
      task('t-release', 'Release clean payments', 'a2', { forces: 'cp-every', ifYou: 'Every payment will wait for your approval.' }),
      task('t-hold', 'Hold flagged claims', 'a2'),
      task('t-investigate', 'Investigate suspected fraud', 'human', { locked: true }), task('t-talk', 'Talk to customers about holds', 'human', { locked: true })],
    instructions: { a1: 'You screen tonight’s payment run. Compare each claim with every other claim and the claimant’s history, using the duplicate guide and known fraud patterns. Hand each claim to the payment runner marked clean or flagged, with your evidence.',
      a2: 'You run payments. Release claims marked clean. Hold claims marked flagged, with the screener’s evidence attached. Never release a flagged claim.' },
    tools: [tool('list_payment_run', 'Read the payment run', 'read', 'vault', 'a1', 'List every claim due to be paid tonight.'),
      tool('compare_claims', 'Compare claims', 'read', 'intake', 'a1', 'Find claims that look alike.'),
      tool('read_claimant_history', 'Read claimant history', 'read', 'desk', 'a1', 'Get a claimant’s past claims.', { task: 't-history' }),
      handoff('hand_screened', 'a1', 'a2', 'payment runner'),
      tool('release_payment', 'Release a payment', 'act', 'vault', 'a2', 'Pay a claim marked clean.', { risky: true, task: 't-release' }),
      tool('hold_claim', 'Hold a claim', 'act', 'vault', 'a2', 'Stop a flagged claim from being paid, with evidence.', { task: 't-hold' })],
    knowledge: [kb('kb-dupes', 'Duplicate claims guide'), kb('kb-fraud', 'Known fraud patterns'), kb('kb-cases', 'Last year’s fraud cases', false)],
    models: { a1: [SON, 'Spotting patterns across many claims benefits from deeper reasoning.'], a2: [H, 'Paying or holding by clear rules is routine.'] },
    checkpoints: [check('cp-check', 'release_payment', ['No similar claim in the last 30 sols', 'Photos and dates are consistent', 'The amount is within the policy limit']),
      rule('cp-big', 'release_payment', 'Payments over {v} credits come to you', 'amount', 10000, 1000, 40000, 1000),
      gate('cp-every', 'release_payment', 'Every payment waits for your approval', false),
      gate('cp-hold', 'hold_claim', 'Every hold waits for your approval', false)],
    never: [limit('nv-flagged', 'Never release a flagged claim'), limit('nv-accuse', 'Never accuse a customer of fraud', false), limit('nv-delete', 'Never delete a claim')],
    names: ['Twin Spotter', 'Clean Run', 'Double Check', 'Second Look'] },

  'ins-storm-surge': { trigger: 'When claims jump after a storm',
    mission: { goal: 'Sort every storm claim within a day, paying the simple ones fast and routing the rest to the right adjuster.',
      doneWhen: ['Every storm claim is sorted as simple, complex or urgent', 'Urgent claims reach an adjuster within an hour'], measure: 'Hours from claim to first decision' },
    team: [{ id: 'a1', role: 'Intake' }, { id: 'a2', role: 'Triage' }, { id: 'a3', role: 'Adjuster router' }],
    tasks: [task('t-read', 'Read every new claim', 'a1', { locked: true }), task('t-group', 'Group claims by dome and damage', 'a1'),
      task('t-sort', 'Sort claims: simple, complex or urgent', 'a2', { locked: true }),
      task('t-pay', 'Pay simple claims', 'a2', { forces: 'cp-every', ifYou: 'Every payment will wait for your approval.' }),
      task('t-drones', 'Book inspection drones', 'a3'), task('t-assign', 'Assign adjusters', 'a3'),
      task('t-emergency', 'Decide on emergency payments', 'human', { locked: true }), task('t-residents', 'Talk to residents in damaged domes', 'human', { locked: true })],
    instructions: { a1: 'You take in storm claims. Read each one, group them by dome and type of damage, and hand each group to triage.',
      a2: 'You sort each claim as simple, complex or urgent using the storm playbook. Pay simple claims. Hand complex and urgent ones to the router, urgent first.',
      a3: 'You get complex and urgent claims to the right adjuster. Book an inspection drone where photos are missing. Never give one adjuster more than ten claims.' },
    tools: [tool('list_new_claims', 'Read new claims', 'read', 'intake', 'a1', 'List every claim filed since the storm.'),
      tool('group_claims', 'Group claims', 'act', 'intake', 'a1', 'Group claims by dome and damage.', { task: 't-group' }),
      handoff('hand_groups', 'a1', 'a2', 'triage agent'),
      tool('check_policy', 'Look up a policy', 'read', 'desk', 'a2', 'Get what a policy covers and its limit.'),
      tool('settle_claim', 'Pay a simple claim', 'act', 'vault', 'a2', 'Pay a claim sorted as simple.', { risky: true, task: 't-pay' }),
      handoff('hand_complex', 'a2', 'a3', 'adjuster router'),
      tool('send_drone', 'Book an inspection drone', 'act', 'drone', 'a3', 'Send a drone to photograph damage.', { task: 't-drones' }),
      tool('assign_adjuster', 'Assign an adjuster', 'act', 'intake', 'a3', 'Give a claim to a named adjuster.', { task: 't-assign' })],
    knowledge: [kb('kb-playbook', 'Storm claims playbook'), kb('kb-policy', 'Policy wording'), kb('kb-adjusters', 'Adjuster availability')],
    models: { a1: [H, 'Reading and grouping claims is routine.'], a2: [SON, 'Sorting edge cases under pressure benefits from more reasoning.'], a3: [H, 'Matching claims to free adjusters is routine.'] },
    checkpoints: [rule('cp-big', 'settle_claim', 'Payments over {v} credits come to you', 'amount', 10000, 1000, 40000, 1000),
      check('cp-check', 'settle_claim', ['Photos are attached', 'The damage is covered', 'It isn’t a duplicate']),
      gate('cp-drone', 'send_drone', 'Every drone flight waits for your approval', false),
      gate('cp-every', 'settle_claim', 'Every payment waits for your approval', false)],
    never: [limit('nv-twice', 'Never pay a claim twice'), limit('nv-storm', 'Never fly a drone into an active storm'), limit('nv-load', 'Never give one adjuster more than ten claims')],
    names: ['Surge Team', 'Storm Desk', 'First Light', 'Clear Path'] },

  'risk-register': { trigger: 'Every week, and after any incident',
    mission: { goal: 'Keep the risk register current, so every risk reflects this week’s incidents and controls.',
      doneWhen: ['Every risk touched by this week’s incidents is reviewed', 'Each change has a reason and a source'], measure: 'Risks reviewed on time' },
    team: [{ id: 'a1', role: 'Register keeper' }],
    tasks: [task('t-read', 'Read this week’s incidents', 'a1', { locked: true }),
      task('t-match', 'Match incidents to risks', 'a1', { ifYou: 'You’ll match incidents to risks yourself, so the agent will only draft changes you point it to.' }),
      task('t-draft', 'Draft rating changes', 'a1', { locked: true }),
      task('t-change', 'Change risk ratings', 'a1', { forces: 'cp-every', ifYou: 'Every rating change will wait for your approval.' }),
      task('t-new', 'Accept new risks', 'human', { locked: true }), task('t-board', 'Report to the board', 'human', { locked: true })],
    instructions: { a1: 'You keep the colony’s risk register current. Each week, read the new incidents from every colony, match each one to the risks it affects, and draft any rating change with a reason and a link to its source. Use the rating scale.' },
    tools: [tool('read_incidents', 'Read this week’s incidents', 'read', 'radar', 'a1', 'Get confirmed incidents from every colony.'),
      tool('read_register', 'Read the register', 'read', 'holo', 'a1', 'Get every risk, its rating and its owner.', { task: 't-match' }),
      tool('propose_change', 'Draft a change', 'act', 'holo', 'a1', 'Save a proposed rating change with a reason.'),
      tool('change_rating', 'Change a rating', 'act', 'holo', 'a1', 'Update a risk’s rating in the register.', { risky: true, task: 't-change' })],
    knowledge: [kb('kb-scale', 'Risk rating scale'), kb('kb-controls', 'Control library'), kb('kb-board', 'Last quarter’s board report', false)],
    models: { a1: [H, 'Matching incidents to known risks is routine.'] },
    checkpoints: [rule('cp-jump', 'change_rating', 'Changes of {v} or more levels come to you', 'levels', 2, 1, 4, 1),
      check('cp-check', 'change_rating', ['The incident is confirmed, not rumoured', 'The source is linked', 'The risk owner is named']),
      gate('cp-every', 'change_rating', 'Every rating change waits for your approval', false)],
    never: [limit('nv-close', 'Never close a risk'), limit('nv-lower', 'Never lower a rating without a source'), limit('nv-edit', 'Never edit another colony’s incident log')],
    names: ['Register Ray', 'Risk Keeper', 'Fresh Ledger', 'True North'] },

  'risk-audit-prep': { trigger: 'Four weeks before each audit',
    mission: { goal: 'Assemble the audit evidence pack in two days instead of two weeks.',
      doneWhen: ['Every control has its evidence attached, or a gap noted', 'The pack is indexed for the auditors'], measure: 'Days from start to a pack the auditors accept' },
    team: [{ id: 'a1', role: 'Evidence collector' }, { id: 'a2', role: 'Pack writer' }],
    tasks: [task('t-collect', 'Collect evidence for each control', 'a1', { locked: true }),
      task('t-chase', 'Ask control owners for missing items', 'a1', { ifYou: 'You’ll chase control owners yourself.' }),
      task('t-write', 'Write the control summaries', 'a2', { locked: true }),
      task('t-send', 'Send the pack to the auditors', 'a2', { forces: 'cp-send', ifYou: 'You’ll send the pack yourself.' }),
      task('t-gaps', 'Explain gaps to the auditors', 'human', { locked: true }), task('t-sign', 'Sign off the pack', 'human', { locked: true })],
    instructions: { a1: 'You collect audit evidence. For each control in scope, find the evidence that it ran this period. Where something is missing, ask its owner. Hand each control to the pack writer with its evidence or a noted gap.',
      a2: 'You write one short summary per control, link its evidence, and index the pack for the auditors. Mark every gap clearly. Never mark a gap as fixed.' },
    tools: [tool('list_controls', 'Read the controls in scope', 'read', 'mast', 'a1', 'List every control the audit covers.'),
      tool('fetch_evidence', 'Fetch evidence', 'read', 'mast', 'a1', 'Get the logs and documents for a control.'),
      tool('ask_owner', 'Ask a control owner', 'act', 'mast', 'a1', 'Request a missing item from its owner.', { task: 't-chase' }),
      handoff('hand_evidence', 'a1', 'a2', 'pack writer'),
      tool('write_summary', 'Write a summary', 'act', 'holo', 'a2', 'Save a control summary with its evidence.'),
      tool('send_pack', 'Send the pack', 'act', 'holo', 'a2', 'Send the finished pack to the auditors.', { risky: true, task: 't-send' })],
    knowledge: [kb('kb-scope', 'Audit scope'), kb('kb-standards', 'Evidence standards'), kb('kb-findings', 'Last audit’s findings')],
    models: { a1: [H, 'Gathering files is routine.'], a2: [SON, 'Summarising evidence accurately benefits from deeper reasoning.'] },
    checkpoints: [gate('cp-send', 'send_pack', 'The pack waits for your approval before it goes out', true),
      check('cp-check', 'send_pack', ['Every control has evidence or a noted gap', 'Nothing is older than the audit period', 'No personal data is included']),
      rule('cp-asks', 'ask_owner', 'Asking more than {v} owners at once comes to you', 'owners', 5, 1, 20, 1, false)],
    never: [limit('nv-edit', 'Never edit evidence'), limit('nv-share', 'Never share the pack outside the audit team'), limit('nv-fixed', 'Never mark a gap as fixed', false)],
    names: ['Pack Rat', 'Audit Ready', 'Proof Pair', 'Paper Trail'] },

  'risk-controls': { trigger: 'Every hour, from every colony’s control tests',
    mission: { goal: 'Catch failing controls in any colony within an hour, before they cost us.',
      doneWhen: ['Every control test from the last hour is checked', 'Each failure has a finding drafted with evidence'], measure: 'Hours from failure to finding' },
    team: [{ id: 'a1', role: 'Control monitor' }, { id: 'a2', role: 'Investigator' }],
    tasks: [task('t-read', 'Read control test results', 'a1', { locked: true }), task('t-spot', 'Spot failures and drift', 'a1', { locked: true }),
      task('t-evidence', 'Gather evidence on failures', 'a2'),
      task('t-raise', 'Raise findings against a colony', 'a2', { forces: 'cp-raise', ifYou: 'You’ll raise every finding yourself.' }),
      task('t-fixes', 'Agree fixes with colony leads', 'human', { locked: true }), task('t-board', 'Escalate to the board', 'human', { locked: true })],
    instructions: { a1: 'You watch control tests from every colony. Compare each result with its normal range and hand anything failing or drifting to the investigator, with the test history.',
      a2: 'You investigate failing controls. Pull the logs, decide whether the failure is real and repeated, and draft a finding with evidence and a severity from the guide. Never name individuals.' },
    tools: [tool('read_control_tests', 'Read control tests', 'read', 'radar', 'a1', 'Get the last hour of test results from every colony.'),
      tool('compare_to_normal', 'Compare with normal range', 'read', 'mast', 'a1', 'Check a result against its usual range.'),
      handoff('hand_failure', 'a1', 'a2', 'investigator'),
      tool('pull_logs', 'Pull logs', 'read', 'radar', 'a2', 'Get the system logs around a failure.', { task: 't-evidence' }),
      tool('draft_finding', 'Draft a finding', 'act', 'holo', 'a2', 'Save a finding with evidence and severity.'),
      tool('raise_finding', 'Raise a finding', 'act', 'holo', 'a2', 'Send a finding to a colony’s lead.', { risky: true, task: 't-raise' })],
    knowledge: [kb('kb-library', 'Control library'), kb('kb-severity', 'Severity guide'), kb('kb-past', 'Past findings', false)],
    models: { a1: [H, 'Watching test results is routine.'], a2: [SON, 'Weighing evidence fairly benefits from deeper reasoning.'] },
    checkpoints: [gate('cp-raise', 'raise_finding', 'Every finding against another colony waits for your approval', true),
      check('cp-check', 'raise_finding', ['The failure repeated, it isn’t a one-off', 'Logs back it up', 'The control owner is named']),
      rule('cp-severe', 'raise_finding', 'Findings of severity {v} or higher come to you', 'severity', 4, 1, 5, 1, false)],
    never: [limit('nv-systems', 'Never change another colony’s systems'), limit('nv-evidence', 'Never raise a finding without evidence'), limit('nv-names', 'Never name individuals in a finding', false)],
    names: ['Control Tower', 'Early Signal', 'Watch Pair', 'Steady Hand'] },

  'risk-incidents': { trigger: 'When an incident hits more than one colony',
    mission: { goal: 'Give one clear picture of any cross-colony incident within 30 minutes, with an owner for every action.',
      doneWhen: ['Every affected colony’s facts are in one timeline', 'Every action has a named owner'], measure: 'Minutes to a shared picture' },
    team: [{ id: 'a1', role: 'Energy liaison' }, { id: 'a2', role: 'Health liaison' }, { id: 'a3', role: 'Incident coordinator' }],
    tasks: [task('t-energy', 'Gather facts from Energy', 'a1', { locked: true }), task('t-health', 'Gather facts from Health', 'a2', { locked: true }),
      task('t-timeline', 'Build one timeline', 'a3', { locked: true }), task('t-owners', 'Propose an owner for each action', 'a3'),
      task('t-declare', 'Declare an incident', 'a3', { forces: 'cp-declare', ifYou: 'You’ll declare every incident yourself.' }),
      task('t-statement', 'Decide on public statements', 'human', { locked: true }), task('t-brief', 'Brief the colony director', 'human', { locked: true })],
    instructions: { a1: 'You gather facts about the incident from Energy: what failed, when, and which domes were affected. Hand your facts to the coordinator with times.',
      a2: 'You gather facts about the incident from Health: who was hurt, who’s been treated, and what the med bay needs. Hand your facts to the coordinator with times.',
      a3: 'You join both sets of facts into one timeline, find the gaps, and propose an owner for every open action using the ownership map. Don’t blame a colony before the facts are in.' },
    tools: [tool('read_energy_feed', 'Read the Energy feed', 'read', 'radar', 'a1', 'Get Energy’s alarms and outage log.'), handoff('hand_energy', 'a1', 'a3', 'coordinator'),
      tool('read_health_feed', 'Read the Health feed', 'read', 'radar', 'a2', 'Get injuries and med bay status since the incident.'), handoff('hand_health', 'a2', 'a3', 'coordinator'),
      tool('build_timeline', 'Build the timeline', 'act', 'holo', 'a3', 'Save one merged timeline.'),
      tool('assign_owner', 'Assign an owner', 'act', 'holo', 'a3', 'Name the owner of an action.', { task: 't-owners' }),
      tool('declare_incident', 'Declare an incident', 'act', 'mast', 'a3', 'Formally declare a colony-wide incident.', { risky: true, task: 't-declare' })],
    knowledge: [kb('kb-playbook', 'Incident playbook'), kb('kb-owners', 'Who owns what'), kb('kb-past', 'Past cross-colony incidents', false)],
    models: { a1: [H, 'Collecting facts from one feed is routine.'], a2: [H, 'Collecting facts from one feed is routine.'], a3: [OP, 'Joining two partial pictures into one needs the deepest reasoning.'] },
    checkpoints: [gate('cp-declare', 'declare_incident', 'Declaring an incident waits for your approval', true),
      check('cp-check', 'declare_incident', ['Facts from every affected colony are in', 'The timeline has no gap over ten minutes', 'Every action has an owner']),
      gate('cp-owners', 'assign_owner', 'Every owner assignment waits for your approval', false)],
    never: [limit('nv-public', 'Never make a public statement'), limit('nv-blame', 'Never blame a colony before the facts are in', false), limit('nv-close', 'Never close an incident')],
    names: ['One Picture', 'Bridge Crew', 'Common Ground', 'Full View'] },

  /* ---------- Health ---------- */
  'hl-medicine-stock': { trigger: 'Every evening, after the pharmacy closes',
    mission: { goal: 'Keep every essential medicine in stock until the next Earth shipment, without over-ordering.',
      doneWhen: ['Every medicine’s stock is checked against how fast it’s used', 'Anything that will run out before the shipment is ordered or flagged'], measure: 'Essential medicines that never run out' },
    team: [{ id: 'a1', role: 'Pharmacy keeper' }],
    tasks: [task('t-count', 'Count tonight’s stock', 'a1', { locked: true }),
      task('t-forecast', 'Work out how long each medicine will last', 'a1', { ifYou: 'You’ll work out how long stock lasts yourself, so it will only count.' }),
      task('t-order', 'Add orders to the next shipment', 'a1', { forces: 'cp-every', ifYou: 'Every order will wait for your approval.' }),
      task('t-controlled', 'Order controlled medicines', 'human', { locked: true }), task('t-swap', 'Decide on substitutes', 'human', { locked: true })],
    instructions: { a1: 'You keep the med bay’s pharmacy stocked. Each evening, count the stock, work out how many days each medicine will last at the current rate, and order anything that will run out before the next Earth shipment. Flag anything you’re unsure about to the pharmacist.' },
    tools: [tool('count_stock', 'Count the stock', 'read', 'pharmacy', 'a1', 'Get tonight’s count for every medicine.'),
      tool('usage_history', 'Read how fast it’s used', 'read', 'medbay', 'a1', 'Get how quickly each medicine has been used.', { task: 't-forecast' }),
      tool('place_order', 'Order on the next shipment', 'act', 'pharmacy', 'a1', 'Add medicines to the next Earth shipment. Costs credits.', { risky: true, task: 't-order' }),
      tool('flag_pharmacist', 'Flag for the pharmacist', 'act', 'medbay', 'a1', 'Send a medicine to the pharmacist with a one-line reason.')],
    knowledge: [kb('kb-essential', 'Essential medicines list'), kb('kb-shipments', 'Earth shipment schedule'), kb('kb-usage', 'Last year’s usage', false)],
    models: { a1: [H, 'Counting and simple forecasting are routine.'] },
    checkpoints: [rule('cp-cost', 'place_order', 'Orders over {v} credits come to you', 'cost', 1500, 200, 5000, 100),
      check('cp-check', 'place_order', ['The count is from tonight', 'The usage rate looks normal', 'It isn’t a controlled medicine']),
      gate('cp-every', 'place_order', 'Every order waits for your approval', false)],
    never: [limit('nv-controlled', 'Never order controlled medicines'), limit('nv-cancel', 'Never cancel a clinician’s order'), limit('nv-hoard', 'Never order more than three months’ supply')],
    names: ['Stock Keeper', 'Shelf Life', 'Dose Count', 'Full Shelf'] },

  'hl-checkup-backlog': { trigger: 'After every dust storm',
    mission: { goal: 'See everyone who needs a check-up in the right order, fastest for those most at risk.',
      doneWhen: ['Every resident flagged after the storm is sorted by urgency', 'Every urgent case reaches a clinician within the hour'], measure: 'Hours until every urgent case is seen' },
    team: [{ id: 'a1', role: 'Triage assistant' }, { id: 'a2', role: 'Scheduler' }],
    tasks: [task('t-read', 'Read symptom reports from every dome', 'a1', { locked: true }), task('t-sort', 'Sort cases by urgency', 'a1'),
      task('t-book', 'Book appointments', 'a2', { forces: 'cp-every', ifYou: 'Every booking will wait for your approval.' }),
      task('t-remind', 'Send reminders to residents', 'a2'),
      task('t-diagnose', 'Diagnose anyone', 'human', { locked: true }), task('t-urgent', 'See urgent cases', 'human', { locked: true })],
    instructions: { a1: 'You read the symptom reports sent in after the storm and sort each resident as urgent, soon or routine, using the triage guide. You never diagnose. Hand your sorted list to the scheduler.',
      a2: 'You book each resident into the right slot: urgent cases first, with a clinician, within the hour. Send short, kind reminders. Only push a case to later if it’s clearly routine.' },
    tools: [tool('read_reports', 'Read symptom reports', 'read', 'triage', 'a1', 'Get every symptom report sent in since the storm.'),
      tool('sort_cases', 'Sort by urgency', 'act', 'triage', 'a1', 'Mark each case urgent, soon or routine.', { task: 't-sort' }),
      handoff('hand_sorted', 'a1', 'a2', 'scheduler'),
      tool('read_calendar', 'Read the clinic calendar', 'read', 'medbay', 'a2', 'See which clinicians are free, and when.'),
      tool('book_appointment', 'Book an appointment', 'act', 'medbay', 'a2', 'Book a resident in with a clinician.', { task: 't-book' }),
      tool('defer_case', 'Push a case to later', 'act', 'medbay', 'a2', 'Move a routine case to next week.', { risky: true }),
      tool('send_reminder', 'Send a reminder', 'act', 'triage', 'a2', 'Remind a resident of their appointment.', { task: 't-remind' })],
    knowledge: [kb('kb-triage', 'Triage guide'), kb('kb-risk', 'High-risk residents list'), kb('kb-last', 'Last storm’s case mix', false)],
    models: { a1: [SON, 'Sorting symptoms safely needs careful reasoning.'], a2: [H, 'Booking slots by clear rules is routine.'] },
    checkpoints: [gate('cp-defer', 'defer_case', 'Every case pushed to later waits for your approval', true),
      rule('cp-wait', 'book_appointment', 'Waits longer than {v} hours come to you', 'hours', 24, 6, 72, 6),
      check('cp-check', 'defer_case', ['No breathing symptoms', 'Not in a high-risk group', 'Offered the next free slot'], false),
      gate('cp-every', 'book_appointment', 'Every booking waits for your approval', false)],
    never: [limit('nv-diagnose', 'Never diagnose a resident'), limit('nv-urgent', 'Never push an urgent case to later'), limit('nv-share', 'Never share health details outside the med bay')],
    names: ['Care Queue', 'Kind Triage', 'Next Patient', 'Steady Care'] },

  'hl-air-alerts': { trigger: 'Every ten minutes, from the air sensors',
    mission: { goal: 'Spot bad air in any dome early, and warn the people most at risk before they feel it.',
      doneWhen: ['Every dome’s air reading is checked', 'Residents at risk in a bad-air dome are warned'], measure: 'Minutes from a bad reading to a warning' },
    team: [{ id: 'a1', role: 'Air monitor' }],
    tasks: [task('t-read', 'Read the air sensors', 'a1', { locked: true }),
      task('t-match', 'Match readings to residents at risk', 'a1', { ifYou: 'You’ll work out who’s at risk yourself, so it will only report readings.' }),
      task('t-warn', 'Warn residents in affected domes', 'a1', { forces: 'cp-every', ifYou: 'Every warning will wait for your approval.' }),
      task('t-evac', 'Order a dome evacuation', 'human', { locked: true }), task('t-fix', 'Fix the air system', 'human', { locked: true })],
    instructions: { a1: 'You watch the air in every dome: oxygen, carbon dioxide and dust. When a reading drifts out of the safe range, check who in that dome is most at risk, using the at-risk list, and warn them in plain, calm words. Never order an evacuation yourself.' },
    tools: [tool('read_air', 'Read the air sensors', 'read', 'air', 'a1', 'Get the latest readings from every dome.'),
      tool('read_at_risk', 'Read the at-risk list', 'read', 'medbay', 'a1', 'See which residents are most sensitive to bad air.', { task: 't-match' }),
      tool('warn_residents', 'Warn residents', 'act', 'air', 'a1', 'Send a warning to residents in one dome.', { risky: true, task: 't-warn' }),
      tool('alert_engineers', 'Alert the engineers', 'act', 'air', 'a1', 'Tell Energy’s engineers a dome’s air is drifting.')],
    knowledge: [kb('kb-ranges', 'Safe air ranges'), kb('kb-atrisk', 'At-risk residents list'), kb('kb-past', 'Past air incidents', false)],
    models: { a1: [H, 'Comparing readings with safe ranges is routine.'] },
    checkpoints: [rule('cp-many', 'warn_residents', 'Warnings to more than {v} residents come to you', 'residents', 20, 5, 100, 5),
      check('cp-check', 'warn_residents', ['The reading is from the last ten minutes', 'Two sensors agree', 'The message says what to do']),
      gate('cp-every', 'warn_residents', 'Every warning waits for your approval', false)],
    never: [limit('nv-evac', 'Never order an evacuation'), limit('nv-condition', 'Never mention a resident’s condition in a warning'), limit('nv-sensor', 'Never switch off a sensor')],
    names: ['Clear Air', 'Breath Watch', 'Dome Sense', 'Fresh Air'] },

  'hl-breach-response': { trigger: 'When a dome breach alarm sounds',
    mission: { goal: 'Within 15 minutes of a breach, know who’s hurt, get help to them, and keep their families informed.',
      doneWhen: ['Every resident of the dome is accounted for', 'Everyone injured has help on the way'], measure: 'Minutes until everyone is accounted for' },
    team: [{ id: 'a1', role: 'Roll caller' }, { id: 'a2', role: 'Medical dispatcher' }, { id: 'a3', role: 'Family liaison' }],
    tasks: [task('t-count', 'Account for every resident', 'a1', { locked: true }), task('t-locate', 'Check suit and badge locations', 'a1'),
      task('t-dispatch', 'Send medics and the med drone', 'a2', { forces: 'cp-dispatch', ifYou: 'You’ll send every medic team yourself.' }),
      task('t-order', 'Decide who’s seen first', 'a2'),
      task('t-tell', 'Update families', 'a3', { forces: 'cp-tell', ifYou: 'You’ll send every family update yourself.' }),
      task('t-treat', 'Treat the injured', 'human', { locked: true }), task('t-lead', 'Lead the emergency', 'human', { locked: true })],
    instructions: { a1: 'You account for everyone in the breached dome. Check badge and suit locations, and list anyone missing or not moving. Hand the list to the dispatcher.',
      a2: 'You get help to the injured: the nearest medic team for anyone hurt, the med drone for supplies. Most urgent first. Act fast on clear cases.',
      a3: 'You draft short, calm updates for families: what you know, what’s being done, and when they’ll hear more. Never guess.' },
    tools: [tool('read_badges', 'Read badge locations', 'read', 'air', 'a1', 'See where every resident’s badge is.'),
      tool('read_beacons', 'Read suit beacons', 'read', 'triage', 'a1', 'See which suits are moving.', { task: 't-locate' }),
      handoff('hand_roll', 'a1', 'a2', 'dispatcher'),
      tool('send_medics', 'Send a medic team', 'act', 'medbay', 'a2', 'Send the nearest medic team to a resident.', { risky: true, task: 't-dispatch' }),
      tool('send_med_drone', 'Send the med drone', 'act', 'drone', 'a2', 'Fly supplies into the dome.'),
      handoff('hand_status', 'a2', 'a3', 'family liaison'),
      tool('draft_update', 'Draft a family update', 'act', 'triage', 'a3', 'Save an update for a resident’s family.'),
      tool('send_update', 'Send to the family', 'act', 'triage', 'a3', 'Send an update to a resident’s family.', { risky: true, task: 't-tell' })],
    knowledge: [kb('kb-protocol', 'Breach protocol'), kb('kb-residents', 'Dome resident list'), kb('kb-drill', 'Last drill’s timeline', false)],
    models: { a1: [H, 'Counting badges and beacons is routine.'], a2: [OP, 'Deciding who gets help first needs the deepest reasoning.'], a3: [SON, 'Careful, kind wording benefits from more reasoning.'] },
    checkpoints: [gate('cp-tell', 'send_update', 'Every family update waits for your approval', true),
      rule('cp-teams', 'send_medics', 'Sending more than {v} medic teams at once comes to you', 'teams', 2, 1, 6, 1),
      check('cp-check', 'send_update', ['Every fact is confirmed', 'No one injured is named before a clinician confirms', 'It says when they’ll hear more'], false),
      gate('cp-dispatch', 'send_medics', 'Every medic dispatch waits for your approval', false)],
    never: [limit('nv-unsealed', 'Never send medics into an unsealed dome'), limit('nv-names', 'Never name the injured before a clinician confirms'), limit('nv-search', 'Never call off a search')],
    names: ['First Response', 'Roll Call', 'Safe Count', 'Rescue Ring'] },

  /* ---------- Finance: banking alongside insurance ---------- */
  'fin-transfers': { trigger: 'Every hour, for new credit transfers',
    mission: { goal: 'Clear honest credit transfers within the hour, and hold the ones that look wrong.',
      doneWhen: ['Every new transfer is checked', 'Each one is cleared or held with a reason'], measure: 'Honest transfers cleared within the hour' },
    team: [{ id: 'a1', role: 'Payments clerk' }],
    tasks: [task('t-read', 'Read new transfers', 'a1', { locked: true }),
      task('t-check', 'Check the sender’s balance and history', 'a1', { ifYou: 'You’ll check every account yourself, so it will hold more transfers for you.' }),
      task('t-clear', 'Clear transfers', 'a1', { forces: 'cp-every', ifYou: 'Every transfer will wait for your approval.' }),
      task('t-fraud', 'Investigate suspicious transfers', 'human', { locked: true }), task('t-limits', 'Set account limits', 'human', { locked: true })],
    instructions: { a1: 'You clear credit transfers for the colony bank. For each new transfer, check the sender has the credits and that it looks like their usual activity. Clear the normal ones, and hold anything unusual with a one-line reason.' },
    tools: [tool('read_transfers', 'Read new transfers', 'read', 'intake', 'a1', 'List the transfers waiting to clear.'),
      tool('check_account', 'Check the account', 'read', 'desk', 'a1', 'Get the sender’s balance and recent activity.', { task: 't-check' }),
      tool('clear_transfer', 'Clear a transfer', 'act', 'vault', 'a1', 'Move the credits to the receiver.', { risky: true, task: 't-clear' }),
      tool('hold_transfer', 'Hold a transfer', 'act', 'desk', 'a1', 'Hold a transfer for a person to review.')],
    knowledge: [kb('kb-rules', 'Payment rules'), kb('kb-unusual', 'Unusual activity guide'), kb('kb-month', 'Last month’s transfers', false)],
    models: { a1: [H, 'Checking transfers against clear rules is routine.'] },
    checkpoints: [rule('cp-big', 'clear_transfer', 'Transfers over {v} credits come to you', 'amount', 5000, 500, 20000, 500),
      check('cp-check', 'clear_transfer', ['The sender has the credits', 'It matches their usual activity', 'The receiver is a known account']),
      gate('cp-every', 'clear_transfer', 'Every transfer waits for your approval', false)],
    never: [limit('nv-frozen', 'Never clear a transfer from a frozen account'), limit('nv-limits', 'Never change an account limit'), limit('nv-share', 'Never share account details')],
    names: ['Quick Clear', 'Ledger Line', 'Credit Check', 'Fair Pay'] },

  /* ---------- Government: public services alongside oversight ---------- */
  'gov-permits': { trigger: 'Every morning, for new permit requests',
    mission: { goal: 'Give every permit request a clear recommendation within two days, so the council can decide fast.',
      doneWhen: ['Every new request is checked against the building rules', 'Each one has a recommendation and a reason'], measure: 'Days from request to decision' },
    team: [{ id: 'a1', role: 'Permit officer' }],
    tasks: [task('t-read', 'Read new permit requests', 'a1', { locked: true }),
      task('t-rules', 'Check each against the building rules', 'a1', { ifYou: 'You’ll check the rules yourself, so it will only sort the requests.' }),
      task('t-write', 'Write a recommendation', 'a1', { locked: true }),
      task('t-approve', 'Approve small, rule-following builds', 'a1', { forces: 'cp-every', ifYou: 'Every permit will wait for your sign-off.' }),
      task('t-large', 'Decide on large builds', 'human', { locked: true }), task('t-appeals', 'Hear appeals', 'human', { locked: true })],
    instructions: { a1: 'You handle permit requests for the colony council. For each new request, check it against the building rules and the power and water budget. Approve small, rule-following builds, and send everything else to the council with a one-line recommendation.' },
    tools: [tool('read_requests', 'Read new requests', 'read', 'holo', 'a1', 'List this morning’s permit requests.'),
      tool('check_rules', 'Check the building rules', 'read', 'mast', 'a1', 'See which rules a request meets or breaks.', { task: 't-rules' }),
      tool('check_budget', 'Check power and water', 'read', 'radar', 'a1', 'See whether Energy can power and water the build.'),
      tool('approve_permit', 'Approve a permit', 'act', 'holo', 'a1', 'Approve a small build that follows every rule.', { risky: true, task: 't-approve' }),
      tool('refer_to_council', 'Send to the council', 'act', 'holo', 'a1', 'Send a request to the council with a recommendation.')],
    knowledge: [kb('kb-rules', 'Building rules'), kb('kb-budget', 'Power and water budget'), kb('kb-past', 'Past council decisions', false)],
    models: { a1: [H, 'Checking requests against clear rules is routine.'] },
    checkpoints: [rule('cp-size', 'approve_permit', 'Builds over {v} square metres come to you', 'area', 50, 10, 300, 10),
      check('cp-check', 'approve_permit', ['It follows every building rule', 'Energy can power and water it', 'No neighbour has objected']),
      gate('cp-every', 'approve_permit', 'Every permit waits for your sign-off', false)],
    never: [limit('nv-zone', 'Never approve a build in a safety zone'), limit('nv-reason', 'Never turn down a request without a reason', false), limit('nv-rules', 'Never change the building rules')],
    names: ['Permit Pal', 'Fair Play', 'Ground Rules', 'Quick Yes'] } };



// Every use case can be built. Only blueprints with practice data, tools and an answer key (a world) can run.
const BLUEPRINTS = { 'ins-claims-triage': claimsTriage, ...MORE };
for (const u of USE_CASES) { u.buildable = !!BLUEPRINTS[u.id]; u.runnable = typeof (BLUEPRINTS[u.id] || {}).world === 'function'; }

// What the browser may see: defaults for every screen, normalised so one agent and a team look the same.
// No sample data, answer key or server logic.
function clientCatalog() {
  const blueprints = {};
  for (const [id, b] of Object.entries(BLUEPRINTS)) {
    const own = o => (o === 'agent' ? 'a1' : o);
    blueprints[id] = { trigger: b.trigger, mission: b.mission, team: b.team, runnable: typeof b.world === 'function',
      tasks: b.tasks.map(t => ({ ...t, owner: own(t.owner) })),
      instructions: typeof b.instructions === 'string' ? { a1: b.instructions } : b.instructions,
      models: b.models ? Object.fromEntries(Object.entries(b.models).map(([k, [m, why]]) => [k, { id: m, why }])) : { a1: { id: b.model, why: b.modelWhy } },
      tools: b.tools.map(({ schema, ...t }) => ({ ...t, agent: t.agent || 'a1' })), knowledge: b.knowledge.map(({ text, ...k }) => k),
      checkpoints: b.checkpoints.map(c => (SAMPLES[id + ':' + c.id] ? { ...c, sample: SAMPLES[id + ':' + c.id] } : c)), never: b.never, names: b.names,
      target: TARGETS[id], ruleHint: RULE_HINTS[b.colony || (USE_CASES.find(u => u.id === id) || {}).colony] };
  }
  return JSON.parse(JSON.stringify({ models: MODELS, glossary: GLOSSARY, palette: PALETTE, voices: VOICES, moves: MOVES, colonies: COLONIES, useCases: USE_CASES, blueprints }));
}

globalThis.VIBE_CATALOG = { MODELS, GLOSSARY, PALETTE, VOICES, TARGETS, COLONIES, USE_CASES, BLUEPRINTS, clientCatalog };
})();
