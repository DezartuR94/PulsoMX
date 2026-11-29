import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture, client, business, ephemeral, origin } from './auth-support.mjs';

const denied = async (c, status = 401) => {
  const response = await c.request('/api/auth/me');
  assert.equal(response.status, status);
  assert.deepEqual(response.data, { error: 'Autenticación requerida.' });
};

test('CSRF anónimo: 256 bits, no-store; me no crea cookie ni cambia negocio', async t => {
  const f = await fixture(t); const c = client(f.base); const before = business(f.db);
  await denied(c); assert.ok(c.cookie === undefined);
  const r = await c.csrf(); assert.equal(r.status, 200);
  assert.ok(/^[a-f0-9]{64}$/.test(c.token));
  assert.equal(r.headers.get('cache-control'), 'no-store');
  const cookie = r.headers.get('set-cookie');
  assert.ok(/HttpOnly/.test(cookie)); assert.ok(/SameSite=Lax/.test(cookie)); assert.ok(/Path=\//.test(cookie));
  assert.ok(!/Domain=|; Secure/i.test(cookie));
  await denied(c); assert.deepEqual(business(f.db), before);
  const logout = await c.request('/api/auth/logout', { method: 'POST' });
  assert.equal(logout.status, 401); assert.equal(logout.text, '{"error":"Autenticación requerida."}');
});

test('Login rota SID y CSRF, identidad mínima; logout invalida ambos IDs y borra cookie', async t => {
  const f = await fixture(t); const a = await f.account(); const c = client(f.base);
  await c.csrf(); const oldCookie = c.cookie; const oldToken = c.token;
  const r = await c.login(a); assert.equal(r.status, 200); assert.deepEqual(r.data, { id: a.id, role: a.role });
  assert.ok(c.cookie !== oldCookie);
  const savedCookie = c.cookie;
  assert.equal((await c.request('/api/auth/me', { cookie: oldCookie })).status, 401);
  assert.deepEqual((await c.request('/api/auth/me')).data, r.data);
  assert.equal((await c.request('/api/auth/logout', { method: 'POST', headers: { 'X-CSRF-Token': oldToken } })).status, 403);
  await c.csrf(); assert.ok(c.token !== oldToken);
  const logout = await c.request('/api/auth/logout', { method: 'POST' });
  assert.equal(logout.status, 204); assert.equal(logout.text, '');
  assert.ok(/Expires=Thu, 01 Jan 1970/.test(logout.headers.get('set-cookie')));
  assert.equal((await c.request('/api/auth/me', { cookie: savedCookie })).status, 401);
  assert.equal((await c.request('/api/auth/me', { cookie: oldCookie })).status, 401);
  assert.deepEqual(business(f.db), [1, 0]);
});

test('Contraseña errónea, inexistente y hash sintético: mismo 401 sin filtración ni autenticación', async t => {
  const f = await fixture(t); const a = await f.account();
  f.db.prepare('INSERT INTO users (id, alias, password_hash, role) VALUES (?, ?, ?, ?)').run('synthetic', 'synthetic', 'invalid-hash', 'ciudadano');
  for (const alias of [a.alias, 'inexistente', 'synthetic']) {
    const c = client(f.base); await c.csrf(); const before = business(f.db);
    const r = await c.login({ alias, password: ephemeral() });
    assert.equal(r.status, 401); assert.equal(r.text, '{"error":"Credenciales inválidas."}');
    await denied(c); await denied(client(f.base)); assert.deepEqual(business(f.db), before);
    const rows = f.db.prepare('SELECT data FROM sessions').all();
    assert.ok(rows.every(row => !JSON.parse(row.data).uid));
  }
});

for (const endpoint of ['login', 'logout']) {
  test(`CSRF y Origin en ${endpoint}: ausente, incorrecto, otra sesión, null, ajeno y ausente`, async t => {
    const f = await fixture(t); const a = await f.account('administrador'); const c = client(f.base); const other = client(f.base);
    await c.csrf(); await other.csrf();
    if (endpoint === 'logout') { assert.equal((await c.login(a)).status, 200); await c.csrf(); }
    const before = business(f.db);
    for (const headers of [{ 'X-CSRF-Token': undefined }, { 'X-CSRF-Token': '' }, { 'X-CSRF-Token': ephemeral() }, { 'X-CSRF-Token': other.token }, { Origin: 'null' }, { Origin: 'https://ajeno.invalid' }, { Origin: 'http://127.0.0.1:3001' }, { Origin: 'https://127.0.0.1:3000' }, { Origin: undefined }, { Origin: '' }]) {
      const r = await c.request(`/api/auth/${endpoint}`, { method: 'POST', body: { alias: a.alias, password: a.password }, headers });
      assert.equal(r.status, 403); assert.equal(r.text, '{"error":"Solicitud no permitida."}');
      assert.equal((await c.request('/api/auth/me')).status, endpoint === 'logout' ? 200 : 401);
      await denied(client(f.base)); assert.deepEqual(business(f.db), before);
    }
    const fresh = client(f.base);
    const r = await fresh.request(`/api/auth/${endpoint}`, { method: 'POST', raw: '{}' });
    assert.equal(r.status, 403); assert.ok(r.headers.get('set-cookie') === null); await denied(fresh);
  });
}

test('JSON estricto: tipos, extra role, tamaño, formato, MIME; sin mutación ni sesión autenticada', async t => {
  const f = await fixture(t); const a = await f.account(); const c = client(f.base); await c.csrf();
  for (const body of [null, [], {}, { alias: 3, password: a.password }, { alias: a.alias, password: 4 }, { ...a }, { alias: a.alias, password: a.password, role: 'administrador' }]) {
    const r = await c.request('/api/auth/login', { method: 'POST', body }); assert.equal(r.status, 400); assert.equal(r.text, '{"error":"Datos inválidos."}'); await denied(c); await denied(client(f.base)); assert.deepEqual(business(f.db), [1, 0]);
  }
  for (const [raw, headers, status] of [['{', {}, 400], ['x'.repeat(16385), {}, 413], ['{}', { 'Content-Type': 'text/plain' }, 415], ['{}', { 'Content-Type': 'application/json; charset=iso-8859-1' }, 415]]) {
    const r = await c.request('/api/auth/login', { method: 'POST', raw, headers }); assert.equal(r.status, status);
    assert.equal(r.text, JSON.stringify({ error: status === 400 ? 'Datos inválidos.' : status === 413 ? 'Contenido demasiado grande.' : 'Contenido no admitido.' }));
    await denied(c); await denied(client(f.base)); assert.deepEqual(business(f.db), [1, 0]);
  }
  assert.equal((await c.login(a)).status, 200); // Errores de formato no consumen intentos de credenciales.
  assert.deepEqual(business(f.db), [1, 0]);
});

test('SQLi y roles de cliente no alteran cuentas; alias normalizado permite mayúsculas', async t => {
  const f = await fixture(t); const a = await f.account(); const c = client(f.base); await c.csrf();
  const r = await c.login({ alias: "' OR 1=1 --", password: ephemeral() }); assert.equal(r.status, 400);
  await denied(c); assert.deepEqual(business(f.db), [1, 0]);
  assert.equal((await c.login({ ...a, alias: a.alias.toUpperCase() })).status, 200);
  assert.deepEqual((await c.request('/api/auth/me', { headers: { role: 'administrador', 'X-Role': 'administrador' } })).data, { id: a.id, role: 'ciudadano' });
  assert.equal((await c.request('/api/auth/me', { cookie: `pulsomx.sid=${ephemeral()}.administrador` })).status, 401);
  for (const { data } of f.db.prepare('SELECT data FROM sessions').all()) {
    assert.deepEqual(Object.keys(JSON.parse(data)).sort(), ['cookie', 'createdAt', 'csrf', 'lastSeen', 'uid']);
    assert.ok(!data.includes(a.password) && !data.includes('password_hash') && !data.includes('role'));
  }
  const reports = await c.request('/api/reports');
  assert.equal(reports.status, 200);
  assert.deepEqual(reports.data, { items: [], page: 1, limit: 20, total: 0 });
  assert.deepEqual(Object.keys(reports.data).sort(), ['items', 'limit', 'page', 'total']);
  assert.ok(!reports.text.includes('user_id') && !reports.text.includes('author'));
  for (const path of ['/api/admin', '/api/auth/login']) assert.equal((await c.request(path)).status, 404);
});

test('Sesión persistente al cerrar/reabrir SQLite con mismo secreto; logout persiste', async t => {
  const f = await fixture(t); const a = await f.account(); const c = client(f.base); await c.csrf(); await c.login(a); await c.csrf();
  const cookie = c.cookie; const token = c.token;
  const base = await f.serve((await import('../../server/app.mjs')).createApp({ db: f.reopen(), auth: f.auth }));
  const reopened = client(base);
  assert.equal((await reopened.request('/api/auth/me', { cookie })).status, 200);
  assert.equal((await reopened.request('/api/auth/logout', { method: 'POST', cookie, headers: { 'X-CSRF-Token': token } })).status, 204);
  const thirdBase = await f.serve((await import('../../server/app.mjs')).createApp({ db: f.reopen(), auth: f.auth }));
  assert.equal((await client(thirdBase).request('/api/auth/me', { cookie })).status, 401);
});

test('Expiración exacta 30 min de inactividad y 8 h absolutas sin reinicio por touch', async t => {
  const f = await fixture(t); const a = await f.account(); const c = client(f.base); await c.csrf(); await c.login(a);
  f.advance(30 * 60000 - 1); assert.equal((await c.request('/api/auth/me')).status, 200);
  f.advance(30 * 60000); await denied(c);
  const d = client(f.base); await d.csrf(); await d.login(a);
  for (let i = 0; i < 16; i++) { f.advance(29 * 60000); assert.equal((await d.request('/api/auth/me')).status, 200); }
  const cookie = d.cookie;
  const reopened = client(await f.serve((await import('../../server/app.mjs')).createApp({ db: f.reopen(), auth: f.auth })));
  f.advance(16 * 60000 - 1); assert.equal((await reopened.request('/api/auth/me', { cookie })).status, 200);
  f.advance(1);
  const expired = await reopened.request('/api/auth/me', { cookie });
  assert.equal(expired.status, 401); assert.equal(expired.text, '{"error":"Autenticación requerida."}');
  assert.deepEqual(business(f.db), [1, 0]);
});

test('Límite alias 5/6, múltiples IP, normalización y ventana exacta 15 minutos', async t => {
  let ip = '127.0.0.2'; const f = await fixture(t, { ipForRequest: () => ip }); const c = client(f.base); await c.csrf();
  for (let i = 0; i < 5; i++) { ip = `127.0.0.${i + 2}`; assert.equal((await c.login({ alias: i % 2 ? 'INEXISTENTE' : 'inexistente', password: ephemeral() })).status, 401); }
  const r = await c.login({ alias: 'inexistente', password: ephemeral() }); assert.equal(r.status, 429); assert.equal(r.text, '{"error":"Demasiados intentos."}'); assert.equal(r.headers.get('retry-after'), '900');
  f.advance(15 * 60000 - 1); assert.equal((await c.login({ alias: 'inexistente', password: ephemeral() })).status, 429);
  f.advance(1); await c.csrf(); assert.equal((await c.login({ alias: 'inexistente', password: ephemeral() })).status, 401);
  await denied(c); assert.deepEqual(business(f.db), [0, 0]);
});

test('Límite IP 30/31 con alias distintos, cabeceras reenviadas no lo evaden', async t => {
  const f = await fixture(t); const c = client(f.base); await c.csrf();
  for (let i = 0; i < 30; i++) assert.equal((await c.login({ alias: `ausente_${i}`, password: ephemeral() })).status, 401);
  const r = await c.request('/api/auth/login', { method: 'POST', body: { alias: 'ausente_extra', password: ephemeral() }, headers: { 'X-Forwarded-For': '192.0.2.30' } });
  assert.equal(r.status, 429); assert.equal(r.text, '{"error":"Demasiados intentos."}'); assert.equal(r.headers.get('retry-after'), '900');
  f.advance(15 * 60000); await c.csrf(); assert.equal((await c.login({ alias: 'ausente_extra', password: ephemeral() })).status, 401);
  await denied(c); assert.deepEqual(business(f.db), [0, 0]);
});

test('Intentos ya bloqueados por alias también consumen la cuota IP de 30 solicitudes', async t => {
  const f = await fixture(t); const c = client(f.base); await c.csrf();
  for (let i = 0; i < 30; i++) assert.equal((await c.login({ alias: 'ausente', password: ephemeral() })).status, i < 5 ? 401 : 429);
  const r = await c.login({ alias: 'otro_ausente', password: ephemeral() });
  assert.equal(r.status, 429); assert.equal(r.text, '{"error":"Demasiados intentos."}'); assert.equal(r.headers.get('retry-after'), '900');
  await denied(c); assert.deepEqual(business(f.db), [0, 0]);
});

test('Helmet en rutas públicas y privadas: CSP compatible con módulos locales y sin HSTS en demo HTTP', async t => {
  const f = await fixture(t);
  for (const path of ['/', '/api/health', '/api/auth/me', '/api/reports']) {
    const r = await fetch(f.base + path); await r.text();
    assert.equal(r.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(r.headers.get('x-frame-options'), 'SAMEORIGIN');
    assert.equal(r.headers.get('strict-transport-security'), null);
    const csp = r.headers.get('content-security-policy');
    assert.ok(csp.includes("script-src 'self'") && !csp.includes('upgrade-insecure-requests'));
  }
});

test('Errores SQLite fallan cerrados sin rutas ni hashes', async t => {
  const f = await fixture(t); const a = await f.account(); const c = client(f.base); await c.csrf(); await c.login(a);
  f.db.close();
  const r = await c.request('/api/auth/me'); assert.equal(r.status, 500); assert.equal(r.text, '{"error":"Error interno."}');
  assert.ok(r.headers.get('set-cookie') === null);
});
