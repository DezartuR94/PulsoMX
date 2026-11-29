import { timingSafeEqual } from 'node:crypto';
import { knownRole } from './passwords.mjs';

export const forbidden = res => res.status(403).json({ error: 'Solicitud no permitida.' });
export function csrfPrecheck(origin) {
  return (req, res, next) => {
    if (req.get('Origin') !== origin || !req.get('X-CSRF-Token') || !req.headers.cookie) return forbidden(res);
    next();
  };
}
export function requireCsrf(req, res, next) {
  const supplied = req.get('X-CSRF-Token'); const expected = req.session?.csrf;
  if (typeof supplied !== 'string' || typeof expected !== 'string') return forbidden(res);
  const a = Buffer.from(supplied); const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return forbidden(res);
  next();
}
export function requireAuthentication(db) {
  return (req, res, next) => {
    try {
      const user = req.session?.uid && db.prepare('SELECT id, role FROM users WHERE id = ?').get(req.session.uid);
      if (!user || !knownRole(user.role)) return res.status(401).json({ error: 'Autenticación requerida.' });
      req.user = user;
      next();
    } catch (error) { next(error); }
  };
}
export function requireRole(role) {
  if (!knownRole(role)) throw new Error('Rol no permitido.');
  return (req, res, next) => {
    if (!req.user) return res.status(401).json({ error: 'Autenticación requerida.' });
    if (req.user.role !== role) return res.status(403).json({ error: 'Permiso denegado.' });
    next();
  };
}
