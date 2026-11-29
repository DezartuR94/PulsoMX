// Cuotas de un solo proceso: no expulsar entradas vigentes permite fallar cerrado.
const WINDOW = 60000;
function windowCounter({ now, reportLimitCapacity = 10000 }, maximum) {
  const entries = new Map();
  return key => {
    const time = now();
    for (const [stored, entry] of entries) if (entry.until <= time) entries.delete(stored);
    const entry = entries.get(key);
    if (!entry && entries.size >= reportLimitCapacity) return 60;
    if (entry?.count >= maximum) return Math.max(1, Math.ceil((entry.until - time) / 1000));
    entries.set(key, { count: (entry?.count ?? 0) + 1, until: entry?.until ?? time + WINDOW });
    return 0;
  };
}
export function reportLimits(config) {
  const general = windowCounter(config, 120);
  const creation = windowCounter(config, 10);
  function denied(res, retry, error) {
    return res.set('Retry-After', String(retry)).set('Cache-Control', 'no-store').status(429).json({ error });
  }
  return {
    general(req, res, next) {
      const retry = general(config.ipForRequest ? config.ipForRequest(req) : req.socket.remoteAddress);
      if (retry) return denied(res, retry, 'Demasiadas solicitudes.');
      next();
    },
    creation(req, res, next) {
      const retry = creation(req.user.id);
      if (retry) return denied(res, retry, 'Demasiadas creaciones.');
      next();
    }
  };
}
