import { readFileSync, lstatSync, readdirSync, openSync, readSync, closeSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateSummary, validatePayload, deliveryAllowed } from './safety.mjs';
export const requiredChecks = ['install', 'backend', 'browser-dependencies', 'browser-provision', 'frontend', 'docker-tests', 'ci-tests', 'performance-tests'];
export function digestFile(path) {
  const hash = createHash('sha256'); const fd = openSync(path, 'r'); const buffer = Buffer.alloc(1024 * 1024);
  try { let size; while ((size = readSync(fd, buffer)) > 0) hash.update(buffer.subarray(0, size)); } finally { closeSync(fd); }
  return hash.digest('hex');
}
function regular(path) { const stat = lstatSync(path); if (!stat.isFile() || stat.isSymbolicLink()) throw Error('Unsafe artifact type'); }
export function validateArtifacts(root = '.cache/pulsomx-ci', { image = true } = {}) {
  for (const directory of [root, `${root}/results`, ...(image ? [`${root}/delivery`] : [])]) {
    const stat = lstatSync(directory); if (!stat.isDirectory() || stat.isSymbolicLink()) throw Error('Unsafe artifact directory');
  }
  validatePayload(readdirSync(`${root}/results`), 'results');
  for (const name of ['checks.json', 'runtime.json']) regular(`${root}/results/${name}`);
  const checks = JSON.parse(readFileSync(`${root}/results/checks.json`));
  if (!Array.isArray(checks) || checks.length !== requiredChecks.length) throw Error('Invalid result list');
  checks.forEach(validateSummary);
  if (!deliveryAllowed(checks, requiredChecks)) throw Error('Delivery blocked by checks');
  const runtime = JSON.parse(readFileSync(`${root}/results/runtime.json`));
  if (Object.keys(runtime).sort().join(',') !== 'health,imageId,native,privateFiles,syntheticHttp,uid' || runtime.uid !== 1000 || !/^sha256:[a-f0-9]{64}$/.test(runtime.imageId) || ['health', 'native', 'privateFiles', 'syntheticHttp'].some(k => runtime[k] !== true)) throw Error('Unsafe runtime summary');
  if (image) {
    validatePayload(readdirSync(`${root}/delivery`), 'image');
    for (const name of ['image.json', 'image.tar']) regular(`${root}/delivery/${name}`);
    const meta = JSON.parse(readFileSync(`${root}/delivery/image.json`));
    if (Object.keys(meta).sort().join(',') !== 'imageId,sha256' || meta.imageId !== runtime.imageId || !/^[a-f0-9]{64}$/.test(meta.sha256) || digestFile(`${root}/delivery/image.tar`) !== meta.sha256) throw Error('Image digest/identity mismatch');
  }
  return true;
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { validateArtifacts(); console.log('Artifact allowlists and schemas verified.'); }
  catch { console.error('Artifact delivery blocked.'); process.exitCode = 1; }
}
