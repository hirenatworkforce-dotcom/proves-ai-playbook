// Edit history for signed-in teams: what changed in a use case, in plain words.
// The server compares each save with the stored version, so the record does not depend on the browser.

const STAGE = { p: 'Prioritize', r: 'Ready', o: 'Operate', v: 'Validate', e: 'Embed', s: 'Scale' };
const KPI = { n: 'KPI name', u: 'KPI unit', dir: 'KPI direction', base: 'Baseline', target: 'Target', thr: 'Pass mark (%)' };
const RULES = { minWeeks: 'Weeks before a decision', adopt: 'Active users needed (%)' };
const ROI = {
  users: 'Users at full scale', h: 'Hours saved per user a week', rate: 'Cost per hour', hires: 'Hires a year',
  dd: 'Days saved per hire', vac: 'Cost of an open role per day', other: 'Other savings', lic: 'Annual license',
  impl: 'Implementation cost', ihrs: 'Internal project hours',
};
const WEEK = { act: 'active users %', pilot: 'pilot result', ctrl: 'control result', ovr: 'overrides', note: 'note' };
const MAX_CHANGES = 60;

const show = (v) => {
  if (v === undefined || v === null || v === '') return '–';
  if (typeof v === 'object') return JSON.stringify(v);
  return String(v);
};
const lockState = (l) => (!l ? 'not locked' : l.open ? 'unlocked for a change' : `locked (target ${show(l.target)}, pass mark ${show(l.thr)}%)`);

export function diffUseCase(a = {}, b = {}) {
  const out = [];
  const add = (f, x, y) => {
    const from = show(x), to = show(y);
    if (from !== to) out.push({ f, from: from.slice(0, 80), to: to.slice(0, 80) });
  };
  add('Name', a.name, b.name);
  for (const k in KPI) add(KPI[k], a.kpi?.[k], b.kpi?.[k]);
  add('Comparison', a.design, b.design);
  for (const k in RULES) add(RULES[k], a.rules?.[k], b.rules?.[k]);
  for (const k in ROI) add(`Value model: ${ROI[k]}`, a.roi?.[k], b.roi?.[k]);
  add('Value inputs confirmed', a.roiOk ? 'yes' : 'no', b.roiOk ? 'yes' : 'no');
  add('Starting KPI numbers confirmed', a.kpiOk ? 'yes' : 'no', b.kpiOk ? 'yes' : 'no');
  add('Target lock', lockState(a.kpiLock), lockState(b.kpiLock));
  add('Baseline lock', a.bl?.locked ? `version ${a.bl.locked.ver}: ${a.bl.locked.v}` : 'not locked', b.bl?.locked ? `version ${b.bl.locked.ver}: ${b.bl.locked.v}` : 'not locked');

  const ga = a.guards || [], gb = b.guards || [];
  for (let i = 0; i < Math.max(ga.length, gb.length); i++) {
    const name = gb[i]?.n || ga[i]?.n || `Guardrail ${i + 1}`;
    if (!ga[i] || !gb[i]) { add(`Guardrail: ${name}`, ga[i] ? 'present' : '', gb[i] ? 'present' : 'removed'); continue; }
    add(`Guardrail ${i + 1} name`, ga[i].n, gb[i].n);
    for (const [k, l] of [['base', 'baseline'], ['limit', 'worst acceptable'], ['res', 'pilot result']]) add(`${name}: ${l}`, ga[i][k], gb[i][k]);
  }
  const la = a.log || [], lb = b.log || [];
  for (let i = 0; i < Math.max(la.length, lb.length); i++) {
    if (!la[i] || !lb[i]) { add(`Week ${i + 1}`, la[i] ? 'logged' : '', lb[i] ? 'added' : 'removed'); continue; }
    for (const k in WEEK) add(`Week ${i + 1}: ${WEEK[k]}`, la[i][k], lb[i][k]);
  }
  const fa = a.fair || [], fb = b.fair || [];
  for (let i = 0; i < Math.max(fa.length, fb.length); i++) {
    const g = fb[i]?.g || fa[i]?.g || `Group ${i + 1}`;
    add(`Fairness ${g}: candidates seen`, fa[i]?.apps, fb[i]?.apps);
    add(`Fairness ${g}: advanced`, fa[i]?.sel, fb[i]?.sel);
  }
  for (const s in STAGE) {
    const ca = a.gates?.[s] || [], cb = b.gates?.[s] || [];
    for (let i = 0; i < Math.max(ca.length, cb.length); i++) add(`${STAGE[s]} checklist item ${i + 1}`, ca[i] ? 'ticked' : 'not ticked', cb[i] ? 'ticked' : 'not ticked');
  }
  // The pilot board: status, parking reason, fixes and decisions.
  const FIXN = ['Integration', 'Automation', 'AI', 'Already in your platform'];
  const pst = (p) => (!p ? 'not in the pilot' : p.st === 'parked' ? `parked (${p.reason || 'no reason given'})` : p.st === 'done' ? `decided: ${p.dec || '–'}` : 'active');
  add('Pilot status', pst(a.pilot), pst(b.pilot));
  if (a.pilot && b.pilot) {
    add('Pilot fixes', (a.pilot.fixes || []).map((j) => FIXN[j]).join(', '), (b.pilot.fixes || []).map((j) => FIXN[j]).join(', '));
    add('Pilot measurement starts at week', (a.pilot.from || 0) + 1, (b.pilot.from || 0) + 1);
  }
  // A reason given when unlocking the target is part of the record.
  const reasons = (x) => (x.kpiLog || []).filter((e) => e.kind === 'unlock').map((e) => e.reason);
  const ra = reasons(a), rb = reasons(b);
  if (rb.length > ra.length) add('Reason for changing the target', '', rb[rb.length - 1]);
  return out.slice(0, MAX_CHANGES);
}

// Fold a newer set of changes into an earlier entry: keep the first "from", take the latest "to".
export function mergeChanges(older, newer) {
  const m = new Map(older.map((c) => [c.f, { ...c }]));
  for (const c of newer) {
    const prev = m.get(c.f);
    if (prev) prev.to = c.to; else m.set(c.f, { ...c });
  }
  return [...m.values()].filter((c) => c.from !== c.to).slice(0, MAX_CHANGES);
}
