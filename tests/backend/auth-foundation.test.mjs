import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import express from 'express';
import argon2 from 'argon2';
import { fixture, client, ephemeral, business, origin } from './auth-support.mjs';
import { createUser, normalizeAlias, validatePassword } from '../../server/passwords.mjs';
import { loadAuthConfig, validateAuthConfig } from '../../server/auth-config.mjs';
import { createAuth } from '../../server/auth.mjs';
import { requireAuthentication, requireRole } from '../../server/security.mjs';
import { SQLiteSessionStore, ABSOLUTE, IDLE } from '../../server/session-store.mjs';
import { loginLimiter } from '../../server/rate-limit.mjs';

const help = 'Uso: node scripts/create-user.mjs\nEntrada interactiva: alias, rol (ciudadano/administrador), contraseña y confirmación ocultas.\nNo se admiten credenciales por argumentos, entorno ni entrada redirigida. DB_PATH selecciona la base privada.\n';
test('CLI help y rechazo noTTY/argumentos/entorno: salida exacta, sin crear cuentas', async t => {
  const f = await fixture(t);
  const env = { ...process.env, DB_PATH: f.file };
  const invoke = (args, extra = {}) => spawnSync(process.execPath, ['scripts/create-user.mjs', ...args], { env: { ...env, ...extra }, encoding: 'utf8', timeout: 2000 });
  const h = invoke(['--help']); assert.equal(h.status, 0); assert.equal(h.stdout, help); assert.equal(h.stderr, '');
  const helperHelp = spawnSync(process.execPath, ['scripts/check-auth.mjs', '--help'], { env, encoding: 'utf8', timeout: 2000 });
  assert.equal(helperHelp.status, 0); assert.equal(helperHelp.stderr, '');
  assert.equal(helperHelp.stdout, 'Uso: APP_ORIGIN=origen node scripts/check-auth.mjs\nSolicita alias y contraseña oculta; comprueba CSRF, login, me y logout sin imprimir secretos.\n');
  const helperPipe = spawnSync(process.execPath, ['scripts/check-auth.mjs'], { env, encoding: 'utf8', timeout: 2000 });
  assert.equal(helperPipe.status, 1); assert.equal(helperPipe.stdout, ''); assert.equal(helperPipe.stderr, 'Se requiere una terminal interactiva.\n');
  for (const [args, extra] of [[[], {}], [['--password', ephemeral()], {}], [[], { PASSWORD: ephemeral() }], [[], { USER_PASSWORD: ephemeral() }]]) {
    const r = invoke(args, extra); assert.equal(r.status, 1); assert.equal(r.stdout, ''); assert.equal(r.stderr, 'Se requiere una terminal interactiva sin credenciales externas.\n');
    assert.deepEqual(business(f.db), [0, 0]);
  }
});

test('Aprovisionamiento: límites Unicode 14/15/128/129, espacios, roles y duplicados sin mutación', async t => {
  const f = await fixture(t);
  for (const length of [14, 129]) {
    await assert.rejects(createUser(f.db, { alias: 'boundary', role: 'ciudadano', password: '😀'.repeat(length) }), /Datos de cuenta inválidos/);
    assert.deepEqual(business(f.db), [0, 0]);
  }
  for (const length of [15, 128]) {
    const password = ` ${randomBytes(8).toString('hex').slice(0, 5)}${'😀'.repeat(length - 7)} `;
    const a = await createUser(f.db, { alias: `BOUNDARY_${length}`, role: 'ciudadano', password });
    const row = f.db.prepare('SELECT password_hash FROM users WHERE id = ?').get(a.id);
    assert.ok(/^\$argon2id\$v=19\$m=19456,t=2,p=1\$/.test(row.password_hash));
    assert.ok(await argon2.verify(row.password_hash, password));
    assert.ok(!await argon2.verify(row.password_hash, password.trim()));
  }
  const password = ephemeral();
  await createUser(f.db, { alias: 'salt_one', role: 'administrador', password });
  await createUser(f.db, { alias: 'salt_two', role: 'administrador', password });
  const hashes = f.db.prepare("SELECT password_hash FROM users WHERE alias IN ('salt_one', 'salt_two')").all();
  assert.ok(hashes[0].password_hash !== hashes[1].password_hash);
  const before = business(f.db);
  for (const fields of [{ alias: 'salt_one' }, { role: 'root' }, { alias: "x' OR 1=1 --" }]) {
    await assert.rejects(createUser(f.db, { alias: 'safe_alias', role: 'ciudadano', password, ...fields }), /Datos de cuenta inválidos|No se pudo crear la cuenta/);
    assert.deepEqual(business(f.db), before);
  }
  for (const alias of ['ab', 'a'.repeat(31), ' álias', ' a_b', 'a b', 'abc\0']) assert.throws(() => normalizeAlias(alias));
  for (const alias of ['ABC', 'A'.repeat(30), 'AZ_09-']) assert.equal(normalizeAlias(alias), alias.toLowerCase());
  assert.ok(validatePassword(password) === password);
});

test('Middleware real: ciudadano 403, administrador 200, democión y eliminación en cada petición', async t => {
  const f = await fixture(t); const app = express();
  const { router, middleware } = createAuth({ db: f.db, config: validateAuthConfig(f.auth) });
  app.use(router);
  app.get('/only-admin', middleware, requireAuthentication(f.db), requireRole('administrador'), (req, res) => res.json({ ok: true }));
  app.use((error, req, res, next) => res.status(500).json({ error: 'Error interno.' }));
  const base = await f.serve(app); const c = client(base);
  assert.throws(() => requireRole('root'));
  assert.equal((await c.request('/only-admin')).status, 401);
  const citizen = await f.account(); const admin = await f.account('administrador');
  await c.csrf(); await c.login(citizen);
  assert.equal((await c.request('/only-admin?role=administrador', { headers: { role: 'administrador' } })).status, 403);
  const forged = await c.request('/api/auth/login', { method: 'POST', body: { alias: citizen.alias, password: citizen.password, role: 'administrador' } });
  assert.equal(forged.status, 403); // Token anterior a la rotación no autoriza login.
  await c.csrf(); assert.equal((await c.login(admin)).status, 200);
  assert.equal((await c.request('/only-admin')).status, 200);
  f.db.prepare('UPDATE users SET role = ? WHERE id = ?').run('ciudadano', admin.id);
  assert.equal((await c.request('/only-admin')).status, 403);
  assert.deepEqual((await c.request('/api/auth/me')).data, { id: admin.id, role: 'ciudadano' });
  f.db.prepare('DELETE FROM users WHERE id = ?').run(admin.id);
  assert.equal((await c.request('/only-admin')).status, 401);
});

test('Configuración: secreto externo, HTTPS, HTTP solo loopback explícito y nunca producción', () => {
  const secret = ephemeral();
  for (const env of [{}, { SESSION_SECRET: 'short', APP_ORIGIN: origin }, { SESSION_SECRET: secret, APP_ORIGIN: origin }, { SESSION_SECRET: secret, APP_ORIGIN: origin, ALLOW_INSECURE_LOCAL: 'true', NODE_ENV: 'production' }, { SESSION_SECRET: secret, APP_ORIGIN: 'http://example.com', ALLOW_INSECURE_LOCAL: 'true' }, { SESSION_SECRET: secret, APP_ORIGIN: origin + '/' }]) assert.throws(() => loadAuthConfig(env));
  assert.equal(loadAuthConfig({ SESSION_SECRET: secret, APP_ORIGIN: origin, ALLOW_INSECURE_LOCAL: 'true' }).secure, false);
  assert.equal(loadAuthConfig({ SESSION_SECRET: secret, APP_ORIGIN: 'https://example.com', NODE_ENV: 'production' }).secure, true);
});

test('Cookie Secure bajo socket cifrado aislado; X-Forwarded-Proto no se confía', async t => {
  const f = await fixture(t); const config = validateAuthConfig({ secret: ephemeral(), origin: 'https://example.com' });
  const auth = createAuth({ db: f.db, config });
  const app = express(); app.use((req, res, next) => { req.socket.encrypted = true; next(); }); app.use(auth.router);
  const c = client(await f.serve(app)); const r = await c.csrf(); assert.equal(r.status, 200);
  assert.ok(/; Secure/.test(r.headers.get('set-cookie'))); assert.ok(!/Domain=/.test(r.headers.get('set-cookie')));
  const plain = express(); plain.use(createAuth({ db: f.db, config }).router);
  const p = await client(await f.serve(plain)).request('/api/csrf', { headers: { 'X-Forwarded-Proto': 'https' } });
  assert.ok(p.headers.get('set-cookie') === null);
});

test('Store: revocación impide set/touch tardíos, expiración elimina datos y no renueva edad absoluta', async t => {
  const f = await fixture(t); let now = Date.now(); const store = new SQLiteSessionStore(f.db, { now: () => now });
  const call = (method, ...args) => new Promise((resolve, reject) => store[method](...args, (error, value) => error ? reject(error) : resolve(value)));
  const sid = ephemeral(); const data = { createdAt: now, lastSeen: now, csrf: ephemeral(), cookie: {} };
  await call('set', sid, data); await call('destroy', sid); await assert.rejects(call('set', sid, data)); await call('touch', sid, data);
  assert.equal(await call('get', sid), null);
  const second = ephemeral(); await call('set', second, data); now += IDLE;
  assert.equal(await call('get', second), null); await assert.rejects(call('set', second, data));
  const third = ephemeral(); data.createdAt = now; data.lastSeen = now; await call('set', third, data);
  for (let i = 0; i < 16; i++) { now += 29 * 60000; await call('touch', third, data); }
  now = data.createdAt + ABSOLUTE; assert.equal(await call('get', third), null);
  assert.equal(f.db.prepare('SELECT count(*) n FROM sessions').get().n, 0);
});

test('Fallos de store get/set/touch/destroy devuelven 500 genérico antes de confirmar éxito', async t => {
  const f = await fixture(t); const app = express();
  const auth = createAuth({ db: f.db, config: validateAuthConfig(f.auth) }); app.use(auth.router);
  app.use((error, req, res, next) => { if (!res.headersSent) { req.session = null; res.status(500).json({ error: 'Error interno.' }); } });
  const c = client(await f.serve(app)); const a = await f.account();
  for (const method of ['set', 'get', 'touch', 'destroy']) {
    if (method !== 'set') { await c.csrf(); if (method === 'destroy') { await c.login(a); await c.csrf(); } }
    const original = auth.store[method]; auth.store[method] = (...args) => args.at(-1)(new Error('Fallo sintético.'));
    const r = await c.request(method === 'destroy' ? '/api/auth/logout' : method === 'set' ? '/api/csrf' : '/api/auth/me', { method: method === 'destroy' ? 'POST' : 'GET' });
    auth.store[method] = original;
    assert.equal(r.status, 500); assert.equal(r.text, '{"error":"Error interno."}'); assert.ok(r.headers.get('set-cookie') === null);
    assert.deepEqual(business(f.db), [1, 0]);
  }
});

test('Contadores acotados: saturación falla cerrada sin expulsar cuota de alias vigente', () => {
  let now = 0; const limit = loginLimiter({ now: () => now, capacity: 2 });
  assert.equal(limit('aaa', 'ip1'), 0); assert.equal(limit('bbb', 'ip2'), 0); assert.equal(limit('ccc', 'ip3'), 900);
  for (let i = 0; i < 4; i++) assert.equal(limit('aaa', 'ip1'), 0);
  assert.equal(limit('aaa', 'ip2'), 900); now = 900000;
  assert.equal(limit('ccc', 'ip3'), 0);
});
