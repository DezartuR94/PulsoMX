import express from 'express';
import session from 'express-session';
import { randomBytes } from 'node:crypto';
import { SQLiteSessionStore, IDLE } from './session-store.mjs';
import { normalizeAlias, validatePassword, credentialVerifier } from './passwords.mjs';
import { csrfPrecheck, requireCsrf, requireAuthentication } from './security.mjs';
import { loginLimiter } from './rate-limit.mjs';

export const cookieName = 'pulsomx.sid';
export function createAuth({ db, config }) {
  const store = new SQLiteSessionStore(db, config);
  const cookie = { httpOnly: true, sameSite: 'lax', secure: config.secure, path: '/', maxAge: IDLE };
  const loadSession = session({ name: cookieName, secret: config.secret, store, cookie, saveUninitialized: false, resave: false });
  const middleware = (req, res, next) => loadSession(req, res, error => {
    if (error) return next(error);
    if (!req.session?.csrf) return next();
    // express-session notifica fallos del touch automático después de enviar cabeceras.
    // Comprobar la escritura síncrona local antes de autorizar cualquier respuesta.
    store.touch(req.sessionID, req.session, error => {
      if (error) { req.session = null; return next(error); }
      next();
    });
  });
  const authenticate = requireAuthentication(db);
  const limit = loginLimiter(config);
  const verify = credentialVerifier();
  const token = () => randomBytes(32).toString('hex');
  const router = express.Router({ caseSensitive: true, strict: true });
  router.use((req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });
  const precheck = csrfPrecheck(config.origin);
  router.get('/api/csrf', middleware, (req, res, next) => {
    if (!req.session.csrf) {
      req.session.csrf = token(); req.session.createdAt = config.now(); req.session.lastSeen = config.now();
    }
    req.session.save(error => error ? next(error) : res.json({ token: req.session.csrf }));
  });
  router.get('/api/auth/me', middleware, authenticate, (req, res) => res.json(req.user));
  router.post('/api/auth/login', precheck, middleware, requireCsrf,
    (req, res, next) => req.is('application/json') ? next() : res.status(415).json({ error: 'Contenido no admitido.' }),
    express.json({ limit: 16384, strict: true }), async (req, res, next) => {
      let alias; let password;
      try {
        if (!req.body || Array.isArray(req.body) || Object.keys(req.body).sort().join(',') !== 'alias,password') throw new Error();
        alias = normalizeAlias(req.body.alias); password = validatePassword(req.body.password);
      } catch { return res.status(400).json({ error: 'Datos inválidos.' }); }
      try {
        const retry = limit(alias, config.ipForRequest ? config.ipForRequest(req) : req.socket.remoteAddress);
        if (retry) return res.set('Retry-After', String(retry)).status(429).json({ error: 'Demasiados intentos.' });
        const user = db.prepare('SELECT id, role, password_hash FROM users WHERE alias = ?').get(alias);
        if (!await verify(user?.password_hash, password)) return res.status(401).json({ error: 'Credenciales inválidas.' });
        // Reconsultar después del trabajo asíncrono: una cuenta pudo desaparecer.
        const current = db.prepare('SELECT id, role FROM users WHERE id = ?').get(user.id);
        if (!current) return res.status(401).json({ error: 'Credenciales inválidas.' });
        req.session.regenerate(error => {
          if (error) return next(error);
          req.session.uid = current.id; req.session.csrf = token();
          req.session.createdAt = config.now(); req.session.lastSeen = config.now();
          req.session.save(error => error ? next(error) : res.json(current));
        });
      } catch (error) { next(error); }
    });
  router.post('/api/auth/logout', precheck, middleware, requireCsrf, authenticate, (req, res, next) => {
    req.session.destroy(error => {
      if (error) return next(error);
      const { maxAge, ...clearOptions } = cookie;
      res.clearCookie(cookieName, clearOptions).status(204).end();
    });
  });
  return { router, middleware, store };
}
