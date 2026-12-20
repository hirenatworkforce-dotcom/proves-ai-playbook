// Tests for the web app's calculations (web/calc.js): value model, decision rules,
// fairness screen, confidence check, estimate labels and the pilot lock.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const web = new URL('../../web/', import.meta.url);
const ctx = { module: { exports: {} } };
vm.createContext(ctx);
vm.runInContext(readFileSync(new URL('data.js', web), 'utf8') + '\n;globalThis.T=T;globalThis.ST=ST;globalThis.GATES=GATES;', ctx);
vm.runInContext(readFileSync(new URL('calc.js', web), 'utf8'), ctx);
const C = ctx.module.exports;
const T = ctx.T;

// A scheduling pilot shaped like the worked example: 8 weeks, control group, lower is better.
function pilot(over = {}) {
  const t = T.find(x => x.id === 'sched');
  const u = {
    tpl: 'sched', sc: { value: 5, vol: 5, meas: 5, feas: 4, risk: 1 },
    kpi: { n: t.kpi[0], u: t.kpi[1], dir: 'down', base: 76, target: 12, thr: 50 },
    guards: [
      { n: 'Candidate satisfaction', u: 'score of 5', dir: 'up', base: 4.1, limit: 4.0, res: 4.5 },
      { n: 'Interview no-show rate', u: '%', dir: 'down', base: 14, limit: 16, res: 11 },
    ],
    design: 'control',
    log: [70, 48, 30, 18, 14, 11, 10, 9].map((p, i) => ({ act: [45, 62, 71, 78, 82, 85, 86, 88][i], pilot: p, ctrl: [77, 74, 79, 75, 78, 76, 73, 77][i] })),
    fair: [{ g: 'Women', apps: 412, sel: 190 }, { g: 'Men', apps: 380, sel: 181 }],
    roi: { users: 40, h: 6, rate: 48, hires: 2400, dd: 2.5, vac: 60, other: 0, lic: 90000, impl: 40000, ihrs: 300 },
    gates: {},
  };
  return Object.assign(u, over);
}

test('t-test p-values match the t table', () => {
  assert.ok(Math.abs(C.tP(2.262, 9) - 0.05) < 0.001);
  assert.ok(Math.abs(C.tP(2.776, 4) - 0.05) < 0.001);
  assert.ok(Math.abs(C.tP(0, 10) - 1) < 1e-9);
});

test('value model reproduces the worked example', () => {
  const r = C.calc(pilot());
  assert.equal(r.vTime, 40 * 6 * 48 * 48);
  assert.equal(r.vSpeed, 2.5 * 2400 * 60);
  assert.equal(r.cost, 90000 + 40000 + 300 * 48);
  assert.equal(Math.round(r.net), 768560);
});

test('a strong, consistent pilot goes to production', () => {
  const r = C.calc(pilot());
  assert.equal(r.conf.level, 'clear');
  assert.equal(r.conf.better, 8);
  assert.equal(r.dec[0], 'Go to production');
});

test('too few weeks keeps the pilot running, and the rule can be changed', () => {
  const short = pilot({ log: pilot().log.slice(0, 5) });
  assert.equal(C.calc(short).dec[0], 'Keep running');
  short.rules = { minWeeks: 4 };
  assert.equal(C.calc(short).dec[0], 'Go to production');
});

test('a fairness ratio under 0.8 holds the decision', () => {
  const r = C.calc(pilot({ fair: [{ g: 'A', apps: 400, sel: 200 }, { g: 'B', apps: 400, sel: 120 }] }));
  assert.equal(r.fairPass, false);
  assert.ok(Math.abs(r.fairMin - 0.6) < 1e-9);
  assert.equal(r.dec[0], 'Hold');
});

test('small fairness groups are flagged', () => {
  const r = C.calc(pilot({ fair: [{ g: 'A', apps: 400, sel: 200 }, { g: 'Small', apps: 12, sel: 6 }] }));
  assert.deepEqual([...r.fairSmall], ['Small']);
  assert.ok(r.why.some(w => w.includes('few candidates')));
});

test('a breached guardrail holds the decision', () => {
  const u = pilot();
  u.guards[1].res = 20;
  assert.equal(C.calc(u).dec[0], 'Hold');
});

test('an improvement inside normal week-to-week noise does not go live', () => {
  const noisy = [60, 80, 40, 75, 30, 70, 35, 72].map((p, i) => ({ act: 90, pilot: p, ctrl: [70, 50, 80, 45, 72, 40, 75, 38][i] }));
  const u = pilot({ log: noisy, kpi: { ...pilot().kpi, thr: 5 } });
  const r = C.calc(u);
  assert.notEqual(r.conf.level, 'clear');
  assert.equal(r.dec[0], 'Keep running');
});

test('low adoption means iterate, no improvement means stop', () => {
  const low = pilot({ log: pilot().log.map(w => ({ ...w, act: 40 })) });
  assert.equal(C.calc(low).dec[0], 'Iterate');
  const flat = pilot({ log: pilot().log.map(w => ({ ...w, pilot: w.ctrl + 2 })) });
  assert.equal(C.calc(flat).dec[0], 'Stop');
});

test('before-and-after design compares pilot weeks with the baseline', () => {
  const u = pilot({ design: 'prepost', log: [20, 18, 15, 12, 11, 10].map(p => ({ act: 90, pilot: p, ctrl: '' })) });
  const c = C.confidence(u);
  assert.equal(c.design, 'baseline');
  assert.equal(c.level, 'clear');
});

test('estimate labels follow the inputs', () => {
  const u = pilot({ roi: { users: 20, h: 6, rate: 50, hires: 1000, dd: 2, vac: 60, other: 0, lic: 60000, impl: 30000, ihrs: 300 } });
  assert.equal(C.estState(u), 'default');
  u.roiAt = Date.parse('2026-12-01');
  u.roi.users = 35;
  assert.equal(C.estState(u, Date.parse('2026-12-10')), 'partial');
  u.roiOk = 1;
  assert.equal(C.estState(u, Date.parse('2026-12-10')), 'yours');
  assert.equal(C.estState(u, Date.parse('2027-04-01')), 'stale');
  assert.equal(C.estState({ ...u, sample: true }), 'sample');
});

test('starting KPI numbers are flagged until changed or confirmed', () => {
  const t = T.find(x => x.id === 'sched');
  const u = pilot({ kpi: { n: 'x', u: 'h', dir: 'down', base: t.kpi[3], target: t.kpi[4], thr: t.kpi[5] } });
  assert.equal(C.kpiIsDefault(u, 'target'), true);
  u.kpi.target = 10;
  assert.equal(C.kpiIsDefault(u, 'target'), false);
  u.kpiOk = 1;
  assert.equal(C.kpiIsDefault(u, 'thr'), false);
});

test('the lock records what was agreed when the pilot started', () => {
  const u = pilot();
  assert.equal(C.pilotStarted(u), true);
  assert.equal(C.pilotStarted(pilot({ log: [{ act: 50, pilot: '', ctrl: '' }] })), false);
  const snap = C.lockSnapshot(u);
  assert.equal(snap.target, 12);
  assert.equal(snap.thr, 50);
  assert.deepEqual([...snap.limits], [4.0, 16]);
  assert.equal(snap.rules.minWeeks, 6);
  u.kpiLock = { at: 1, ...snap };
  assert.equal(C.isLocked(u), true);
  u.kpiLock.open = true;
  assert.equal(C.isLocked(u), false);
});

test('a change after the pilot started is called out in the decision', () => {
  const u = pilot({ kpiLog: [{ kind: 'lock', at: 1 }, { kind: 'unlock', at: 2, reason: 'Sponsor agreed a stricter target' }] });
  assert.ok(C.calc(u).why.some(w => w.includes('changed after the pilot started')));
});

test('every idea has a source link and a known source type', () => {
  const ctx2 = { module: { exports: {} } };
  vm.createContext(ctx2);
  vm.runInContext(readFileSync(new URL('data.js', web), 'utf8') + '\n;globalThis.IDEAS=IDEAS;globalThis.SRC_KIND=SRC_KIND;globalThis.srcKind=srcKind;globalThis.LAW_SRC=LAW_SRC;globalThis.JN=JN;', ctx2);
  for (const x of ctx2.IDEAS) {
    assert.match(x.src, /^https:\/\//, x.id);
    assert.ok(ctx2.SRC_KIND[ctx2.srcKind(x)], x.id);
  }
  for (const k of Object.keys(ctx2.JN)) assert.ok(ctx2.LAW_SRC[k]?.length, k);
});

test('every platform has feature names for every template and an AI-at-a-glance panel with full links', () => {
  const ctx3 = { module: { exports: {} } };
  vm.createContext(ctx3);
  vm.runInContext(readFileSync(new URL('data.js', web), 'utf8') + '\n;globalThis.T=T;globalThis.PLAT=PLAT;globalThis.PLAT_AI=PLAT_AI;globalThis.IDEAS=IDEAS;', ctx3);
  const plats = Object.keys(ctx3.PLAT).filter((p) => p !== 'other');
  for (const t of ctx3.T) for (const p of plats) assert.ok(t.f[p], `${t.id} on ${p}`);
  for (const p of plats) {
    assert.ok(ctx3.PLAT_AI[p]?.groups?.length, `panel for ${p}`);
    for (const [, h] of ctx3.PLAT_AI[p].src) assert.match(h, /^https:\/\/[^?]+(\?(?!p=)|$)/, `${p}: ${h}`);
  }
  // WordPress-style ?p= short links break for visitors
  for (const x of ctx3.IDEAS) assert.ok(!/[?&]p=\d/.test(x.src), x.id);
});

// Find savings and the pilot board
test('hours a month and hours back use 4.33 weeks a month', () => {
  assert.equal(C.taskMo(6, 4), 104);
  assert.equal(C.taskBack(6, 4, 60), 62);
  assert.equal(C.taskMo('', 4), 0);
});

test('no more than five use cases are active at once', () => {
  const list = (n, st = 'active') => Array.from({ length: n }, () => ({ pilot: { st } }));
  assert.equal(C.PILOT_MAX, 5);
  assert.equal(C.activeCount([...list(3), ...list(2, 'parked'), {}]), 3);
  assert.equal(C.hasSlot(list(4)), true);
  assert.equal(C.hasSlot(list(5)), false);
  assert.equal(C.hasSlot([...list(5, 'parked'), ...list(4)]), true);
});

test('after the fixes change, only later weeks count toward the decision', () => {
  const u = pilot();
  const before = C.calc(u);
  assert.equal(before.weeks, 8);
  u.pilot = { st: 'active', from: 5 };
  const after = C.calc(u);
  assert.equal(after.weeks, 3);
  assert.equal(after.dec[0], 'Keep running');
  assert.equal(C.confidence(u).n, 3);
  assert.equal(C.logOf(u).length, 3);
});

test('every Find savings task is well formed and points at real data', () => {
  const c = { module: { exports: {} } };
  vm.createContext(c);
  vm.runInContext(readFileSync(new URL('data.js', web), 'utf8') + '\n;Object.assign(globalThis,{T,TASKS,TASK_GROUPS,XRAY_ROLES,XR_WHY,GUIDE,FIX,AI_VERB,IDEAS,PLAT,HUB});', c);
  const ids = new Set(c.TASKS.map((t) => t.id));
  assert.equal(ids.size, c.TASKS.length);
  for (const t of c.TASKS) {
    assert.ok(c.T.find((x) => x.id === t.tpl), `${t.id} template`);
    assert.equal(t.mix.reduce((a, b) => a + b, 0), 100, `${t.id} mix`);
    assert.equal(t.L.length, 3, `${t.id} actions`);
    assert.equal(t.hops.length, t.apps.length - 1, `${t.id} hand-offs`);
    assert.ok(c.AI_VERB[t.v], `${t.id} AI verb`);
    assert.ok(t.share >= 5 && t.share <= 90 && t.h > 0 && t.p > 0, `${t.id} numbers`);
    for (const p of Object.keys(t.fo)) assert.ok(c.PLAT[p], `${t.id} override platform ${p}`);
  }
  const grouped = c.TASK_GROUPS.flatMap(([, g]) => g);
  assert.deepEqual([...grouped].sort(), [...ids].sort(), 'every task is in exactly one group');
  // Week X-ray: every role's week points at real tasks and fits in 40 hours.
  for (const [k, r] of Object.entries(c.XRAY_ROLES)) {
    let sum = 0;
    for (const [id, h] of r.blocks) {
      assert.ok(id.startsWith('p:') || ids.has(id), `${k}: ${id}`);
      assert.ok(h > 0, `${k}: ${id} hours`);
      sum += h;
    }
    assert.ok(sum <= 40, `${k} adds up to ${sum} hours`);
    assert.ok(r.ppl >= 1 && r.n && r.d, k);
  }
  assert.equal(c.XR_WHY.length, 5);
  // The tour's four starting topics exist.
  for (const k of ['start', 'find', 'board', 'o']) assert.ok(c.GUIDE.some((g) => g.k === k), `tour topic ${k}`);
  assert.equal(c.FIX.length, 4);
  // Figures from the Avature Use Case Idea Hub are tagged as vendor figures and link to the hub page they came from.
  const hub = c.IDEAS.filter((x) => x.id.startsWith('hub-'));
  assert.equal(hub.length, 8);
  for (const x of hub) {
    assert.equal(x.kind, 'vendorfig', x.id);
    assert.ok(Object.values(c.HUB).includes(x.src), x.id);
  }
});
