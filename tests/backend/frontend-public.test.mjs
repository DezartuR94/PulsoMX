import test from 'node:test';
import assert from 'node:assert/strict';
import { request } from 'node:http';
import { once } from 'node:events';
import { readFileSync } from 'node:fs';
import { createApp } from '../../server/app.mjs';
import { openDatabase } from '../../server/db.mjs';
async function fixture(t) {
  const db = openDatabase(':memory:');
  const server = createApp({ db }).listen(0, '127.0.0.1'); await once(server, 'listening');
  t.after(async () => { await new Promise(done => { server.close(done); server.closeIdleConnections(); }); db.close(); });
  return (path, method = 'GET') => new Promise((resolve, reject) => {
    const req = request({ host: '127.0.0.1', port: server.address().port, path, method }, response => {
      const chunks = []; response.on('data', c => chunks.push(c)); response.on('end', () => resolve({ status: response.statusCode, body: Buffer.concat(chunks).toString(), cookie: response.headers['set-cookie'] }));
    }); req.on('error', reject); req.end();
  });
}
test('S7/S11 públicos nuevos exactos sin sesión ni cookies', async t => {
  const call = await fixture(t);
  for (const path of ['/login.html', '/js/login.js', '/js/api.mjs', '/js/theme.mjs', '/js/report-age.mjs']) {
    const response = await call(path);
    assert.equal(response.status, 200, path); assert.equal(response.cookie, undefined);
    assert.equal(response.body, readFileSync(path.slice(1), 'utf8'));
  }
});
test('S7 rechaza métodos, codificación, case, barras y archivos privados; health preservado', async t => {
  const call = await fixture(t);
  for (const path of ['/login.html', '/js/login.js', '/js/api.mjs', '/js/theme.mjs', '/js/report-age.mjs']) {
    const variants = [path.toUpperCase(), path + '/', '/' + path, path.replace(/\/(\w)/, (_, letter) => '/%' + letter.charCodeAt(0).toString(16)), path + '/extra'];
    for (const variant of variants) assert.deepEqual(await call(variant), { status: 404, body: '{"error":"No encontrado."}', cookie: undefined });
    for (const method of ['HEAD', 'POST', 'PUT', 'PATCH', 'DELETE']) {
      const response = await call(path, method); assert.equal(response.status, 404); assert.equal(response.cookie, undefined);
      assert.equal(response.body, method === 'HEAD' ? '' : '{"error":"No encontrado."}');
    }
  }
  for (const path of ['/server/private/pulsomx.sqlite3', '/.env', '/package.json', '/node_modules/playwright/package.json', '/evidence/actividad-2/frontend/baseline/manifest.json', '/tests/frontend/browser.test.mjs', '/js/../package.json', '/js/%2e%2e/package.json', '/js/', '/js', '/tests/backend/report-age.test.mjs']) {
    assert.deepEqual(await call(path), { status: 404, body: '{"error":"No encontrado."}', cookie: undefined });
  }
  assert.deepEqual(await call('/api/health'), { status: 200, body: '{"status":"ok"}', cookie: undefined });
  assert.deepEqual(await call('/js/core.mjs'), { status: 200, body: readFileSync('js/core.mjs', 'utf8'), cookie: undefined });
});
