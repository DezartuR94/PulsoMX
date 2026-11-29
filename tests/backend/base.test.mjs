import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync, statSync, chmodSync, symlinkSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { once } from 'node:events';
import { createApp } from '../../server/app.mjs';
import { openDatabase } from '../../server/db.mjs';

function fixture(t) {
  mkdirSync('.tmp', { recursive: true });
  const directory = mkdtempSync(resolve('.tmp/backend-'));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  return directory;
}
async function serve(t, db, options = {}) {
  const server = createApp({ db, ...options }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise((done, reject) => server.close(error => error ? reject(error) : done())));
  return `http://127.0.0.1:${server.address().port}`;
}
function memory(t) {
  const db = openDatabase(':memory:');
  t.after(() => { if (db.open) db.close(); });
  return db;
}
const user = { id: 'u1', alias: 'vecino_1', password_hash: 'hash-ficticio-no-credencial', role: 'ciudadano' };
const report = { id: 'r1', user_id: 'u1', title: "Bache d'Oeste", category: 'Baches', zone: 'Centro', description: "Texto ficticio ' OR 1=1 --", status: 'Pendiente' };
function insertUser(db, data = user) {
  db.prepare('INSERT INTO users (id, alias, password_hash, role) VALUES (@id, @alias, @password_hash, @role)').run(data);
}
function insertReport(db, data = report) {
  db.prepare('INSERT INTO reports (id, user_id, title, category, zone, description, status) VALUES (@id, @user_id, @title, @category, @zone, @description, @status)').run(data);
}
function counts(db) {
  return ['users', 'reports'].map(table => db.prepare(`SELECT count(*) AS n FROM ${table}`).get().n);
}
function rejected(db, action) {
  const before = counts(db);
  assert.throws(action, /constraint|NOT NULL|datatype/i);
  assert.deepEqual(counts(db), before);
}

test('Health público mínimo sin cabeceras sensibles', async t => {
  const base = await serve(t, memory(t));
  const response = await fetch(`${base}/api/health`);
  assert.equal(response.status, 200);
  assert.equal(await response.text(), '{"status":"ok"}');
  assert.match(response.headers.get('content-type'), /^application\/json/);
  for (const name of ['x-powered-by', 'server', 'set-cookie']) assert.equal(response.headers.get(name), null);
});

test('Health consulta SQLite y devuelve 503 genérico al cerrarse', async t => {
  const db = memory(t);
  const base = await serve(t, db);
  db.close();
  const response = await fetch(`${base}/api/health`);
  assert.equal(response.status, 503);
  assert.equal(await response.text(), '{"error":"Servicio no disponible."}');
  assert.equal(response.headers.get('x-powered-by'), null);
});

test('Solo los cinco archivos públicos conservan su contenido exacto', async t => {
  const base = await serve(t, memory(t));
  for (const [url, file] of [['/', 'index.html'], ['/index.html', 'index.html'], ['/css/styles.css', 'css/styles.css'], ['/js/app.js', 'js/app.js'], ['/js/core.mjs', 'js/core.mjs'], ['/login.html', 'login.html'], ['/js/login.js', 'js/login.js'], ['/js/api.mjs', 'js/api.mjs'], ['/js/theme.mjs', 'js/theme.mjs']]) {
    const response = await fetch(base + url);
    assert.equal(response.status, 200, url);
    assert.deepEqual(Buffer.from(await response.arrayBuffer()), readFileSync(file), url);
    assert.equal(response.headers.get('x-powered-by'), null);
  }
});

test('HTTP deniega archivos privados reales, rutas alternas y API no implementada', async t => {
  const directory = fixture(t);
  const db = openDatabase(join(directory, 'private', 'canary.sqlite3'));
  t.after(() => db.close());
  writeFileSync(join(directory, 'config-canary.json'), '{"canary":"sintetico"}');
  writeFileSync(join(directory, '.hidden-canary'), 'sintetico');
  const base = await serve(t, db);
  const prefix = `/${directory.split('/').slice(-2).join('/')}`;
  const paths = ['/server/app.mjs', '/server/db.mjs', '/server/private/pulsomx.sqlite3', '/package.json', '/package-lock.json', '/.npmrc', '/.env', '/.git/config', '/tests/run-tests.mjs', '/evidence/test-results.json', '/evidence/actividad-2/backend-base/original/manifest.json', `${prefix}/private/canary.sqlite3`, `${prefix}/config-canary.json`, `${prefix}/.hidden-canary`, '/%2e%2e%2fpackage.json', '/css/%2e%2e%2fpackage.json', '/%69ndex.html', '//index.html', '/index.html/', '/INDEX.html', '/js/core.mjs/extra', '/api/health/', '/api/HEALTH', '/api/auth/login'];
  for (const path of paths) {
    const response = await fetch(base + path);
    assert.equal(response.status, 404, path);
    assert.equal(await response.text(), '{"error":"No encontrado."}', path);
    assert.equal(response.headers.get('x-powered-by'), null);
  }
  const rejectedLogin = await fetch(base + '/api/auth/login', { method: 'POST', body: '{}' });
  assert.equal(rejectedLogin.status, 403);
  assert.equal(await rejectedLogin.text(), '{"error":"Solicitud no permitida."}');
  assert.equal(rejectedLogin.headers.get('set-cookie'), null);
  assert.deepEqual(counts(db), [0, 0]);
  const anonymous = await fetch(base + '/api/auth/me');
  assert.equal(anonymous.status, 401);
  assert.equal(await anonymous.text(), '{"error":"Autenticación requerida."}');
  assert.equal(anonymous.headers.get('set-cookie'), null);
  const reportsBefore = counts(db);
  const reportsGet = await fetch(base + '/api/reports');
  assert.equal(reportsGet.status, 401);
  assert.equal(await reportsGet.text(), '{"error":"Autenticación requerida."}');
  assert.equal(reportsGet.headers.get('set-cookie'), null);
  const reportsPost = await fetch(base + '/api/reports', { method: 'POST', body: '{}' });
  assert.equal(reportsPost.status, 403);
  assert.equal(await reportsPost.text(), '{"error":"Solicitud no permitida."}');
  assert.equal(reportsPost.headers.get('set-cookie'), null);
  const stillAnonymous = await fetch(base + '/api/auth/me');
  assert.equal(stillAnonymous.status, 401);
  assert.equal(await stillAnonymous.text(), '{"error":"Autenticación requerida."}');
  assert.equal(stillAnonymous.headers.get('set-cookie'), null);
  assert.deepEqual(counts(db), reportsBefore);
  for (const path of ['/api/health', '/index.html']) {
    const response = await fetch(base + path, { method: 'POST', body: '{}' });
    assert.equal(response.status, 404);
    assert.equal(await response.text(), '{"error":"No encontrado."}');
  }
  assert.deepEqual(counts(db), [0, 0]);
});

test('Errores de archivos públicos no filtran rutas ni trazas', async t => {
  const response = await fetch(`${await serve(t, memory(t), { publicRoot: fixture(t) })}/`);
  assert.equal(response.status, 500);
  assert.equal(await response.text(), '{"error":"Error interno."}');
});

test('Persistencia, permisos privados e inicialización repetible sin cuentas iniciales', t => {
  const file = join(fixture(t), 'private', 'sample.sqlite3');
  let db = openDatabase(file);
  try {
    assert.deepEqual(counts(db), [0, 0]);
    assert.equal(db.pragma('foreign_keys', { simple: true }), 1);
    insertUser(db); insertReport(db);
    assert.ok(db.prepare('SELECT created_at FROM users').get().created_at);
    assert.ok(db.prepare('SELECT created_at FROM reports').get().created_at);
  } finally { db.close(); }
  chmodSync(file, 0o644); // Un archivo propio existente se vuelve a restringir al abrirlo.
  db = openDatabase(file);
  try {
    assert.deepEqual(counts(db), [1, 1]);
    assert.equal(db.pragma('foreign_keys', { simple: true }), 1);
    assert.equal(db.prepare('SELECT title FROM reports WHERE id = ?').get('r1').title, report.title);
    assert.equal(db.prepare('SELECT description FROM reports WHERE id = ?').get('r1').description, report.description);
    assert.equal(statSync(file).mode & 0o777, 0o600);
    assert.equal(statSync(join(file, '..')).mode & 0o777, 0o700);
  } finally { db.close(); }
});

test('Directorio inseguro y enlaces se rechazan sin cambiar permisos ajenos', t => {
  const directory = fixture(t);
  chmodSync(directory, 0o755);
  assert.throws(() => openDatabase(join(directory, 'unsafe.sqlite3')), /privado|permisos/i);
  assert.equal(statSync(directory).mode & 0o777, 0o755);
  const privateDirectory = join(directory, 'private');
  mkdirSync(privateDirectory, { mode: 0o700 });
  const target = join(privateDirectory, 'target.txt');
  writeFileSync(target, 'canario sintético');
  symlinkSync(target, join(privateDirectory, 'link.sqlite3'));
  assert.throws(() => openDatabase(join(privateDirectory, 'link.sqlite3')), /regular|enlace/i);
  assert.equal(readFileSync(target, 'utf8'), 'canario sintético');
  symlinkSync(privateDirectory, join(directory, 'directory-link'));
  assert.throws(() => openDatabase(join(directory, 'directory-link', 'db.sqlite3')), /privado|permisos/i);
  assert.equal(statSync(privateDirectory).mode & 0o777, 0o700);
});

test('Usuarios: alias normalizado único, roles, límites y NOT NULL', t => {
  const db = memory(t);
  insertUser(db);
  for (const alias of ['ab', 'a'.repeat(31), 'Vecino', ' con_espacio', 'con espacio', 'álias', "x'--", 'vecino_1']) {
    rejected(db, () => insertUser(db, { ...user, id: `bad-${alias}`, alias }));
  }
  for (const [key, value] of [['role', 'root'], ['alias', null], ['role', null], ['password_hash', null], ['password_hash', ''], ['id', null]]) {
    rejected(db, () => insertUser(db, { ...user, id: 'bad', alias: 'nuevo', [key]: value }));
  }
  for (const alias of ['abc', 'a'.repeat(30), 'az_09-']) insertUser(db, { ...user, id: alias, alias, role: 'administrador' });
  rejected(db, () => db.prepare('INSERT INTO users (alias, password_hash, role, created_at) VALUES (?, ?, ?, ?)').run('otro', 'ficticio', 'ciudadano', null));
});

test('Reportes: límites, categorías, estados, claves foráneas y valores obligatorios', t => {
  const db = memory(t);
  insertUser(db);
  for (const [field, min, max] of [['title', 5, 70], ['zone', 2, 50], ['description', 10, 350]]) {
    for (const length of [min - 1, max + 1]) rejected(db, () => insertReport(db, { ...report, [field]: 'x'.repeat(length) }));
    rejected(db, () => insertReport(db, { ...report, [field]: ' '.repeat(min) }));
    for (const length of [min, max]) insertReport(db, { ...report, id: `${field}-${length}`, [field]: 'x'.repeat(length) });
  }
  for (const [field, value] of [['category', 'Desconocida'], ['status', 'Cerrado'], ['user_id', 'no-existe']]) rejected(db, () => insertReport(db, { ...report, [field]: value }));
  for (const field of Object.keys(report)) rejected(db, () => insertReport(db, { ...report, [field]: null }));
  for (const category of ['Alumbrado', 'Baches', 'Limpieza', 'Agua', 'Otro']) {
    for (const status of ['Pendiente', 'En seguimiento', 'Resuelto']) insertReport(db, { ...report, id: `${category}-${status}`, category, status });
  }
  rejected(db, () => db.prepare('DELETE FROM users WHERE id = ?').run('u1'));
  rejected(db, () => db.prepare('UPDATE reports SET created_at = ? WHERE id = ?').run(null, 'Agua-Pendiente'));
});

test('NUL no permite evadir ASCII ni los límites de longitud de SQLite', t => {
  const db = memory(t);
  rejected(db, () => insertUser(db, { ...user, alias: 'abc\u0000oculto' }));
  insertUser(db);
  for (const [field, min, max] of [['title', 5, 70], ['zone', 2, 50], ['description', 10, 350]]) {
    rejected(db, () => insertReport(db, { ...report, [field]: `${'x'.repeat(min)}\u0000${'x'.repeat(max)}` }));
  }
});

test('Una transacción inválida revierte también su escritura válida previa', t => {
  const db = memory(t);
  insertUser(db);
  rejected(db, () => db.transaction(() => {
    insertReport(db);
    insertReport(db, { ...report, id: 'r2', user_id: 'inexistente' });
  })());
});
