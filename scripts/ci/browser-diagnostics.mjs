// Publish only fixed categories and bounded numeric facts, never installer text.
import { mkdirSync, writeFileSync, readFileSync, readdirSync, lstatSync, openSync, readSync, closeSync } from 'node:fs';
import { resolve, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { performance } from 'node:perf_hooks';
import { runCheck, validateSummary } from './safety.mjs';
const budgetMs = 600000;
const captureLimit = 1048576;
const phases = ['browser-dependencies', 'browser-download'];
const stages = ['system-dependencies', 'binary-download'];
const categories = {
  'apt-lock': /Could not get lock|Unable to acquire the dpkg frontend lock/i,
  'apt-repository-error': /Failed to fetch|does not have a Release file|repository [^\r\n]{0,256} is not signed/i,
  'dns-error': /ENOTFOUND|EAI_AGAIN|Temporary failure resolving|getaddrinfo failed/i,
  'connection-timeout': /ETIMEDOUT|Connection timed out|connection timeout/i,
  'tls-error': /CERT_HAS_EXPIRED|UNABLE_TO_VERIFY_LEAF_SIGNATURE|SELF_SIGNED_CERT|certificate verify failed/i,
  'download-start': /Downloading (?:Chromium|Chrome for Testing|Chrome Headless Shell|FFmpeg)/i,
  'download-error': /Download failure|Failed to download|Download failed/i,
};
const keys = (value, expected) => value && typeof value === 'object' && !Array.isArray(value) && Object.keys(value).sort().join(',') === expected.split(',').sort().join(',');
const integer = value => Number.isSafeInteger(value) && value >= 0;
function streamFacts(path) {
  const fd = openSync(path, 'r'); const buffer = Buffer.alloc(captureLimit + 1); let length = 0;
  try { let count; while (length < buffer.length && (count = readSync(fd, buffer, length, buffer.length - length, null)) > 0) length += count; }
  finally { closeSync(fd); }
  return { facts: { bytes: Math.min(length, captureLimit), truncated: length > captureLimit }, text: buffer.subarray(0, Math.min(length, captureLimit)).toString('utf8') };
}
export function runBrowserChecks({ root = '.cache/pulsomx-ci', localChrome = false, env = process.env, run = runCheck, now = () => performance.now() } = {}) {
  if (localChrome && (env.CI || process.env.CI)) throw Error('Local probe forbidden in CI');
  const start = now(); const results = [];
  mkdirSync(`${root}/diagnostics`, { recursive: true, mode: 0o700 });
  for (const [index, check] of phases.entries()) {
    const allocatedMs = Math.max(0, budgetMs - Math.ceil(now() - start));
    let timedOut = false;
    const executable = localChrome ? process.execPath : 'npx';
    const args = localChrome
      ? (index === 0 ? ['-e', '/* local probe: no system dependency installation */'] : ['scripts/test-frontend-browser.mjs', '--probe'])
      : ['--no-install', 'playwright', index === 0 ? 'install-deps' : 'install', 'chromium'];
    const summary = allocatedMs > 0 ? run(check, executable, args, {
      directory: `${root}/private`, env, timeout: allocatedMs,
      observe: observation => { timedOut = observation.timedOut === true; },
    }) : { command: check, exitCode: 1, durationMs: 0 };
    validateSummary(summary);
    const stdout = allocatedMs > 0 ? streamFacts(`${root}/private/${check}.stdout.log`) : { facts: { bytes: 0, truncated: false }, text: '' };
    const stderr = allocatedMs > 0 ? streamFacts(`${root}/private/${check}.stderr.log`) : { facts: { bytes: 0, truncated: false }, text: '' };
    const text = stdout.text + '\n' + stderr.text;
    const diagnostic = {
      check, stage: stages[index], provenance: localChrome ? 'local-probe-not-linux-install' : 'remote-install',
      status: allocatedMs === 0 ? 'budget-exhausted' : summary.exitCode === 0 ? 'passed' : 'failed',
      exitCode: summary.exitCode, durationMs: summary.durationMs, budgetMs, allocatedMs,
      elapsedMs: Math.ceil(now() - start), timedOut,
      stdout: stdout.facts, stderr: stderr.facts,
      events: Object.keys(categories).filter(event => categories[event].test(text)).sort(),
    };
    validateDiagnostic(diagnostic);
    writeFileSync(`${root}/diagnostics/${check}.json`, JSON.stringify(diagnostic, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
    results.push(summary);
    if (summary.exitCode !== 0) break;
  }
  return results;
}
function validateDiagnostic(d) {
  const index = phases.indexOf(d?.check);
  if (!keys(d, 'check,stage,provenance,status,exitCode,durationMs,budgetMs,allocatedMs,elapsedMs,timedOut,stdout,stderr,events') || index < 0 || d.stage !== stages[index] || !['remote-install', 'local-probe-not-linux-install'].includes(d.provenance)) throw Error('Unsafe diagnostic schema');
  validateSummary({ command: d.check, exitCode: d.exitCode, durationMs: d.durationMs });
  if (d.budgetMs !== budgetMs || !integer(d.allocatedMs) || d.allocatedMs > budgetMs || !integer(d.elapsedMs) || d.elapsedMs < budgetMs - d.allocatedMs || typeof d.timedOut !== 'boolean' || (d.timedOut && d.exitCode === 0)) throw Error('Unsafe diagnostic timing');
  if (d.status !== (d.allocatedMs === 0 ? 'budget-exhausted' : d.exitCode === 0 ? 'passed' : 'failed') || (d.allocatedMs === 0 && (d.exitCode !== 1 || d.durationMs !== 0 || d.timedOut))) throw Error('Unsafe diagnostic status');
  for (const stream of [d.stdout, d.stderr]) {
    if (!keys(stream, 'bytes,truncated') || !integer(stream.bytes) || stream.bytes > captureLimit || typeof stream.truncated !== 'boolean' || (stream.truncated && stream.bytes !== captureLimit)) throw Error('Unsafe stream facts');
  }
  if (!Array.isArray(d.events) || d.events.some(e => typeof e !== 'string' || !Object.hasOwn(categories, e)) || new Set(d.events).size !== d.events.length || [...d.events].sort().join(',') !== d.events.join(',')) throw Error('Unsafe diagnostic events');
  return true;
}
export function validateDiagnostics(root = '.cache/pulsomx-ci', { remoteOnly = false } = {}) {
  // Refuse symlinks in every ancestor, not merely at the final file.
  const directory = resolve(root, 'diagnostics'); let ancestor = directory;
  while (true) {
    const stat = lstatSync(ancestor);
    if (!stat.isDirectory() || stat.isSymbolicLink()) throw Error('Unsafe diagnostic directory');
    if (dirname(ancestor) === ancestor) break;
    ancestor = dirname(ancestor);
  }
  const names = readdirSync(directory).sort();
  if (!names.length || names.some(name => !phases.map(p => `${p}.json`).includes(name)) || !names.includes(`${phases[0]}.json`)) throw Error('Unsafe diagnostic payload');
  const diagnostics = names.map(name => {
    const path = join(directory, name); const stat = lstatSync(path);
    if (!stat.isFile() || stat.isSymbolicLink() || stat.size > 8192) throw Error('Unsafe diagnostic file');
    const serialized = readFileSync(path, 'utf8');
    const d = JSON.parse(serialized); validateDiagnostic(d);
    // Canonical bytes exclude duplicate keys hiding unvalidated raw values.
    if (serialized !== JSON.stringify(d, null, 2) + '\n') throw Error('Noncanonical diagnostic JSON');
    if (`${d.check}.json` !== name || (remoteOnly && d.provenance !== 'remote-install')) throw Error('Diagnostic identity mismatch');
    return d;
  });
  const [first, second] = diagnostics;
  if (first.allocatedMs > budgetMs || (second && (first.exitCode !== 0 || second.provenance !== first.provenance || second.allocatedMs > Math.max(0, budgetMs - first.elapsedMs) || second.elapsedMs < first.elapsedMs))) throw Error('Diagnostic deadline mismatch');
  return diagnostics;
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    if (process.argv.length !== 2) throw Error('No diagnostic CLI arguments allowed');
    validateDiagnostics(undefined, { remoteOnly: Boolean(process.env.CI) });
    console.log('Sanitized browser diagnostic schemas and payload verified.');
  } catch { console.error('Browser diagnostic upload blocked.'); process.exitCode = 1; }
}
