// Benchmark-only wrapper: production startup and security implementations are unchanged.
import http from 'node:http';
import { once } from 'node:events';
import { randomUUID } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { performance } from 'node:perf_hooks';
import { openDatabase } from '../../server/db.mjs';
import { createApp } from '../../server/app.mjs';
import { createUser } from '../../server/passwords.mjs';
import { CATEGORIES, STATUSES } from '../../js/core.mjs';
import { seed } from '../../tests/backend/reports-support.mjs';
import { resources } from './metrics.mjs';

let directory; let db; let server; let phase; let initializing = false; let stopping; let intentionalStop = false;
const databaseId = randomUUID(); // Opaque identity, never a filesystem path.
const snapshot = () => ({ pid: process.pid, databaseId, cpu: process.cpuUsage(), rss: process.memoryUsage().rss, maxRSS: process.resourceUsage().maxRSS });
async function stop() {
  if (stopping) return stopping;
  stopping = (async () => {
    if (phase) clearInterval(phase.timer);
    if (server?.listening) await new Promise(done => { server.close(done); server.closeAllConnections(); });
    if (db?.open) db.close();
    // Only this process's fresh mkdtemp directory, never caller-supplied paths.
    if (directory) rmSync(directory, { recursive: true, force: true });
  })();
  return stopping;
}
process.on('disconnect', () => { stop().finally(() => process.exit(intentionalStop ? 0 : 1)); });
process.on('SIGTERM', () => { stop().finally(() => process.exit(1)); });
process.on('message', async message => {
  const reply = data => process.connected && process.send({ id: message.id, ...data });
  try {
    if (message.type === 'init') {
      if (initializing || db) throw new Error('invalid state');
      initializing = true;
      if (!Array.isArray(message.accounts) || message.accounts.length !== 20 || new Set(message.accounts.map(a => a.alias.toLowerCase())).size !== 20) throw new Error('invalid accounts');
      directory = mkdtempSync(join(tmpdir(), 'pulsomx-ren01-'));
      db = openDatabase(join(directory, 'private', 'benchmark.sqlite3'));
      const users = [];
      for (const account of message.accounts) users.push(await createUser(db, { ...account, role: 'ciudadano' }));
      // Reuse existing fixture insertion invariants; no HTTP creation quota is consumed.
      db.transaction(() => {
        for (let i = 0; i < 1000; i++) seed({ db }, users[i % users.length], {
          id: `ren01-${String(i).padStart(4, '0')}`, title: `Reporte ficticio ${i}`, category: CATEGORIES[i % CATEGORIES.length],
          zone: 'Zona ficticia', description: 'Descripción sintética para medición académica sin datos personales.',
          status: STATUSES[i % STATUSES.length], created_at: new Date(Date.UTC(2026, 0, 1) + i * 1000).toISOString()
        });
      })();
      const count = db.prepare('SELECT count(*) AS total FROM reports').get().total;
      if (count !== 1000) throw new Error('invalid count');
      server = http.createServer(); server.listen(0, '127.0.0.1'); await once(server, 'listening');
      const base = `http://127.0.0.1:${server.address().port}`;
      server.on('request', createApp({ db, auth: { secret: message.secret, origin: base, allowInsecureLocal: true } }));
      reply({ type: 'ready', base, reports: count, accounts: users.length, sqliteVersion: db.prepare('SELECT sqlite_version() AS version').get().version, ...snapshot() });
      // No credentials, hashes or config in readiness/metrics messages.
    } else if (message.type === 'begin') {
      if (!server || phase) throw new Error('invalid state');
      const start = snapshot();
      phase = { start, time: performance.now(), rss: [start.rss] };
      phase.timer = setInterval(() => phase.rss.push(process.memoryUsage().rss), 100);
      reply({ type: 'baseline', ...start });
    } else if (message.type === 'end') {
      if (!phase) throw new Error('invalid state');
      clearInterval(phase.timer);
      const end = snapshot(); const wallMs = performance.now() - phase.time;
      phase.rss.push(end.rss);
      const metrics = resources(phase.start, end, phase.rss, wallMs); phase = null;
      reply({ type: 'metrics', identity: { pid: process.pid, databaseId }, metrics });
    } else if (message.type === 'stop') {
      intentionalStop = true;
      await stop(); reply({ type: 'stopped', removedOwnTemporaryDatabase: true });
      process.disconnect();
    } else throw new Error('invalid command');
  } catch {
    reply({ type: 'fatal', error: 'server_child_failed' });
    await stop(); process.exitCode = 1;
    if (process.connected) process.disconnect();
  }
});
