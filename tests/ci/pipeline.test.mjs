import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, mkdtempSync, writeFileSync, mkdirSync, rmSync, symlinkSync, chmodSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { validateArtifacts, requiredChecks, digestFile } from '../../scripts/ci/artifacts.mjs';
import { tmpdir } from 'node:os';
import { join, posix } from 'node:path';
import { createHash } from 'node:crypto';
const api = await import('../../scripts/ci/safety.mjs').catch(e => { if (e.code !== 'ERR_MODULE_NOT_FOUND') throw e; return {}; });
const proposal = await import('../../scripts/ci/publication-proposal.mjs').catch(e => { if (e.code !== 'ERR_MODULE_NOT_FOUND') throw e; return {}; });
const project = 'pulsomx-ci-' + 'a'.repeat(24);

test('S1/S2 workflow uses pinned least-privilege actions and ordered gates', () => {
  const text = existsSync('.github/workflows/ci-cd.yml') ? readFileSync('.github/workflows/ci-cd.yml', 'utf8') : '';
  for (const expected of ['actividad-2-seguridad-devops', 'contents: read', 'ubuntu-24.04', 'persist-credentials: false', 'package-manager-cache: false', 'node-version-file: .nvmrc', '3d3c42e5aac5ba805825da76410c181273ba90b1', '949feb2413d6458794dcd2491c4babbbce0c15c1', 'cf430e030ddbb5b0abf93d22962f4752f3646cd9', 'node scripts/ci/pipeline.mjs', 'if: always()', 'if-no-files-found: error']) assert.ok(text.includes(expected), `Missing workflow rule: ${expected}`);
  assert.doesNotMatch(text, /pull_request_target|continue-on-error|write-all|id-token|disable.*sandbox/);
});
test('S4 runner suppresses sensitive stdout/stderr, preserves exact failing exit and blocks next gate', () => {
  assert.equal(typeof api.runCheck, 'function', 'Safe runner must exist');
  const dir = mkdtempSync(join(tmpdir(), 'pulsomx-ci-test-'));
  try {
    const result = api.runCheck('backend', process.execPath, ['-e', "console.log('synthetic-private-cookie'); console.error('synthetic-private-password'); process.exit(23)"], { directory: dir });
    assert.equal(result.exitCode, 23); assert.equal(result.command, 'backend');
    assert.doesNotMatch(JSON.stringify(result), /synthetic-private/);
    assert.equal(api.deliveryAllowed([result], ['backend']), false);
    assert.equal(api.deliveryAllowed([{ ...result, exitCode: 0 }], ['backend', 'frontend']), false);
    assert.equal(api.deliveryAllowed([{ ...result, exitCode: 0 }], ['backend']), true);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
test('S4 image config, summary and payload deny unknown or private data', () => {
  assert.equal(typeof api.validateImage, 'function', 'Image gate must exist');
  assert.equal(api.validateImage({ User: 'node', Env: ['NODE_VERSION=26.13.0'] }), true);
  for (const Env of [['SESSION_SECRET=synthetic'], ['DB_PATH=/data/private'], ['APP_ORIGIN=http://localhost']]) assert.throws(() => api.validateImage({ User: 'node', Env }));
  assert.throws(() => api.validateImage({ User: 'root', Env: [] }));
  assert.throws(() => api.validateSummary({ command: 'backend', exitCode: 0, durationMs: 1, cookie: 'synthetic' }));
  assert.throws(() => api.validateSummary({ command: 'backend', exitCode: 0, durationMs: NaN }));
  for (const path of ['db.sqlite3', '.env', 'trace.zip', 'storageState.json', '../image.tar', 'node_modules/cache']) assert.throws(() => api.validatePayload([path], 'image'));
  assert.equal(api.validatePayload(['image.tar', 'image.json'], 'image'), true);
});
test('S4 cleanup rejects manual/default projects, mismatched labels and non-owned volume', () => {
  assert.equal(typeof api.assertOwned, 'function', 'Owned cleanup gate must exist');
  const state = { project, volume: `${project}_pulsomx-data`, imageId: 'sha256:' + 'b'.repeat(64) };
  const labels = { 'com.docker.compose.project': project, 'com.docker.compose.volume': 'pulsomx-data' };
  assert.equal(api.assertOwned(state, labels), true);
  for (const bad of [{ ...state, project: 'pulsomx-docker-local' }, { ...state, project: 'pulsomx-proof-123' }, { ...state, volume: 'student-data' }]) assert.throws(() => api.assertOwned(bad, labels));
  assert.throws(() => api.assertOwned(state, { ...labels, 'com.docker.compose.project': 'student' }));
});
test('S7 publication requires exact closure and fails missing/forbidden/symlink files', () => {
  assert.equal(typeof proposal.inspectFiles, 'function', 'Publication closure gate must exist');
  const dir = mkdtempSync(join(tmpdir(), 'pulsomx-publication-test-'));
  try {
    writeFileSync(join(dir, 'safe.mjs'), 'export const synthetic = true;');
    assert.equal(proposal.inspectFiles(dir, ['safe.mjs'])[0].bytes, 30);
    assert.throws(() => proposal.inspectFiles(dir, ['missing.mjs']));
    assert.throws(() => proposal.inspectFiles(dir, ['.env']));
    symlinkSync(join(dir, 'safe.mjs'), join(dir, 'link.mjs'));
    assert.throws(() => proposal.inspectFiles(dir, ['link.mjs']));
    writeFileSync(join(dir, 'safe.mjs'), 'const token = "ghp_' + 'A'.repeat(36) + '";');
    assert.throws(() => proposal.inspectFiles(dir, ['safe.mjs']));
    assert.ok(proposal.requiredFiles.includes('scripts/docker-runtime-check.mjs'));
    assert.ok(proposal.requiredFiles.includes('evidence/actividad-2/backend-base/original/manifest.json'));
    assert.equal(proposal.requiredFiles.filter(p => p.startsWith('server/')).length, 12);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('S7 actual explicit source closure resolves relative imports and preserves twelve reviewed fixtures', () => {
  const entries = proposal.inspectFiles(process.cwd(), proposal.requiredFiles);
  const paths = new Set(entries.map(e => e.path));
  for (const { path } of entries.filter(e => /\.(?:mjs|js)$/.test(e.path))) {
    const text = readFileSync(path, 'utf8');
    // Only real top-level imports, not module snippets passed to node -e in strings.
    const imports = [...text.matchAll(/^import(?:[^\n;]*?\bfrom\s*|\s*)['"](\.[^'"]+)['"]/gm), ...text.matchAll(/import\(['"](\.[^'"]+)['"]\)/g)];
    for (const match of imports) {
      const dependency = posix.normalize(posix.join(posix.dirname(path), match[1]));
      assert.ok(paths.has(dependency), `Missing import dependency ${dependency} from ${path}`);
    }
  }
  const manifest = JSON.parse(readFileSync('evidence/actividad-2/backend-base/original/manifest.json'));
  assert.equal(manifest.length, 8);
  const changingUI = new Set(['index.html', 'css/styles.css', 'js/app.js']);
  for (const entry of manifest) {
    for (const path of [entry.backup, ...(!changingUI.has(entry.source) ? [entry.source] : [])]) {
      assert.ok(paths.has(path));
      assert.equal(createHash('sha256').update(readFileSync(path)).digest('hex'), entry.sha256, path);
    }
  }
  const fixtures = entries.filter(e => e.reason === 'immutable regression fixture');
  assert.equal(fixtures.length, 12);
});

test('S8 local proof requires explicit local Chrome and rejects before creating state', () => {
  const dir = mkdtempSync(join(tmpdir(), 'pulsomx-ci-local-guard-'));
  try {
    const env = { ...process.env }; delete env.PULSOMX_BROWSER_CHANNEL; delete env.CI;
    const result = spawnSync(process.execPath, [fileURLToPath(new URL('../../scripts/ci/local-proof.mjs', import.meta.url))], { cwd: dir, env, encoding: 'utf8', timeout: 3000 });
    assert.equal(result.status, 1); assert.equal(result.stdout, ''); assert.equal(result.stderr, 'Local candidate proof blocked; no private diagnostic output disclosed.\n');
    assert.equal(existsSync(join(dir, 'evidence')), false); assert.equal(existsSync(join(dir, '.cache')), false);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('S4 public pipeline exits at failed install without Docker, browser or image delivery', () => {
  const dir = mkdtempSync(join(tmpdir(), 'pulsomx-ci-early-'));
  try {
    mkdirSync(join(dir, 'bin')); mkdirSync(join(dir, 'tests/ci'), { recursive: true }); mkdirSync(join(dir, 'tests/performance'), { recursive: true });
    const npm = join(dir, 'bin/npm');
    writeFileSync(npm, `#!${process.execPath}\nconsole.log('synthetic-private-cookie');console.error('synthetic-private-password');process.exit(23);\n`); chmodSync(npm, 0o700);
    const result = spawnSync(process.execPath, [fileURLToPath(new URL('../../scripts/ci/pipeline.mjs', import.meta.url))], { cwd: dir, env: { ...process.env, PATH: `${dir}/bin:${process.env.PATH}` }, encoding: 'utf8', timeout: 3000 });
    assert.equal(result.status, 23); assert.equal(result.stderr, '');
    const safe = JSON.parse(result.stdout); assert.equal(safe.command, 'install'); assert.equal(safe.exitCode, 23);
    assert.doesNotMatch(result.stdout, /synthetic-private/);
    assert.equal(existsSync(join(dir, '.cache/pulsomx-ci/state.json')), false);
    assert.equal(existsSync(join(dir, '.cache/pulsomx-ci/delivery')), false);
    assert.equal(readFileSync(join(dir, '.cache/pulsomx-ci/private/install.stdout.log'), 'utf8'), 'synthetic-private-cookie\n');
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('S4 artifact validator rejects credentials, unknown payload and digest mismatch', () => {
  const dir = mkdtempSync(join(tmpdir(), 'pulsomx-ci-artifacts-'));
  try {
    mkdirSync(join(dir, 'results')); mkdirSync(join(dir, 'delivery'));
    const checks = requiredChecks.map(command => ({ command, exitCode: 0, durationMs: 1 }));
    const imageId = 'sha256:' + 'c'.repeat(64);
    const runtime = { imageId, uid: 1000, native: true, health: true, privateFiles: true, syntheticHttp: true };
    writeFileSync(join(dir, 'results/checks.json'), JSON.stringify(checks));
    writeFileSync(join(dir, 'results/runtime.json'), JSON.stringify(runtime));
    writeFileSync(join(dir, 'delivery/image.tar'), 'synthetic-image-fixture-not-a-real-image');
    writeFileSync(join(dir, 'delivery/image.json'), JSON.stringify({ imageId, sha256: digestFile(join(dir, 'delivery/image.tar')) }));
    assert.equal(validateArtifacts(dir), true);
    writeFileSync(join(dir, 'results/runtime.json'), JSON.stringify({ ...runtime, cookie: 'synthetic-private' })); assert.throws(() => validateArtifacts(dir));
    writeFileSync(join(dir, 'results/runtime.json'), JSON.stringify(runtime));
    writeFileSync(join(dir, 'delivery/image.tar'), 'modified'); assert.throws(() => validateArtifacts(dir));
    writeFileSync(join(dir, 'results/trace.har'), 'synthetic'); assert.throws(() => validateArtifacts(dir));
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('S4 cleanup removes only its generated owned volume and is idempotent', () => {
  const dir = mkdtempSync(join(tmpdir(), 'pulsomx-ci-owned-'));
  try {
    mkdirSync(join(dir, 'bin')); mkdirSync(join(dir, '.cache/pulsomx-ci'), { recursive: true });
    const volume = `${project}_pulsomx-data`;
    writeFileSync(join(dir, '.cache/pulsomx-ci/state.json'), JSON.stringify({ project, volume, imageId: 'sha256:' + 'd'.repeat(64) }), { mode: 0o600 });
    const fake = join(dir, 'bin/docker');
    writeFileSync(fake, `#!${process.execPath}\nimport {appendFileSync,existsSync,writeFileSync} from 'node:fs';const a=process.argv.slice(2);appendFileSync('calls.txt',JSON.stringify(a)+'\\n');if(a[0]==='volume'&&a[1]==='ls')console.log('student-existing'+(existsSync('removed')?'':'\\n${volume}'));else if(a[0]==='volume'&&a[1]==='inspect')console.log(JSON.stringify({'com.docker.compose.project':'${project}','com.docker.compose.volume':'pulsomx-data'}));else if(a[0]==='volume'&&a[1]==='rm'&&a[2]==='${volume}')writeFileSync('removed','yes');else if(a[0]==='ps'||a[0]==='network'&&a[1]==='ls'){}else process.exit(99);\n`); chmodSync(fake, 0o700);
    for (let i = 0; i < 2; i++) {
      const result = spawnSync(process.execPath, [fileURLToPath(new URL('../../scripts/ci/docker-delivery.mjs', import.meta.url)), '--cleanup'], { cwd: dir, env: { ...process.env, PATH: `${dir}/bin:${process.env.PATH}` }, encoding: 'utf8', timeout: 3000 });
      assert.equal(result.status, 0); assert.equal(result.stdout, ''); assert.equal(result.stderr, '');
    }
    const calls = readFileSync(join(dir, 'calls.txt'), 'utf8').trim().split('\n').map(JSON.parse);
    assert.deepEqual(calls.filter(a => a.includes('rm')), [['volume', 'rm', volume]]);
    assert.ok(calls.every(a => !a.includes('student-existing')));
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('S4 public cleanup refuses mismatched existing volume before any removal', () => {
  const dir = mkdtempSync(join(tmpdir(), 'pulsomx-ci-cleanup-'));
  try {
    mkdirSync(join(dir, 'bin')); mkdirSync(join(dir, '.cache/pulsomx-ci'), { recursive: true });
    writeFileSync(join(dir, '.cache/pulsomx-ci/state.json'), JSON.stringify({ project, volume: `${project}_pulsomx-data`, imageId: 'sha256:' + 'b'.repeat(64) }), { mode: 0o600 });
    const fake = join(dir, 'bin/docker');
    writeFileSync(fake, `#!${process.execPath}\nimport {appendFileSync} from 'node:fs';const a=process.argv.slice(2);appendFileSync('calls.txt',JSON.stringify(a)+'\\n');if(a[0]==='volume'&&a[1]==='ls')console.log('${project}_pulsomx-data');else if(a[0]==='volume'&&a[1]==='inspect')console.log(JSON.stringify({'com.docker.compose.project':'student','com.docker.compose.volume':'pulsomx-data'}));else process.exit(99);\n`); chmodSync(fake, 0o700);
    const result = spawnSync(process.execPath, [fileURLToPath(new URL('../../scripts/ci/docker-delivery.mjs', import.meta.url)), '--cleanup'], { cwd: dir, env: { ...process.env, PATH: `${dir}/bin:${process.env.PATH}` }, encoding: 'utf8', timeout: 3000 });
    assert.equal(result.status, 1); assert.equal(result.stdout, ''); assert.equal(result.stderr, 'Docker delivery/cleanup blocked; no runtime output disclosed.\n');
    assert.doesNotMatch(readFileSync(join(dir, 'calls.txt'), 'utf8'), /"rm"|"stop"|"down"|"prune"/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
