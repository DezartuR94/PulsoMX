const WINDOW = 15 * 60 * 1000;
export function loginLimiter({ now = Date.now, capacity = 10000 } = {}) {
  const aliases = new Map(); const ips = new Map();
  return (alias, ip) => {
    const time = now();
    for (const map of [aliases, ips]) for (const [key, entry] of map) if (entry.until <= time) map.delete(key);
    const account = aliases.get(alias); const address = ips.get(ip);
    const blocked = [];
    if (account?.count >= 5) blocked.push(account.until);
    if (address?.count >= 30) blocked.push(address.until);
    // No expulsar cuotas vigentes: saturación rechaza cerrado hasta liberar espacio.
    if ((!account && aliases.size >= capacity) || (!address && ips.size >= capacity)) return WINDOW / 1000;
    // Cada solicitud de credenciales consume ambas cuotas, incluso si otra ya la bloqueó.
    for (const [map, key, entry, maximum] of [[aliases, alias, account, 5], [ips, ip, address, 30]]) {
      map.set(key, { count: Math.min((entry?.count ?? 0) + 1, maximum), until: entry?.until ?? time + WINDOW });
    }
    return blocked.length ? Math.max(1, Math.ceil((Math.max(...blocked) - time) / 1000)) : 0;
  };
}
