-- Solo estructura: no se aprovisionan cuentas ni se importan datos del navegador.
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY NOT NULL DEFAULT (lower(hex(randomblob(16)))),
  alias TEXT NOT NULL UNIQUE CHECK (
    length(alias) BETWEEN 3 AND 30 AND alias = lower(alias) AND instr(alias, char(0)) = 0
    AND alias NOT GLOB '*[^a-z0-9_-]*'
  ),
  password_hash TEXT NOT NULL CHECK (length(password_hash) > 0),
  role TEXT NOT NULL CHECK (role IN ('ciudadano', 'administrador')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
) STRICT;

CREATE TABLE IF NOT EXISTS reports (
  id TEXT PRIMARY KEY NOT NULL DEFAULT (lower(hex(randomblob(16)))),
  user_id TEXT NOT NULL REFERENCES users(id),
  title TEXT NOT NULL CHECK (length(trim(title)) >= 5 AND length(title) <= 70 AND instr(title, char(0)) = 0),
  category TEXT NOT NULL CHECK (category IN ('Alumbrado', 'Baches', 'Limpieza', 'Agua', 'Otro')),
  zone TEXT NOT NULL CHECK (length(trim(zone)) >= 2 AND length(zone) <= 50 AND instr(zone, char(0)) = 0),
  description TEXT NOT NULL CHECK (length(trim(description)) >= 10 AND length(description) <= 350 AND instr(description, char(0)) = 0),
  status TEXT NOT NULL DEFAULT 'Pendiente' CHECK (status IN ('Pendiente', 'En seguimiento', 'Resuelto')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
) STRICT;
