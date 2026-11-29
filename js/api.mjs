// El token CSRF vive únicamente en memoria de este módulo, nunca en almacenamiento web.
let token;
export class ApiError extends Error {
  constructor(status, retryAfter) {
    const messages = {
      400: 'Revisa los datos e inténtalo de nuevo.',
      401: 'La sesión terminó. Inicia sesión nuevamente.',
      403: 'No tienes permiso o el token de seguridad venció. Recarga antes de volver a intentar.',
      404: 'El recurso ya no está disponible.',
      409: 'El reporte cambió. Actualiza la consulta antes de volver a intentar.',
      413: 'El contenido es demasiado grande.',
      415: 'El formato enviado no está admitido.',
      429: 'Demasiadas solicitudes. Espera antes de volver a intentar.',
      500: 'El servidor no pudo completar la operación. Inténtalo más tarde.'
    };
    super(messages[status] ?? (status ? 'No se pudo completar la operación.' : 'No hay conexión con el servidor. Revisa tu conexión e inténtalo de nuevo.'));
    this.status = status;
    if (status === 429 && /^\d+$/.test(retryAfter ?? '')) this.message += ` Espera ${retryAfter} segundos.`;
  }
}
export async function request(path, { method = 'GET', body, download = false } = {}) {
  let response;
  try {
    response = await fetch(path, { method, credentials: 'same-origin', cache: 'no-store',
      headers: method === 'GET' ? {} : { 'Content-Type': 'application/json', 'X-CSRF-Token': token ?? '' },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  } catch { throw new ApiError(0); }
  if (!response.ok) throw new ApiError(response.status, response.headers.get('Retry-After'));
  if (response.status === 204) return null;
  try { return download ? await response.blob() : await response.json(); }
  catch { throw new ApiError(500); }
}
export async function csrf() {
  const result = await request('/api/csrf');
  token = result.token;
}
