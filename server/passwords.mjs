import argon2 from 'argon2';
import { randomBytes, randomUUID } from 'node:crypto';

export const argonOptions = Object.freeze({ type: argon2.argon2id, memoryCost: 19456, timeCost: 2, parallelism: 1 });
export function normalizeAlias(alias) {
  if (typeof alias !== 'string' || !/^[a-zA-Z0-9_-]{3,30}$/.test(alias)) throw new Error('Datos de cuenta inválidos.');
  return alias.toLowerCase();
}
export function validatePassword(password) {
  if (typeof password !== 'string' || [...password].length < 15 || [...password].length > 128) throw new Error('Datos de cuenta inválidos.');
  return password;
}
export const knownRole = role => ['ciudadano', 'administrador'].includes(role);
export async function createUser(db, { alias, password, role }) {
  alias = normalizeAlias(alias);
  validatePassword(password);
  if (!knownRole(role)) throw new Error('Datos de cuenta inválidos.');
  const passwordHash = await argon2.hash(password, argonOptions);
  const id = randomUUID();
  try {
    db.prepare('INSERT INTO users (id, alias, password_hash, role) VALUES (?, ?, ?, ?)').run(id, alias, passwordHash, role);
  } catch { throw new Error('No se pudo crear la cuenta.'); }
  return { id, role };
}

// Una promesa por instancia: usuarios inexistentes realizan el mismo Argon2id.
export function credentialVerifier() {
  let dummy;
  return async (storedHash, password) => {
    dummy ??= argon2.hash(randomBytes(48).toString('base64url'), argonOptions);
    const fallback = await dummy;
    const acceptable = typeof storedHash === 'string' && /^\$argon2id\$v=19\$m=19456,t=2,p=1\$/.test(storedHash);
    try { return (await argon2.verify(acceptable ? storedHash : fallback, password)) && acceptable; }
    catch { await argon2.verify(fallback, password); return false; }
  };
}
