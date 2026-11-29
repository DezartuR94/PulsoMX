import { mkdirSync, writeFileSync, existsSync, readdirSync } from 'node:fs';
import { runCheck, deliveryAllowed } from './safety.mjs';
import { requiredChecks, validateArtifacts } from './artifacts.mjs';
import { runBrowserChecks } from './browser-diagnostics.mjs';
import { deliver, cleanup } from './docker-delivery.mjs';
const root = '.cache/pulsomx-ci';
const localChrome = process.argv.length === 3 && process.argv[2] === '--local-chrome';
if (!(process.argv.length === 2 || localChrome) || (localChrome && process.env.CI)) {
  console.error('Usage: node scripts/ci/pipeline.mjs [--local-chrome (local only)]'); process.exitCode = 1;
} else {
  const env = { ...process.env, PLAYWRIGHT_BROWSERS_PATH: 'node_modules/.cache/ms-playwright' };
  delete env.PULSOMX_BROWSER_CHANNEL;
  if (localChrome) env.PULSOMX_BROWSER_CHANNEL = 'chrome';
  const results = [];
  try {
    if (existsSync(root)) throw Error('Fresh pipeline directory required');
    mkdirSync(`${root}/results`, { recursive: true, mode: 0o700 });
    const checks = [
      ['install', 'npm', ['ci']],
      ['backend', 'npm', ['test']],
      ['browser-phases'],
      ['frontend', 'npm', ['run', 'test:frontend']],
      ['docker-tests', process.execPath, ['--test', 'tests/docker/deployment.test.mjs', 'tests/docker/runtime-transport.test.mjs']],
      ['ci-tests', process.execPath, ['--test', ...readdirSync('tests/ci').filter(p => p.endsWith('.test.mjs')).sort().map(p => `tests/ci/${p}`)]],
      ['performance-tests', process.execPath, ['--test', ...readdirSync('tests/performance').filter(p => p.endsWith('.test.mjs')).sort().map(p => `tests/performance/${p}`)]],
    ];
    for (const [name, executable, args] of checks) {
      const batch = name === 'browser-phases'
        ? runBrowserChecks({ root, localChrome, env })
        : [runCheck(name, executable, args, { directory: `${root}/private`, env })];
      for (const result of batch) {
        results.push(result);
        writeFileSync(`${root}/results/checks.json`, JSON.stringify(results, null, 2));
        console.log(JSON.stringify(result));
        if (result.exitCode !== 0) { process.exitCode = result.exitCode; break; }
      }
      if (process.exitCode) break;
    }
    if (!process.exitCode) {
      if (!deliveryAllowed(results, requiredChecks)) throw Error('Required checks incomplete');
      await deliver(); validateArtifacts(root);
      console.log('Local pipeline gates passed; checked image artifact ready. Remote execution is a separate event.');
    }
  } catch { if (!process.exitCode) process.exitCode = 1; console.error('Pipeline stopped; delivery blocked. Private diagnostics are not artifacts.'); }
  finally {
    try { cleanup(); } catch { if (!process.exitCode) process.exitCode = 1; console.error('Owned cleanup incomplete; inspect only the generated project in private state.'); }
  }
}
