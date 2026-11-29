// Parent-only real Docker proof. Never serialize credentials, cookies or full inspect/config.
import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { setTimeout as delay } from 'node:timers/promises';
const port = process.env.PULSOMX_DOCKER_PORT ?? '3001';
if (!/^\d+$/.test(port) || Number(port) < 1024 || Number(port) > 65535) throw Error('Invalid Docker host port');
const project = `pulsomx-proof-${Date.now()}-${randomBytes(4).toString('hex')}`;
const env = { ...process.env, SESSION_SECRET: randomBytes(48).toString('base64url'), PULSOMX_DOCKER_PORT: port };
const base = ['compose', '--env-file', '/dev/null', '-p', project, '-f', 'compose.yaml'];
mkdirSync('evidence/actividad-2/docker/runs', { recursive: true });
const run = mkdtempSync('evidence/actividad-2/docker/runs/runtime-');
const summary = { project, port, volume: `${project}_pulsomx-data`, status: 'pending', stage: 'build', checks: [], resources: 'not measured', container: 'not started', cli: 'Manual interactive CLI proof pending; automated provisioning reuses createUser/openDatabase.' };
function save() { writeFileSync(`${run}/result.json`, JSON.stringify(summary, null, 2)); }
function expect(ok, label) { if (!ok) throw Error(label); summary.checks.push(label); }
function failureDetails(error, stage) {
  const codes = ['UND_ERR_SOCKET', 'ECONNRESET', 'ECONNREFUSED', 'EPIPE', 'ETIMEDOUT', 'ENOTFOUND', 'UND_ERR_CONNECT_TIMEOUT', 'UND_ERR_HEADERS_TIMEOUT', 'UND_ERR_BODY_TIMEOUT', 'ABORT_ERR'];
  const code = error?.cause?.code ?? error?.code;
  return { stage, causeCode: codes.includes(code) ? code : 'UNCLASSIFIED' };
}
function docker(args, { input, timeout = 30000, record } = {}) {
  const r = spawnSync('docker', args, { env, input, encoding: 'utf8', timeout, maxBuffer: 16 * 1024 * 1024 });
  // Only build output is safe raw output; runtime failures never dump process data.
  if (record) { writeFileSync(`${run}/${record}.stdout.txt`, r.stdout ?? ''); writeFileSync(`${run}/${record}.stderr.txt`, r.stderr ?? ''); }
  if (r.status !== 0) throw Error(`Docker command failed: ${args[0]} (${r.error?.code ?? r.status}); no runtime output disclosed`);
  return (r.stdout ?? '').trim();
}
const compose = (args, options) => docker([...base, ...args], options);
let started = false;
let container;
async function healthy() {
  for (let i = 0; i < 90; i++) {
    const state = docker(['inspect', '--format', '{{.State.Health.Status}}', container]);
    if (state === 'healthy') return;
    if (state === 'unhealthy') throw Error('Container unhealthy');
    await delay(1000);
  }
  throw Error('Health deadline exceeded');
}
const origin = `http://127.0.0.1:${port}`;
function client() {
  let cookie = ''; let token;
  return async (path, { method = 'GET', body, csrf = false } = {}) => {
    // Recreate invalidates pooled connections, not the session cookie in this closure.
    // Use a fresh connection per request; never retry a possibly applied mutation.
    const headers = { Origin: origin, Connection: 'close' };
    if (cookie) headers.Cookie = cookie;
    if (body) headers['Content-Type'] = 'application/json';
    if (csrf) headers['X-CSRF-Token'] = token;
    const r = await fetch(origin + path, { method, headers, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(5000), redirect: 'manual' });
    const set = r.headers.get('set-cookie'); if (set) cookie = set.split(';')[0];
    const data = await r.json().catch(() => null);
    if (path === '/api/csrf' && r.status === 200) token = data.token;
    return { status: r.status, data };
  };
}
try {
  compose(['build', '--pull'], { timeout: 600000, record: 'build' });
  summary.stage = 'native-probe';
  const native = JSON.parse(compose(['run', '--rm', '--no-deps', '-T', 'pulsomx', 'node', 'scripts/docker-native-probe.mjs'], { timeout: 60000 }));
  expect(native.uid === 1000 && native.data.mode === '700' && native.data.uid === 1000 && native.dbExists === false, 'pristine image and volume owned 1000/700 without DB');
  expect(native.node === 'v26.13.0' && native.sqlite === '13.2.0' && native.argon2 === '0.45.2' && native.nativeSQL && native.hashVerify, 'pinned native packages actually load, SQL and Argon2 verify');
  summary.image = native;
  summary.npm = compose(['run', '--rm', '--no-deps', '-T', 'pulsomx', 'npm', '--version']);
  expect(/^11\./.test(summary.npm), 'npm 11 runtime');
  summary.stage = 'startup';
  started = true;
  compose(['up', '-d', '--no-build', '--wait', '--wait-timeout', '90'], { timeout: 120000 });
  container = compose(['ps', '-q', 'pulsomx']);
  expect(/^[a-f0-9]{12,64}$/.test(container), 'single owned service container');
  const label = docker(['inspect', '--format', '{{index .Config.Labels "com.docker.compose.project"}}', container]);
  expect(label === project, 'Compose ownership label matches isolated generated project');
  await healthy();
  summary.stage = 'metadata';
  const image = docker(['inspect', '--format', '{{.Image}}', container]);
  const imageEnv = JSON.parse(docker(['image', 'inspect', '--format', '{{json .Config.Env}}', image]));
  expect(!imageEnv.some(value => /^(SESSION_SECRET|DB_PATH|APP_ORIGIN)=/.test(value) || value.includes(env.SESSION_SECRET)), 'runtime configuration and secret absent from image environment');
  summary.imageId = image;
  summary.portBindings = JSON.parse(docker(['inspect', '--format', '{{json .NetworkSettings.Ports}}', container]));
  const bindings = summary.portBindings['3000/tcp'];
  expect(bindings?.length === 1 && bindings[0].HostIp === '127.0.0.1' && bindings[0].HostPort === port, 'host publication only IPv4 loopback');
  summary.mounts = JSON.parse(docker(['inspect', '--format', '{{json .Mounts}}', container])).map(({ Type, Name, Destination, RW }) => ({ Type, Name, Destination, RW }));
  expect(summary.mounts.length === 1 && summary.mounts[0].Type === 'volume' && summary.mounts[0].Name === summary.volume && summary.mounts[0].Destination === '/data', 'dedicated named volume only');
  const exec = (args, options) => compose(['exec', '-T', 'pulsomx', ...args], options);
  summary.storage = JSON.parse(exec(['node', '--input-type=module', '-e', "import {lstatSync} from 'node:fs'; console.log(JSON.stringify(['/data','/data/pulsomx.sqlite3'].map(path=>{const s=lstatSync(path);return {path,uid:s.uid,mode:(s.mode&511).toString(8),symlink:s.isSymbolicLink()}})))"]));
  expect(summary.storage.every((s, i) => s.uid === 1000 && s.mode === (i ? '600' : '700') && !s.symlink), 'actual volume and database private metadata');
  summary.stage = 'provisioning';
  const citizenPassword = randomBytes(36).toString('base64url');
  const adminPassword = randomBytes(36).toString('base64url');
  const provision = "import {openDatabase} from './server/db.mjs'; import {createUser} from './server/passwords.mjs'; let input=''; for await(const chunk of process.stdin) input+=chunk; const db=openDatabase(process.env.DB_PATH); try {for(const user of JSON.parse(input)) await createUser(db,user);} finally {db.close();}";
  exec(['node', '--input-type=module', '-e', provision], { input: JSON.stringify([{ alias: 'docker_citizen', role: 'ciudadano', password: citizenPassword }, { alias: 'docker_admin', role: 'administrador', password: adminPassword }]) });
  summary.stage = 'http-checks';
  const citizen = client(); const admin = client(); const anonymous = client();
  expect((await anonymous('/api/health')).status === 200, 'HTTP health works');
  expect((await anonymous('/api/reports')).status === 401, 'anonymous reports rejected');
  for (const path of ['/', '/login.html', '/js/app.js']) expect((await anonymous(path)).status === 200, `public path ${path}`);
  for (const path of ['/server/db.mjs', '/server/private/pulsomx.sqlite3', '/data/pulsomx.sqlite3', '/.env', '/package.json', '/scripts/create-user.mjs']) expect((await anonymous(path)).status === 404, `private path rejected ${path}`);
  for (const [api, alias, password] of [[citizen, 'docker_citizen', citizenPassword], [admin, 'docker_admin', adminPassword]]) {
    expect((await api('/api/csrf')).status === 200, 'CSRF session initialized');
    expect((await api('/api/auth/login', { method: 'POST', csrf: true, body: { alias, password } })).status === 200, 'synthetic login');
    await api('/api/csrf');
  }
  const report = { title: 'Luminaria Docker sintética', category: 'Alumbrado', zone: 'Zona de prueba', description: 'Reporte sintético sin información personal.', privacy: true };
  expect((await citizen('/api/reports', { method: 'POST', body: report })).status === 403, 'missing CSRF rejected');
  const created = await citizen('/api/reports', { method: 'POST', body: report, csrf: true });
  expect(created.status === 201 && typeof created.data?.id === 'string', 'citizen creates report');
  const id = created.data.id; summary.reportId = id;
  expect((await citizen(`/api/reports/${id}/status`, { method: 'PATCH', csrf: true, body: { status: 'En seguimiento' } })).status === 403, 'citizen cannot change status');
  expect((await admin(`/api/reports/${id}/status`, { method: 'PATCH', csrf: true, body: { status: 'En seguimiento' } })).status === 200, 'admin changes status');
  summary.stage = 'recreate';
  compose(['up', '-d', '--no-build', '--force-recreate', '--wait', '--wait-timeout', '90'], { timeout: 120000 });
  const previous = container; container = compose(['ps', '-q', 'pulsomx']);
  expect(container !== previous, 'container actually recreated without deleting volume');
  expect(docker(['inspect', '--format', '{{range .Mounts}}{{.Name}}{{end}}', container]) === summary.volume, 'recreated container uses same named volume');
  await healthy();
  summary.stage = 'persistence-session';
  expect((await citizen('/api/auth/me')).status === 200, 'existing authenticated session persists');
  summary.stage = 'persistence-report';
  const persisted = await citizen('/api/reports');
  expect(persisted.status === 200 && persisted.data.items.some(r => r.id === id && r.status === 'En seguimiento'), 'same report UUID and updated status persist via API');
  summary.stage = 'resources';
  summary.resources = docker(['stats', '--no-stream', '--format', '{{json .}}', container]);
  summary.status = 'pass'; summary.stage = 'complete';
} catch (error) {
  summary.status = 'fail';
  summary.failure = 'Runtime check failed; see controlled stage and causeCode.';
  summary.failureDetails = failureDetails(error, summary.stage);
  process.exitCode = 1;
} finally {
  // Never down -v, rm volumes, prune, or operate on another project.
  if (started) {
    try { compose(['stop', '--timeout', '15'], { timeout: 30000 }); summary.container = 'stopped'; }
    catch { summary.container = 'stop failed; inspect only this project'; process.exitCode = 1; summary.status = 'fail'; }
  }
  save(); console.log(JSON.stringify({ evidence: run, project, retainedVolume: summary.volume, status: summary.status, container: summary.container }));
}
