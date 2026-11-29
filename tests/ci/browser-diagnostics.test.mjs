import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, rmSync, symlinkSync, chmodSync, realpathSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { requiredChecks } from '../../scripts/ci/artifacts.mjs';
import { deliveryAllowed, runCheck } from '../../scripts/ci/safety.mjs';
import { requiredFiles, candidatePaths } from '../../scripts/ci/publication-proposal.mjs';
const api = await import('../../scripts/ci/browser-diagnostics.mjs').catch(e => { if (e.code !== 'ERR_MODULE_NOT_FOUND') throw e; return {}; });
const fixture = fn => { const dir = mkdtempSync(join(realpathSync(tmpdir()), 'pulsomx-browser-test-')); try { return fn(dir); } finally { rmSync(dir, { recursive: true, force: true }); } };
function fakeRun(dir, calls, { fail = '', duration = 120000, timeout = false } = {}) {
  return (command, executable, args, options) => {
    calls.push({ command, executable, args, timeout: options.timeout });
    mkdirSync(options.directory, { recursive: true });
    writeFileSync(join(options.directory, `${command}.stdout.log`), 'Downloading Chromium from https://cdn.playwright.dev/\nunknown Cookie: synthetic-cookie /Users/private/person\n');
    writeFileSync(join(options.directory, `${command}.stderr.log`), 'E: Could not get lock /private/user/lock\nrequest failed: Bearer synthetic-auth\nSet-Cookie: synthetic-cookie\nAuthorization: Basic synthetic-auth\n$argon2id$synthetic\nhttps://private.invalid/?token=synthetic-token\n');
    const unknown = 'github_pat_' + 'Z'.repeat(40) + '\n/home/private/person\n';
    writeFileSync(join(options.directory, `${command}.stderr.log`), unknown + readFileSync(join(options.directory, `${command}.stderr.log`), 'utf8'));
    options.observe?.({ timedOut: timeout && command === fail });
    return { command, exitCode: command === fail ? 23 : 0, durationMs: duration };
  };
}
test('remote phases use separate pinned commands and one monotonic 600000ms deadline', () => fixture(dir => {
  assert.equal(typeof api.runBrowserChecks, 'function');
  const calls = []; const ticks = [0, 0, 120000, 120000, 200000];
  const results = api.runBrowserChecks({ root: dir, env: {}, now: () => ticks.shift(), run: fakeRun(dir, calls) });
  assert.deepEqual(calls.map(c => [c.command, c.executable, c.args, c.timeout]), [
    ['browser-dependencies', 'npx', ['--no-install', 'playwright', 'install-deps', 'chromium'], 600000],
    ['browser-download', 'npx', ['--no-install', 'playwright', 'install', 'chromium'], 480000],
  ]);
  assert.deepEqual(results.map(r => r.exitCode), [0, 0]);
  const diagnostics = api.validateDiagnostics(dir);
  assert.deepEqual(diagnostics.map(d => [d.budgetMs, d.allocatedMs, d.elapsedMs]), [[600000, 600000, 120000], [600000, 480000, 200000]]);
  assert.ok(diagnostics.every(d => d.provenance === 'remote-install' && d.status === 'passed'));
}));
test('failure creates sanitized diagnostic, stops later phases and denies delivery', () => fixture(dir => {
  const calls = [];
  const results = api.runBrowserChecks({ root: dir, env: {}, now: () => 0, run: fakeRun(dir, calls, { fail: 'browser-dependencies' }) });
  assert.equal(calls.length, 1); assert.equal(results[0].exitCode, 23);
  assert.equal(deliveryAllowed(results, requiredChecks), false);
  const [d] = api.validateDiagnostics(dir);
  assert.equal(d.status, 'failed'); assert.equal(d.stage, 'system-dependencies'); assert.equal(d.exitCode, 23);
  assert.deepEqual(d.events, ['apt-lock', 'download-start']);
  assert.ok(d.stdout.bytes > 0 && d.stderr.bytes > 0);
  assert.doesNotMatch(JSON.stringify(d), /synthetic|private|Cookie|Bearer|argon2|Users|token=/);
  assert.equal(d.timedOut, false);
}));
test('deadline exhaustion prevents second subprocess; timeout observation remains explicit', () => fixture(dir => {
  const calls = []; const ticks = [0, 0, 600001, 600001, 600001];
  const results = api.runBrowserChecks({ root: dir, env: {}, now: () => ticks.shift(), run: fakeRun(dir, calls) });
  assert.equal(calls.length, 1); assert.equal(results[1].exitCode, 1);
  const d = api.validateDiagnostics(dir)[1];
  assert.equal(d.status, 'budget-exhausted'); assert.equal(d.allocatedMs, 0); assert.equal(d.timedOut, false);
}));
test('actual timeout and signal keep private output and safe summary semantics', () => fixture(dir => {
  let observed;
  const r = runCheck('browser-download', process.execPath, ['-e', 'setTimeout(()=>{},5000)'], { directory: dir, timeout: 30, observe: value => { observed = value; } });
  assert.equal(r.exitCode, 143); assert.deepEqual(observed, { timedOut: true });
  assert.deepEqual(Object.keys(r).sort(), ['command', 'durationMs', 'exitCode']);
  const signal = runCheck('backend', process.execPath, ['-e', "process.kill(process.pid,'SIGTERM')"], { directory: dir });
  assert.equal(signal.exitCode, 143);
}));
test('validator rejects unknown fields, unsafe values, files and symlink ancestors', () => fixture(dir => {
  api.runBrowserChecks({ root: dir, env: {}, now: () => 0, run: fakeRun(dir, []) });
  const path = join(dir, 'diagnostics/browser-download.json'); const original = readFileSync(path, 'utf8'); const d = JSON.parse(original);
  for (const value of [{ ...d, raw: 'unknown' }, { ...d, events: ['Cookie: unknown'] }, { ...d, stdout: { ...d.stdout, path: '/private' } }, { ...d, allocatedMs: 600001 }, { ...d, timedOut: 'true' }, { ...d, exitCode: 23 }]) {
    writeFileSync(path, JSON.stringify(value)); assert.throws(() => api.validateDiagnostics(dir));
  }
  writeFileSync(path, '{invalid JSON'); assert.throws(() => api.validateDiagnostics(dir));
  writeFileSync(path, original.replace('"events":', '"events":"synthetic-hidden-secret", "events":')); assert.throws(() => api.validateDiagnostics(dir));
  writeFileSync(path, original);
  writeFileSync(join(dir, 'diagnostics/extra.json'), '{}'); assert.throws(() => api.validateDiagnostics(dir));
  rmSync(join(dir, 'diagnostics/extra.json'));
  rmSync(path); symlinkSync(join(dir, 'diagnostics/browser-dependencies.json'), path); assert.throws(() => api.validateDiagnostics(dir));
  const linked = join(dir, 'linked'); symlinkSync(dir, linked); assert.throws(() => api.validateDiagnostics(linked));
}));
test('unknown installer output stays private; capped streams and download failures validate', () => fixture(dir => {
  const run = fakeRun(dir, [], { fail: 'browser-download', timeout: true });
  api.runBrowserChecks({ root: dir, env: {}, now: () => 0, run: (name, executable, args, options) => {
    const r = run(name, executable, args, options);
    writeFileSync(join(options.directory, `${name}.stdout.log`), 'unknown-secret-line\n'.repeat(100000));
    writeFileSync(join(options.directory, `${name}.stderr.log`), 'Error: Download failure\ngetaddrinfo ENOTFOUND private.invalid\n');
    return r;
  } });
  const d = api.validateDiagnostics(dir)[1];
  assert.equal(d.timedOut, true); assert.equal(d.status, 'failed');
  assert.deepEqual(d.events, ['dns-error', 'download-error']);
  assert.equal(d.stdout.bytes, 1048576); assert.equal(d.stdout.truncated, true);
  assert.doesNotMatch(JSON.stringify(d), /unknown-secret|private.invalid/);
}));
test('local probe is labeled non-Linux and cannot bypass CI install gates', () => fixture(dir => {
  const calls = []; const env = { ...process.env }; delete env.CI;
  const originalCI = process.env.CI;
  try {
    delete process.env.CI; // Simulate local provenance, even in the CI test worker.
    api.runBrowserChecks({ root: dir, localChrome: true, env, now: () => 0, run: fakeRun(dir, calls) });
  } finally { if (originalCI === undefined) delete process.env.CI; else process.env.CI = originalCI; }
  assert.ok(calls.every(c => c.executable === process.execPath));
  assert.deepEqual(calls[1].args, ['scripts/test-frontend-browser.mjs', '--probe']);
  assert.ok(api.validateDiagnostics(dir).every(d => d.provenance === 'local-probe-not-linux-install'));
  assert.throws(() => api.validateDiagnostics(dir, { remoteOnly: true }));
  assert.throws(() => api.runBrowserChecks({ root: dir, localChrome: true, env: { CI: 'true' } }));
  const result = spawnSync(process.execPath, ['scripts/ci/pipeline.mjs', '--local-chrome'], { env: { ...process.env, CI: 'true' }, encoding: 'utf8', timeout: 1000 });
  assert.equal(result.status, 1); assert.equal(result.stdout, ''); assert.equal(result.stderr, 'Usage: node scripts/ci/pipeline.mjs [--local-chrome (local only)]\n');
}));
test('diagnostic CLI validates failure evidence alone and blocks unknown payload without disclosure', () => fixture(dir => {
  const root = join(dir, '.cache/pulsomx-ci');
  api.runBrowserChecks({ root, env: {}, now: () => 0, run: fakeRun(dir, [], { fail: 'browser-dependencies' }) });
  const cli = fileURLToPath(new URL('../../scripts/ci/browser-diagnostics.mjs', import.meta.url));
  const invoke = () => spawnSync(process.execPath, [cli], { cwd: dir, env: { ...process.env, CI: 'true' }, encoding: 'utf8', timeout: 1000 });
  const success = invoke(); assert.equal(success.status, 0); assert.equal(success.stderr, '');
  assert.equal(success.stdout, 'Sanitized browser diagnostic schemas and payload verified.\n');
  writeFileSync(join(root, 'diagnostics/unknown.json'), '{"secret":"synthetic-unknown"}');
  const failure = invoke(); assert.equal(failure.status, 1); assert.equal(failure.stdout, ''); assert.equal(failure.stderr, 'Browser diagnostic upload blocked.\n');
}));
test('both remote phases are required and new source closure preserves canonical chronology', () => {
  assert.ok(requiredChecks.includes('browser-dependencies')); assert.ok(requiredChecks.includes('browser-download')); assert.ok(!requiredChecks.includes('browser-install'));
  const complete = requiredChecks.map(command => ({ command, exitCode: 0, durationMs: 1 }));
  assert.equal(deliveryAllowed(complete, requiredChecks), true);
  for (const phase of ['browser-dependencies', 'browser-download']) assert.equal(deliveryAllowed(complete.filter(r => r.command !== phase), requiredChecks), false);
  for (const path of ['scripts/ci/browser-diagnostics.mjs', 'tests/ci/browser-diagnostics.test.mjs', 'docs/actividad-2-cronologia-tdd.md']) assert.ok(requiredFiles.includes(path), path);
  const paths = candidatePaths(process.cwd()); assert.equal(paths.length, new Set(paths).size);
});
test('workflow failure upload validates exact diagnostics independently, while delivery stays success-only', () => {
  const text = readFileSync('.github/workflows/ci-cd.yml', 'utf8');
  assert.match(text, /id: browser-diagnostics\n\s+if: \$\{\{ always\(\) && hashFiles\('\.cache\/pulsomx-ci\/diagnostics\/\*'\) != '' \}\}/);
  assert.match(text, /run: node scripts\/ci\/browser-diagnostics.mjs/);
  assert.match(text, /if: \$\{\{ always\(\) && steps.browser-diagnostics.outcome == 'success' \}\}/);
  for (const phase of ['browser-dependencies', 'browser-download']) assert.ok(text.includes(`.cache/pulsomx-ci/diagnostics/${phase}.json`));
  assert.doesNotMatch(text, /continue-on-error|path:.*private/);
  const imageStep = text.slice(text.indexOf('      - name: Checked delivery image only'));
  assert.doesNotMatch(imageStep, /always\(\)/); assert.match(imageStep, /image.tar/);
});
test('public pipeline failure in either remote phase keeps safe diagnostics but no image', () => {
  for (const failure of ['install-deps', 'install']) fixture(dir => {
    mkdirSync(join(dir, 'bin')); mkdirSync(join(dir, 'tests/ci'), { recursive: true }); mkdirSync(join(dir, 'tests/performance'), { recursive: true });
    for (const executable of ['npm', 'npx']) {
      const source = executable === 'npm' ? 'process.exit(0)' : `console.error('unrecognized synthetic-secret /Users/private'); if(process.argv[4]===${JSON.stringify(failure)})process.exit(23)`;
      writeFileSync(join(dir, 'bin', executable), `#!${process.execPath}\n${source}\n`); chmodSync(join(dir, 'bin', executable), 0o700);
    }
    const result = spawnSync(process.execPath, [fileURLToPath(new URL('../../scripts/ci/pipeline.mjs', import.meta.url))], { cwd: dir, env: { ...process.env, CI: 'true', PATH: `${dir}/bin:${process.env.PATH}` }, encoding: 'utf8', timeout: 3000 });
    assert.equal(result.status, 23); assert.equal(result.stderr, ''); assert.doesNotMatch(result.stdout, /synthetic-secret|Users|private/);
    const summaries = result.stdout.trim().split('\n').map(JSON.parse);
    assert.deepEqual(summaries.map(s => s.command), ['install', 'backend', 'browser-dependencies', ...(failure === 'install' ? ['browser-download'] : [])]);
    assert.equal(summaries.at(-1).exitCode, 23);
    assert.ok(api.validateDiagnostics(join(dir, '.cache/pulsomx-ci')).length > 0);
    assert.equal(existsSync(join(dir, '.cache/pulsomx-ci/delivery')), false);
  });
});
