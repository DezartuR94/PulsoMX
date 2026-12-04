import express from 'express';
import helmet from 'helmet';
import { createAuth } from './auth.mjs';
import { factoryAuthConfig } from './auth-config.mjs';
import { createReports } from './reports.mjs';
import { reportLimits } from './report-limits.mjs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const projectRoot = fileURLToPath(new URL('../', import.meta.url));
const publicFiles = new Map([
  ['/', 'index.html'], ['/index.html', 'index.html'],
  ['/css/styles.css', 'css/styles.css'],
  ['/js/app.js', 'js/app.js'], ['/js/core.mjs', 'js/core.mjs'],
  ['/js/report-age.mjs', 'js/report-age.mjs'],
  ['/login.html', 'login.html'], ['/js/login.js', 'js/login.js'],
  ['/js/api.mjs', 'js/api.mjs'], ['/js/theme.mjs', 'js/theme.mjs']
]);

export function createApp({ db, publicRoot = projectRoot, auth }) {
  const app = express();
  const config = factoryAuthConfig(auth);
  app.disable('x-powered-by');
  app.use(helmet({
    strictTransportSecurity: config.secure ? undefined : false,
    contentSecurityPolicy: { directives: { 'upgrade-insecure-requests': config.secure ? [] : null } }
  }));
  const limits = reportLimits(config);
  app.use(limits.general);
  const authentication = createAuth({ db, config });
  const reports = createReports({ db, config, middleware: authentication.middleware, limits });
  app.use((req, res, next) => {
    const path = req.url.split('?')[0];
    const canonical = (req.method === 'GET' && ['/api/reports', '/api/reports/summary', '/api/reports/export'].includes(path)) ||
      (req.method === 'POST' && path === '/api/reports') ||
      (req.method === 'PATCH' && /^\/api\/reports\/[^/]+\/status$/.test(path));
    return canonical ? reports(req, res, next) : next();
  });
  // Solo coincidencias crudas exactas alcanzan sesiones; health y estáticos no las crean.
  app.use((req, res, next) => {
    const path = req.url.split('?')[0];
    if ((req.method === 'GET' && ['/api/csrf', '/api/auth/me'].includes(path)) ||
        (req.method === 'POST' && ['/api/auth/login', '/api/auth/logout'].includes(path))) {
      return authentication.router(req, res, next);
    }
    next();
  });
  app.use((req, res, next) => {
    res.set('X-Content-Type-Options', 'nosniff');
    // Comparar la ruta cruda impide alias, decodificación y rutas alternativas.
    const path = req.url.split('?')[0];
    if (req.method === 'GET' && path === '/api/health') {
      res.set('Cache-Control', 'no-store');
      try {
        db.prepare('SELECT 1').get();
        return res.json({ status: 'ok' });
      } catch {
        return res.status(503).json({ error: 'Servicio no disponible.' });
      }
    }
    if (req.method === 'GET' && publicFiles.has(path)) {
      return res.sendFile(resolve(publicRoot, publicFiles.get(path)), error => {
        if (error) next(error);
      });
    }
    res.status(404).json({ error: 'No encontrado.' });
  });
  app.use((error, req, res, next) => {
    if (res.headersSent) return next(error);
    // Evitar reintentos automáticos del store y cookies tras un fallo de persistencia.
    req.session = null;
    if (['charset.unsupported', 'encoding.unsupported'].includes(error.type)) return res.status(415).json({ error: 'Contenido no admitido.' });
    if (error.type === 'entity.too.large') return res.status(413).json({ error: 'Contenido demasiado grande.' });
    if (error.type === 'entity.parse.failed') return res.status(400).json({ error: 'Datos inválidos.' });
    res.status(500).json({ error: 'Error interno.' });
  });
  return app;
}
