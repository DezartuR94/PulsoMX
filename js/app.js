import { CATEGORIES, STATUSES, nextStatus, validateReport } from './core.mjs';
import { request, csrf } from './api.mjs';
import { setupTheme } from './theme.mjs';
import { registrationAge, registrationDate } from './report-age.mjs';
setupTheme();
const $ = selector => document.querySelector(selector);
const elements = {
  list: $('#reports-list'), empty: $('#empty-state'), count: $('#results-count'), search: $('#search-input'),
  category: $('#category-filter'), status: $('#status-filter'), form: $('#report-form'),
  message: $('#app-status'), formStatus: $('#form-status'), size: $('#page-size')
};
let user;
let page = 1;
let generation = 0;
let creating = false;
let redirecting = false;
function fail(error, target = elements.message) {
  if (error.status === 401) {
    redirecting = true; generation++;
    $('#contenido').hidden = true; elements.list.replaceChildren();
    $('#session-controls').hidden = true;
    location.replace('/login.html');
  } else { target.textContent = error.message; }
}
function makeElement(tag, value, className) {
  const node = document.createElement(tag);
  if (value !== undefined) node.textContent = value;
  if (className) node.className = className;
  return node;
}
function buildCard(report) {
  const card = makeElement('article', undefined, 'report-card');
  const header = makeElement('div', undefined, 'report-card-header');
  header.append(makeElement('h3', report.title), makeElement('span', report.status, `status status-${report.status.toLowerCase().replaceAll(' ', '-')}`));
  const meta = makeElement('div', undefined, 'report-meta');
  const date = registrationDate(report.createdAt);
  meta.append(makeElement('span', report.category), makeElement('span', report.zone), makeElement('span', date ? new Intl.DateTimeFormat('es-MX', { dateStyle: 'medium' }).format(date) : 'Fecha no disponible'));
  const age = makeElement('span', undefined, 'report-age');
  age.dataset.createdAt = typeof report.createdAt === 'string' ? report.createdAt : '';
  updateAge(age);
  meta.append(age);
  const actions = makeElement('div', undefined, 'report-actions');
  actions.append(makeElement('span', `Folio ${report.id.slice(0, 8)}`));
  if (user.role === 'administrador' && report.status !== 'Resuelto') {
    const button = makeElement('button', report.status === 'Pendiente' ? 'Iniciar seguimiento' : 'Marcar resuelto', 'small-button');
    button.type = 'button';
    button.addEventListener('click', async () => {
      button.disabled = true;
      try {
        await request(`/api/reports/${encodeURIComponent(report.id)}/status`, { method: 'PATCH', body: { status: nextStatus(report.status) } });
        await load();
      } catch (error) { fail(error); }
      finally { button.disabled = false; }
    });
    actions.append(button);
  }
  card.append(header, meta, makeElement('p', report.description, 'report-description'), actions);
  return card;
}
function updateAge(node) {
  node.textContent = `Antigüedad del registro: ${registrationAge(node.dataset.createdAt, new Date())}`;
}
function refreshAges() { elements.list.querySelectorAll('.report-age').forEach(updateAge); }
let ageTimer;
function watchAges() {
  clearInterval(ageTimer);
  refreshAges();
  ageTimer = setInterval(refreshAges, 60000);
}
window.addEventListener('focus', refreshAges);
document.addEventListener('visibilitychange', () => { if (!document.hidden) refreshAges(); });
window.addEventListener('pagehide', () => clearInterval(ageTimer));
window.addEventListener('pageshow', watchAges);
watchAges();

async function load() {
  const version = ++generation;
  const params = new URLSearchParams({ query: elements.search.value, category: elements.category.value, status: elements.status.value, page: String(page), limit: elements.size.value });
  elements.message.textContent = 'Cargando reportes…';
  try {
    const [result, summary] = await Promise.all([request(`/api/reports?${params}`), request('/api/reports/summary')]);
    if (version !== generation || redirecting) return;
    // Defensa de presentación: las categorías y los estados deben pertenecer al core compartido.
    const items = result.items.filter(item => CATEGORIES.includes(item.category) && STATUSES.includes(item.status));
    elements.list.replaceChildren(...items.map(buildCard));
    elements.empty.hidden = items.length !== 0;
    elements.count.textContent = `${result.total} ${result.total === 1 ? 'reporte encontrado' : 'reportes encontrados'}`;
    const pages = Math.max(1, Math.ceil(result.total / result.limit));
    $('#page-info').textContent = `Página ${result.page} de ${pages}`;
    $('#previous-page').disabled = page <= 1;
    $('#next-page').disabled = page >= pages;
    for (const key of ['total', 'open', 'progress', 'resolved']) $(`#stat-${key}`).textContent = String(summary[key]);
    elements.message.textContent = '';
  } catch (error) { if (version === generation) fail(error); }
}
elements.form.addEventListener('submit', async event => {
  event.preventDefault(); if (creating || !user || redirecting) return;
  const values = Object.fromEntries(new FormData(elements.form));
  values.privacy = $('#privacy-check').checked;
  const validation = validateReport(values);
  document.querySelectorAll('.field-error').forEach(node => { node.textContent = validation.errors[node.dataset.errorFor] ?? ''; });
  if (!validation.valid) { elements.formStatus.textContent = 'Revisa los campos marcados.'; return; }
  creating = true;
  const button = elements.form.querySelector('button[type=submit]'); button.disabled = true;
  try {
    await request('/api/reports', { method: 'POST', body: values });
    elements.form.reset(); $('#description-count').textContent = '0';
    elements.formStatus.textContent = 'Reporte guardado en el servidor.';
    page = 1; await load();
  } catch (error) { fail(error, elements.formStatus); }
  finally { creating = false; button.disabled = false; }
});
[elements.search, elements.category, elements.status, elements.size].forEach(control => control.addEventListener('input', () => { page = 1; void load(); }));
$('#previous-page').addEventListener('click', () => { if (page > 1) { page--; void load(); } });
$('#next-page').addEventListener('click', () => { page++; void load(); });
$('#description').addEventListener('input', () => { $('#description-count').textContent = String($('#description').value.length); });
$('#export-button').addEventListener('click', async event => {
  const button = event.currentTarget; button.disabled = true;
  try {
    const blob = await request('/api/reports/export', { download: true });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a'); link.href = url; link.download = 'pulsomx-reportes.json';
    link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  } catch (error) { fail(error); }
  finally { button.disabled = false; }
});
$('#logout-button').addEventListener('click', async event => {
  const button = event.currentTarget; button.disabled = true;
  try { await request('/api/auth/logout', { method: 'POST' }); location.replace('/login.html'); }
  catch (error) { fail(error); button.disabled = false; }
});
async function start() {
  try {
    user = await request('/api/auth/me');
    await csrf(); // Cada documento obtiene su propio token actual, independiente del login.
    $('#session-role').textContent = user.role;
    $('#session-controls').hidden = false;
    $('#export-button').hidden = user.role !== 'administrador';
    $('#contenido').hidden = false;
    await load();
  } catch (error) { fail(error, $('#startup-status')); }
}
void start();
