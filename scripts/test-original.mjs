import { mkdirSync, mkdtempSync, readFileSync, copyFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import assert from 'node:assert/strict';

const evidence = 'evidence/actividad-2/backend-base';
const manifest = JSON.parse(readFileSync(`${evidence}/original/manifest.json`, 'utf8'));
const changingUI = ['index.html', 'css/styles.css', 'js/app.js'];
for (const entry of manifest) {
  // Los respaldos siempre conservan sus hashes históricos. Solo la UI actual puede cambiar.
  for (const path of [entry.backup, ...(!changingUI.includes(entry.source) ? [entry.source] : [])]) {
    assert.equal(createHash('sha256').update(readFileSync(path)).digest('hex'), entry.sha256, `Original alterado: ${path}`);
  }
}
console.log(`SHA-256 verificado: ${manifest.length} respaldos históricos; core, runner y evidencias originales inmutables. Regresión contra UI ACTUAL.`);
const scratch = mkdtempSync(join(tmpdir(), 'pulsomx-frontend-original-'));
try {
  for (const entry of manifest.filter(entry => !entry.source.startsWith('evidence/'))) {
    const target = join(scratch, entry.source);
    mkdirSync(dirname(target), { recursive: true }); copyFileSync(entry.source, target);
  }
  mkdirSync(join(scratch, 'evidence'));
  const result = spawnSync(process.execPath, ['tests/run-tests.mjs'], { cwd: scratch, encoding: 'utf8', timeout: 15000 });
  process.stdout.write(result.stdout ?? ''); process.stderr.write(result.stderr ?? '');
  if (result.error) console.error(result.error.message);
  mkdirSync('evidence/actividad-2/frontend/runs', { recursive: true });
  const destination = mkdtempSync('evidence/actividad-2/frontend/runs/original-');
  try { copyFileSync(join(scratch, 'evidence/test-results.json'), `${destination}/test-results.json`); }
  catch (error) { if (error.code !== 'ENOENT') throw error; }
  writeFileSync(`${destination}/stdout.txt`, result.stdout ?? ''); writeFileSync(`${destination}/stderr.txt`, result.stderr ?? '');
  writeFileSync(`${destination}/result.json`, JSON.stringify({ command: [process.execPath, 'tests/run-tests.mjs'], exitCode: result.status, signal: result.signal, error: result.error?.code, ui: 'current' }, null, 2));
  process.exitCode = result.status ?? 1;
} finally { rmSync(scratch, { recursive: true, force: true }); }
