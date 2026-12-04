import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { launchBrowser } from '../../scripts/test-frontend-browser.mjs';
import { fixture, ready, text, valid, fillReport, state } from './support.mjs';
let browser;
before(async () => { browser = await launchBrowser(); console.log(`Navegador real ${browser.version()}; sandbox habilitado.`); });
after(async () => { await browser?.close(); });

test('antigüedad de registro: ejemplos, resuelto, fecha original y móvil sin mutación', async t => {
  const f = await fixture(t, browser);
  const reports = await f.seed(Array.from({ length: 7 }, (_, i) => ({ ...valid, title: `Reporte ficticio ${i}` })));
  const before = await state(f);
  await f.page.clock.install({ time: new Date('2026-12-04T17:00:00Z') });
  const dates = ['2026-12-04T10:00:00Z', '2026-12-03T10:00:00Z', '2026-11-29T10:00:00Z', '2026-11-29T10:00:00Z', null, '2026-02-30T10:00:00Z', '2026-12-04T18:00:00Z'];
  await f.page.route('**/api/reports?*', async route => {
    const response = await route.fetch(); const body = await response.json();
    body.items = reports.map((r, i) => ({ ...r, createdAt: dates[i], status: i === 3 ? 'Resuelto' : r.status }));
    await route.fulfill({ response, json: body });
  });
  await f.page.goto(f.base); await ready(f.page);
  await text(f.page, '.report-age', 'Registrado hoy');
  const cards = f.page.locator('.report-card');
  const labels = ['Registrado hoy', 'Hace 1 día', 'Hace 5 días', 'Hace 5 días', 'Fecha de registro no disponible', 'Fecha de registro no disponible', 'Fecha de registro futura'];
  for (let i = 0; i < labels.length; i++) {
    assert.equal(await cards.nth(i).locator('.report-age').innerText(), `Antigüedad del registro: ${labels[i]}`);
    assert.equal(await cards.nth(i).locator('.status').innerText(), i === 3 ? 'Resuelto' : 'Pendiente');
  }
  const originalDate = await f.page.evaluate(value => new Intl.DateTimeFormat('es-MX', { dateStyle: 'medium' }).format(new Date(value)), dates[0]);
  assert.equal(await cards.first().locator('.report-meta span').nth(2).innerText(), originalDate);
  assert.equal(await cards.nth(3).locator('.report-actions button').count(), 0);
  assert.doesNotMatch(await cards.nth(3).innerText(), /abierto|pendiente|prioridad/i);
  for (const width of [1280, 390, 320]) {
    await f.page.setViewportSize({ width, height: 900 });
    assert.ok(await f.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    assert.ok(await f.page.locator('.report-age').evaluateAll(nodes => nodes.every(n => {
      const r = n.getBoundingClientRect(); const s = getComputedStyle(n);
      return r.left >= 0 && r.right <= innerWidth && n.scrollWidth <= n.clientWidth + 1 && s.visibility === 'visible' && s.display !== 'none';
    })));
  }
  assert.deepEqual(await state(f), before);
});

test('antigüedad cambia en navegador al cruzar medianoche DST sin consultar API', async t => {
  const f = await fixture(t, { newContext: options => browser.newContext({ ...options, timezoneId: 'America/New_York' }) });
  const [report] = await f.seed(); const before = await state(f);
  await f.page.clock.install({ time: new Date('2026-03-08T23:59:30-04:00') });
  await f.page.route('**/api/reports?*', async route => {
    const response = await route.fetch(); const body = await response.json();
    body.items = [{ ...report, createdAt: '2026-03-08T00:30:00-05:00' }];
    await route.fulfill({ response, json: body });
  });
  await f.page.goto(f.base); await ready(f.page);
  await text(f.page, '.report-age', 'Registrado hoy');
  let requests = 0; f.page.on('request', r => { if (new URL(r.url()).pathname.startsWith('/api/')) requests++; });
  await f.page.clock.runFor(61000);
  await text(f.page, '.report-age', 'Hace 1 día');
  assert.equal(await f.page.locator('.status').innerText(), 'Pendiente');
  assert.equal(requests, 0); assert.deepEqual(await state(f), before);
});

test('S3 anónimo redirigido antes de mostrar reportes', async t => {
  const f = await fixture(t, browser);
  await f.page.goto(f.base);
  await f.page.waitForURL('**/login.html');
  assert.equal(await f.page.locator('.report-card').count(), 0);
  assert.equal((await f.api('/api/reports')).status, 401);
});

test('S3 login erróneo/correcto, formulario seguro y CSRF renovado antes de redirigir', async t => {
  const f = await fixture(t, browser); const events = [];
  f.page.on('response', response => { if (response.url().startsWith(f.base + '/api/')) events.push({ path: new URL(response.url()).pathname, status: response.status() }); });
  await f.page.goto(f.base + '/login.html');
  await f.page.locator('#alias').fill(f.accounts.ciudadano.alias);
  await f.page.locator('#password').fill('incorrecta ficticia larga');
  await f.page.locator('#login-form').evaluate(form => form.requestSubmit());
  await text(f.page, '#login-status', 'Credenciales inválidas.');
  assert.equal((await f.api('/api/auth/me')).status, 401);
  const prior = (await f.api('/api/csrf')).data.token;
  await f.page.locator('#password').fill(f.accounts.ciudadano.password);
  await f.page.locator('#login-button').click();
  await f.page.waitForURL(f.base + '/'); await ready(f.page);
  const lastLogin = events.findLastIndex(e => e.path === '/api/auth/login' && e.status === 200);
  assert.ok(lastLogin >= 0);
  assert.equal(events[lastLogin + 1]?.path, '/api/csrf');
  assert.equal(events[lastLogin + 1]?.status, 200);
  const current = (await f.api('/api/csrf')).data.token;
  assert.ok(prior !== current, 'CSRF anterior invalidado sin imprimir valores');
  assert.equal((await f.api('/api/reports', { method: 'POST', token: prior, body: valid })).status, 403);
  assert.equal((await f.api('/api/reports')).data.total, 0);
  assert.ok((await f.context.cookies()).every(cookie => cookie.httpOnly));
});

test('S4 ciudadano crea por API, resumen y persistencia al recargar sin restablecimiento', async t => {
  const f = await fixture(t, browser); await f.login();
  await f.page.goto(f.base); await ready(f.page);
  await text(f.page, '#session-role', 'ciudadano');
  assert.equal(await f.page.locator('#reset-button').count(), 0);
  assert.equal(await f.page.locator('#export-button').isVisible(), false);
  await fillReport(f.page); await f.page.locator('#report-form button[type=submit]').click();
  await text(f.page, '#form-status', 'Reporte guardado');
  await text(f.page, '.report-card h3', valid.title);
  await text(f.page, '#stat-total', '1'); await text(f.page, '#stat-open', '1');
  assert.equal((await f.api('/api/reports')).data.total, 1);
  await f.page.reload(); await text(f.page, '.report-card h3', valid.title);
  assert.equal(await f.page.locator('.report-actions button').count(), 0);
});

test('S4 búsqueda normalizada, filtros, paginación y límites públicos vigentes', async t => {
  const f = await fixture(t, browser);
  await f.seed([valid, { ...valid, title: 'Iluminación pública' }, { ...valid, title: 'Bache ficticio', category: 'Baches' }, { ...valid, title: 'Agua ficticia', category: 'Agua' }]);
  await f.login(); await f.page.goto(f.base); await ready(f.page);
  await f.page.locator('#page-size').selectOption('2');
  await text(f.page, '#page-info', 'Página 1 de 2');
  assert.equal(await f.page.locator('.report-card').count(), 2);
  await f.page.locator('#next-page').click(); await text(f.page, '#page-info', 'Página 2 de 2');
  assert.equal(await f.page.locator('#next-page').isDisabled(), true);
  await f.page.locator('#previous-page').click(); await text(f.page, '#page-info', 'Página 1 de 2');
  await f.page.locator('#page-size').selectOption('50'); await text(f.page, '#page-info', 'Página 1 de 1');
  assert.equal(await f.page.locator('.report-card').count(), 4);
  await f.page.locator('#search-input').fill('iluminacion'); await text(f.page, '#results-count', '1 reporte encontrado');
  await text(f.page, '.report-card h3', 'Iluminación pública');
  await f.page.locator('#search-input').fill(''); await f.page.locator('#category-filter').selectOption('Baches');
  await text(f.page, '.report-card h3', 'Bache ficticio');
  await f.page.locator('#status-filter').selectOption('Resuelto'); await f.page.waitForSelector('#empty-state', { state: 'visible' });
  await text(f.page, '#stat-total', '4');
});

test('S5 administrador avanza estados y descarga DTO mínimos', async t => {
  const f = await fixture(t, browser); await f.seed();
  await f.page.goto(f.base); await ready(f.page);
  await f.page.getByRole('button', { name: 'Iniciar seguimiento', exact: true }).click();
  await text(f.page, '.status', 'En seguimiento');
  await f.page.getByRole('button', { name: 'Marcar resuelto', exact: true }).click();
  await text(f.page, '.status', 'Resuelto');
  assert.equal(await f.page.locator('.report-actions button').count(), 0);
  const downloadEvent = f.page.waitForEvent('download');
  await f.page.locator('#export-button').click(); const download = await downloadEvent;
  assert.equal(download.suggestedFilename(), 'pulsomx-reportes.json');
  const chunks = []; for await (const chunk of await download.createReadStream()) chunks.push(chunk);
  const items = JSON.parse(Buffer.concat(chunks).toString());
  assert.equal(items.length, 1); assert.equal(items[0].status, 'Resuelto');
  assert.deepEqual(Object.keys(items[0]).sort(), ['id', 'title', 'category', 'zone', 'description', 'status', 'createdAt'].sort());
  await text(f.page, '#stat-resolved', '1');
});

test('S5 ciudadano sin controles: PATCH/export 403 y CSRF rechazado sin mutación', async t => {
  const f = await fixture(t, browser); const [report] = await f.seed(); const token = await f.login();
  await f.page.goto(f.base); await ready(f.page);
  assert.equal(await f.page.locator('.report-actions button').count(), 0);
  assert.equal(await f.page.locator('#export-button').isVisible(), false);
  const before = await state(f);
  const patch = await f.api(`/api/reports/${report.id}/status`, { method: 'PATCH', token, body: { status: 'En seguimiento' } });
  assert.deepEqual(patch, { status: 403, data: { error: 'Permiso denegado.' } });
  assert.deepEqual(await f.api('/api/reports/export'), { status: 403, data: { error: 'Permiso denegado.' } });
  assert.deepEqual(await f.api('/api/reports', { method: 'POST', token: 'inválido', body: valid }), { status: 403, data: { error: 'Solicitud no permitida.' } });
  assert.deepEqual(await state(f), before);
});

test('S3 logout invalida cookie previa y no permite leer reportes', async t => {
  const f = await fixture(t, browser); await f.login(); await f.page.goto(f.base); await ready(f.page);
  const cookie = (await f.context.cookies()).map(c => `${c.name}=${c.value}`).join('; ');
  await f.page.locator('#logout-button').click(); await f.page.waitForURL('**/login.html');
  for (const path of ['/api/auth/me', '/api/reports']) {
    const response = await fetch(f.base + path, { headers: { Cookie: cookie } });
    assert.equal(response.status, 401); assert.equal(await response.text(), '{"error":"Autenticación requerida."}');
  }
});

test('S3 expiración real por reloj del servidor redirige y oculta datos', async t => {
  const f = await fixture(t, browser); await f.seed(); await f.login();
  await f.page.goto(f.base); await ready(f.page); await text(f.page, '.report-card h3', valid.title);
  f.advance(30 * 60 * 1000);
  await f.page.locator('#search-input').fill('Luminaria');
  await f.page.waitForURL('**/login.html');
  assert.equal((await f.api('/api/auth/me')).status, 401);
  assert.equal((await f.api('/api/reports')).status, 401);
  await text(f.page, '#login-status', 'sesión');
  assert.equal(await f.page.locator('.report-card').count(), 0);
});

test('S6 errores HTTP/red comprensibles y escritura sin reintento ni mutación', async t => {
  const f = await fixture(t, browser); await f.login(); await f.page.goto(f.base); await ready(f.page);
  const expected = [[400, 'Revisa los datos'], [403, 'permiso'], [409, 'cambió'], [429, 'Demasiadas solicitudes'], [500, 'servidor']];
  const before = await state(f);
  for (const [status, message] of expected) {
    let calls = 0;
    await f.page.route('**/api/reports', route => { calls++; return route.fulfill({ status, contentType: 'application/json', headers: { 'Retry-After': '1' }, body: '{"error":"Error ficticio."}' }); });
    await fillReport(f.page); await f.page.locator('#report-form button[type=submit]').click();
    await text(f.page, '#form-status', message);
    assert.equal(calls, 1); assert.deepEqual(await state(f), before);
    await f.page.unroute('**/api/reports');
  }
  let calls = 0;
  await f.page.route('**/api/reports', route => { calls++; return route.abort('failed'); });
  await f.page.locator('#report-form button[type=submit]').click(); await text(f.page, '#form-status', 'conexión');
  assert.equal(calls, 1); assert.deepEqual(await state(f), before);
});

test('S6 validación conserva datos y no envía una creación inválida', async t => {
  const f = await fixture(t, browser); await f.login(); await f.page.goto(f.base); await ready(f.page);
  let posts = 0; f.page.on('request', r => { if (r.method() === 'POST' && new URL(r.url()).pathname === '/api/reports') posts++; });
  const before = await state(f);
  await f.page.locator('#report-form button[type=submit]').click();
  await text(f.page, '#form-status', 'Revisa los campos');
  assert.equal(posts, 0); assert.deepEqual(await state(f), before);
});

test('S6 XSS literal sin elementos ejecutables, también tras recargar', async t => {
  const f = await fixture(t, browser); await f.login();
  await f.page.addInitScript(() => { window.__xss = 0; });
  const payload = '<img src=x onerror="window.__xss=1">';
  await f.page.goto(f.base); await ready(f.page); await fillReport(f.page, { ...valid, title: payload, description: payload });
  await f.page.locator('#report-form button[type=submit]').click();
  for (let i = 0; i < 2; i++) {
    await text(f.page, '.report-card h3', payload);
    assert.equal(await f.page.locator('.report-card img, .report-card script, .report-card [onerror]').count(), 0);
    assert.equal(await f.page.evaluate(() => window.__xss), 0);
    assert.equal(await f.page.locator('.report-description').textContent(), payload);
    if (i === 0) await f.page.reload();
  }
});

test('S4/S6 escritorio/móvil, tema persistente y legacy intacto sin credenciales en almacenamiento', async t => {
  const f = await fixture(t, browser); await f.seed(); await f.login();
  await f.page.addInitScript(() => {
    localStorage.setItem('pulsomx-reports-v1', 'legacy-sintético-intacto');
    window.__legacyReads = 0;
    const get = Storage.prototype.getItem;
    Storage.prototype.getItem = function(key) {
      if (key === 'pulsomx-reports-v1') window.__legacyReads++;
      return get.call(this, key);
    };
  });
  await f.page.goto(f.base); await ready(f.page); await text(f.page, '.report-card h3', valid.title);
  await f.page.locator('#theme-toggle').click(); await f.page.reload(); await ready(f.page);
  assert.equal(await f.page.locator('body').evaluate(n => n.classList.contains('dark')), true);
  assert.deepEqual(await f.page.evaluate(() => ({ ...localStorage })), { 'pulsomx-reports-v1': 'legacy-sintético-intacto', 'pulsomx-theme': 'dark' });
  assert.deepEqual(await f.page.evaluate(() => ({ ...sessionStorage })), {});
  assert.equal(await f.page.evaluate(() => window.__legacyReads), 0);
  mkdirSync('evidence/actividad-2/lanzamiento/regression-screenshots', { recursive: true });
  for (const [label, width, height] of [['desktop', 1280, 900], ['mobile', 390, 844]]) {
    await f.page.setViewportSize({ width, height });
    assert.ok(await f.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await f.page.screenshot({ path: `evidence/actividad-2/lanzamiento/regression-screenshots/${label}-dark.png` });
  }
  await f.page.locator('#theme-toggle').click(); await f.page.reload(); await ready(f.page);
  assert.equal(await f.page.locator('body').evaluate(n => n.classList.contains('dark')), false);
  assert.equal(await f.page.evaluate(() => localStorage.getItem('pulsomx-reports-v1')), 'legacy-sintético-intacto');
});

test('S2 lanzamiento móvil: título70 y zona50 sin espacios caben sin recortar texto', async t => {
  const phase = process.env.PULSOMX_LAUNCH_EVIDENCE;
  if (phase !== undefined && !['before', 'after'].includes(phase)) throw new Error('Fase de evidencia no válida.');
  if (phase && ['json', 'png'].some(ext => existsSync(`evidence/actividad-2/lanzamiento/mobile-${phase}.${ext}`))) {
    throw new Error('La evidencia de esta fase ya existe; no se sobrescribe.');
  }
  const f = await fixture(t, { newContext: options => browser.newContext({
    ...options, viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true
  }) });
  const input = { ...valid, title: 'T'.repeat(70), zone: 'Z'.repeat(50) };
  await f.login(); await f.page.goto(f.base); await ready(f.page);
  await fillReport(f.page, input);
  await f.page.locator('#report-form button[type=submit]').click();
  await text(f.page, '#form-status', 'Reporte guardado');
  await text(f.page, '.report-card h3', input.title);
  const stored = (await f.api('/api/reports')).data;
  assert.equal(stored.total, 1);
  assert.equal(stored.items[0].title, input.title);
  assert.equal(stored.items[0].zone, input.zone);
  await text(f.page, '#stat-total', '1');
  await f.page.locator('#reportes').evaluate(node => window.scrollTo({ top: node.offsetTop, behavior: 'instant' }));
  const metrics = await f.page.evaluate(() => {
    const box = node => {
      const rect = node.getBoundingClientRect(); const style = getComputedStyle(node);
      return { left: rect.left, right: rect.right, width: rect.width, clientWidth: node.clientWidth,
        scrollWidth: node.scrollWidth, overflowX: style.overflowX, overflowWrap: style.overflowWrap,
        minWidth: style.minWidth, textOverflow: style.textOverflow };
    };
    const card = document.querySelector('.report-card');
    const texts = [...card.querySelectorAll('h3, .report-meta span, .report-description, .status, .report-actions span')].map(node => {
      const range = document.createRange(); range.selectNodeContents(node);
      const rects = [...range.getClientRects()].map(r => ({ left: r.left, right: r.right, width: r.width }));
      let visible = true;
      for (let ancestor = node; ancestor; ancestor = ancestor.parentElement) {
        const style = getComputedStyle(ancestor);
        if (['hidden', 'clip'].includes(style.overflowX) || style.textOverflow === 'ellipsis' || style.display === 'none' || style.visibility === 'hidden') visible = false;
      }
      return { text: node.textContent, ...box(node), rects, notClippedOrHidden: visible };
    });
    return { simulation: 'Chrome mobile emulation; no physical device or real participants',
      viewport: { width: innerWidth, height: innerHeight, clientWidth: document.documentElement.clientWidth,
        visualWidth: visualViewport.width, screenWidth: screen.width, touchPoints: navigator.maxTouchPoints },
      documentWidth: document.documentElement.scrollWidth, grid: box(document.querySelector('.reports-grid')),
      card: box(card), texts };
  });
  if (phase) {
    const directory = 'evidence/actividad-2/lanzamiento';
    mkdirSync(directory, { recursive: true });
    writeFileSync(`${directory}/mobile-${phase}.json`, JSON.stringify({ input, ...metrics }, null, 2) + '\n', { flag: 'wx' });
    await f.page.screenshot({ path: `${directory}/mobile-${phase}.png` });
  }
  assert.equal(await f.page.locator('.report-card h3').textContent(), input.title);
  assert.equal(await f.page.locator('.report-meta span').nth(1).textContent(), input.zone);
  assert.equal(metrics.viewport.clientWidth, 390);
  assert.ok(metrics.documentWidth <= 390, `document width ${metrics.documentWidth} exceeds viewport 390`);
  assert.ok(metrics.card.left >= 0 && metrics.card.right <= 390, 'card fits viewport');
  for (const item of metrics.texts) {
    assert.ok(item.notClippedOrHidden, 'report text is not clipped or hidden');
    assert.ok(item.scrollWidth <= item.clientWidth + 1, 'text fits its box');
    assert.ok(item.rects.every(r => r.left >= 0 && r.right <= 390 && r.left >= metrics.card.left && r.right <= metrics.card.right), 'all text lines fit card and viewport');
  }
});

test('S4 respuestas antiguas de filtros no reemplazan la consulta nueva', async t => {
  const f = await fixture(t, browser);
  await f.seed([{ ...valid, title: 'Primero ficticio' }, { ...valid, title: 'Segundo ficticio' }]);
  await f.login(); await f.page.goto(f.base); await ready(f.page);
  let oldStarted; const started = new Promise(resolve => { oldStarted = resolve; });
  await f.page.route('**/api/reports?*', async route => {
    const query = new URL(route.request().url()).searchParams.get('query');
    if (query === 'Primero') {
      const response = await route.fetch(); oldStarted();
      await new Promise(resolve => setTimeout(resolve, 300));
      try { await route.fulfill({ response }); } catch { /* Cancelación de la consulta anterior también es válida. */ }
    } else await route.continue();
  });
  await f.page.locator('#search-input').fill('Primero'); await started;
  await f.page.locator('#search-input').fill('Segundo'); await text(f.page, '.report-card h3', 'Segundo ficticio');
  await new Promise(resolve => setTimeout(resolve, 400));
  assert.equal(await f.page.locator('.report-card h3').textContent(), 'Segundo ficticio');
});

test('S7 suplementaria browser: health público y archivos privados inaccesibles', async t => {
  const f = await fixture(t, browser); await f.login(); await f.page.goto(f.base); await ready(f.page);
  const results = await f.page.evaluate(async () => {
    const items = [];
    for (const path of ['/api/health', '/server/private/pulsomx.sqlite3', '/.env', '/package.json', '/evidence/actividad-2/frontend/baseline/manifest.json']) {
      const response = await fetch(path); items.push({ status: response.status, body: await response.text() });
    }
    return items;
  });
  assert.deepEqual(results[0], { status: 200, body: '{"status":"ok"}' });
  for (const result of results.slice(1)) assert.deepEqual(result, { status: 404, body: '{"error":"No encontrado."}' });
});

test('S3 fallo de red en login no causa bucle de redirección', async t => {
  const f = await fixture(t, browser);
  await f.page.route('**/api/csrf', route => route.abort('failed'));
  await f.page.goto(f.base + '/login.html');
  await f.page.locator('#alias').fill(f.accounts.ciudadano.alias);
  await f.page.locator('#password').fill(f.accounts.ciudadano.password);
  await f.page.locator('#login-button').click(); await text(f.page, '#login-status', 'conexión');
  assert.equal(f.page.url(), f.base + '/login.html');
});
