import { createInterface } from 'node:readline/promises';
import passwordPrompt from '@inquirer/password';
import { randomUUID } from 'node:crypto';

const args = process.argv.slice(2);
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const verifyId = args.length === 2 && args[0] === '--verify-id' && uuid.test(args[1]) ? args[1] : undefined;
const fields = ['id', 'title', 'category', 'zone', 'description', 'status', 'createdAt'].sort().join(',');
if (args.length === 1 && args[0] === '--help') {
  console.log('Uso: APP_ORIGIN=origen node scripts/check-reports.mjs [--verify-id UUID]\nSin opciones: confirma y crea UN reporte ficticio propio; demuestra permisos y cierra sesión.\n--verify-id UUID: solo consulta reportes existentes tras login, sin escrituras de negocio.\nContraseña oculta; no usar argumentos, entorno ni archivos para credenciales.');
} else if ((args.length !== 0 && !verifyId) || !process.stdin.isTTY || !process.stdout.isTTY) {
  console.error('Se requieren argumentos válidos y una terminal interactiva.'); process.exitCode = 1;
} else {
  let lines; let request; let loggedIn = false;
  try {
    const origin = process.env.APP_ORIGIN;
    const url = new URL(origin);
    if (url.origin !== origin || url.username || url.password || !['http:', 'https:'].includes(url.protocol)) throw new Error();
    const question = async text => {
      lines = createInterface({ input: process.stdin, output: process.stdout });
      lines.on('SIGINT', () => lines.close());
      try { return await lines.question(text); } finally { lines.close(); lines = undefined; }
    };
    if (!verifyId) {
      console.log('Se creará UN reporte ficticio nuevo. No se cambiará ningún reporte existente.');
      if ((await question('Crear UN reporte ficticio (si/no): ')).trim().toLowerCase() !== 'si') throw new Error();
    }
    const alias = await question('Alias ficticio: ');
    const password = await passwordPrompt({ message: 'Contraseña:', mask: false, toggleMask: false });
    let cookie; let token;
    request = async (path, method = 'GET', body, expected = 200) => {
      const r = await fetch(origin + path, { method, redirect: 'error', signal: AbortSignal.timeout(3000), headers: {
        ...(cookie ? { Cookie: cookie } : {}),
        ...(['POST', 'PATCH'].includes(method) ? { Origin: origin, 'X-CSRF-Token': token ?? '', 'Content-Type': 'application/json' } : {})
      }, body: body === undefined ? undefined : JSON.stringify(body) });
      const header = r.headers.get('set-cookie'); if (header) cookie = header.split(';')[0];
      const text = await r.text(); const data = text ? JSON.parse(text) : null;
      console.log(`${method} ${path}: ${r.status}`);
      if (r.status !== expected) throw new Error();
      return { data, headers: r.headers };
    };
    token = (await request('/api/csrf')).data.token;
    await request('/api/auth/login', 'POST', { alias, password }); loggedIn = true;
    const me = (await request('/api/auth/me')).data;
    if (!['ciudadano', 'administrador'].includes(me.role)) throw new Error();
    console.log(`Rol: ${me.role}`);
    token = (await request('/api/csrf')).data.token;
    const checkDto = report => {
      if (Object.keys(report).sort().join(',') !== fields) throw new Error();
    };
    const find = async id => {
      for (let page = 1; ; page++) {
        const data = (await request(`/api/reports?limit=50&page=${page}`)).data;
        data.items.forEach(checkDto);
        const found = data.items.find(item => item.id === id);
        if (found) return found;
        if (page * data.limit >= data.total) throw new Error();
      }
    };
    if (verifyId) {
      const report = await find(verifyId);
      console.log(`Folio: ${report.id}; estado: ${report.status}`);
    } else {
      const title = `Ejemplo académico ${randomUUID().slice(0, 8)}`;
      const example = { title, category: 'Otro', zone: 'Zona ficticia', description: 'Ejemplo académico ficticio sin datos personales.', privacy: true };
      const report = (await request('/api/reports', 'POST', example, 201)).data;
      checkDto(report); if (!uuid.test(report.id) || report.status !== 'Pendiente') throw new Error();
      console.log(`Folio: ${report.id}`);
      if ((await find(report.id)).status !== 'Pendiente') throw new Error();
      const filtered = (await request('/api/reports?category=Otro&status=Pendiente&query=' + encodeURIComponent(title))).data;
      if (!filtered.items.some(item => item.id === report.id)) throw new Error();
      const before = (await request('/api/reports/summary')).data;
      // Rechazo de validación: ni el resumen ni el reporte propio deben cambiar.
      await request('/api/reports', 'POST', { ...example, role: 'administrador' }, 400);
      if (JSON.stringify((await request('/api/reports/summary')).data) !== JSON.stringify(before)) throw new Error();
      if (me.role === 'ciudadano') {
        await request(`/api/reports/${report.id}/status`, 'PATCH', { status: 'En seguimiento' }, 403);
        await request('/api/reports/export', 'GET', undefined, 403);
        if ((await find(report.id)).status !== 'Pendiente' || JSON.stringify((await request('/api/reports/summary')).data) !== JSON.stringify(before)) throw new Error();
      } else {
        // Nunca elegir un reporte existente: solo el ID devuelto por este POST.
        for (const status of ['En seguimiento', 'Resuelto']) {
          const updated = (await request(`/api/reports/${report.id}/status`, 'PATCH', { status })).data;
          checkDto(updated); if (updated.id !== report.id || updated.status !== status) throw new Error();
        }
        const exported = await request('/api/reports/export');
        if (!Array.isArray(exported.data) || exported.headers.get('cache-control') !== 'no-store' || exported.headers.get('content-disposition') !== 'attachment; filename="pulsomx-reportes.json"') throw new Error();
        exported.data.forEach(checkDto);
        console.log(`Exportación mínima: ${exported.data.length} reportes; sin guardar archivo.`);
      }
    }
    await request('/api/auth/logout', 'POST', undefined, 204); loggedIn = false;
    await request('/api/reports', 'GET', undefined, 401);
  } catch {
    console.error('No se pudo completar la comprobación.'); process.exitCode = 1;
  } finally {
    lines?.close();
    if (loggedIn && request) {
      try { await request('/api/auth/logout', 'POST', undefined, 204); }
      catch { console.error('No se pudo confirmar el cierre de sesión.'); process.exitCode = 1; }
    }
  }
}
