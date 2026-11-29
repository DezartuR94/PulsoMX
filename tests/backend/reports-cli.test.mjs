import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
const run = args => spawnSync(process.execPath, ['scripts/check-reports.mjs', ...args], { encoding: 'utf8', timeout: 3000, env: { ...process.env, APP_ORIGIN: 'http://127.0.0.1:1' } });
const help = 'Uso: APP_ORIGIN=origen node scripts/check-reports.mjs [--verify-id UUID]\nSin opciones: confirma y crea UN reporte ficticio propio; demuestra permisos y cierra sesión.\n--verify-id UUID: solo consulta reportes existentes tras login, sin escrituras de negocio.\nContraseña oculta; no usar argumentos, entorno ni archivos para credenciales.\n';
test('S9 helper --help exacto sin TTY ni red', () => {
  const r = run(['--help']); assert.equal(r.status, 0); assert.equal(r.stdout, help); assert.equal(r.stderr, '');
});
for (const args of [[], ['--password', 'prohibido'], ['--verify-id'], ['--verify-id', 'incorrecto'], ['--help', 'extra'], ['--verify-id', '00000000-0000-4000-8000-000000000000']]) {
  test(`S9 helper rechaza entrada no interactiva/argumentos ${JSON.stringify(args)} antes de red`, () => {
    const r = run(args); assert.equal(r.status, 1); assert.equal(r.stdout, ''); assert.equal(r.stderr, 'Se requieren argumentos válidos y una terminal interactiva.\n');
  });
}
