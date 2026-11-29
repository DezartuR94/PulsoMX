import Database from 'better-sqlite3';
import { mkdirSync, lstatSync, openSync, closeSync, chmodSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const defaultDatabasePath = fileURLToPath(new URL('./private/pulsomx.sqlite3', import.meta.url));
const schema = readFileSync(new URL('./schema.sql', import.meta.url), 'utf8');

function preparePrivateFile(file) {
  const directory = dirname(file);
  mkdirSync(directory, { recursive: true, mode: 0o700 });
  const parent = lstatSync(directory);
  if (!parent.isDirectory() || parent.isSymbolicLink() || (parent.mode & 0o077) !== 0 || parent.uid !== process.getuid()) {
    throw new Error('SQLite requiere un directorio privado propio con permisos 700.');
  }
  // Crear con 600 desde el primer instante; nunca truncar un archivo existente.
  try { closeSync(openSync(file, 'wx', 0o600)); }
  catch (error) { if (error.code !== 'EEXIST') throw error; }
  const existing = lstatSync(file);
  if (!existing.isFile() || existing.isSymbolicLink() || existing.uid !== process.getuid() || existing.nlink !== 1) {
    throw new Error('SQLite requiere un archivo regular propio, sin enlaces.');
  }
  chmodSync(file, 0o600);
}

export function openDatabase(file = defaultDatabasePath) {
  if (file !== ':memory:') {
    file = resolve(file);
    preparePrivateFile(file);
  }
  const db = new Database(file);
  try {
    db.pragma('foreign_keys = ON');
    db.transaction(() => db.exec(schema))();
    return db;
  } catch (error) {
    db.close();
    throw error;
  }
}
