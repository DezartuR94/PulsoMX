import { randomBytes } from 'node:crypto';

export function validateAuthConfig({ secret, origin, allowInsecureLocal = false, production = false, ...seams }) {
  if (typeof secret !== 'string' || Buffer.byteLength(secret) < 32) throw new Error('Configuración de autenticación inválida.');
  const url = new URL(origin);
  if (url.origin !== origin || url.username || url.password) throw new Error('Origen inválido.');
  const local = ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname);
  const insecure = url.protocol === 'http:' && local && allowInsecureLocal === true && !production;
  if (url.protocol !== 'https:' && !insecure) throw new Error('Se requiere HTTPS.');
  return { ...seams, secret, origin, allowInsecureLocal, production, secure: !insecure, now: seams.now ?? Date.now };
}

// Solo la fábrica aislada usa un secreto efímero; start exige configuración externa.
export function factoryAuthConfig(options) {
  return validateAuthConfig(options ?? { secret: randomBytes(48).toString('base64url'), origin: 'http://127.0.0.1:3000', allowInsecureLocal: true });
}
export function loadAuthConfig(env = process.env) {
  return validateAuthConfig({ secret: env.SESSION_SECRET, origin: env.APP_ORIGIN, allowInsecureLocal: env.ALLOW_INSECURE_LOCAL === 'true', production: env.NODE_ENV === 'production' });
}
