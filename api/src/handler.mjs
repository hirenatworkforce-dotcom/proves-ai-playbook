// PROVES API: one Lambda behind an HTTP API with a Cognito JWT authorizer.
// Single DynamoDB table, on-demand billing. Every call is metered per
// organization so AWS costs can later be shared at cost, by usage.
import { randomBytes, randomUUID } from 'node:crypto';
import { diffUseCase, mergeChanges } from './history.mjs';
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import {
  DynamoDBDocumentClient, GetCommand, PutCommand, DeleteCommand,
  QueryCommand, UpdateCommand,
} from '@aws-sdk/lib-dynamodb';

const ROLES = ['viewer', 'editor', 'admin'];
const IDEA_STEPS = ['attract', 'apply', 'screen', 'schedule', 'interview', 'offer', 'onboard', 'move'];
const MAX_UC_BYTES = 300_000;
const MAX_TEXT = 4000;

class HttpError extends Error { constructor(status, msg) { super(msg); this.status = status; } }
const bad = (m) => { throw new HttpError(400, m); };
const month = (now) => now.toISOString().slice(0, 7);

export function createHandler({ doc, table, now = () => new Date() }) {
  // Wrap DynamoDB calls to count consumed capacity for metering.
  const run = async (ctx, Cmd, input) => {
    const out = await doc.send(new Cmd({ TableName: table, ReturnConsumedCapacity: 'TOTAL', ...input }));
    const cc = out.ConsumedCapacity;
    ctx.capacity += Array.isArray(cc) ? cc.reduce((a, c) => a + (c.CapacityUnits || 0), 0) : (cc?.CapacityUnits || 0);
    return out;
  };
  const get = (ctx, Key) => run(ctx, GetCommand, { Key }).then((o) => o.Item);
  const query = (ctx, pk, prefix, extra = {}) => run(ctx, QueryCommand, {
    KeyConditionExpression: 'PK = :p AND begins_with(SK, :s)',
    ExpressionAttributeValues: { ':p': pk, ':s': prefix }, ...extra,
  }).then((o) => o.Items || []);

  // Edit history: one entry per save, with rapid edits by the same person folded together.
  const HIST_MERGE_MS = 5 * 60 * 1000;
  const HIST_KEEP_S = 5 * 365 * 24 * 3600;
  async function recordHistory(ctx, orgId, id, changes, t) {
    if (!changes.length) return;
    const by = ctx.email || ctx.sub;
    const [last] = await query(ctx, `ORG#${orgId}`, `HIST#${id}#`, { ScanIndexForward: false, Limit: 1 });
    const ttl = Math.floor(Date.parse(t) / 1000) + HIST_KEEP_S;
    const lifecycle = (c) => c.some((x) => x.f === 'Use case');
    if (last && last.by === by && !lifecycle(last.changes || []) && !lifecycle(changes) && Date.parse(t) - Date.parse(last.last || last.at) < HIST_MERGE_MS) {
      await run(ctx, PutCommand, { Item: { ...last, last: t, changes: mergeChanges(last.changes || [], changes), ttl } });
      return;
    }
    await run(ctx, PutCommand, { Item: { PK: `ORG#${orgId}`, SK: `HIST#${id}#${t}#${randomBytes(3).toString('hex')}`, ucId: id, at: t, last: t, by, changes, ttl } });
  }

  async function member(ctx, orgId, min = 'viewer') {
    if (!/^[\w-]{6,64}$/.test(orgId || '')) throw new HttpError(404, 'Organization not found');
    const m = await get(ctx, { PK: `ORG#${orgId}`, SK: `MEMBER#${ctx.sub}` });
    if (!m) throw new HttpError(403, 'Not a member of this organization');
    if (ROLES.indexOf(m.role) < ROLES.indexOf(min)) throw new HttpError(403, `Needs ${min} role`);
    ctx.orgId = orgId;
    return m;
  }

  const routes = [
    ['GET', /^\/api\/me$/, async (ctx) => {
      const orgs = await query(ctx, `USER#${ctx.sub}`, 'ORG#');
      return { sub: ctx.sub, email: ctx.email, admin: ctx.admin, orgs: orgs.map((o) => ({ id: o.orgId, name: o.name, role: o.role })) };
    }],
    ['POST', /^\/api\/orgs$/, async (ctx, b) => {
      const name = String(b.name || '').trim().slice(0, 120);
      if (!name) bad('Name is required');
      const orgId = randomUUID();
      const t = now().toISOString();
      await run(ctx, PutCommand, { Item: { PK: `ORG#${orgId}`, SK: 'META', name, created: t, owner: ctx.sub, benchmarkOptIn: false } });
      await addMember(ctx, orgId, name, 'admin');
      ctx.orgId = orgId;
      return { id: orgId, name, role: 'admin' };
    }],
    ['GET', /^\/api\/orgs\/([\w-]+)$/, async (ctx, b, [orgId]) => {
      const me = await member(ctx, orgId);
      const meta = await get(ctx, { PK: `ORG#${orgId}`, SK: 'META' });
      const members = me.role === 'admin' ? (await query(ctx, `ORG#${orgId}`, 'MEMBER#')).map((m) => ({ sub: m.sub, email: m.email, role: m.role })) : [];
      return { id: orgId, name: meta?.name, role: me.role, members };
    }],
    ['PATCH', /^\/api\/orgs\/([\w-]+)$/, async (ctx, b, [orgId]) => {
      await member(ctx, orgId, 'admin');
      const name = String(b.name || '').trim().slice(0, 120);
      if (!name) bad('Name is required');
      await run(ctx, UpdateCommand, { Key: { PK: `ORG#${orgId}`, SK: 'META' }, UpdateExpression: 'SET #n = :n', ExpressionAttributeNames: { '#n': 'name' }, ExpressionAttributeValues: { ':n': name } });
      return { id: orgId, name };
    }],
    ['POST', /^\/api\/orgs\/([\w-]+)\/invites$/, async (ctx, b, [orgId]) => {
      await member(ctx, orgId, 'admin');
      const role = ROLES.includes(b.role) ? b.role : 'editor';
      const email = String(b.email || '').trim().toLowerCase().slice(0, 254);
      const code = randomBytes(18).toString('base64url');
      const ttl = Math.floor(now().getTime() / 1000) + 14 * 86400;
      const meta = await get(ctx, { PK: `ORG#${orgId}`, SK: 'META' });
      await run(ctx, PutCommand, { Item: { PK: `INVITE#${code}`, SK: 'META', orgId, orgName: meta?.name, role, email, by: ctx.sub, ttl } });
      return { code, role, email, expires: new Date(ttl * 1000).toISOString() };
    }],
    ['POST', /^\/api\/invites\/([\w-]+)\/accept$/, async (ctx, b, [code]) => {
      const inv = await get(ctx, { PK: `INVITE#${code}`, SK: 'META' });
      if (!inv || inv.ttl * 1000 < now().getTime()) throw new HttpError(404, 'Invite not found or expired');
      if (inv.email && inv.email !== (ctx.email || '').toLowerCase()) throw new HttpError(403, 'This invite is for a different email address');
      const existing = await get(ctx, { PK: `ORG#${inv.orgId}`, SK: `MEMBER#${ctx.sub}` });
      if (!existing) await addMember(ctx, inv.orgId, inv.orgName, inv.role);
      await run(ctx, DeleteCommand, { Key: { PK: `INVITE#${code}`, SK: 'META' } });
      ctx.orgId = inv.orgId;
      return { id: inv.orgId, name: inv.orgName, role: existing?.role || inv.role };
    }],
    ['DELETE', /^\/api\/orgs\/([\w-]+)\/members\/([\w-]+)$/, async (ctx, b, [orgId, sub]) => {
      await member(ctx, orgId, 'admin');
      if (sub === ctx.sub) bad('Admins cannot remove themselves');
      await run(ctx, DeleteCommand, { Key: { PK: `ORG#${orgId}`, SK: `MEMBER#${sub}` } });
      await run(ctx, DeleteCommand, { Key: { PK: `USER#${sub}`, SK: `ORG#${orgId}` } });
      return { removed: sub };
    }],
    ['GET', /^\/api\/orgs\/([\w-]+)\/usecases$/, async (ctx, b, [orgId]) => {
      await member(ctx, orgId);
      const items = await query(ctx, `ORG#${orgId}`, 'UC#');
      return items.map((i) => ({ ...i.data, id: i.id, version: i.version, updatedAt: i.updatedAt, updatedBy: i.updatedBy }));
    }],
    ['PUT', /^\/api\/orgs\/([\w-]+)\/usecases\/([\w-]+)$/, async (ctx, b, [orgId, id]) => {
      await member(ctx, orgId, 'editor');
      const data = b.data;
      if (!data || typeof data !== 'object') bad('data is required');
      if (JSON.stringify(data).length > MAX_UC_BYTES) bad('Use case is too large');
      const version = Number(b.version) || 0;
      const t = now().toISOString();
      const before = version ? await get(ctx, { PK: `ORG#${orgId}`, SK: `UC#${id}` }) : null;
      try {
        await run(ctx, PutCommand, {
          Item: { PK: `ORG#${orgId}`, SK: `UC#${id}`, id, data, version: version + 1, updatedAt: t, updatedBy: ctx.email || ctx.sub },
          ConditionExpression: version ? '#v = :v' : 'attribute_not_exists(SK)',
          ...(version ? { ExpressionAttributeNames: { '#v': 'version' }, ExpressionAttributeValues: { ':v': version } } : {}),
        });
      } catch (e) {
        if (e.name === 'ConditionalCheckFailedException') {
          const cur = await get(ctx, { PK: `ORG#${orgId}`, SK: `UC#${id}` });
          const err = new HttpError(409, 'Someone else changed this use case');
          err.body = { current: cur ? { ...cur.data, id, version: cur.version, updatedAt: cur.updatedAt, updatedBy: cur.updatedBy } : null };
          throw err;
        }
        throw e;
      }
      await recordHistory(ctx, orgId, id, version ? diffUseCase(before?.data, data) : [{ f: 'Use case', from: '–', to: 'created' }], t);
      return { id, version: version + 1, updatedAt: t };
    }],
    ['GET', /^\/api\/orgs\/([\w-]+)\/usecases\/([\w-]+)\/history$/, async (ctx, b, [orgId, id]) => {
      await member(ctx, orgId);
      const items = await query(ctx, `ORG#${orgId}`, `HIST#${id}#`, { ScanIndexForward: false, Limit: 100 });
      return items.map((i) => ({ at: i.at, last: i.last, by: i.by, changes: i.changes || [] }));
    }],
    ['DELETE', /^\/api\/orgs\/([\w-]+)\/usecases\/([\w-]+)$/, async (ctx, b, [orgId, id]) => {
      await member(ctx, orgId, 'editor');
      await run(ctx, DeleteCommand, { Key: { PK: `ORG#${orgId}`, SK: `UC#${id}` } });
      await recordHistory(ctx, orgId, id, [{ f: 'Use case', from: 'present', to: 'deleted' }], now().toISOString());
      return { deleted: id };
    }],
    ['GET', /^\/api\/orgs\/([\w-]+)\/usage$/, async (ctx, b, [orgId]) => {
      await member(ctx, orgId);
      const usage = await query(ctx, `ORG#${orgId}`, 'USAGE#', { ScanIndexForward: false, Limit: 12 });
      const stmts = await query(ctx, `ORG#${orgId}`, 'STMT#', { ScanIndexForward: false, Limit: 12 });
      return {
        usage: usage.map((u) => ({ month: u.SK.slice(6), requests: u.requests || 0, capacity: Math.round((u.capacity || 0) * 100) / 100, users: u.users ? u.users.size ?? u.users.length : 0 })),
        statements: stmts.map((s) => ({ month: s.SK.slice(5), total: s.total, lines: s.lines, platformTotal: s.platformTotal })),
      };
    }],
    ['POST', /^\/api\/feedback$/, async (ctx, b) => {
      const text = String(b.text || '').trim().slice(0, MAX_TEXT);
      if (!text) bad('Feedback text is required');
      const kind = ['bug', 'idea', 'question', 'praise'].includes(b.kind) ? b.kind : 'idea';
      const id = randomUUID();
      const t = now().toISOString();
      if (b.orgId) { try { await member(ctx, b.orgId); } catch { ctx.orgId = null; } }
      const item = { PK: 'FEEDBACK', SK: `FB#${id}`, id, kind, text, context: String(b.context || '').slice(0, 200), orgId: ctx.orgId || null, by: ctx.sub, email: ctx.email, created: t, status: 'new', public: false, votes: 0 };
      await run(ctx, PutCommand, { Item: item });
      return publicFb(item, ctx);
    }],
    ['GET', /^\/api\/feedback$/, async (ctx) => {
      const items = await query(ctx, 'FEEDBACK', 'FB#');
      return items.filter((i) => ctx.admin || i.public || i.by === ctx.sub)
        .sort((a, b) => (b.votes - a.votes) || b.created.localeCompare(a.created))
        .map((i) => publicFb(i, ctx));
    }],
    ['POST', /^\/api\/feedback\/([\w-]+)\/vote$/, async (ctx, b, [id]) => {
      try {
        await run(ctx, PutCommand, { Item: { PK: `VOTE#${id}`, SK: ctx.sub }, ConditionExpression: 'attribute_not_exists(PK)' });
      } catch (e) { if (e.name === 'ConditionalCheckFailedException') return { id, voted: true }; throw e; }
      await run(ctx, UpdateCommand, { Key: { PK: 'FEEDBACK', SK: `FB#${id}` }, UpdateExpression: 'ADD votes :one', ConditionExpression: 'attribute_exists(SK)', ExpressionAttributeValues: { ':one': 1 } });
      return { id, voted: true };
    }],
    ['PATCH', /^\/api\/feedback\/([\w-]+)$/, async (ctx, b, [id]) => {
      if (!ctx.admin) throw new HttpError(403, 'Platform admins only');
      const status = ['new', 'planned', 'in-progress', 'done', 'declined'].includes(b.status) ? b.status : 'new';
      await run(ctx, UpdateCommand, {
        Key: { PK: 'FEEDBACK', SK: `FB#${id}` }, ConditionExpression: 'attribute_exists(SK)',
        UpdateExpression: 'SET #s = :s, #p = :p, #r = :r',
        ExpressionAttributeNames: { '#s': 'status', '#p': 'public', '#r': 'response' },
        ExpressionAttributeValues: { ':s': status, ':p': !!b.public, ':r': String(b.response || '').slice(0, MAX_TEXT) },
      });
      return { id, status };
    }],
    // Community ideas. Privacy by design: a company name is stored only when the
    // submitter marks it public AND links a public https source. Other customers
    // never see the submitting organization, user or email.
    ['POST', /^\/api\/ideas$/, async (ctx, b) => {
      const t = String(b.t || '').trim().slice(0, 120);
      const proof = String(b.proof || '').trim().slice(0, 400);
      if (!t || !proof) bad('Title and result are required');
      const step = IDEA_STEPS.includes(b.step) ? b.step : 'screen';
      const lens = (Array.isArray(b.lens) ? b.lens : []).filter((l) => ['auto', 'ai', 'int'].includes(l)).slice(0, 3);
      if (!lens.length) bad('Pick at least one of Automation, AI or Integration');
      const plat = Object.keys(PLAT_NAMES).includes(b.plat) ? b.plat : 'other';
      const src = String(b.src || '').trim().slice(0, 500);
      if (src && !/^https:\/\/[^\s]+$/.test(src)) bad('Source must be an https link');
      const named = !!b.named && !!src;
      const company = named ? String(b.company || '').trim().slice(0, 80) : '';
      if (named && !company) bad('Add the company name as it appears in the public source');
      if (b.orgId) { try { await member(ctx, b.orgId); } catch { ctx.orgId = null; } }
      const id = randomUUID();
      const item = { PK: 'IDEA', SK: `ID#${id}`, id, t, proof, step, lens, plat, industry: String(b.industry || '').trim().slice(0, 60), src, named, company, status: 'new', by: ctx.sub, email: ctx.email, orgId: ctx.orgId || null, created: now().toISOString() };
      await run(ctx, PutCommand, { Item: item });
      return publicIdea(item, ctx, 0);
    }],
    ['GET', /^\/api\/ideas$/, async (ctx) => {
      const items = await query(ctx, 'IDEA', 'ID#');
      const counts = Object.fromEntries((await query(ctx, 'IDEACOUNT', 'C#')).map((c) => [c.SK.slice(2), c.orgs || 0]));
      const visible = items.filter((i) => ctx.admin || i.status === 'approved' || i.by === ctx.sub);
      return { ideas: visible.map((i) => publicIdea(i, ctx, counts[i.id] || 0)), adopted: counts };
    }],
    ['PATCH', /^\/api\/ideas\/([\w-]+)$/, async (ctx, b, [id]) => {
      if (!ctx.admin) throw new HttpError(403, 'Platform admins only');
      const status = ['new', 'approved', 'declined'].includes(b.status) ? b.status : 'new';
      await run(ctx, UpdateCommand, { Key: { PK: 'IDEA', SK: `ID#${id}` }, ConditionExpression: 'attribute_exists(SK)', UpdateExpression: 'SET #s = :s', ExpressionAttributeNames: { '#s': 'status' }, ExpressionAttributeValues: { ':s': status } });
      return { id, status };
    }],
    // Anonymous adoption count: how many organizations added an idea (library or community).
    ['POST', /^\/api\/ideas\/([\w-]+)\/adopt$/, async (ctx, b, [id]) => {
      await member(ctx, b.orgId, 'editor');
      try {
        await run(ctx, PutCommand, { Item: { PK: `ADOPT#${id}`, SK: b.orgId }, ConditionExpression: 'attribute_not_exists(PK)' });
      } catch (e) { if (e.name === 'ConditionalCheckFailedException') return { id, counted: false }; throw e; }
      await run(ctx, UpdateCommand, { Key: { PK: 'IDEACOUNT', SK: `C#${id}` }, UpdateExpression: 'ADD orgs :one', ExpressionAttributeValues: { ':one': 1 } });
      return { id, counted: true };
    }],
    ['GET', /^\/api\/platform\/usage$/, async (ctx) => {
      if (!ctx.admin) throw new HttpError(403, 'Platform admins only');
      const m = month(now());
      const rows = await query(ctx, 'USAGEIDX', `${m}#`);
      return { month: m, orgs: rows.map((r) => ({ orgId: r.orgId, name: r.name, requests: r.requests || 0, capacity: r.capacity || 0, users: r.users ? r.users.size ?? r.users.length : 0 })) };
    }],
  ];

  async function addMember(ctx, orgId, name, role) {
    await run(ctx, PutCommand, { Item: { PK: `ORG#${orgId}`, SK: `MEMBER#${ctx.sub}`, sub: ctx.sub, email: ctx.email, role } });
    await run(ctx, PutCommand, { Item: { PK: `USER#${ctx.sub}`, SK: `ORG#${orgId}`, orgId, name, role } });
  }
  const PLAT_NAMES = { avature: 'Avature', workday: 'Workday', sap: 'SAP SuccessFactors', phenom: 'Phenom', eightfold: 'Eightfold AI', ashby: 'Ashby', workable: 'Workable', juicebox: 'Juicebox', deel: 'Deel', other: 'another platform' };
  const publicIdea = (i, ctx, orgs) => ({
    id: i.id, t: i.t, proof: i.proof, step: i.step, lens: i.lens, plat: i.plat, src: i.src || '', status: i.status, created: i.created,
    who: i.named && i.company ? i.company : `A ${i.industry ? i.industry.toLowerCase() + ' ' : ''}employer on ${PLAT_NAMES[i.plat] || 'another platform'}`,
    named: !!(i.named && i.company), mine: i.by === ctx.sub, orgs,
    ...(ctx.admin ? { email: i.email, orgId: i.orgId } : {}),
  });
  const publicFb = (i, ctx) => ({ id: i.id, kind: i.kind, text: i.text, context: i.context, created: i.created, status: i.status, public: i.public, votes: i.votes || 0, response: i.response || '', mine: i.by === ctx.sub, ...(ctx.admin ? { email: i.email, orgId: i.orgId } : {}) });

  // Usage is written to the org row and to an index row the admin can list.
  async function meter(ctx) {
    const m = month(now());
    const orgId = ctx.orgId || 'PLATFORM';
    const upd = (Key, extra = {}) => doc.send(new UpdateCommand({
      TableName: table, Key,
      UpdateExpression: 'ADD requests :r, capacity :c, #u :u' + (extra.set || ''),
      ExpressionAttributeNames: { '#u': 'users', ...(extra.names || {}) },
      ExpressionAttributeValues: { ':r': 1, ':c': ctx.capacity, ':u': new Set([ctx.sub]), ...(extra.values || {}) },
    }));
    await upd({ PK: `ORG#${orgId}`, SK: `USAGE#${m}` });
    await upd({ PK: 'USAGEIDX', SK: `${m}#${orgId}` }, { set: ' SET orgId = :o', values: { ':o': orgId } });
  }

  return async function handler(event) {
    const method = event.requestContext?.http?.method || event.httpMethod;
    const path = event.rawPath || event.path || '';
    const claims = event.requestContext?.authorizer?.jwt?.claims || {};
    const groups = String(claims['cognito:groups'] || '');
    const ctx = { sub: claims.sub, email: claims.email, admin: /\bplatform-admin\b/.test(groups), capacity: 0, orgId: null };
    const reply = (status, body) => ({ statusCode: status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' }, body: JSON.stringify(body) });
    if (!ctx.sub) return reply(401, { error: 'Sign in required' });
    let res;
    try {
      let body = {};
      if (event.body) {
        const raw = event.isBase64Encoded ? Buffer.from(event.body, 'base64').toString() : event.body;
        try { body = JSON.parse(raw); } catch { bad('Body must be JSON'); }
      }
      const r = routes.find(([m, re]) => m === method && re.test(path));
      if (!r) throw new HttpError(404, 'Not found');
      const params = path.match(r[1]).slice(1);
      res = reply(200, await r[2](ctx, body, params));
    } catch (e) {
      if (!(e instanceof HttpError)) console.error(e);
      res = reply(e.status || 500, { error: e.status ? e.message : 'Server error', ...(e.body || {}) });
    }
    try { await meter(ctx); } catch (e) { console.error('meter', e); }
    return res;
  };
}

let cached;
export const handler = (event) => {
  if (!cached) {
    const doc = DynamoDBDocumentClient.from(new DynamoDBClient({}), { marshallOptions: { removeUndefinedValues: true } });
    cached = createHandler({ doc, table: process.env.TABLE_NAME });
  }
  return cached(event);
};
