import { createApp } from './app.mjs';
import { openDatabase } from './db.mjs';
import { loadAuthConfig } from './auth-config.mjs';

const value = process.env.PORT ?? '3000';
const host = process.env.HOST ?? '127.0.0.1';
if (!/^\d+$/.test(value) || Number(value) < 1 || Number(value) > 65535) {
  console.error('PORT debe ser un entero entre 1 y 65535.');
  process.exitCode = 1;
} else if (!['127.0.0.1', '0.0.0.0'].includes(host)) {
  console.error('HOST debe ser 127.0.0.1 o 0.0.0.0.');
  process.exitCode = 1;
} else {
  let db;
  try {
    const auth = loadAuthConfig();
    db = openDatabase(process.env.DB_PATH);
    const server = createApp({ db, auth }).listen(Number(value), host, () => {
      console.log(`PulsoMX disponible en http://${host}:${Number(value)}`);
    });
    server.on('error', () => {
      db.close();
      console.error('No se pudo iniciar el servidor.');
      process.exitCode = 1;
    });
    for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => {
      server.close(() => { if (db.open) db.close(); });
      server.closeIdleConnections();
    });
  } catch {
    if (db?.open) db.close();
    console.error('No se pudo iniciar el servidor.');
    process.exitCode = 1;
  }
}
