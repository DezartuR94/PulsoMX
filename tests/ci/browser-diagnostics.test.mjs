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
    ['browser-provision', 'npx', ['--no-install', 'playwright', 'install', 'chromium'], 480000],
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
  const r = runCheck('browser-provision', process.execPath, ['-e', 'setTimeout(()=>{},5000)'], { directory: dir, timeout: 30, observe: value => { observed = value; } });
  assert.equal(r.exitCode, 143); assert.deepEqual(observed, { timedOut: true });
  assert.deepEqual(Object.keys(r).sort(), ['command', 'durationMs', 'exitCode']);
  const signal = runCheck('backend', process.execPath, ['-e', "process.kill(process.pid,'SIGTERM')"], { directory: dir });
  assert.equal(signal.exitCode, 143);
}));
test('validator rejects unknown fields, unsafe values, files and symlink ancestors', () => fixture(dir => {
  api.runBrowserChecks({ root: dir, env: {}, now: () => 0, run: fakeRun(dir, []) });
  const path = join(dir, 'diagnostics/browser-provision.json'); const original = readFileSync(path, 'utf8'); const d = JSON.parse(original);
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
  const run = fakeRun(dir, [], { fail: 'browser-provision', timeout: true });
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
test('hosted probe failures publish only fixed browser categories without changing exits or gates', async t => {
  const cases = [
    ['browser-launch-timeout', 'browserType.launch: Timeout 15000ms exceeded.'],
    ['browser-executable-missing', "browserType.launch: Chromium distribution 'chrome' is not found at /private/synthetic/chrome"],
    ['browser-executable-missing', "browserType.launch: Executable doesn't exist at /private/synthetic/chrome"],
    ['browser-sandbox-error', 'No usable sandbox!'],
    ['browser-sandbox-error', 'Failed to move to new namespace: Operation not permitted'],
    ['browser-shared-library-error', '/private/synthetic/chrome: error while loading shared libraries: libSynthetic.so: cannot open shared object file'],
    ['browser-target-closed', 'browserType.launch: Target page, context or browser has been closed'],
    [null, 'unknown synthetic-private browser failure'],
  ];
  for (const [event, message] of cases) await t.test(event ?? 'unknown output remains private', () => fixture(dir => {
    const calls = [];
    const run = fakeRun(dir, calls, { fail: 'browser-provision' });
    const env = { CI: 'true', GITHUB_ACTIONS: 'true', PULSOMX_CI_BROWSER_CHANNEL: 'chrome' };
    const results = api.runBrowserChecks({ root: dir, env, now: () => 0, run: (name, executable, args, options) => {
      const result = run(name, executable, args, options);
      if (name === 'browser-provision') {
        writeFileSync(join(options.directory, `${name}.stdout.log`), '');
        writeFileSync(join(options.directory, `${name}.stderr.log`), message + '\nCookie: synthetic-secret\n');
      }
      return result;
    } });
    assert.deepEqual(results.map(r => r.exitCode), [0, 23]);
    assert.equal(calls.length, 2); assert.equal(calls[1].timeout, 600000);
    assert.equal(deliveryAllowed(results, requiredChecks), false);
    const diagnostic = api.validateDiagnostics(dir, { remoteOnly: true })[1];
    assert.deepEqual(diagnostic.events, event ? [event] : []);
    assert.equal(diagnostic.status, 'failed'); assert.equal(diagnostic.exitCode, 23);
    assert.equal(diagnostic.browserVersion, null); assert.equal(diagnostic.timedOut, false);
    assert.deepEqual(diagnostic.stdout, { bytes: 0, truncated: false });
    assert.deepEqual(diagnostic.stderr, { bytes: Buffer.byteLength(message + '\nCookie: synthetic-secret\n'), truncated: false });
    assert.equal(readFileSync(join(dir, 'private/browser-provision.stderr.log'), 'utf8'), message + '\nCookie: synthetic-secret\n');
    assert.doesNotMatch(JSON.stringify(diagnostic), /synthetic|private|Cookie|libSynthetic|Operation not permitted/);
  }));
});
test('new browser symptoms do not change default installer or system-dependency events', () => {
  for (const env of [{}, { CI: 'true', GITHUB_ACTIONS: 'true', PULSOMX_CI_BROWSER_CHANNEL: 'chrome' }]) fixture(dir => {
    const run = fakeRun(dir, []);
    api.runBrowserChecks({ root: dir, env, now: () => 0, run: (name, executable, args, options) => {
      const result = run(name, executable, args, options);
      writeFileSync(join(options.directory, `${name}.stderr.log`), 'browserType.launch: Timeout 15000ms exceeded.');
      return result;
    } });
    const diagnostics = api.validateDiagnostics(dir);
    assert.deepEqual(diagnostics[0].events, ['download-start']);
    if (!env.CI) assert.deepEqual(diagnostics[1].events, ['download-start']);
  });
});
test('local probe is labeled non-Linux and cannot bypass CI install gates', () => fixture(dir => {
  const calls = []; const env = { ...process.env }; delete env.CI; delete env.PULSOMX_CI_BROWSER_CHANNEL;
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
  assert.ok(requiredChecks.includes('browser-dependencies')); assert.ok(requiredChecks.includes('browser-provision')); assert.ok(!requiredChecks.includes('browser-download')); assert.ok(!requiredChecks.includes('browser-install'));
  const complete = requiredChecks.map(command => ({ command, exitCode: 0, durationMs: 1 }));
  assert.equal(deliveryAllowed(complete, requiredChecks), true);
  for (const phase of ['browser-dependencies', 'browser-provision']) assert.equal(deliveryAllowed(complete.filter(r => r.command !== phase), requiredChecks), false);
  for (const path of ['scripts/ci/browser-diagnostics.mjs', 'tests/ci/browser-diagnostics.test.mjs', 'docs/actividad-2-cronologia-tdd.md']) assert.ok(requiredFiles.includes(path), path);
  const paths = candidatePaths(process.cwd()); assert.equal(paths.length, new Set(paths).size);
});
test('workflow failure upload validates exact diagnostics independently, while delivery stays success-only', () => {
  const text = readFileSync('.github/workflows/ci-cd.yml', 'utf8');
  assert.match(text, /id: browser-diagnostics\n\s+if: \$\{\{ always\(\) && hashFiles\('\.cache\/pulsomx-ci\/diagnostics\/\*'\) != '' \}\}/);
  assert.match(text, /run: node scripts\/ci\/browser-diagnostics.mjs/);
  assert.match(text, /if: \$\{\{ always\(\) && steps.browser-diagnostics.outcome == 'success' \}\}/);
  for (const phase of ['browser-dependencies', 'browser-provision']) assert.ok(text.includes(`.cache/pulsomx-ci/diagnostics/${phase}.json`));
  assert.doesNotMatch(text, /continue-on-error|path:.*private/);
  const imageStep = text.slice(text.indexOf('      - name: Checked delivery image only'));
  assert.doesNotMatch(imageStep, /always\(\)/); assert.match(imageStep, /image.tar/);
});
const hostedEnv = { CI: 'true', GITHUB_ACTIONS: 'true', PULSOMX_CI_BROWSER_CHANNEL: 'chrome' };
const probeLine = version => `Playwright 1.58.2; chrome ${version}; sandbox habilitado; contexto efímero; about:blank aprobado.\n`;
function hostedRun(dir, calls, { output = probeLine('158.0.8127.36'), exitCode = 0 } = {}) {
  const run = fakeRun(dir, calls);
  return (command, executable, args, options) => {
    const r = run(command, executable, args, options);
    if (command === 'browser-provision') {
      assert.equal(options.env.PULSOMX_BROWSER_CHANNEL, 'chrome');
      writeFileSync(join(options.directory, `${command}.stdout.log`), output);
      return { ...r, exitCode };
    }
    return r;
  };
}
test('explicit hosted Chrome uses real probe command, actual version and no binary download', () => fixture(dir => {
  const calls = []; const ticks = [0, 0, 26000, 26000, 28000];
  const results = api.runBrowserChecks({ root: dir, env: hostedEnv, now: () => ticks.shift(), run: hostedRun(dir, calls) });
  assert.deepEqual(calls.map(c => [c.command, c.executable, c.args, c.timeout]), [
    ['browser-dependencies', 'npx', ['--no-install', 'playwright', 'install-deps', 'chromium'], 600000],
    ['browser-provision', process.execPath, ['scripts/test-frontend-browser.mjs', '--probe'], 574000],
  ]);
  assert.deepEqual(results.map(r => r.exitCode), [0, 0]);
  const [apt, probe] = api.validateDiagnostics(dir, { remoteOnly: true });
  assert.equal(apt.browserVersion, null); assert.equal(apt.stage, 'system-dependencies');
  assert.equal(probe.provenance, 'hosted-remote-installed-chrome'); assert.equal(probe.stage, 'installed-browser-validation');
  assert.equal(probe.browserChannel, 'chrome'); assert.equal(probe.browserVersion, '158.0.8127.36'); assert.equal(probe.budgetMs, 600000);
  assert.doesNotMatch(JSON.stringify(probe), /synthetic|private|Cookie|Bearer|argon2|token=/);
}));
test('hosted missing, invalid, duplicate or untrusted version fails closed with diagnostic and no fallback', () => {
  for (const output of ['', probeLine('not-a-version'), probeLine('158.0.8127.36?token=synthetic'), probeLine('158.0.8127.36').repeat(2), 'unknown 158.0.8127.36']) fixture(dir => {
    const calls = [];
    const results = api.runBrowserChecks({ root: dir, env: hostedEnv, now: () => 0, run: hostedRun(dir, calls, { output }) });
    assert.equal(results[1].exitCode, 1); assert.equal(calls.length, 2); assert.equal(deliveryAllowed(results, requiredChecks), false);
    const d = api.validateDiagnostics(dir, { remoteOnly: true })[1];
    assert.equal(d.status, 'failed'); assert.equal(d.browserVersion, null); assert.ok(d.events.includes('browser-version-invalid'));
  });
} );
test('missing hosted Chrome keeps probe exit, failure evidence and no fallback', () => fixture(dir => {
  const calls = [];
  const results = api.runBrowserChecks({ root: dir, env: hostedEnv, now: () => 0, run: hostedRun(dir, calls, { output: 'unknown synthetic-private-path', exitCode: 23 }) });
  assert.equal(results[1].exitCode, 23); assert.equal(calls.length, 2);
  const d = api.validateDiagnostics(dir, { remoteOnly: true })[1];
  assert.equal(d.browserVersion, null); assert.equal(d.timedOut, false); assert.equal(d.status, 'failed'); assert.doesNotMatch(JSON.stringify(d), /synthetic|private/);
}));
test('hosted selection requires exact CI envelope, rejects flags before subprocess/state and preserves default environment', () => {
  for (const env of [{ ...hostedEnv, CI: '' }, { ...hostedEnv, GITHUB_ACTIONS: '' }, { ...hostedEnv, PULSOMX_CI_BROWSER_CHANNEL: 'chromium' }, { ...hostedEnv, PULSOMX_CI_BROWSER_CHANNEL: '/private/browser' }]) fixture(dir => {
    const root = join(dir, 'not-created'); let calls = 0;
    assert.throws(() => api.runBrowserChecks({ root, env, run: () => { calls++; } })); assert.equal(calls, 0); assert.equal(existsSync(root), false);
  });
  assert.equal(api.browserEnvironment({ ...hostedEnv, PULSOMX_BROWSER_CHANNEL: 'unsafe' }).PULSOMX_BROWSER_CHANNEL, 'chrome');
  assert.equal(api.browserEnvironment({ PULSOMX_BROWSER_CHANNEL: 'chrome' }).PULSOMX_BROWSER_CHANNEL, undefined);
  assert.equal(api.browserEnvironment({}).PLAYWRIGHT_BROWSERS_PATH, 'node_modules/.cache/ms-playwright');
});
test('validator rejects unsafe version/channel/stage/provenance with canonical JSON', () => fixture(dir => {
  api.runBrowserChecks({ root: dir, env: hostedEnv, now: () => 0, run: hostedRun(dir, []) });
  const path = join(dir, 'diagnostics/browser-provision.json'); const original = readFileSync(path, 'utf8'); const d = JSON.parse(original);
  for (const value of [{ ...d, browserVersion: 'secret/path' }, { ...d, browserVersion: null }, { ...d, browserChannel: 'unsafe' }, { ...d, stage: 'binary-download' }, { ...d, provenance: 'remote-install' }]) {
    writeFileSync(path, JSON.stringify(value, null, 2) + '\n'); assert.throws(() => api.validateDiagnostics(dir, { remoteOnly: true }));
  }
  writeFileSync(path, original);
}));
test('public hosted pipeline maps frontend channel, validates probe and never downloads Chromium', () => fixture(dir => {
  mkdirSync(join(dir, 'bin')); mkdirSync(join(dir, 'scripts')); mkdirSync(join(dir, 'tests/ci'), { recursive: true }); mkdirSync(join(dir, 'tests/performance'), { recursive: true });
  writeFileSync(join(dir, 'scripts/test-frontend-browser.mjs'), `if(process.env.PULSOMX_BROWSER_CHANNEL!=='chrome')process.exit(29);console.log(${JSON.stringify(probeLine('158.0.8127.99').trim())});`);
  const npm = `#!${process.execPath}\nif(process.argv[2]==='run'){if(process.env.PULSOMX_BROWSER_CHANNEL!=='chrome')process.exit(29);process.exit(23)}\n`;
  const npx = `#!${process.execPath}\nif(process.argv[4]!=='install-deps')process.exit(29);\n`;
  for (const [name, text] of [['npm', npm], ['npx', npx]]) { writeFileSync(join(dir, 'bin', name), text); chmodSync(join(dir, 'bin', name), 0o700); }
  const result = spawnSync(process.execPath, [fileURLToPath(new URL('../../scripts/ci/pipeline.mjs', import.meta.url))], { cwd: dir, env: { ...process.env, ...hostedEnv, PATH: `${dir}/bin:${process.env.PATH}` }, encoding: 'utf8', timeout: 3000 });
  assert.equal(result.status, 23); assert.equal(result.stderr, '');
  const summaries = result.stdout.trim().split('\n').map(JSON.parse);
  assert.deepEqual(summaries.map(s => [s.command, s.exitCode]), [['install', 0], ['backend', 0], ['browser-dependencies', 0], ['browser-provision', 0], ['frontend', 23]]);
  assert.ok(summaries.every(s => Object.keys(s).sort().join(',') === 'command,durationMs,exitCode'));
  assert.equal(api.validateDiagnostics(join(dir, '.cache/pulsomx-ci'), { remoteOnly: true })[1].browserVersion, '158.0.8127.99');
  assert.equal(existsSync(join(dir, '.cache/pulsomx-ci/delivery')), false);
}));
test('public hosted probe failure categorizes private stderr without changing public streams or exit', () => fixture(dir => {
  mkdirSync(join(dir, 'bin')); mkdirSync(join(dir, 'scripts'));
  mkdirSync(join(dir, 'tests/ci'), { recursive: true }); mkdirSync(join(dir, 'tests/performance'), { recursive: true });
  const message = 'browserType.launch: Timeout 15000ms exceeded.\nCookie: synthetic-private\n';
  writeFileSync(join(dir, 'scripts/test-frontend-browser.mjs'), `console.error(${JSON.stringify(message.trim())});process.exit(23);`);
  for (const name of ['npm', 'npx']) {
    writeFileSync(join(dir, 'bin', name), `#!${process.execPath}\nprocess.exit(0);\n`);
    chmodSync(join(dir, 'bin', name), 0o700);
  }
  const result = spawnSync(process.execPath, [fileURLToPath(new URL('../../scripts/ci/pipeline.mjs', import.meta.url))], { cwd: dir, env: { ...process.env, ...hostedEnv, PATH: `${dir}/bin:${process.env.PATH}` }, encoding: 'utf8', timeout: 3000 });
  assert.equal(result.status, 23); assert.equal(result.stderr, '');
  const summaries = result.stdout.trim().split('\n').map(JSON.parse);
  assert.deepEqual(summaries.map(({ command, exitCode }) => [command, exitCode]), [['install', 0], ['backend', 0], ['browser-dependencies', 0], ['browser-provision', 23]]);
  assert.ok(summaries.every(s => Object.keys(s).sort().join(',') === 'command,durationMs,exitCode'));
  assert.doesNotMatch(result.stdout, /Timeout|Cookie|synthetic-private/);
  const root = join(dir, '.cache/pulsomx-ci');
  const d = api.validateDiagnostics(root, { remoteOnly: true })[1];
  assert.deepEqual(d.events, ['browser-launch-timeout']); assert.equal(d.timedOut, false);
  assert.equal(readFileSync(join(root, 'private/browser-provision.stderr.log'), 'utf8'), message);
  assert.equal(existsSync(join(root, 'delivery')), false);
}));
test('public invalid hosted flag rejects before creating state and workflow selects the explicit strategy', () => fixture(dir => {
  const result = spawnSync(process.execPath, [fileURLToPath(new URL('../../scripts/ci/pipeline.mjs', import.meta.url))], { cwd: dir, env: { ...process.env, ...hostedEnv, PULSOMX_CI_BROWSER_CHANNEL: 'unsafe' }, encoding: 'utf8', timeout: 1000 });
  assert.equal(result.status, 1); assert.equal(result.stdout, ''); assert.equal(result.stderr, 'Pipeline stopped; delivery blocked. Private diagnostics are not artifacts.\n');
  assert.equal(existsSync(join(dir, '.cache')), false);
  assert.match(readFileSync('.github/workflows/ci-cd.yml', 'utf8'), /env:\n\s+PULSOMX_CI_BROWSER_CHANNEL: chrome/);
}));
test('public pipeline failure in either remote phase keeps safe diagnostics but no image', () => {
  for (const failure of ['install-deps', 'install']) fixture(dir => {
    mkdirSync(join(dir, 'bin')); mkdirSync(join(dir, 'tests/ci'), { recursive: true }); mkdirSync(join(dir, 'tests/performance'), { recursive: true });
    for (const executable of ['npm', 'npx']) {
      const source = executable === 'npm' ? 'process.exit(0)' : `console.error('unrecognized synthetic-secret /Users/private'); if(process.argv[4]===${JSON.stringify(failure)})process.exit(23)`;
      writeFileSync(join(dir, 'bin', executable), `#!${process.execPath}\n${source}\n`); chmodSync(join(dir, 'bin', executable), 0o700);
    }
    const env = { ...process.env, CI: 'true', PATH: `${dir}/bin:${process.env.PATH}` }; delete env.PULSOMX_CI_BROWSER_CHANNEL;
    const result = spawnSync(process.execPath, [fileURLToPath(new URL('../../scripts/ci/pipeline.mjs', import.meta.url))], { cwd: dir, env, encoding: 'utf8', timeout: 3000 });
    assert.equal(result.status, 23); assert.equal(result.stderr, ''); assert.doesNotMatch(result.stdout, /synthetic-secret|Users|private/);
    const summaries = result.stdout.trim().split('\n').map(JSON.parse);
    assert.deepEqual(summaries.map(s => s.command), ['install', 'backend', 'browser-dependencies', ...(failure === 'install' ? ['browser-provision'] : [])]);
    assert.equal(summaries.at(-1).exitCode, 23);
    assert.ok(api.validateDiagnostics(join(dir, '.cache/pulsomx-ci')).length > 0);
    assert.equal(existsSync(join(dir, '.cache/pulsomx-ci/delivery')), false);
  });
});
