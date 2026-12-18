// Local development server: the whole app with no AWS account.
// Serves web/, fakes the Cognito sign-in page, and runs the real API handler
// against an in-memory table. Data resets when the server stops.
//   node dev/server.mjs        then open http://localhost:8080
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { createHandler } from '../src/handler.mjs';
import { fakeDoc } from './memdb.mjs';

const PORT = Number(process.env.PORT || 8080);
const ADMIN = (process.env.DEV_ADMIN || 'admin@example.com').toLowerCase();
const webDir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'web');
const api = createHandler({ doc: fakeDoc(), table: 'dev' });
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.json': 'application/json', '.svg': 'image/svg+xml', '.css': 'text/css' };
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

const body = (req) => new Promise((r) => { let d = ''; req.on('data', (c) => (d += c)); req.on('end', () => r(d)); });
const send = (res, status, data, type = 'application/json', headers = {}) => { res.writeHead(status, { 'content-type': type, ...headers }); res.end(typeof data === 'string' || Buffer.isBuffer(data) ? data : JSON.stringify(data)); };

http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${PORT}`);
  const p = url.pathname;
  if (p === '/config.json') return send(res, 200, { region: 'local', clientId: 'dev', authBase: `http://localhost:${PORT}/dev-auth`, repoUrl: process.env.REPO_URL || '' });
  if (p === '/dev-auth/oauth2/authorize') {
    const q = url.searchParams;
    return send(res, 200, `<!DOCTYPE html><meta name="viewport" content="width=device-width"><title>Dev sign-in</title><body style="font:16px system-ui;max-width:420px;margin:60px auto;padding:0 16px"><h1>Dev sign-in</h1><p>Local only. Any email works; ${esc(ADMIN)} is a platform admin.</p><form method="get" action="${esc(q.get('redirect_uri'))}"><input type="hidden" name="state" value="${esc(q.get('state'))}"><label>Email<br><input name="code" type="email" required value="you@example.com" style="font-size:16px;padding:8px;width:100%"></label><p><button style="font-size:16px;padding:8px 16px">Sign in</button></p></form>`, 'text/html');
  }
  if (p === '/dev-auth/oauth2/token') {
    const f = new URLSearchParams(await body(req));
    const email = (f.get('code') || f.get('refresh_token') || '').toLowerCase();
    const claims = { sub: createHash('sha256').update(email).digest('hex').slice(0, 32), email, ...(email === ADMIN ? { 'cognito:groups': '[platform-admin]' } : {}) };
    return send(res, 200, { id_token: `${b64({ alg: 'none' })}.${b64(claims)}.dev`, refresh_token: email, expires_in: 3600 }, 'application/json', { 'access-control-allow-origin': '*' });
  }
  if (p === '/dev-auth/logout') return send(res, 302, '', 'text/plain', { location: url.searchParams.get('logout_uri') || '/' });
  if (p.startsWith('/api/')) {
    const tok = (req.headers.authorization || '').replace(/^Bearer /, '');
    let claims = {};
    try { claims = JSON.parse(Buffer.from(tok.split('.')[1], 'base64url').toString()); } catch {}
    const out = await api({ rawPath: p, body: await body(req), requestContext: { http: { method: req.method }, authorizer: { jwt: { claims } } } });
    return send(res, out.statusCode, out.body, 'application/json');
  }
  const file = path.join(webDir, p === '/' ? 'index.html' : path.normalize(p));
  if (!file.startsWith(webDir)) return send(res, 403, 'no', 'text/plain');
  try { send(res, 200, await readFile(file), types[path.extname(file)] || 'application/octet-stream'); }
  catch { send(res, 404, 'Not found', 'text/plain'); }
}).listen(PORT, () => console.log(`PROVES dev server on http://localhost:${PORT}  (admin: ${ADMIN})`));
