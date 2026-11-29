// Never use the historical Docker proof driver: it intentionally retains volumes.
import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { createServer } from 'node:net';
import { once } from 'node:events';
import { mkdirSync, writeFileSync, readFileSync, existsSync, lstatSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { assertOwned, validateImage } from './safety.mjs';
import { digestFile, validateArtifacts } from './artifacts.mjs';
const root = '.cache/pulsomx-ci';
const stateFile = `${root}/state.json`;
function docker(args, { env = process.env, input, timeout = 120000 } = {}) {
  const r = spawnSync('docker', args, { env, input, encoding: 'utf8', timeout, maxBuffer: 16 * 1024 * 1024 });
  if (r.status !== 0) throw Error('Docker check failed; runtime output withheld');
  return r.stdout.trim();
}
const json = (args, options) => JSON.parse(docker(args, options));
function expect(value) { if (!value) throw Error('Docker acceptance gate failed'); }
function ids(kind, project) {
  const args = kind === 'container' ? ['ps', '-aq'] : ['network', 'ls', '-q'];
  return docker([...args, '--filter', `label=com.docker.compose.project=${project}`]).split(/\s+/).filter(Boolean);
}
export function cleanup() {
  if (!existsSync(stateFile)) return;
  const stat = lstatSync(stateFile);
  expect(stat.isFile() && !stat.isSymbolicLink() && (stat.mode & 0o077) === 0);
  const state = JSON.parse(readFileSync(stateFile));
  // Validate the generated namespace even when the volume was already removed.
  assertOwned(state, { 'com.docker.compose.project': state.project, 'com.docker.compose.volume': 'pulsomx-data' });
  const volumes = docker(['volume', 'ls', '--format', '{{.Name}}']).split('\n');
  const hasVolume = volumes.includes(state.volume);
  if (hasVolume) assertOwned(state, json(['volume', 'inspect', '--format', '{{json .Labels}}', state.volume]));
  const containers = ids('container', state.project); const networks = ids('network', state.project);
  // Inspect every ownership label before the FIRST destructive operation.
  for (const id of containers) {
    expect(/^[a-f0-9]{12,64}$/.test(id));
    const labels = json(['inspect', '--format', '{{json .Config.Labels}}', id]);
    expect(labels['com.docker.compose.project'] === state.project && labels['com.docker.compose.service'] === 'pulsomx');
    const mounts = json(['inspect', '--format', '{{json .Mounts}}', id]);
    expect(mounts.length === 1 && mounts[0].Type === 'volume' && mounts[0].Name === state.volume && mounts[0].Destination === '/data');
  }
  for (const id of networks) {
    expect(/^[a-f0-9]{12,64}$/.test(id));
    const labels = json(['network', 'inspect', '--format', '{{json .Labels}}', id]);
    expect(labels['com.docker.compose.project'] === state.project && labels['com.docker.compose.network'] === 'default');
  }
  for (const id of containers) docker(['container', 'rm', '-f', id]);
  for (const id of networks) docker(['network', 'rm', id]);
  if (hasVolume) docker(['volume', 'rm', state.volume]);
  expect(ids('container', state.project).length === 0 && ids('network', state.project).length === 0);
  expect(!docker(['volume', 'ls', '--format', '{{.Name}}']).split('\n').includes(state.volume));
}
function client(origin) {
  let cookie = ''; let token;
  return async (path, { method = 'GET', body, csrf = false } = {}) => {
    const headers = { Origin: origin, Connection: 'close', ...(cookie ? { Cookie: cookie } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}), ...(csrf ? { 'X-CSRF-Token': token } : {}) };
    const response = await fetch(origin + path, { method, headers, body: body ? JSON.stringify(body) : undefined, redirect: 'manual', signal: AbortSignal.timeout(5000) });
    const set = response.headers.get('set-cookie'); if (set) cookie = set.split(';')[0];
    const data = await response.json().catch(() => null);
    if (path === '/api/csrf' && response.status === 200) token = data.token;
    return { status: response.status, data };
  };
}
export async function deliver() {
  expect(!existsSync(stateFile));
  const project = `pulsomx-ci-${randomBytes(12).toString('hex')}`;
  const volume = `${project}_pulsomx-data`;
  const probe = createServer().listen(0, '127.0.0.1'); await once(probe, 'listening');
  const port = probe.address().port; await new Promise(done => probe.close(done));
  expect(port !== 3001);
  const origin = `http://127.0.0.1:${port}`;
  const env = { ...process.env, SESSION_SECRET: randomBytes(48).toString('base64url'), PULSOMX_DOCKER_PORT: String(port) };
  const options = { env };
  const base = ['compose', '--env-file', '/dev/null', '-p', project, '-f', 'compose.yaml'];
  const compose = (args, extra = {}) => docker([...base, ...args], { ...options, ...extra });
  const exec = (args, extra) => compose(['exec', '-T', 'pulsomx', ...args], extra);
  mkdirSync(root, { recursive: true, mode: 0o700 });
  // This project and volume MUST NOT exist before this invocation.
  expect(ids('container', project).length === 0 && ids('network', project).length === 0);
  expect(!docker(['volume', 'ls', '--format', '{{.Name}}']).split('\n').includes(volume));
  compose(['build', '--pull'], { timeout: 600000 });
  const imageId = compose(['images', '-q', 'pulsomx']);
  // Compose images may not enumerate a service until a container exists. The
  // default build tag is deterministic under our fresh generated project.
  const identity = docker(['image', 'inspect', '--format', '{{.Id}}', imageId || `${project}-pulsomx`]);
  expect(/^sha256:[a-f0-9]{64}$/.test(identity));
  validateImage(json(['image', 'inspect', '--format', '{{json .Config}}', identity]));
  expect(!json(['image', 'inspect', '--format', '{{json .Config.Env}}', identity]).some(v => v.includes(env.SESSION_SECRET)));
  // Persist only the random namespace and image identity, never the runtime env.
  writeFileSync(stateFile, JSON.stringify({ project, volume, imageId: identity }), { flag: 'wx', mode: 0o600 });
  try {
    docker(['volume', 'create', '--label', `com.docker.compose.project=${project}`, '--label', 'com.docker.compose.volume=pulsomx-data', volume]);
    const native = JSON.parse(compose(['run', '--rm', '--no-deps', '-T', 'pulsomx', 'node', 'scripts/docker-native-probe.mjs']));
    expect(native.uid === 1000 && native.nativeSQL && native.hashVerify && !native.dbExists && native.data.uid === 1000 && native.data.mode === '700' && native.node === 'v26.13.0' && native.sqlite === '13.2.0' && native.argon2 === '0.45.2');
    expect(/^11\./.test(compose(['run', '--rm', '--no-deps', '-T', 'pulsomx', 'npm', '--version'])));
    // Examine only immutable application files, not the running container/volume.
    docker(['run', '--rm', '--entrypoint', 'node', identity, '--input-type=module', '-e', "import {readdirSync,lstatSync} from 'node:fs'; function check(p){for(const e of readdirSync(p,{withFileTypes:true})){if(e.name==='node_modules')continue; if(/^(?:\\.env(?:\\..*)?|private|profile|profiles|storageState\\.json)$|\\.(?:sqlite3?|db|har)$/i.test(e.name)||e.isSymbolicLink())throw Error('Forbidden image file'); if(e.isDirectory())check(p+'/'+e.name)}}check('/app');if(readdirSync('/data').length)throw Error('Nonempty image data');"]);
    compose(['up', '-d', '--no-build', '--wait', '--wait-timeout', '90']);
    const container = compose(['ps', '-q', 'pulsomx']); expect(/^[a-f0-9]{12,64}$/.test(container));
    expect(docker(['inspect', '--format', '{{.Image}}', container]) === identity);
    expect(docker(['inspect', '--format', '{{.State.Health.Status}}', container]) === 'healthy');
    const labels = json(['inspect', '--format', '{{json .Config.Labels}}', container]); expect(labels['com.docker.compose.project'] === project);
    const ports = json(['inspect', '--format', '{{json .NetworkSettings.Ports}}', container])['3000/tcp'];
    expect(ports.length === 1 && ports[0].HostIp === '127.0.0.1' && ports[0].HostPort === String(port));
    const mounts = json(['inspect', '--format', '{{json .Mounts}}', container]);
    expect(mounts.length === 1 && mounts[0].Type === 'volume' && mounts[0].Name === volume && mounts[0].Destination === '/data');
    const files = JSON.parse(exec(['node', '--input-type=module', '-e', "import {lstatSync} from 'node:fs';console.log(JSON.stringify(['/data','/data/pulsomx.sqlite3'].map(p=>{const s=lstatSync(p);return {uid:s.uid,mode:s.mode&511,link:s.isSymbolicLink()}})))"]));
    expect(files.length === 2 && files.every((s,i) => s.uid === 1000 && s.mode === (i ? 0o600 : 0o700) && !s.link));
    const accounts = ['ciudadano', 'administrador'].map((role,i) => ({ alias: `ci_synthetic_${i}`, role, password: randomBytes(36).toString('base64url') }));
    exec(['node', '--input-type=module', '-e', "import {openDatabase} from './server/db.mjs';import {createUser} from './server/passwords.mjs';let input='';for await(const c of process.stdin)input+=c;const db=openDatabase(process.env.DB_PATH);try{for(const a of JSON.parse(input))await createUser(db,a)}finally{db.close()}"], { input: JSON.stringify(accounts) });
    const anonymous = client(origin); const citizen = client(origin); const admin = client(origin);
    expect((await anonymous('/api/health')).status === 200); expect((await anonymous('/api/reports')).status === 401);
    for (const path of ['/', '/login.html', '/js/app.js']) expect((await anonymous(path)).status === 200);
    for (const path of ['/server/db.mjs', '/data/pulsomx.sqlite3', '/server/private/pulsomx.sqlite3', '/.env', '/package.json', '/scripts/create-user.mjs']) expect((await anonymous(path)).status === 404);
    for (const [api, account] of [[citizen, accounts[0]], [admin, accounts[1]]]) {
      expect((await api('/api/csrf')).status === 200);
      expect((await api('/api/auth/login', { method: 'POST', csrf: true, body: { alias: account.alias, password: account.password } })).status === 200);
      expect((await api('/api/csrf')).status === 200);
    }
    const body = { title: 'Luminaria CI ficticia', category: 'Alumbrado', zone: 'Zona sintética', description: 'Reporte académico sintético sin datos personales.', privacy: true };
    expect((await citizen('/api/reports', { method: 'POST', body })).status === 403);
    const created = await citizen('/api/reports', { method: 'POST', csrf: true, body }); expect(created.status === 201 && typeof created.data.id === 'string');
    const path = `/api/reports/${created.data.id}/status`;
    expect((await citizen(path, { method: 'PATCH', csrf: true, body: { status: 'En seguimiento' } })).status === 403);
    expect((await admin(path, { method: 'PATCH', csrf: true, body: { status: 'En seguimiento' } })).status === 200);
    const list = await citizen('/api/reports?limit=50'); expect(list.status === 200 && list.data.items.some(r => r.id === created.data.id && r.status === 'En seguimiento'));
    mkdirSync(`${root}/results`, { recursive: true });
    writeFileSync(`${root}/results/runtime.json`, JSON.stringify({ imageId: identity, uid: 1000, native: true, health: true, privateFiles: true, syntheticHttp: true }, null, 2));
  } finally { cleanup(); }
  // Cleanup is itself a delivery gate. Never export a container or a volume.
  validateArtifacts(root, { image: false });
  mkdirSync(`${root}/delivery`, { recursive: true });
  docker(['image', 'save', '--output', `${root}/delivery/image.tar`, identity], { timeout: 180000 });
  writeFileSync(`${root}/delivery/image.json`, JSON.stringify({ imageId: identity, sha256: digestFile(`${root}/delivery/image.tar`) }, null, 2));
  validateArtifacts(root);
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    if (process.argv.length === 3 && process.argv[2] === '--cleanup') cleanup();
    else if (process.argv.length === 2) await deliver();
    else throw Error('Invalid Docker helper arguments');
  } catch { console.error('Docker delivery/cleanup blocked; no runtime output disclosed.'); process.exitCode = 1; }
}
