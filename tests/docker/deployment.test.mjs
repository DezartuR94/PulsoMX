import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:net';
import { randomBytes } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
const text = path => readFileSync(path, 'utf8');

test('official runtime, explicit copies, production dependencies, private nonroot directory', () => {
  const docker = text('Dockerfile');
  assert.match(docker, /^FROM node:26\.13\.0-bookworm-slim$/m);
  assert.match(docker, /npm ci --omit=dev --ignore-scripts/);
  assert.match(docker, /install -d -m 0700 -o node -g node \/data/);
  assert.match(docker, /^USER node$/m);
  assert.match(docker, /^EXPOSE 3000$/m);
  assert.match(docker, /^COPY js\/app\.js js\/core\.mjs js\/report-age\.mjs js\/login\.js js\/api\.mjs js\/theme\.mjs \.\/js\/$/m);
  assert.match(docker, /CMD \["node", "server\/start.mjs"\]/);
  assert.doesNotMatch(docker, /COPY\s+\.\s|SESSION_SECRET|ARG |apt-get|npm install|chmod 777/);
});
test('deny-by-default context excludes private, historical and local dependency content', () => {
  const ignore = text('.dockerignore').trim().split('\n');
  assert.equal(ignore[0], '**');
  for (const directory of ['css', 'js', 'server', 'scripts']) {
    assert.equal(ignore[ignore.indexOf(`!${directory}/`) + 1], `${directory}/**`, 'Unignoring a directory must not admit all descendants');
  }
  const allowed = ignore.filter(x => x.startsWith('!')).map(x => x.slice(1));
  assert.deepEqual(allowed, ['Dockerfile', 'package.json', 'package-lock.json', '.npmrc', 'index.html', 'login.html', 'css/', 'css/styles.css', 'js/', 'js/app.js', 'js/core.mjs', 'js/report-age.mjs', 'js/login.js', 'js/api.mjs', 'js/theme.mjs', 'server/', 'server/*.mjs', 'server/schema.sql', 'scripts/', 'scripts/create-user.mjs', 'scripts/docker-healthcheck.mjs', 'scripts/docker-native-probe.mjs']);
});
test('single local demo service, mandatory external secret, init, named volume and safe health cadence', () => {
  const compose = text('compose.yaml');
  assert.match(compose, /^name: pulsomx-docker-local$/m);
  assert.equal((compose.match(/^  pulsomx:$/gm) ?? []).length, 1);
  for (const value of ['init: true', 'NODE_ENV: development', 'HOST: 0.0.0.0', 'ALLOW_INSECURE_LOCAL: "true"', 'APP_ORIGIN: http://127.0.0.1:${PULSOMX_DOCKER_PORT:-3001}', '127.0.0.1:${PULSOMX_DOCKER_PORT:-3001}:3000', 'pulsomx-data:/data', '${SESSION_SECRET:?SESSION_SECRET is required}', 'interval: 30s']) assert.ok(compose.includes(value), value);
  assert.doesNotMatch(compose, /privileged|network_mode|cap_add|security_opt|server\/private|\.env|0\.0\.0\.0:/);
  assert.match(text('scripts/docker-healthcheck.mjs'), /http:\/\/127\.0\.0\.1:3000\/api\/health/);
});

async function environment() {
  const scratch = mkdtempSync(join(tmpdir(), 'pulsomx-docker-test-'));
  const probe = createServer().listen(0, '127.0.0.1'); await once(probe, 'listening');
  const port = probe.address().port; await new Promise(done => probe.close(done));
  const env = { ...process.env, NODE_ENV: 'test', PORT: String(port), DB_PATH: join(scratch, 'private', 'test.sqlite3'), SESSION_SECRET: randomBytes(48).toString('base64url'), APP_ORIGIN: `http://127.0.0.1:${port}`, ALLOW_INSECURE_LOCAL: 'true' };
  delete env.HOST;
  return { scratch, env, port };
}
for (const host of [undefined, '127.0.0.1', '0.0.0.0']) test(`listen ${host ?? 'default'} preserves health, startup output and graceful exit`, async () => {
  const { scratch, env, port } = await environment();
  if (host !== undefined) env.HOST = host;
  const child = spawn(process.execPath, ['server/start.mjs'], { env });
  let stdout = ''; let stderr = ''; child.stdout.on('data', x => { stdout += x; }); child.stderr.on('data', x => { stderr += x; });
  const closed = once(child, 'close');
  try {
    let response;
    for (let i = 0; i < 40; i++) {
      try { response = await fetch(`http://127.0.0.1:${port}/api/health`, { signal: AbortSignal.timeout(100) }); break; } catch { await delay(50); }
    }
    assert.ok(response); assert.equal(response.status, 200); assert.equal(await response.text(), '{"status":"ok"}');
    assert.equal(stdout, `PulsoMX disponible en http://${host ?? '127.0.0.1'}:${port}\n`); assert.equal(stderr, '');
    child.kill('SIGTERM'); const [code, signal] = await closed; assert.equal(code, 0); assert.equal(signal, null);
  } finally { child.kill('SIGTERM'); await closed; rmSync(scratch, { recursive: true, force: true }); }
});
test('invalid HOST fails before opening DB; PORT errors and production HTTPS rule remain exact', async () => {
  const { scratch, env } = await environment();
  try {
    for (const HOST of ['', 'localhost', 'https://localhost', '::', '192.168.1.2', '0.0.0.0 ']) {
      const r = spawnSync(process.execPath, ['server/start.mjs'], { env: { ...env, HOST }, encoding: 'utf8', timeout: 2000 });
      assert.equal(r.status, 1); assert.equal(r.stdout, ''); assert.equal(r.stderr, 'HOST debe ser 127.0.0.1 o 0.0.0.0.\n'); assert.equal(existsSync(env.DB_PATH), false);
    }
    for (const PORT of ['0', '65536', '-1', 'abc', '3000.5', '']) {
      const r = spawnSync(process.execPath, ['server/start.mjs'], { env: { ...env, PORT }, encoding: 'utf8', timeout: 2000 });
      assert.equal(r.status, 1); assert.equal(r.stdout, ''); assert.equal(r.stderr, 'PORT debe ser un entero entre 1 y 65535.\n'); assert.equal(existsSync(env.DB_PATH), false);
    }
    const r = spawnSync(process.execPath, ['server/start.mjs'], { env: { ...env, HOST: '0.0.0.0', NODE_ENV: 'production' }, encoding: 'utf8', timeout: 2000 });
    assert.equal(r.status, 1); assert.equal(r.stdout, ''); assert.equal(r.stderr, 'No se pudo iniciar el servidor.\n'); assert.equal(existsSync(env.DB_PATH), false);
  } finally { rmSync(scratch, { recursive: true, force: true }); }
});
