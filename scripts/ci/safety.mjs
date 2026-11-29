import { spawnSync } from 'node:child_process';
import { openSync, closeSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { performance } from 'node:perf_hooks';

export function validateSummary(value) {
  if (Object.keys(value).sort().join(',') !== 'command,durationMs,exitCode' || !/^[a-z][a-z-]{0,30}$/.test(value.command) || !Number.isInteger(value.exitCode) || value.exitCode < 0 || value.exitCode > 255 || !Number.isFinite(value.durationMs) || value.durationMs < 0) throw Error('Unsafe check summary');
  return true;
}
export function runCheck(command, executable, args, { directory, cwd = process.cwd(), env = process.env, timeout = 600000, observe } = {}) {
  if (!/^[a-z][a-z-]{0,30}$/.test(command)) throw Error('Invalid check name');
  mkdirSync(directory, { recursive: true, mode: 0o700 });
  const out = openSync(join(directory, `${command}.stdout.log`), 'wx', 0o600);
  const err = openSync(join(directory, `${command}.stderr.log`), 'wx', 0o600);
  const start = performance.now(); let result;
  try { result = spawnSync(executable, args, { cwd, env, stdio: ['ignore', out, err], timeout }); }
  finally { closeSync(out); closeSync(err); }
  const summary = { command, exitCode: result.status ?? (result.signal === 'SIGTERM' ? 143 : 1), durationMs: Math.round(performance.now() - start) };
  validateSummary(summary);
  if (observe) observe({ timedOut: result.error?.code === 'ETIMEDOUT' });
  return summary;
}
export const deliveryAllowed = (results, required) => required.every(name => results.filter(r => r.command === name).length === 1 && results.find(r => r.command === name).exitCode === 0);
export function validateImage(config) {
  if (!['node', '1000', '1000:1000'].includes(config.User) || !Array.isArray(config.Env) || config.Env.some(v => !/^(PATH|NODE_VERSION|YARN_VERSION)=/.test(v) || /(?:gh[pousr]_[A-Za-z0-9]{30,}|-----BEGIN .*PRIVATE KEY)/.test(v)) || /SESSION_SECRET|DB_PATH|APP_ORIGIN|ALLOW_INSECURE_LOCAL/.test(JSON.stringify(config))) throw Error('Unsafe image configuration');
  return true;
}
export function validatePayload(paths, kind) {
  const expected = kind === 'image' ? ['image.json', 'image.tar'] : kind === 'results' ? ['checks.json', 'runtime.json'] : [];
  if (!expected.length || [...paths].sort().join(',') !== expected.sort().join(',')) throw Error('Artifact payload not allowlisted');
  return true;
}
export function assertOwned(state, labels) {
  if (Object.keys(state).sort().join(',') !== 'imageId,project,volume' || !/^pulsomx-ci-[a-f0-9]{24}$/.test(state.project) || state.volume !== `${state.project}_pulsomx-data` || !/^sha256:[a-f0-9]{64}$/.test(state.imageId) || labels?.['com.docker.compose.project'] !== state.project || labels?.['com.docker.compose.volume'] !== 'pulsomx-data') throw Error('Cleanup ownership mismatch');
  return true;
}
