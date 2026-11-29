import session from 'express-session';
export const IDLE = 30 * 60 * 1000;
export const ABSOLUTE = 8 * 60 * 60 * 1000;

export class SQLiteSessionStore extends session.Store {
  constructor(db, { now = Date.now } = {}) {
    super(); this.db = db; this.now = now;
    db.exec(`CREATE TABLE IF NOT EXISTS sessions (
      sid TEXT PRIMARY KEY, data TEXT NOT NULL, expires INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS session_revocations (
      sid TEXT PRIMARY KEY, expires INTEGER NOT NULL
    );`);
  }
  perform(callback, action) {
    try { const value = action(); callback?.(null, value); }
    catch (error) { callback?.(error); }
  }
  prune() {
    const now = this.now();
    this.db.prepare('DELETE FROM session_revocations WHERE expires <= ?').run(now);
    // La edad absoluta del propio dato también impide un guardado tardío tras expirar.
    this.db.prepare(`INSERT OR REPLACE INTO session_revocations (sid, expires)
      SELECT sid, ? FROM sessions WHERE expires <= ?`).run(now + ABSOLUTE, now);
    this.db.prepare('DELETE FROM sessions WHERE expires <= ?').run(now);
  }
  get(sid, callback) {
    this.perform(callback, () => {
      this.prune();
      const row = this.db.prepare('SELECT data FROM sessions WHERE sid = ?').get(sid);
      return row ? JSON.parse(row.data) : null;
    });
  }
  set(sid, value, callback) {
    this.perform(callback, () => {
      this.prune();
      const now = this.now();
      if (this.db.prepare('SELECT 1 FROM session_revocations WHERE sid = ?').get(sid)) throw new Error('Sesión revocada.');
      if (!Number.isFinite(value.createdAt) || !Number.isFinite(value.lastSeen) || now >= value.createdAt + ABSOLUTE || now >= value.lastSeen + IDLE) throw new Error('Sesión expirada.');
      const existing = this.db.prepare('SELECT data FROM sessions WHERE sid = ?').get(sid);
      const createdAt = existing ? JSON.parse(existing.data).createdAt : value.createdAt;
      const data = { cookie: value.cookie, createdAt, lastSeen: now, csrf: value.csrf, ...(value.uid ? { uid: value.uid } : {}) };
      const expires = Math.min(createdAt + ABSOLUTE, now + IDLE);
      this.db.prepare('INSERT INTO sessions (sid, data, expires) VALUES (?, ?, ?) ON CONFLICT(sid) DO UPDATE SET data = excluded.data, expires = excluded.expires').run(sid, JSON.stringify(data), expires);
    });
  }
  touch(sid, value, callback) {
    this.perform(callback, () => {
      this.prune();
      const row = this.db.prepare('SELECT data FROM sessions WHERE sid = ?').get(sid);
      if (!row) return; // Nunca insertar una sesión eliminada desde touch.
      const data = JSON.parse(row.data);
      data.lastSeen = this.now();
      this.db.prepare('UPDATE sessions SET data = ?, expires = ? WHERE sid = ?').run(JSON.stringify(data), Math.min(data.createdAt + ABSOLUTE, data.lastSeen + IDLE), sid);
    });
  }
  destroy(sid, callback) {
    this.perform(callback, () => this.db.transaction(() => {
      this.prune();
      this.db.prepare('INSERT OR REPLACE INTO session_revocations (sid, expires) VALUES (?, ?)').run(sid, this.now() + ABSOLUTE);
      this.db.prepare('DELETE FROM sessions WHERE sid = ?').run(sid);
    })());
  }
}
