import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { once } from 'node:events';
import { fixture, client, origin } from './auth-support.mjs';
import { signed, write, patch, seed, dto, allowlist, input, view, rejectUnchanged } from './reports-support.mjs';

for (const path of ['/api/reports', '/api/reports/summary', '/api/reports/export']) {
  test(`S3 lectura anónima ${path}: 401 sin cookie ni negocio`, async t => {
    const f = await fixture(t); const { c, a } = await signed(f); seed(f, a);
    const before = await view(c); const r = await client(f.base).request(path);
    assert.equal(r.status, 401); assert.deepEqual(r.data, { error: 'Autenticación requerida.' });
    assert.equal(r.headers.get('set-cookie'), null); assert.equal(r.headers.get('cache-control'), 'no-store');
    assert.deepEqual(await view(c), before);
  });
}
for (const method of ['POST', 'PATCH']) {
  test(`S3 ${method} anónimo con CSRF y origen válidos: 401 independiente`, async t => {
    const f = await fixture(t); const { c, a } = await signed(f, 'administrador'); const r = seed(f, a);
    const anonymous = client(f.base); await anonymous.csrf();
    await rejectUnchanged(c, () => method === 'POST' ? write(anonymous, '/api/reports') : patch(anonymous, r.id, 'En seguimiento'), 401, 'Autenticación requerida.');
  });
  test(`S3 ${method} administrador: CSRF y origen separados sin efectos`, async t => {
    const f = await fixture(t); const { c, a } = await signed(f, 'administrador'); const r = seed(f, a);
    const other = client(f.base); await other.csrf();
    for (const [name, headers] of [
      ['token ausente', { 'X-CSRF-Token': undefined }], ['token vacío', { 'X-CSRF-Token': '' }],
      ['token incorrecto', { 'X-CSRF-Token': 'incorrecto' }], ['otra sesión', { 'X-CSRF-Token': other.token }],
      ['origen ausente', { Origin: undefined }], ['origen null', { Origin: 'null' }],
      ['origen ajeno', { Origin: 'https://ajeno.invalid' }], ['puerto ajeno', { Origin: 'http://127.0.0.1:3001' }]
    ]) await t.test(name, async () => {
      f.advance(60000);
      await rejectUnchanged(c, () => method === 'POST' ? write(c, '/api/reports', input, { headers }) : patch(c, r.id, 'En seguimiento', { headers }), 403, 'Solicitud no permitida.');
    });
  });
}
for (const action of ['estado', 'exportación']) {
  test(`S3 ciudadano ${action}: 403 con sesión, CSRF y origen válidos`, async t => {
    const f = await fixture(t); const { c, a } = await signed(f); const r = seed(f, a);
    await rejectUnchanged(c, () => action === 'estado' ? patch(c, r.id, 'En seguimiento', { headers: { 'X-Role': 'administrador', 'X-User-ID': randomUUID() } }) : c.request('/api/reports/export'), 403, 'Permiso denegado.');
  });
}
for (const role of ['ciudadano', 'administrador']) {
  test(`S4 creación ${role}: 201, DTO exacto y servidor genera metadatos`, async t => {
    const f = await fixture(t); const { c } = await signed(f, role);
    const r = await write(c, '/api/reports', { ...input, title: `  ${input.title}  ` });
    assert.equal(r.status, 201); allowlist(r.data);
    assert.ok(/^[0-9a-f-]{36}$/.test(r.data.id)); assert.equal(r.data.createdAt, new Date(f.auth.now()).toISOString());
    assert.equal(r.data.status, 'Pendiente'); assert.equal(r.data.title, input.title);
    assert.equal(r.headers.get('cache-control'), 'no-store');
    assert.deepEqual((await c.request('/api/reports')).data, { items: [r.data], page: 1, limit: 20, total: 1 });
    assert.deepEqual((await c.request('/api/reports/summary')).data, { total: 1, open: 1, progress: 0, resolved: 0 });
  });
}
const invalid = [
  ['null', null], ['arreglo', []], ['vacío', {}],
  ...Object.keys(input).map(key => [`ausente ${key}`, Object.fromEntries(Object.entries(input).filter(([k]) => k !== key))]),
  ...['title', 'category', 'zone', 'description'].flatMap(key => [null, 3, true, [], {}].map((value, i) => [`tipo ${key} ${i}`, { ...input, [key]: value }])),
  ...[false, 'true', 1, null, {}].map((privacy, i) => [`privacidad ${i}`, { ...input, privacy }]),
  ...['role', 'user_id', 'author', 'id', 'status', 'createdAt', 'demo', 'extra', '__proto__'].map(key => [`suplantación ${key}`, { ...input, [key]: 'administrador' }]),
  ...['Desconocida', 'baches', "Baches' OR 1=1 --", 'all', 'Baches\u0000'].map(category => [`categoría ${JSON.stringify(category)}`, { ...input, category }]),
  ...[['title', 5, 70], ['zone', 2, 50], ['description', 10, 350]].flatMap(([key, min, max]) => [
    [`${key} mínimo-1`, { ...input, [key]: 'x'.repeat(min - 1) }], [`${key} máximo+1`, { ...input, [key]: 'x'.repeat(max + 1) }],
    [`${key} espacios`, { ...input, [key]: ' '.repeat(min) }], [`${key} NUL`, { ...input, [key]: 'x'.repeat(min) + '\u0000' }]
  ])
];
test('S4 POST validaciones estrictas independientes; rechazos no consumen cuota de creación', async t => {
  const f = await fixture(t); const { c, a } = await signed(f); seed(f, a);
  for (const [name, body] of invalid) await t.test(name, async () => {
    f.advance(60000);
    await rejectUnchanged(c, () => write(c, '/api/reports', body), 400, 'Datos inválidos.');
  });
  f.advance(60000);
  for (let i = 0; i < 10; i++) await write(c, '/api/reports', {});
  const codes = [];
  for (let i = 0; i < 11; i++) codes.push((await write(c, '/api/reports')).status);
  assert.deepEqual(codes, [...Array(10).fill(201), 429]);
});
test('S4 límites inclusivos, UTF8, apóstrofos, SQLi y XSS como texto literal', async t => {
  const f = await fixture(t); const { c } = await signed(f);
  for (const [key, min, max] of [['title', 5, 70], ['zone', 2, 50], ['description', 10, 350]]) {
    for (const length of [min, max]) await t.test(`${key} ${length}`, async () => {
      const value = 'á'.repeat(length); const r = await write(c, '/api/reports', { ...input, [key]: value });
      assert.equal(r.status, 201); assert.equal(r.data[key], value); allowlist(r.data);
    });
  }
  for (const value of ["Árbol d'Oéste ' OR 1=1 -- %_", '<img src=x onerror=alert(1)>']) await t.test(value, async () => {
    const r = await write(c, '/api/reports', { ...input, title: value, description: value });
    assert.equal(r.status, 201); assert.equal(r.data.title, value); assert.equal(r.data.description, value);
    assert.deepEqual((await c.request('/api/reports?query=' + encodeURIComponent(value))).data.items, [r.data]);
  });
});
for (const method of ['POST', 'PATCH']) {
  test(`S4 ${method} transporte: JSON roto, MIME, charset y 16KiB`, async t => {
    const f = await fixture(t); const { c, a } = await signed(f, 'administrador'); const r = seed(f, a);
    for (const [name, raw, headers, status, error] of [
      ['JSON roto', '{', {}, 400, 'Datos inválidos.'], ['MIME', '{}', { 'Content-Type': 'text/plain' }, 415, 'Contenido no admitido.'],
      ['charset', '{}', { 'Content-Type': 'application/json; charset=iso-8859-1' }, 415, 'Contenido no admitido.'],
      ['tamaño', 'x'.repeat(16385), {}, 413, 'Contenido demasiado grande.']
    ]) await t.test(name, async () => {
      f.advance(60000);
      await rejectUnchanged(c, () => write(c, method === 'POST' ? '/api/reports' : `/api/reports/${r.id}/status`, undefined, { method, raw, headers }), status, error);
    });
  });
}
test('S5 búsqueda normalizada, filtros combinados y comodines SQL literales', async t => {
  const f = await fixture(t); const { c, a } = await signed(f);
  const r = seed(f, a, { title: "Árbol d'Oéste %_", status: 'En seguimiento', category: 'Agua' });
  seed(f, a, { title: 'Otro reporte', category: 'Otro', status: 'Resuelto' });
  for (const query of ['arbol', 'ÁRBOL', "d'Oeste", '%_', 'centro', 'DESCRIPCION']) await t.test(query, async () => {
    const response = await c.request('/api/reports?category=Agua&status=En%20seguimiento&query=' + encodeURIComponent(query));
    assert.equal(response.status, 200); assert.deepEqual(response.data, { items: [dto(r)], total: 1, page: 1, limit: 20 });
  });
  for (const query of ["' OR 1=1 --", 'ausente', '%otra']) await t.test(`literal ${query}`, async () => {
    const response = await c.request('/api/reports?query=' + encodeURIComponent(query));
    assert.equal(response.status, 200); assert.deepEqual(response.data.items, []); assert.equal(response.data.total, 0);
  });
});
test('S5 paginación SQL estable fecha/id descendente y resumen comunitario', async t => {
  const f = await fixture(t); const { c, a } = await signed(f);
  const rows = Array.from({ length: 53 }, (_, i) => seed(f, a, { status: ['Pendiente', 'En seguimiento', 'Resuelto'][i % 3], created_at: i < 3 ? '2026-02-01T00:00:00.000Z' : '2026-01-01T00:00:00.000Z' }));
  rows.sort((a, b) => b.created_at.localeCompare(a.created_at) || b.id.localeCompare(a.id));
  for (const [page, length] of [[1, 50], [2, 3], [3, 0]]) await t.test(`página ${page}`, async () => {
    const r = await c.request(`/api/reports?limit=50&page=${page}&category=all&status=all`);
    assert.equal(r.status, 200); assert.equal(r.data.items.length, length);
    assert.deepEqual(r.data, { items: rows.slice((page - 1) * 50, page * 50).map(dto), total: 53, page, limit: 50 });
  });
  const summary = await c.request('/api/reports/summary'); assert.equal(summary.status, 200);
  assert.deepEqual(summary.data, { total: 53, open: 18, progress: 18, resolved: 17 });
});
const badQueries = ['page=0', 'page=-1', 'page=01', 'page=1.0', 'page=1e2', 'page=9007199254740992', 'page=9007199254740991&limit=50', 'page=', 'page=1&page=2', 'page[x]=1', 'limit=0', 'limit=51', 'limit=01', 'limit=1&limit=2', 'limit=abc', 'sort=id', 'category=otro', 'status=resuelto', 'category=Agua&category=Agua', 'query=a&query=b', 'query[x]=a', 'query=' + 'x'.repeat(61), 'query=%00'];
test('S5 consultas rechazan claves, duplicados, tipos, enteros y enum inválidos', async t => {
  const f = await fixture(t); const { c, a } = await signed(f); seed(f, a);
  for (const query of badQueries) await t.test(query, async () => {
    f.advance(60000);
    await rejectUnchanged(c, () => c.request('/api/reports?' + query), 400, 'Datos inválidos.');
  });
  for (const path of ['/api/reports/summary', '/api/reports/export']) await t.test(`sin parámetros ${path}`, async () => {
    const { c: admin } = await signed(f, 'administrador');
    await rejectUnchanged(admin, () => admin.request(path + '?extra=1'), 400, 'Datos inválidos.');
  });
});
test('S5 administrador: avance explícito de un paso y Resuelto terminal', async t => {
  const f = await fixture(t); const { c, a } = await signed(f, 'administrador'); const r = seed(f, a);
  for (const status of ['En seguimiento', 'Resuelto']) await t.test(status, async () => {
    const response = await patch(c, r.id, status); assert.equal(response.status, 200); allowlist(response.data);
    assert.deepEqual(response.data, { ...dto(r), status });
    assert.equal((await c.request('/api/reports')).data.items[0].status, status);
  });
  for (const status of ['Pendiente', 'En seguimiento', 'Resuelto']) await t.test(`terminal ${status}`, async () => {
    await rejectUnchanged(c, () => patch(c, r.id, status), 409, 'Transición no permitida.');
  });
});
for (const [from, to] of [['Pendiente', 'Pendiente'], ['Pendiente', 'Resuelto'], ['En seguimiento', 'Pendiente'], ['En seguimiento', 'En seguimiento'], ['Resuelto', 'Pendiente'], ['Resuelto', 'En seguimiento'], ['Resuelto', 'Resuelto']]) {
  test(`S5 transición inválida ${from} → ${to}: 409 sin efectos`, async t => {
    const f = await fixture(t); const { c, a } = await signed(f, 'administrador'); const r = seed(f, a, { status: from });
    await rejectUnchanged(c, () => patch(c, r.id, to), 409, 'Transición no permitida.');
  });
}
test('S5 PATCH cuerpo estricto antes de consultar ID inexistente', async t => {
  const f = await fixture(t); const { c, a } = await signed(f, 'administrador'); seed(f, a);
  for (const [i, body] of [null, [], {}, { status: 1 }, { status: null }, { status: 'Cerrado' }, { status: 'Resuelto\u0000' }, { status: 'En seguimiento', role: 'administrador' }, { status: 'En seguimiento', id: 'forjado' }].entries()) await t.test(`cuerpo ${i}`, async () => {
    f.advance(60000);
    await rejectUnchanged(c, () => write(c, `/api/reports/${randomUUID()}/status`, body, { method: 'PATCH' }), 400, 'Datos inválidos.');
  });
});
for (const id of ['inexistente', "x' OR 1=1 --"]) {
  test(`S5 ID autorizado inexistente parametrizado ${id}: 404`, async t => {
    const f = await fixture(t); const { c, a } = await signed(f, 'administrador'); seed(f, a);
    await rejectUnchanged(c, () => patch(c, encodeURIComponent(id), 'En seguimiento'), 404, 'No encontrado.');
  });
}
for (const from of ['Pendiente', 'En seguimiento']) {
  test(`S5 competencia pública desde ${from}: 200/409 y solo un avance`, async t => {
    const f = await fixture(t); const { c, a } = await signed(f, 'administrador'); const r = seed(f, a, { status: from });
    const { c: other } = await signed(f, 'administrador');
    const status = from === 'Pendiente' ? 'En seguimiento' : 'Resuelto';
    const responses = await Promise.all([patch(c, r.id, status), patch(other, r.id, status)]);
    assert.deepEqual(responses.map(r => r.status).sort(), [200, 409]);
    assert.equal((await c.request('/api/reports')).data.items[0].status, status);
    assert.deepEqual((await c.request('/api/reports/summary')).data, { total: 1, open: 0, progress: status === 'En seguimiento' ? 1 : 0, resolved: status === 'Resuelto' ? 1 : 0 });
  });
}
test('S6 exportación administrador: arreglo DTO sin identidad, attachment fijo y no-store', async t => {
  const f = await fixture(t); const citizen = await signed(f); const { c, a } = await signed(f, 'administrador');
  const rows = [seed(f, citizen.a), seed(f, a, { status: 'Resuelto' })].sort((a, b) => b.id.localeCompare(a.id));
  const before = await view(c); const r = await c.request('/api/reports/export');
  assert.equal(r.status, 200); assert.deepEqual(r.data, rows.map(dto)); r.data.forEach(allowlist);
  assert.equal(r.headers.get('content-disposition'), 'attachment; filename="pulsomx-reportes.json"'); assert.equal(r.headers.get('cache-control'), 'no-store');
  assert.deepEqual(await view(c), before);
});
test('S6 general: 120/121 por IP, Retry-After, ventana exacta y cabeceras no confiables', async t => {
  const f = await fixture(t); const codes = []; let last;
  for (let i = 0; i < 121; i++) {
    last = await client(f.base).request('/api/health', { headers: { 'X-Forwarded-For': `192.0.2.${i}`, 'X-Real-IP': `${i}`, 'X-User-ID': randomUUID() } }); codes.push(last.status);
  }
  assert.deepEqual(codes, [...Array(120).fill(200), 429]); assert.equal(last.headers.get('retry-after'), '60');
  assert.deepEqual(last.data, { error: 'Demasiadas solicitudes.' }); assert.equal(last.headers.get('set-cookie'), null);
  f.advance(59999); assert.equal((await client(f.base).request('/api/health')).status, 429);
  f.advance(1); assert.equal((await client(f.base).request('/api/health')).status, 200);
});
test('S6 general protege reportes/estáticos antes de sesión y trabajo de SQLite', async t => {
  let ip = 'uno'; const f = await fixture(t, { ipForRequest: () => ip }); const { c, a } = await signed(f); seed(f, a);
  const before = await view(c); f.advance(60000);
  for (let i = 0; i < 120; i++) await client(f.base).request('/api/health');
  for (const path of ['/api/reports', '/', '/api/csrf']) {
    const r = await c.request(path); assert.equal(r.status, 429); assert.equal(r.headers.get('set-cookie'), null);
  }
  const r = await write(c, '/api/reports'); assert.equal(r.status, 429);
  ip = 'dos'; assert.deepEqual(await view(c), before);
});
test('S6 general memoria acotada sin expulsión de cuotas vigentes', async t => {
  let ip = 'uno'; const f = await fixture(t, { ipForRequest: () => ip, reportLimitCapacity: 2 });
  assert.equal((await client(f.base).request('/api/health')).status, 200);
  ip = 'dos'; assert.equal((await client(f.base).request('/api/health')).status, 200);
  ip = 'tres'; const r = await client(f.base).request('/api/health'); assert.equal(r.status, 429); assert.equal(r.headers.get('retry-after'), '60');
  ip = 'uno'; const codes = []; for (let i = 0; i < 120; i++) codes.push((await client(f.base).request('/api/health')).status);
  assert.equal(codes.at(-1), 429); // La entrada original no fue expulsada por el tercero.
  f.advance(60000); ip = 'tres'; assert.equal((await client(f.base).request('/api/health')).status, 200);
});
for (const role of ['ciudadano', 'administrador']) {
  test(`S6 creaciones ${role}: 10/11, usuario independiente de IP, ventana y rechazo sin efectos`, async t => {
    let ip = 'uno'; const f = await fixture(t, { ipForRequest: () => ip }); const { c } = await signed(f, role); const other = await signed(f);
    f.advance(60000); const codes = []; let last;
    for (let i = 0; i < 11; i++) { ip = `ip-${i}`; last = await write(c, '/api/reports', input, { headers: { 'X-User-ID': randomUUID() } }); codes.push(last.status); }
    assert.deepEqual(codes, [...Array(10).fill(201), 429]); assert.equal(last.headers.get('retry-after'), '60');
    assert.deepEqual(last.data, { error: 'Demasiadas creaciones.' });
    const before = await view(c); assert.equal((await write(c, '/api/reports')).status, 429); assert.deepEqual(await view(c), before);
    assert.equal((await write(other.c, '/api/reports')).status, 201);
    f.advance(59999); assert.equal((await write(c, '/api/reports')).status, 429);
    f.advance(1); assert.equal((await write(c, '/api/reports')).status, 201);
  });
}
test('S6 creación: capacidad cerrada por usuario, expira sin evicción', async t => {
  const f = await fixture(t, { reportLimitCapacity: 1 }); const first = await signed(f); const second = await signed(f);
  f.advance(60000); const firstCreation = await write(first.c, '/api/reports');
  await rejectUnchanged(first.c, () => write(second.c, '/api/reports'), 429, 'Demasiadas creaciones.');
  assert.equal(firstCreation.status, 201);
  for (let i = 0; i < 9; i++) await write(first.c, '/api/reports');
  assert.equal((await write(first.c, '/api/reports')).status, 429);
  f.advance(60000); assert.equal((await write(second.c, '/api/reports')).status, 201);
});
test('S6 error de escritura controlado: 500 genérico sin mutación parcial', async t => {
  const f = await fixture(t); const { c, a } = await signed(f, 'administrador'); const r = seed(f, a);
  f.db.exec("CREATE TRIGGER reject_report_insert BEFORE INSERT ON reports BEGIN SELECT RAISE(ABORT, 'synthetic'); END; CREATE TRIGGER reject_report_update BEFORE UPDATE ON reports BEGIN SELECT RAISE(ABORT, 'synthetic'); END;");
  await t.test('INSERT', async () => rejectUnchanged(c, () => write(c, '/api/reports'), 500, 'Error interno.'));
  await t.test('UPDATE', async () => rejectUnchanged(c, () => patch(c, r.id, 'En seguimiento'), 500, 'Error interno.'));
});
test('S3 fallo del almacén de sesiones: no autoriza consulta ni escritura', async t => {
  const f = await fixture(t); const { c, a } = await signed(f); seed(f, a);
  const before = await view(c);
  f.db.exec("CREATE TRIGGER reject_session_touch BEFORE UPDATE ON sessions BEGIN SELECT RAISE(ABORT, 'synthetic'); END;");
  for (const method of ['GET', 'POST']) await t.test(method, async () => {
    const r = method === 'GET' ? await c.request('/api/reports') : await write(c, '/api/reports');
    assert.equal(r.status, 500); assert.deepEqual(r.data, { error: 'Error interno.' }); assert.equal(r.headers.get('set-cookie'), null);
  });
  f.db.exec('DROP TRIGGER reject_session_touch'); assert.deepEqual(await view(c), before);
});
test('S3 permisos consultados en DB: democión y eliminación no conservan privilegios', async t => {
  const f = await fixture(t); const { c, a } = await signed(f, 'administrador'); const report = seed(f, a);
  f.db.prepare('UPDATE users SET role=? WHERE id=?').run('ciudadano', a.id);
  await t.test('democión', async () => rejectUnchanged(c, () => patch(c, report.id, 'En seguimiento'), 403, 'Permiso denegado.'));
  const transient = await signed(f); f.db.prepare('DELETE FROM users WHERE id=?').run(transient.a.id);
  await t.test('eliminación', async () => rejectUnchanged(c, () => transient.c.request('/api/reports'), 401, 'Autenticación requerida.'));
});
// Cobertura suplementaria posterior al primer GREEN: no se atribuye un RED inexistente.
test('S4/S5 suplementarias: fronteras inclusivas de transporte y consulta', async t => {
  const f = await fixture(t); const { c, a } = await signed(f, 'administrador');
  const title = 'x'.repeat(60); const report = seed(f, a, { title });
  await t.test('query de 60 caracteres y limit 1', async () => {
    const response = await c.request('/api/reports?query=' + title + '&limit=1&page=1');
    assert.equal(response.status, 200);
    assert.deepEqual(response.data, { items: [dto(report)], total: 1, page: 1, limit: 1 });
  });
  await t.test('query vacía equivale a ausencia', async () => {
    const response = await c.request('/api/reports?query=');
    assert.equal(response.status, 200);
    assert.deepEqual(response.data, (await c.request('/api/reports')).data);
  });
  for (const method of ['POST', 'PATCH']) await t.test(`${method} exactamente 16384 bytes`, async () => {
    const body = JSON.stringify(method === 'POST' ? input : { status: 'En seguimiento' });
    const raw = body + ' '.repeat(16384 - Buffer.byteLength(body));
    const response = await write(c, method === 'POST' ? '/api/reports' : `/api/reports/${report.id}/status`, undefined, { method, raw });
    assert.equal(response.status, method === 'POST' ? 201 : 200); allowlist(response.data);
  });
});

test('S8 rutas canónicas sin endpoint individual, alias ni métodos nuevos', async t => {
  const f = await fixture(t); const { c, a } = await signed(f); const r = seed(f, a);
  for (const path of ['/api/reports/', '/api/REPORTS', '/api/%72eports', `/api/reports/${r.id}`, '/api/reports/summary/', '/api/reports/export/']) {
    const response = await c.request(path); assert.equal(response.status, 404); assert.deepEqual(response.data, { error: 'No encontrado.' });
  }
  for (const method of ['PUT', 'DELETE']) assert.equal((await c.request('/api/reports', { method })).status, 404);
});
test('S7 persistencia tras reinicio completo del proceso con mismo archivo y secreto', async t => {
  const f = await fixture(t); const a = await f.account(); const persisted = seed(f, a); f.db.close();
  const probe = createServer(); probe.listen(0, '127.0.0.1'); await once(probe, 'listening'); const port = probe.address().port; await new Promise(done => probe.close(done));
  const base = `http://127.0.0.1:${port}`;
  const env = { ...process.env, DB_PATH: f.file, PORT: String(port), APP_ORIGIN: base, SESSION_SECRET: f.auth.secret, ALLOW_INSECURE_LOCAL: 'true', NODE_ENV: 'test' };
  async function start() {
    const child = spawn(process.execPath, ['server/start.mjs'], { env, stdio: ['ignore', 'pipe', 'pipe'] });
    let output = ''; let error = ''; child.stdout.on('data', chunk => { output += chunk; }); child.stderr.on('data', chunk => { error += chunk; });
    const ready = new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Arranque aislado agotado.')), 2500);
      child.stdout.on('data', () => { if (output.includes('PulsoMX disponible')) { clearTimeout(timer); resolve(); } });
      child.once('exit', () => { clearTimeout(timer); reject(new Error('Arranque aislado fallido.')); });
    });
    t.after(() => { if (child.exitCode === null) child.kill('SIGTERM'); }); await ready;
    return async () => { child.kill('SIGTERM'); const [code] = await once(child, 'exit'); assert.equal(code, 0); assert.equal(error, ''); assert.ok(!output.includes(a.password) && !output.includes(f.auth.secret)); };
  }
  const c = client(base); let stop = await start(); await c.csrf();
  assert.equal((await c.request('/api/auth/login', { method: 'POST', body: { alias: a.alias, password: a.password }, headers: { Origin: base } })).status, 200);
  await c.csrf(); await stop(); stop = await start();
  const restored = await c.request('/api/reports'); assert.equal(restored.status, 200);
  assert.deepEqual(restored.data.items, [dto(persisted)]);
  const created = await write(c, '/api/reports', input, { headers: { Origin: base } });
  assert.equal(created.status, 201); await stop(); stop = await start();
  assert.equal((await c.request('/api/reports')).data.items.some(item => item.id === created.data.id), true);
  assert.deepEqual((await c.request('/api/reports/summary')).data, { total: 2, open: 2, progress: 0, resolved: 0 });
  await stop();
});
