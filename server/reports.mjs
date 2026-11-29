import express from 'express';
import { randomUUID } from 'node:crypto';
import { CATEGORIES, STATUSES, validateReport, createReport, normalizeText } from '../js/core.mjs';
import { csrfPrecheck, requireCsrf, requireAuthentication, requireRole } from './security.mjs';

const columns = 'id, title, category, zone, description, status, created_at AS createdAt';
const order = ' ORDER BY created_at DESC, id DESC';
const invalid = res => res.status(400).json({ error: 'Datos inválidos.' });
function exactObject(value, keys) {
  return value !== null && typeof value === 'object' && !Array.isArray(value) && Object.keys(value).sort().join(',') === [...keys].sort().join(',');
}
function strictReport(req, res, next) {
  const body = req.body;
  if (!exactObject(body, ['title', 'category', 'zone', 'description', 'privacy']) ||
      !['title', 'category', 'zone', 'description'].every(key => typeof body[key] === 'string' && !body[key].includes('\u0000')) ||
      body.privacy !== true || !validateReport(body).valid) return invalid(res);
  next();
}
function queryValues(req, allowed) {
  const entries = new URL(req.originalUrl, 'http://local.invalid').searchParams;
  const values = Object.create(null);
  for (const [key, value] of entries) {
    if (!allowed.includes(key) || Object.hasOwn(values, key) || value.includes('\u0000')) throw new Error('query');
    values[key] = value;
  }
  return values;
}
function pagination(value, fallback) {
  if (value === undefined) return fallback;
  if (!/^[1-9][0-9]*$/.test(value) || !Number.isSafeInteger(Number(value))) throw new Error('page');
  return Number(value);
}
export function createReports({ db, config, middleware, limits }) {
  db.function('normalize_text', { deterministic: true }, normalizeText);
  const router = express.Router({ caseSensitive: true, strict: true });
  router.use((req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });
  const authenticate = requireAuthentication(db);
  const admin = requireRole('administrador');
  const read = [middleware, authenticate];
  const write = [csrfPrecheck(config.origin), middleware, requireCsrf, authenticate];
  const json = [
    (req, res, next) => req.is('application/json') ? next() : res.status(415).json({ error: 'Contenido no admitido.' }),
    express.json({ limit: 16384, strict: true })
  ];
  const noQuery = (req, res, next) => {
    try { queryValues(req, []); next(); } catch { invalid(res); }
  };
  router.get('/api/reports', ...read, (req, res) => {
    let filters; let page; let limit;
    try {
      filters = queryValues(req, ['query', 'category', 'status', 'page', 'limit']);
      page = pagination(filters.page, 1); limit = pagination(filters.limit, 20);
      if (limit > 50 || !Number.isSafeInteger(page * limit) || (filters.query?.length ?? 0) > 60 ||
          (filters.category !== undefined && ![...CATEGORIES, 'all'].includes(filters.category)) ||
          (filters.status !== undefined && ![...STATUSES, 'all'].includes(filters.status))) throw new Error('filters');
    } catch { return invalid(res); }
    const where = []; const params = [];
    if (filters.query) {
      where.push("instr(normalize_text(title || ' ' || description || ' ' || zone), normalize_text(?)) > 0");
      params.push(filters.query);
    }
    for (const key of ['category', 'status']) {
      if (filters[key] && filters[key] !== 'all') { where.push(`${key} = ?`); params.push(filters[key]); }
    }
    const clause = where.length ? ` WHERE ${where.join(' AND ')}` : '';
    const total = db.prepare(`SELECT count(*) AS total FROM reports${clause}`).get(...params).total;
    const items = db.prepare(`SELECT ${columns} FROM reports${clause}${order} LIMIT ? OFFSET ?`).all(...params, limit, (page - 1) * limit);
    res.json({ items, page, limit, total });
  });
  router.get('/api/reports/summary', ...read, noQuery, (req, res) => {
    const summary = db.prepare(`SELECT count(*) AS total,
      coalesce(sum(status = ?), 0) AS open,
      coalesce(sum(status = ?), 0) AS progress,
      coalesce(sum(status = ?), 0) AS resolved FROM reports`).get(...STATUSES);
    res.json(summary);
  });
  router.get('/api/reports/export', ...read, admin, noQuery, (req, res) => {
    const items = db.prepare(`SELECT ${columns} FROM reports${order}`).all();
    res.set('Content-Disposition', 'attachment; filename="pulsomx-reportes.json"').json(items);
  });
  router.post('/api/reports', ...write, noQuery, ...json, strictReport, limits.creation, (req, res) => {
    const report = createReport(req.body, new Date(config.now()), randomUUID());
    db.prepare('INSERT INTO reports (id,user_id,title,category,zone,description,status,created_at) VALUES (?,?,?,?,?,?,?,?)')
      .run(report.id, req.user.id, report.title, report.category, report.zone, report.description, report.status, report.createdAt);
    const { demo, ...publicReport } = report;
    res.status(201).json(publicReport);
  });
  router.patch('/api/reports/:id/status', ...write, admin, noQuery, ...json, (req, res) => {
    if (!exactObject(req.body, ['status']) || typeof req.body.status !== 'string' || !STATUSES.includes(req.body.status)) return invalid(res);
    const predecessor = { 'En seguimiento': 'Pendiente', Resuelto: 'En seguimiento' }[req.body.status];
    const changes = predecessor ? db.prepare('UPDATE reports SET status = ? WHERE id = ? AND status = ?').run(req.body.status, req.params.id, predecessor).changes : 0;
    const report = db.prepare(`SELECT ${columns} FROM reports WHERE id = ?`).get(req.params.id);
    if (!report) return res.status(404).json({ error: 'No encontrado.' });
    if (!changes) return res.status(409).json({ error: 'Transición no permitida.' });
    res.json(report);
  });
  return router;
}
