import { createServer } from 'node:http';
import { once } from 'node:events';
import { randomBytes } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { openDatabase } from '../../server/db.mjs';
import { createApp } from '../../server/app.mjs';
import { createUser } from '../../server/passwords.mjs';

export const valid = { title: 'Luminaria ficticia', category: 'Alumbrado', zone: 'Centro', description: 'Descripción general ficticia.', privacy: true };
export async function fixture(t, browser) {
  const directory = mkdtempSync(join(tmpdir(), 'pulsomx-frontend-'));
  const db = openDatabase(join(directory, 'private', 'test.sqlite3'));
  let now = Date.now();
  const server = createServer();
  server.listen(0, '127.0.0.1'); await once(server, 'listening');
  const base = `http://127.0.0.1:${server.address().port}`;
  server.on('request', createApp({ db, auth: { origin: base, secret: randomBytes(48).toString('base64url'), allowInsecureLocal: true, now: () => now } }));
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  await context.route('**/*', route => new URL(route.request().url()).origin === base ? route.continue() : route.abort());
  const page = await context.newPage(); page.setDefaultTimeout(2500);
  t.after(async () => {
    await context.close();
    await new Promise(done => { server.close(done); server.closeIdleConnections(); });
    db.close(); rmSync(directory, { recursive: true, force: true });
  });
  const accounts = {};
  for (const role of ['ciudadano', 'administrador']) {
    const account = { alias: role, password: randomBytes(24).toString('base64url'), role };
    await createUser(db, account); accounts[role] = account;
  }
  async function api(path, { method = 'GET', body, token } = {}) {
    const response = await context.request.fetch(base + path, { method,
      headers: method === 'GET' ? {} : { Origin: base, 'X-CSRF-Token': token ?? '', 'Content-Type': 'application/json' },
      ...(body ? { data: body } : {}) });
    const text = await response.text();
    return { status: response.status(), data: text ? JSON.parse(text) : null };
  }
  async function login(role = 'ciudadano') {
    const csrf = await api('/api/csrf');
    const { alias, password } = accounts[role];
    assert.equal((await api('/api/auth/login', { method: 'POST', token: csrf.data.token, body: { alias, password } })).status, 200);
    return (await api('/api/csrf')).data.token;
  }
  async function seed(items = [valid]) {
    const token = await login('administrador'); const reports = [];
    for (const item of items) {
      const response = await api('/api/reports', { method: 'POST', token, body: item });
      assert.equal(response.status, 201); reports.push(response.data);
    }
    return reports;
  }
  return { base, page, context, api, login, seed, accounts, advance: ms => { now += ms; } };
}
export async function ready(page) {
  await page.waitForSelector('#session-role');
  await page.waitForFunction(() => document.querySelector('#session-role')?.textContent.length > 0);
}
export async function text(page, selector, expected) {
  await page.waitForFunction(({ selector, expected }) => document.querySelector(selector)?.textContent.includes(expected), { selector, expected }, { timeout: 2500 });
}
export async function fillReport(page, input = valid) {
  for (const name of ['title', 'zone', 'description']) await page.locator(`#${name}`).fill(input[name]);
  await page.locator('#category').selectOption(input.category);
  await page.locator('#privacy-check').check();
}
export async function state(f) {
  return { list: (await f.api('/api/reports?limit=50')).data, summary: (await f.api('/api/reports/summary')).data };
}
