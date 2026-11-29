// Fresh allowlisted candidate COPY, not a Git checkout and not remote Actions.
import { mkdtempSync, mkdirSync, copyFileSync, cpSync, existsSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { candidatePaths, inspectFiles, generate } from './publication-proposal.mjs';
import { runCheck, validateSummary } from './safety.mjs';
import { validateArtifacts } from './artifacts.mjs';
let scratch; let run; let exitCode = 1;
try {
  if (process.env.PULSOMX_BROWSER_CHANNEL !== 'chrome' || process.env.CI) throw Error('Explicit local Chrome selection required');
  // Also creates the human proposal; never invokes git mutations.
  generate();
  const entries = inspectFiles(process.cwd(), candidatePaths(process.cwd()));
  mkdirSync('evidence/actividad-2/cicd/runs', { recursive: true });
  run = mkdtempSync('evidence/actividad-2/cicd/runs/local-');
  scratch = mkdtempSync(join(tmpdir(), 'pulsomx-ci-candidate-'));
  for (const { path } of entries) { const target = join(scratch, path); mkdirSync(dirname(target), { recursive: true }); copyFileSync(path, target); }
  // No node_modules symlink/copy: pipeline starts with a real npm ci here.
  const result = runCheck('candidate-proof', process.execPath, ['scripts/ci/pipeline.mjs', '--local-chrome'], { directory: `${run}/.cache`, cwd: scratch, timeout: 1800000 });
  exitCode = result.exitCode;
  const source = `${scratch}/.cache/pulsomx-ci`;
  if (existsSync(`${source}/private`)) cpSync(`${source}/private`, `${run}/.cache/private`, { recursive: true });
  if (exitCode === 0) {
    validateArtifacts(source);
    cpSync(`${source}/results`, `${run}/results`, { recursive: true });
    cpSync(`${source}/delivery`, `${run}/.cache/delivery`, { recursive: true });
  }
  const checks = existsSync(`${source}/results/checks.json`) ? JSON.parse(readFileSync(`${source}/results/checks.json`)) : [];
  checks.forEach(validateSummary);
  writeFileSync(`${run}/proof.json`, JSON.stringify({ kind: 'fresh-allowlisted-candidate-copy', remoteActionsExecuted: false, browser: 'local Chrome; sandbox retained', cleanInstall: checks.some(r => r.command === 'install' && r.exitCode === 0), exitCode, checks }, null, 2));
  console.log(JSON.stringify({ evidence: run, exitCode, remoteActionsExecuted: false }));
} catch { console.error('Local candidate proof blocked; no private diagnostic output disclosed.'); exitCode = 1; }
finally {
  if (scratch) {
    // A timed-out pipeline may have been terminated before its finally handler.
    const fallback = existsSync(`${scratch}/.cache/pulsomx-ci/state.json`)
      ? runCheck('cleanup-fallback', process.execPath, ['scripts/ci/docker-delivery.mjs', '--cleanup'], { directory: `${run}/.cache`, cwd: scratch, timeout: 120000 })
      : { exitCode: 0 };
    if (fallback.exitCode !== 0) {
      exitCode = exitCode || fallback.exitCode;
      console.error(`Owned cleanup blocked. Retained candidate for inspection: ${scratch}`);
    } else rmSync(scratch, { recursive: true, force: true });
  }
}
process.exitCode = exitCode;
