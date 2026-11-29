import { once } from 'node:events';
import { randomBytes } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openDatabase } from '../../server/db.mjs';
import { createApp } from '../../server/app.mjs';
import { createUser } from '../../server/passwords.mjs';

export const origin = 'http://127.0.0.1:3000';
export const ephemeral = () => randomBytes(24).toString('base64url');
export function business(db) {
  return ['users', 'reports'].map(table => db.prepare(`SELECT count(*) AS n FROM ${table}`).get().n);
}
export async function fixture(t, options = {}) {
  const directory = mkdtempSync(join(tmpdir(), 'pulsomx-auth-'));
  const file = join(directory, 'private', 'test.sqlite3');
  let db = openDatabase(file);
  let clock = Date.now();
  const secret = randomBytes(48).toString('base64url');
  const auth = { secret, origin, allowInsecureLocal: true, now: () => clock, ...options };
  const servers = [];
  t.after(async () => {
    for (const server of servers) await new Promise(done => { server.close(done); server.closeIdleConnections(); });
    if (db.open) db.close();
    rmSync(directory, { recursive: true, force: true });
  });
  async function serve(app = createApp({ db, auth })) {
    const server = app.listen(0, '127.0.0.1');
    await once(server, 'listening');
    servers.push(server);
    return `http://127.0.0.1:${server.address().port}`;
  }
  const base = await serve();
  return {
    get db() { return db; }, file, base, auth, serve,
    advance(ms) { clock += ms; },
    reopen() { db.close(); db = openDatabase(file); return db; },
    async account(role = 'ciudadano', alias = `u_${ephemeral().slice(0, 15).toLowerCase()}`) {
      const password = ephemeral();
      const { id } = await createUser(db, { alias, password, role });
      return { id, alias, password, role };
    }
  };
}
export function client(base) {
  let cookie;
  let token;
  return {
    get cookie() { return cookie; }, get token() { return token; },
    async request(path, { method = 'GET', body, headers = {}, raw, cookie: suppliedCookie = cookie } = {}) {
      const requestHeaders = { ...(suppliedCookie ? { Cookie: suppliedCookie } : {}), ...(method === 'POST' ? { Origin: origin, 'X-CSRF-Token': token ?? '', 'Content-Type': 'application/json' } : {}), ...headers };
      for (const key of Object.keys(requestHeaders)) if (requestHeaders[key] === undefined) delete requestHeaders[key];
      const response = await fetch(base + path, {
        method,
        headers: requestHeaders,
        body: raw ?? (body === undefined ? undefined : JSON.stringify(body))
      });
      const setCookie = response.headers.get('set-cookie');
      if (setCookie) cookie = setCookie.split(';')[0];
      const text = await response.text();
      return { status: response.status, text, headers: response.headers, data: text ? JSON.parse(text) : null };
    },
    async csrf() { const r = await this.request('/api/csrf'); token = r.data?.token; return r; },
    async login(account) { return this.request('/api/auth/login', { method: 'POST', body: { alias: account.alias, password: account.password } }); }
  };
}
