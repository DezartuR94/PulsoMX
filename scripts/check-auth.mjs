import { createInterface } from 'node:readline/promises';
import passwordPrompt from '@inquirer/password';

if (process.argv.length === 3 && process.argv[2] === '--help') {
  console.log('Uso: APP_ORIGIN=origen node scripts/check-auth.mjs\nSolicita alias y contraseña oculta; comprueba CSRF, login, me y logout sin imprimir secretos.');
} else if (process.argv.length !== 2 || !process.stdin.isTTY || !process.stdout.isTTY) {
  console.error('Se requiere una terminal interactiva.'); process.exitCode = 1;
} else {
  let lines;
  try {
    const origin = process.env.APP_ORIGIN;
    const url = new URL(origin);
    if (url.origin !== origin || !['http:', 'https:'].includes(url.protocol)) throw new Error();
    lines = createInterface({ input: process.stdin, output: process.stdout });
    lines.on('SIGINT', () => lines.close());
    const alias = await lines.question('Alias ficticio: ');
    lines.close(); lines = undefined;
    const password = await passwordPrompt({ message: 'Contraseña:', mask: false, toggleMask: false });
    let cookie; let token;
    async function request(path, method = 'GET', body) {
      const r = await fetch(origin + path, { method, redirect: 'error', signal: AbortSignal.timeout(3000), headers: {
        ...(cookie ? { Cookie: cookie } : {}), ...(method === 'POST' ? { Origin: origin, 'X-CSRF-Token': token, 'Content-Type': 'application/json' } : {})
      }, body: body ? JSON.stringify(body) : undefined });
      const header = r.headers.get('set-cookie'); if (header) cookie = header.split(';')[0];
      const text = await r.text(); const data = text ? JSON.parse(text) : null;
      console.log(`${method} ${path}: ${r.status}`);
      return { status: r.status, data };
    }
    token = (await request('/api/csrf')).data.token;
    if ((await request('/api/auth/login', 'POST', { alias, password })).status !== 200) throw new Error();
    const me = await request('/api/auth/me');
    if (me.status !== 200 || !['ciudadano', 'administrador'].includes(me.data.role)) throw new Error();
    console.log(JSON.stringify({ id: me.data.id, role: me.data.role }));
    token = (await request('/api/csrf')).data.token;
    if ((await request('/api/auth/logout', 'POST')).status !== 204) throw new Error();
    if ((await request('/api/auth/me')).status !== 401) throw new Error();
  } catch { console.error('No se pudo completar la comprobación.'); process.exitCode = 1; }
  finally { lines?.close(); }
}
