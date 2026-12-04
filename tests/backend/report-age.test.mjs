import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { registrationAge } from '../../js/report-age.mjs';

const now = new Date('2026-12-04T12:00:00Z');
test('antigüedad: hoy, uno y cinco días calendario; entrada intacta', () => {
  for (const [days, expected] of [[0, 'Registrado hoy'], [1, 'Hace 1 día'], [5, 'Hace 5 días']]) {
    const date = new Date(now); date.setDate(date.getDate() - days);
    const value = date.toISOString();
    assert.equal(registrationAge(value, now), expected);
    assert.equal(date.toISOString(), value);
    assert.equal(now.toISOString(), '2026-12-04T12:00:00.000Z');
  }
});
test('antigüedad: ausentes, tipos inválidos y fechas imposibles no son epoch', () => {
  for (const value of [undefined, null, 0, 1730000000000, {}, '', 'inválida', '2026-02-30T12:00:00Z', '2025-02-29T12:00:00Z', '2026-13-01T00:00:00Z', '2026-12-01T25:00:00Z', '2026-12-01', '2026-12-01T12:00:00']) {
    assert.equal(registrationAge(value, now), 'Fecha de registro no disponible', String(value));
  }
  for (const clock of [null, 0, new Date(NaN)]) assert.equal(registrationAge(now.toISOString(), clock), 'Fecha de registro no disponible');
});
test('antigüedad: futuro incluso el mismo día no se presenta como hoy', () => {
  for (const value of ['2026-12-04T12:00:00.001Z', '2026-12-05T00:00:00Z']) assert.equal(registrationAge(value, now), 'Fecha de registro futura');
  assert.equal(registrationAge('2026-12-04T12:00:00Z', now), 'Registrado hoy');
  assert.equal(registrationAge('2024-02-29T12:00:00Z', new Date('2024-02-29T13:00:00Z')), 'Registrado hoy');
});
test('antigüedad: medianoche y DST usan calendario local explícito', () => {
  const module = new URL('../../js/report-age.mjs', import.meta.url).href;
  const source = `import { registrationAge } from ${JSON.stringify(module)};
    console.log(JSON.stringify([
      registrationAge('2026-03-08T23:59:00-04:00', new Date('2026-03-09T00:01:00-04:00')),
      registrationAge('2026-03-08T00:30:00-05:00', new Date('2026-03-09T00:15:00-04:00')),
      registrationAge('2026-11-01T00:10:00-04:00', new Date('2026-11-01T23:50:00-05:00'))
    ]));`;
  const result = spawnSync(process.execPath, ['--input-type=module', '-e', source], { env: { ...process.env, TZ: 'America/New_York' }, encoding: 'utf8' });
  assert.equal(result.status, 0); assert.equal(result.stderr, '');
  assert.equal(result.stdout, '["Hace 1 día","Hace 1 día","Registrado hoy"]\n');
});
