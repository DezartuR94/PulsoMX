import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { client } from './auth-support.mjs';
export const fields = ['id', 'title', 'category', 'zone', 'description', 'status', 'createdAt'].sort();
export const input = { title: "Bache d'Oéste", category: 'Baches', zone: 'Centro', description: 'Descripción ficticia sin datos personales.', privacy: true };
export async function signed(f, role = 'ciudadano', account) {
  const a = account ?? await f.account(role); const c = client(f.base);
  await c.csrf(); assert.equal((await c.login(a)).status, 200); await c.csrf();
  return { a, c };
}
export function write(c, path, body = input, options = {}) {
  return c.request(path, { method: 'POST', body, ...options, headers: { Origin: 'http://127.0.0.1:3000', 'X-CSRF-Token': c.token, 'Content-Type': 'application/json', ...options.headers } });
}
export function patch(c, id, status, options = {}) {
  return write(c, `/api/reports/${id}/status`, { status }, { method: 'PATCH', ...options });
}
export function seed(f, a, changes = {}) {
  const r = { id: randomUUID(), user_id: a.id, ...input, status: 'Pendiente', created_at: '2026-01-01T00:00:00.000Z', ...changes };
  f.db.prepare('INSERT INTO reports (id,user_id,title,category,zone,description,status,created_at) VALUES (@id,@user_id,@title,@category,@zone,@description,@status,@created_at)').run(r);
  return r;
}
export function dto(r) { return { id: r.id, title: r.title, category: r.category, zone: r.zone, description: r.description, status: r.status, createdAt: r.created_at }; }
export function allowlist(r) { assert.deepEqual(Object.keys(r).sort(), fields); }
export async function view(c) {
  const list = await c.request('/api/reports?limit=50'); const summary = await c.request('/api/reports/summary');
  return { list: list.data, summary: summary.data };
}
export async function rejectUnchanged(c, action, status, error) {
  const before = await view(c); const r = await action();
  assert.equal(r.status, status); assert.deepEqual(r.data, { error });
  assert.equal(r.headers.get('cache-control'), 'no-store');
  assert.deepEqual(await view(c), before);
  return r;
}
