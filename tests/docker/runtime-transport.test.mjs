import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { runInNewContext } from 'node:vm';

const source = readFileSync('scripts/docker-runtime-check.mjs', 'utf8');
// Evaluate only the driver's request interface, never its Docker orchestration.
// Explicit delimiters fail closed if that interface moves; no Docker stub or retry.
const start = source.indexOf('function client() {');
const end = source.indexOf('\ntry {\n  compose(', start);
assert.ok(start !== -1 && end > start, 'Driver request interface delimiters');
const requestInterface = source.slice(start, end);

test('driver requests close connections while retaining cookie and CSRF across server recreation', async () => {
  const requests = [];
  const sockets = new Set();
  const server = createServer((req, res) => {
    requests.push({ connection: req.headers.connection, cookie: req.headers.cookie, csrf: req.headers['x-csrf-token'], method: req.method });
    sockets.add(req.socket);
    if (req.url === '/api/csrf') {
      res.setHeader('Set-Cookie', 'synthetic.sid=test-only; HttpOnly');
      res.end(JSON.stringify({ token: 'synthetic-test-token' }));
    } else res.end('{"ok":true}');
  });
  let factory;
  try {
    server.listen(0, '127.0.0.1'); await once(server, 'listening');
    const origin = `http://127.0.0.1:${server.address().port}`;
    factory = runInNewContext(`${requestInterface}\nclient`, { fetch, AbortSignal, origin });
    const api = factory();
    assert.equal((await api('/api/csrf')).status, 200);
    // Retain the same client closure, but close the old listener and connections.
    await new Promise(done => server.close(done));
    server.listen(Number(new URL(origin).port), '127.0.0.1'); await once(server, 'listening');
    assert.equal((await api('/api/auth/me')).status, 200);
    assert.equal((await api('/api/reports', { method: 'POST', csrf: true, body: { synthetic: true } })).status, 200);
    assert.equal((await api('/api/reports/test/status', { method: 'PATCH', csrf: true, body: { synthetic: true } })).status, 200);
    assert.deepEqual(requests.map(r => r.connection), ['close', 'close', 'close', 'close']);
    assert.equal(sockets.size, 4, 'Each request uses a fresh socket');
    assert.equal(requests.length, 4, 'No hidden mutation retries');
    for (const r of requests.slice(1)) assert.equal(r.cookie, 'synthetic.sid=test-only');
    for (const r of requests.slice(2)) assert.equal(r.csrf, 'synthetic-test-token');
  } finally { server.closeAllConnections(); await new Promise(done => server.close(done)); }
});

test('driver never retries failed POST or PATCH requests', async () => {
  for (const method of ['POST', 'PATCH']) {
    let calls = 0;
    const api = runInNewContext(`${requestInterface}\nclient()`, { origin: 'http://127.0.0.1:3001', AbortSignal, fetch: async () => { calls++; throw new TypeError('synthetic transport failure'); } });
    await assert.rejects(api('/api/reports', { method, body: { synthetic: true } }), /synthetic transport failure/);
    assert.equal(calls, 1);
  }
});

test('failure diagnostics retain only controlled stage and known transport code', () => {
  const begin = source.indexOf('function failureDetails(');
  const finish = source.indexOf('\nfunction docker(', begin);
  assert.ok(begin !== -1 && finish > begin, 'Safe diagnostic formatter present');
  const details = runInNewContext(`${source.slice(begin, finish)}\nfailureDetails`);
  const known = details({ message: 'do-not-record-body', cause: { code: 'UND_ERR_SOCKET', socket: { cookie: 'do-not-record-cookie' } } }, 'persistence-session');
  assert.equal(JSON.stringify(known), '{"stage":"persistence-session","causeCode":"UND_ERR_SOCKET"}');
  const unknown = details({ message: 'do-not-record-password', cause: { code: 'do-not-record-secret' } }, 'persistence-report');
  assert.equal(JSON.stringify(unknown), '{"stage":"persistence-report","causeCode":"UNCLASSIFIED"}');
  assert.match(source, /summary\.failureDetails = failureDetails\(error, summary\.stage\)/);
  assert.doesNotMatch(source, /summary\.failure = error\.message/);
});
