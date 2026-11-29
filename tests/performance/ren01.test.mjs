import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { serverChild } from '../../scripts/performance/child-control.mjs';
import { session } from '../../scripts/performance/session.mjs';
import { nearestRank, plan, pageValid, sample, summarize, readWaves, resources, continuity } from '../../scripts/performance/metrics.mjs';

const body = page => ({ page, limit: 50, total: 1000, items: Array.from({ length: 50 }, (_, n) => ({ id: `f-${n}`, title: 'Ficticio', category: 'Baches', zone: 'Centro', description: 'Reporte ficticio', status: 'Pendiente', createdAt: '2026-01-01T00:00:00.000Z' })) });

test('nearest-rank includes first sample, boundaries, and rejects invalid input', () => {
  assert.equal(nearestRank([4, 1, 3, 2], .5), 2);
  assert.equal(nearestRank(Array.from({ length: 20 }, (_, i) => i + 1), .95), 19);
  assert.equal(nearestRank([7], .95), 7);
  assert.equal(nearestRank([1, 1000], 1), 1000);
  assert.equal(nearestRank([], .95), null);
  for (const values of [[NaN], [-1], [Infinity]]) assert.throws(() => nearestRank(values, .95));
  for (const p of [0, 1.1, NaN]) assert.throws(() => nearestRank([1], p));
});

test('fixed plan respects real-clock quotas, unique accounts and same child/database', () => {
  const p = plan();
  assert.deepEqual(p, { reports: 1000, limit: 50, accounts: 20, logins: 20, clients: 10, waves: 10, reads: 100, pages: 20, authGeneralRequests: 60, readGeneralRequests: 100, generalLimit: 120, generalWindowMs: 60000, waitMs: 61000, loginPerAlias: 1, aliasLimit: 5, loginPerIp: 20, ipLimit: 30, loginWindowMs: 900000, clock: 'real', sameChildAndDatabase: true });
  assert.ok(p.authGeneralRequests <= p.generalLimit && p.readGeneralRequests < p.generalLimit);
  assert.ok(p.waitMs > p.generalWindowMs);
  assert.equal(continuity({ pid: 1, databaseId: 'a' }, { pid: 1, databaseId: 'a' }, 61000), true);
  assert.equal(continuity({ pid: 1, databaseId: 'a' }, { pid: 2, databaseId: 'a' }, 61000), false);
  assert.equal(continuity({ pid: 1, databaseId: 'a' }, { pid: 1, databaseId: 'b' }, 61000), false);
  assert.equal(continuity({ pid: 1, databaseId: 'a' }, { pid: 1, databaseId: 'a' }, 60999), false);
});

test('read DTO validates exact envelope, count, requested page and no author fields', () => {
  assert.equal(pageValid(body(20), 20), true);
  for (const change of [{ total: 999 }, { limit: 51 }, { page: 2 }, { items: body(1).items.slice(1) }, { extra: true }]) assert.equal(pageValid({ ...body(1), ...change }, 1), false);
  const leaked = body(1); leaked.items[0].user_id = 'never-log-this';
  assert.equal(pageValid(leaked, 1), false);
  const badType = body(1); badType.items[0].title = null;
  assert.equal(pageValid(badType, 1), false);
});

test('all statuses, 429, timeout and invalid bodies fail without hidden retries or secret output', () => {
  const rows = [sample({ status: 200, ms: 500, valid: true, token: 'SECRET' }), sample({ status: 429, ms: 2, valid: false, body: 'SECRET' }), sample({ status: 0, ms: 4, error: 'timeout', cookie: 'SECRET' }), sample({ status: 200, ms: 1, valid: false })];
  const result = summarize(rows, 500, 4);
  assert.equal(result.count, 4); assert.equal(result.errors, 3); assert.equal(result.rateLimited, 1); assert.equal(result.p95Ms, 500); assert.equal(result.pass, false);
  assert.equal(JSON.stringify({ rows, result }).includes('SECRET'), false);
  assert.equal(summarize([sample({ status: 200, ms: 500, valid: true })], 500, 1).pass, true);
  assert.equal(summarize([sample({ status: 200, ms: 500.001, valid: true })], 500, 1).pass, false);
  assert.equal(summarize([], 500, 100).pass, false);
  assert.equal(summarize([sample({ status: 401, ms: 2, valid: false })], 1000, 1).pass, false);
});

test('ten independent clients overlap in each wave, 100 reads cycle pages 1–20', async () => {
  let active = 0; let peak = 0; const pages = []; const clientsSeen = new Set();
  const clients = Array.from({ length: 10 }, (_, client) => async page => {
    clientsSeen.add(client); pages.push(page); active++; peak = Math.max(peak, active);
    await new Promise(resolve => setImmediate(resolve)); active--;
    return sample({ status: 200, ms: 1, valid: true });
  });
  const rows = await readWaves(clients);
  assert.equal(rows.length, 100); assert.equal(peak, 10); assert.equal(active, 0); assert.equal(clientsSeen.size, 10);
  assert.deepEqual(pages, Array.from({ length: 100 }, (_, i) => i % 20 + 1));
  await assert.rejects(() => readWaves(clients.slice(1)));
});

test('resources derive from server snapshots, not generator or lifetime high-water as phase peak', () => {
  const start = { pid: 42, databaseId: 'db', cpu: { user: 100, system: 100 }, rss: 1000 };
  const end = { pid: 42, databaseId: 'db', cpu: { user: 500100, system: 250100 }, rss: 3000, maxRSS: 9999 };
  const r = resources(start, end, [1000, 2000, 3000], 1000);
  assert.equal(r.source, 'server-child'); assert.equal(r.pid, 42);
  assert.equal(r.cpuUserUs, 500000); assert.equal(r.cpuSystemUs, 250000); assert.equal(r.cpuPercentOneCore, 75);
  assert.equal(r.rssMedianBytes, 2000); assert.equal(r.rssSampledPeakBytes, 3000); assert.equal(r.processLifetimeMaxRSSKiB, 9999);
  assert.throws(() => resources(start, { ...end, pid: 43 }, [1000], 1000));
});

test('isolated child IPC, real session rotation, existing page cap and server metrics work end-to-end', { timeout: 30000 }, async t => {
  const child = serverChild(); let client;
  t.after(async () => { client?.close(); const cleanup = await child.close(); assert.equal(cleanup.acknowledged, true); assert.equal(cleanup.exitCode, 0); });
  const accounts = Array.from({ length: 20 }, (_, i) => ({ alias: `ren01_${i}`, password: randomBytes(32).toString('base64url') }));
  const ready = await child.call('init', { accounts, secret: randomBytes(48).toString('base64url') });
  assert.equal(ready.reports, 1000); assert.equal(ready.accounts, 20); assert.equal(ready.type, 'ready');
  const start = await child.call('begin');
  client = session(ready.base);
  assert.equal((await client.csrf()).ok, true);
  assert.equal((await client.login(accounts[0])).ok, true);
  assert.equal((await client.csrf()).ok, true);
  const response = await client.request('/api/reports?limit=50&page=20');
  assert.equal(response.status, 200); assert.equal(pageValid(response.data, 20), true);
  assert.equal((await client.request('/api/reports?limit=51&page=1')).status, 400);
  const end = await child.call('end');
  assert.equal(start.pid, ready.pid); assert.equal(end.metrics.pid, ready.pid);
  assert.equal(start.databaseId, end.identity.databaseId);
  assert.equal(end.metrics.source, 'server-child'); assert.ok(end.metrics.cpuUserUs > 0);
  assert.ok(end.metrics.rssSampledPeakBytes >= end.metrics.rssStartBytes);
  assert.equal(JSON.stringify(end).includes(accounts[0].password), false);
});

test('CLI rejects options without starting server or writing evidence', () => {
  const result = spawnSync(process.execPath, ['scripts/performance/ren01.mjs', '--wait=0'], { encoding: 'utf8', timeout: 5000 });
  assert.equal(result.status, 2); assert.equal(result.stdout, '');
  assert.equal(result.stderr, 'REN-01: no se admiten argumentos. Use: node scripts/performance/ren01.mjs\n');
});
