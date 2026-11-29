import { randomBytes } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { cpus, platform, release, arch, totalmem, loadavg } from 'node:os';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { performance } from 'node:perf_hooks';
import { setTimeout as sleep } from 'node:timers/promises';
import { serverChild } from './child-control.mjs';
import { session } from './session.mjs';
import { continuity, pageValid, plan, readWaves, sample, summarize } from './metrics.mjs';

const command = 'node scripts/performance/ren01.mjs';
if (process.argv.length !== 2) {
  process.stderr.write(`REN-01: no se admiten argumentos. Use: ${command}\n`);
  process.exitCode = 2;
} else {
  await run();
}

function environment() {
  const version = name => JSON.parse(readFileSync(new URL(`../../node_modules/${name}/package.json`, import.meta.url), 'utf8')).version;
  const npm = spawnSync('npm', ['--version'], { encoding: 'utf8', timeout: 5000,
    env: { PATH: process.env.PATH, NPM_CONFIG_USERCONFIG: '/dev/null' } });
  return { os: platform(), osRelease: release(), arch: arch(), cpuModel: cpus()[0]?.model ?? 'unknown', logicalCores: cpus().length,
    totalRamBytes: totalmem(), node: process.version, npm: /^\d+\.\d+\.\d+\s*$/.test(npm.stdout ?? '') ? npm.stdout.trim() : 'unavailable',
    betterSqlite3: version('better-sqlite3'), argon2: version('argon2'), loadAverageAtStart: loadavg() };
}

async function run() {
  const root = fileURLToPath(new URL('../../evidence/actividad-2/rendimiento/runs/', import.meta.url));
  mkdirSync(root, { recursive: true });
  const directory = mkdtempSync(`${root}real-`);
  const resultFile = `evidence/actividad-2/rendimiento/runs/${directory.split('/').at(-1)}/result.json`;
  const started = performance.now(); const controller = new AbortController();
  const interrupt = () => controller.abort();
  process.once('SIGINT', interrupt); process.once('SIGTERM', interrupt);
  const report = { schema: 'ren01-v1', command, startedAt: new Date().toISOString(), status: 'FAIL', plan: plan(),
    conditions: { scope: 'academic loopback HTTP, not production TLS/network/distributed stress', readiness: 'child IPC; no HTTP polling',
      clock: 'real monotonic durations and actual wall clock; no clock seams or quota overrides',
      traffic: '20 sequential unique valid aliases; then 10 waves of 10 independent session/socket clients',
      otherLoads: 'Not fully controlled. Run only after other heavy checks; existing manual container is untouched.',
      authCpuWindow: 'All CSRF setup + all 20 POSTs + all post-login CSRF renewals + IPC boundaries. POST latencies include full response body, first sample and lazy verifier dummy hash if incurred; no warmup or discarded samples.',
      fixtureCpu: 'Seeding and account hashes precede baseline; lazy verifier work on first login is INCLUDED, not prewarmed.',
      rss: 'Server memoryUsage().rss bytes at baseline/end and every 100ms; sampled peak may miss shorter spikes. Median is nearest-rank over samples, not time weighted.',
      cpu: 'Server process.cpuUsage deltas in microseconds / phase wall microseconds; 100% means one logical core, can exceed 100%.',
      lifetimeRss: 'process.resourceUsage().maxRSS in KiB (Node reports kilobytes); lifetime high-water includes fixtures, NOT a phase peak.',
      wait: 'At least 61000 real milliseconds between authentication and reads; separate from request latency and both CPU phase windows.' } };
  const clients = []; let child; let stage = 'environment';
  try {
    report.environment = environment();
    stage = 'child_start_and_fixture'; child = serverChild();
    const accounts = Array.from({ length: 20 }, (_, i) => ({ alias: `ren01_${String(i).padStart(2, '0')}`, password: randomBytes(32).toString('base64url') }));
    const ready = await child.call('init', { accounts, secret: randomBytes(48).toString('base64url') });
    if (ready.type !== 'ready' || ready.reports !== 1000 || ready.accounts !== 20) throw new Error('fixture failed');
    report.environment.sqlite = ready.sqliteVersion;
    report.fixture = { reports: ready.reports, accounts: ready.accounts, isolated: true, seed: 'transactional, synthetic, before measurement', pid: ready.pid, databaseId: ready.databaseId };
    stage = 'authentication';
    const authStart = await child.call('begin');
    const logins = []; const setup = []; const renewals = []; const authenticated = [];
    for (const account of accounts) {
      controller.signal.throwIfAborted();
      const client = session(ready.base); clients.push(client);
      const before = await client.csrf(); setup.push(before);
      const login = await client.login(account); logins.push(login);
      const after = await client.csrf(); renewals.push(after);
      if (before.ok && login.ok && after.ok) authenticated.push(client);
    }
    const authEnd = await child.call('end');
    report.authentication = { ...summarize(logins, 1000, 20), samples: logins, setupSamples: setup, renewalSamples: renewals,
      generalRequestCount: setup.length + logins.length + renewals.length,
      setup: summarize(setup, 10000, 20), renewal: summarize(renewals, 10000, 20), resources: authEnd.metrics };
    stage = 'real_quota_wait';
    const waitStart = performance.now(); const wallStart = Date.now();
    // No CLI/env override. Guard against early wakeup using both monotonic and wall time.
    do { await sleep(Math.max(1, 61000 - Math.min(performance.now() - waitStart, Date.now() - wallStart)), undefined, { signal: controller.signal }); }
    while (performance.now() - waitStart < 61000 || Date.now() - wallStart < 61000);
    report.wait = { monotonicMs: performance.now() - waitStart, wallMs: Date.now() - wallStart, excludedFromLatencyAndCpuPhases: true };
    stage = 'reads';
    const readStart = await child.call('begin');
    let reads = [];
    if (authenticated.length >= 10) {
      reads = await readWaves(authenticated.slice(0, 10).map(client => async page => {
        const response = await client.request(`/api/reports?limit=50&page=${page}`);
        return { ...sample({ ...response, valid: pageValid(response.data, page) }), page };
      }));
    }
    const readEnd = await child.call('end');
    report.reads = { ...summarize(reads, 500, 100), samples: reads, generalRequestCount: reads.length,
      independentSessions: Math.min(authenticated.length, 10), skippedReason: authenticated.length < 10 ? 'insufficient_authenticated_sessions' : null, resources: readEnd.metrics };
    report.sameChildAndDatabase = continuity(authStart, readStart, report.wait.monotonicMs) && continuity(authEnd.identity, readEnd.identity, report.wait.wallMs);
    controller.signal.throwIfAborted();
    report.status = report.authentication.pass && report.authentication.setup.errors === 0 && report.authentication.renewal.errors === 0 && report.reads.pass && report.sameChildAndDatabase ? 'PASS' : 'FAIL';
  } catch {
    report.failure = { stage, reason: controller.signal.aborted ? 'interrupted' : 'measurement_failed', details: 'No private response, exception or configuration is logged.' };
  } finally {
    for (const client of clients) client.close();
    if (child) {
      report.cleanup = await child.close();
      if (!report.cleanup.acknowledged || report.cleanup.exitCode !== 0) report.status = 'FAIL';
    }
    process.removeListener('SIGINT', interrupt); process.removeListener('SIGTERM', interrupt);
    report.elapsedMs = performance.now() - started; report.finishedAt = new Date().toISOString();
    report.exitCode = report.status === 'PASS' ? 0 : 1;
    if (report.environment) report.environment.loadAverageAtEnd = loadavg();
    writeFileSync(`${directory}/result.json`, `${JSON.stringify(report, null, 2)}\n`, { flag: 'wx' });
    if (report.status !== 'PASS') writeFileSync(`${directory}/adjustment.md`, '# REN-01: resultado no aprobado\n\nConservar este resultado y revisar su fase, errores y cuotas antes de repetir manualmente. Si solo excede la latencia, confirmar carga externa y recursos del equipo y perfilar la fase afectada; optimizar únicamente tras identificar el cuello de botella. Si hay 429, corregir el presupuesto o la espera del arnés, no ampliar cuotas. Si falla el transporte/fixture/limpieza, corregir ese fallo aislado. No reducir Argon2id, ocultar muestras ni cambiar los objetivos para aprobar.\n', { flag: 'wx' });
    process.stdout.write(`${JSON.stringify({ resultFile, status: report.status, exitCode: report.exitCode })}\n`);
    process.exitCode = report.exitCode;
  }
}
