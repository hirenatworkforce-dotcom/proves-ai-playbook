import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHandler } from '../src/handler.mjs';
import { allocate, previousMonth } from '../src/costshare.mjs';
import { runCostJob } from '../src/costjob.mjs';
import { fakeDoc } from '../dev/memdb.mjs';

const ev = (method, path, sub, body, extra = {}) => ({
  rawPath: path, body: body ? JSON.stringify(body) : undefined,
  requestContext: { http: { method }, authorizer: { jwt: { claims: { sub, email: `${sub}@example.com`, ...extra } } } },
});
const call = async (h, ...a) => { const r = await h(ev(...a)); return { status: r.statusCode, body: JSON.parse(r.body) }; };

test('org, invite, use case versioning, roles and metering', async () => {
  const doc = fakeDoc();
  const h = createHandler({ doc, table: 't', now: () => new Date('2026-12-18T12:00:00Z') });
  assert.equal((await h({ rawPath: '/api/me', requestContext: { http: { method: 'GET' } } })).statusCode, 401);

  const org = (await call(h, 'POST', '/api/orgs', 'alice', { name: 'Acme TA' })).body;
  assert.equal(org.role, 'admin');
  const me = (await call(h, 'GET', '/api/me', 'alice')).body;
  assert.equal(me.orgs[0].name, 'Acme TA');

  // outsiders are blocked
  assert.equal((await call(h, 'GET', `/api/orgs/${org.id}/usecases`, 'mallory')).status, 403);

  // invite bob as viewer, email-bound
  const inv = (await call(h, 'POST', `/api/orgs/${org.id}/invites`, 'alice', { email: 'bob@example.com', role: 'viewer' })).body;
  assert.equal((await call(h, 'POST', `/api/invites/${inv.code}/accept`, 'carol')).status, 403);
  assert.equal((await call(h, 'POST', `/api/invites/${inv.code}/accept`, 'bob')).body.role, 'viewer');
  assert.equal((await call(h, 'POST', `/api/invites/${inv.code}/accept`, 'bob')).status, 404); // single use

  // create + optimistic concurrency
  const put1 = await call(h, 'PUT', `/api/orgs/${org.id}/usecases/uc1`, 'alice', { data: { name: 'Scheduling' }, version: 0 });
  assert.equal(put1.body.version, 1);
  assert.equal((await call(h, 'PUT', `/api/orgs/${org.id}/usecases/uc1`, 'alice', { data: { name: 'x' }, version: 0 })).status, 409);
  const stale = await call(h, 'PUT', `/api/orgs/${org.id}/usecases/uc1`, 'alice', { data: { name: 'y' }, version: 5 });
  assert.equal(stale.status, 409);
  assert.equal(stale.body.current.version, 1);
  assert.equal((await call(h, 'PUT', `/api/orgs/${org.id}/usecases/uc1`, 'alice', { data: { name: 'Scheduling v2' }, version: 1 })).body.version, 2);
  // viewer can read, not write
  assert.equal((await call(h, 'GET', `/api/orgs/${org.id}/usecases`, 'bob')).body[0].name, 'Scheduling v2');
  assert.equal((await call(h, 'PUT', `/api/orgs/${org.id}/usecases/uc2`, 'bob', { data: { a: 1 }, version: 0 })).status, 403);

  // usage metered on the org row
  const usage = doc.items.get(`ORG#${org.id}|USAGE#2026-12`);
  assert.ok(usage.requests >= 7);
  assert.ok(usage.capacity > 0);
  assert.deepEqual([...usage.users].sort(), ['alice', 'bob']);
  const u = (await call(h, 'GET', `/api/orgs/${org.id}/usage`, 'alice')).body;
  assert.equal(u.usage[0].month, '2026-12');
  assert.equal(u.usage[0].users, 2);
});

test('feedback visibility, votes and admin triage', async () => {
  const doc = fakeDoc();
  const h = createHandler({ doc, table: 't' });
  const fb = (await call(h, 'POST', '/api/feedback', 'alice', { kind: 'idea', text: 'Add a benchmark view', context: 'Validate' })).body;
  assert.equal((await call(h, 'GET', '/api/feedback', 'bob')).body.length, 0); // private until published
  assert.equal((await call(h, 'GET', '/api/feedback', 'alice')).body.length, 1);
  assert.equal((await call(h, 'PATCH', `/api/feedback/${fb.id}`, 'alice', { status: 'planned', public: true })).status, 403);
  assert.equal((await call(h, 'PATCH', `/api/feedback/${fb.id}`, 'root', { status: 'planned', public: true, response: 'Q1' }, { 'cognito:groups': '[platform-admin]' })).status, 200);
  await call(h, 'POST', `/api/feedback/${fb.id}/vote`, 'bob');
  await call(h, 'POST', `/api/feedback/${fb.id}/vote`, 'bob'); // one vote per person
  const list = (await call(h, 'GET', '/api/feedback', 'bob')).body;
  assert.equal(list[0].votes, 1);
  assert.equal(list[0].status, 'planned');
  assert.equal(list[0].email, undefined); // no emails for non-admins
});

test('cost allocation is pass-through and sums to the bill', () => {
  const costs = { 'AWS Lambda': 0.4, 'Amazon DynamoDB': 1.2, 'Amazon Cognito': 0, 'Amazon CloudFront': 0.9, 'Tax': 0.3 };
  const usage = [
    { orgId: 'a', requests: 9000, capacity: 30000, users: 12 },
    { orgId: 'b', requests: 1000, capacity: 10000, users: 4 },
  ];
  const { orgs, unallocated } = allocate(costs, usage);
  assert.equal(unallocated, 0);
  assert.equal(orgs.a.lines.find((l) => l.service === 'AWS Lambda').amount, 0.36);
  assert.equal(orgs.b.lines.find((l) => l.service === 'Amazon DynamoDB').amount, 0.3);
  const total = orgs.a.total + orgs.b.total;
  assert.ok(Math.abs(total - 2.8) < 0.02, `total ${total}`);
});

test('previous month boundaries', () => {
  assert.deepEqual(previousMonth(new Date('2027-01-03T06:00:00Z')), { month: '2026-12', start: '2026-12-01', end: '2027-01-01' });
});

test('monthly cost job writes statements', async () => {
  const doc = fakeDoc();
  doc.items.set('USAGEIDX|2026-11#o1', { PK: 'USAGEIDX', SK: '2026-11#o1', orgId: 'o1', requests: 300, capacity: 900, users: new Set(['a', 'b']) });
  doc.items.set('USAGEIDX|2026-11#o2', { PK: 'USAGEIDX', SK: '2026-11#o2', orgId: 'o2', requests: 100, capacity: 100, users: new Set(['c']) });
  doc.items.set('USAGEIDX|2026-11#PLATFORM', { PK: 'USAGEIDX', SK: '2026-11#PLATFORM', orgId: 'PLATFORM', requests: 50 });
  const ce = { send: async () => ({ ResultsByTime: [{ Groups: [{ Keys: ['AWS Lambda'], Metrics: { UnblendedCost: { Amount: '0.40' } } }, { Keys: ['Amazon DynamoDB'], Metrics: { UnblendedCost: { Amount: '1.00' } } }] }] }) };
  const r = await runCostJob({ doc, ce, table: 't', now: new Date('2026-12-03T06:00:00Z') });
  assert.equal(r.month, '2026-11');
  assert.equal(r.platformTotal, 1.4);
  assert.equal(doc.items.get('ORG#o1|STMT#2026-11').total, 1.2);
  assert.equal(doc.items.get('ORG#o2|STMT#2026-11').total, 0.2);
});

test('community ideas stay anonymous unless publicly sourced, and adoption is counted per org', async () => {
  const doc = fakeDoc();
  const h = createHandler({ doc, table: 't' });
  const org = (await call(h, 'POST', '/api/orgs', 'alice', { name: 'Acme' })).body;
  // anonymous submission: company name is dropped even if sent
  const anon = (await call(h, 'POST', '/api/ideas', 'alice', { t: 'Auto reminders', proof: 'No-shows down 20%', step: 'schedule', lens: ['auto'], plat: 'workday', industry: 'Retail', company: 'Acme Secret Corp', orgId: org.id })).body;
  assert.equal(anon.who, 'A retail employer on Workday');
  assert.equal(doc.items.get(`IDEA|ID#${anon.id}`).company, '');
  // newer platforms get the same anonymous label; unknown platforms fall back to 'other'
  for (const [plat, label] of [['phenom', 'Phenom'], ['eightfold', 'Eightfold AI'], ['ashby', 'Ashby'], ['workable', 'Workable'], ['juicebox', 'Juicebox'], ['deel', 'Deel'], ['madeup', 'another platform']]) {
    const r = (await call(h, 'POST', '/api/ideas', 'alice', { t: 'x', proof: 'y', lens: ['auto'], plat, industry: 'Fintech', company: 'Hidden Inc' })).body;
    assert.equal(r.who, `A fintech employer on ${label}`);
  }
  // named only with a public https source
  assert.equal((await call(h, 'POST', '/api/ideas', 'alice', { t: 'x', proof: 'y', lens: ['ai'], named: true, company: 'BigCo', src: 'http://insecure' })).status, 400);
  const named = (await call(h, 'POST', '/api/ideas', 'alice', { t: 'CRM rehire', proof: '40% from CRM', lens: ['ai'], plat: 'sap', named: true, company: 'Frasers Group', src: 'https://example.com/story' })).body;
  assert.equal(named.who, 'Frasers Group');
  // others see nothing until approved; never the email or org
  assert.equal((await call(h, 'GET', '/api/ideas', 'bob')).body.ideas.length, 0);
  await call(h, 'PATCH', `/api/ideas/${anon.id}`, 'root', { status: 'approved' }, { 'cognito:groups': '[platform-admin]' });
  const seen = (await call(h, 'GET', '/api/ideas', 'bob')).body.ideas;
  assert.equal(seen.length, 1);
  assert.equal(seen[0].email, undefined);
  assert.equal(seen[0].orgId, undefined);
  assert.equal(seen[0].who, 'A retail employer on Workday');
  // admins see submitter details for review
  const adminView = (await call(h, 'GET', '/api/ideas', 'root', undefined, { 'cognito:groups': '[platform-admin]' })).body.ideas;
  assert.ok(adminView.every((i) => i.email));
  // adoption counts distinct organizations only
  await call(h, 'POST', '/api/ideas/sched-workday/adopt', 'alice', { orgId: org.id });
  await call(h, 'POST', '/api/ideas/sched-workday/adopt', 'alice', { orgId: org.id });
  assert.equal((await call(h, 'GET', '/api/ideas', 'bob')).body.adopted['sched-workday'], 1);
  assert.equal((await call(h, 'POST', '/api/ideas/sched-workday/adopt', 'mallory', { orgId: org.id })).status, 403);
});

test('edit history records who changed which numbers, folding rapid edits together', async () => {
  const { diffUseCase, mergeChanges } = await import('../src/history.mjs');
  let clock = new Date('2026-12-19T10:00:00Z');
  const doc = fakeDoc();
  const h = createHandler({ doc, table: 't', now: () => clock });
  const org = (await call(h, 'POST', '/api/orgs', 'alice', { name: 'Acme TA' })).body;
  const base = { name: 'Scheduling', kpi: { n: 'Time to schedule', base: 72, target: 12, thr: 50 }, roi: { users: 20 }, log: [], gates: { p: [] } };
  const url = `/api/orgs/${org.id}/usecases/uc1`;
  assert.equal((await call(h, 'PUT', url, 'alice', { data: base, version: 0 })).body.version, 1);
  clock = new Date('2026-12-19T10:01:00Z');
  await call(h, 'PUT', url, 'alice', { data: { ...base, roi: { users: 30 } }, version: 1 });
  clock = new Date('2026-12-19T10:02:00Z');
  await call(h, 'PUT', url, 'alice', { data: { ...base, roi: { users: 35 } }, version: 2 });
  clock = new Date('2026-12-19T11:00:00Z');
  await call(h, 'PUT', url, 'alice', { data: { ...base, roi: { users: 35 }, kpi: { ...base.kpi, target: 10 } }, version: 3 });

  const hist = (await call(h, 'GET', `${url}/history`, 'alice')).body;
  assert.equal(hist.length, 3); // created; users 20 -> 35 (two saves folded); target 12 -> 10
  assert.equal(hist[0].changes[0].f, 'Target');
  assert.deepEqual([hist[0].changes[0].from, hist[0].changes[0].to], ['12', '10']);
  const users = hist[1].changes.find((c) => c.f === 'Value model: Users at full scale');
  assert.deepEqual([users.from, users.to], ['20', '35']);
  assert.equal(hist[1].by, 'alice@example.com');
  assert.equal(hist[2].changes[0].to, 'created');
  assert.equal((await call(h, 'GET', `${url}/history`, 'mallory')).status, 403);

  // the diff speaks in plain words and ignores unchanged fields
  const pd = diffUseCase({ pilot: { st: 'active', fixes: [0, 1, 2], from: 0 } }, { pilot: { st: 'parked', reason: 'Team is busy', fixes: [0, 1], from: 4 } });
  assert.ok(pd.some((x) => x.f === 'Pilot status' && x.from === 'active' && x.to === 'parked (Team is busy)'));
  assert.ok(pd.some((x) => x.f === 'Pilot fixes' && x.to === 'Integration, Automation'));
  assert.ok(pd.some((x) => x.f === 'Pilot measurement starts at week' && x.to === '5'));
  const d = diffUseCase({ gates: { o: [1] }, log: [{ pilot: 30 }] }, { gates: { o: [1, 1] }, log: [{ pilot: 28 }] });
  assert.deepEqual(d.map((c) => c.f).sort(), ['Operate checklist item 2', 'Week 1: pilot result']);
  assert.deepEqual(mergeChanges([{ f: 'x', from: '1', to: '2' }], [{ f: 'x', from: '2', to: '1' }]), []);
});
