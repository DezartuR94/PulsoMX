import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, copyFileSync, readFileSync, writeFileSync, readdirSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';

for (const runner of ['test-original.mjs', 'test-reports-original.mjs']) {
  test(`S9 ${runner}: conserva originales históricos y ejecuta UI actual no idéntica`, t => {
    const scratch = mkdtempSync(join(tmpdir(), 'pulsomx-frontend-original-'));
    t.after(() => rmSync(scratch, { recursive: true, force: true }));
    const manifestPath = 'evidence/actividad-2/backend-base/original/manifest.json';
    const entries = JSON.parse(readFileSync(manifestPath));
    for (const path of [manifestPath, 'scripts/test-original.mjs', 'scripts/test-reports-original.mjs', ...entries.flatMap(e => [e.source, e.backup])]) {
      const target = join(scratch, path); mkdirSync(dirname(target), { recursive: true }); copyFileSync(path, target);
    }
    writeFileSync(join(scratch, 'index.html'), readFileSync('index.html', 'utf8') + '\n<!-- UI actual: prueba de compatibilidad -->\n');
    const result = spawnSync(process.execPath, [`scripts/${runner}`], { cwd: scratch, encoding: 'utf8', timeout: 15000 });
    assert.equal(result.status, 0, result.stderr); assert.match(result.stdout, /12\/12/);
    const destination = join(scratch, 'evidence/actividad-2/frontend/runs');
    assert.ok(readdirSync(destination).some(name => name.startsWith('original-')));
    // Comportamiento previo conservado: core y runner originales siguen siendo inmutables.
    writeFileSync(join(scratch, 'js/core.mjs'), 'alteración sintética');
    const bad = spawnSync(process.execPath, [`scripts/${runner}`], { cwd: scratch, encoding: 'utf8', timeout: 15000 });
    assert.equal(bad.status, 1); assert.match(bad.stderr, /Original alterado/);
  });
}
