// Fixed academic REN-01 policy. No operational clock, quota or sample overrides.
export function nearestRank(values, percentile) {
  if (!Number.isFinite(percentile) || percentile <= 0 || percentile > 1 || values.some(n => !Number.isFinite(n) || n < 0)) throw new Error('invalid percentile input');
  if (!values.length) return null;
  return [...values].sort((a, b) => a - b)[Math.ceil(values.length * percentile) - 1];
}

export function plan() {
  return { reports: 1000, limit: 50, accounts: 20, logins: 20, clients: 10, waves: 10, reads: 100, pages: 20, authGeneralRequests: 60, readGeneralRequests: 100, generalLimit: 120, generalWindowMs: 60000, waitMs: 61000, loginPerAlias: 1, aliasLimit: 5, loginPerIp: 20, ipLimit: 30, loginWindowMs: 900000, clock: 'real', sameChildAndDatabase: true };
}

const fields = ['id', 'title', 'category', 'zone', 'description', 'status', 'createdAt'].sort().join(',');
export function pageValid(body, page) {
  return body !== null && typeof body === 'object' && Object.keys(body).sort().join(',') === 'items,limit,page,total' &&
    body.page === page && body.limit === 50 && body.total === 1000 && Array.isArray(body.items) && body.items.length === 50 &&
    body.items.every(item => item !== null && typeof item === 'object' && Object.keys(item).sort().join(',') === fields && Object.values(item).every(value => typeof value === 'string'));
}

// Affirmative allowlist: never serialize arbitrary errors, request/response bodies or headers.
export function sample({ status = 0, ms, valid = false, error }) {
  if (!Number.isFinite(ms) || ms < 0) throw new Error('invalid duration');
  const ok = status === 200 && valid === true && !error;
  const label = ok ? null : error === 'timeout' ? 'timeout' : error === 'network' ? 'network' : status !== 200 ? 'http' : 'invalid_body';
  return { status: Number.isInteger(status) && status >= 0 && status <= 599 ? status : 0, ms, ok, error: label };
}

export function summarize(rows, thresholdMs, expected) {
  const statuses = {};
  for (const row of rows) statuses[row.status] = (statuses[row.status] ?? 0) + 1;
  const p95Ms = nearestRank(rows.map(r => r.ms), .95);
  const errors = rows.filter(r => !r.ok).length;
  return { count: rows.length, expected, statuses, errors, rateLimited: rows.filter(r => r.status === 429).length,
    p50Ms: nearestRank(rows.map(r => r.ms), .5), p95Ms, thresholdMs,
    pass: rows.length === expected && expected > 0 && errors === 0 && p95Ms !== null && p95Ms <= thresholdMs };
}

export async function readWaves(clients) {
  if (clients.length !== 10) throw new Error('ten sessions required');
  const rows = [];
  for (let wave = 0; wave < 10; wave++) {
    rows.push(...await Promise.all(clients.map((client, i) => client((wave * 10 + i) % 20 + 1))));
  }
  return rows;
}

export function continuity(start, end, waitedMs) {
  return Number.isInteger(start.pid) && start.pid === end.pid && typeof start.databaseId === 'string' && start.databaseId === end.databaseId && waitedMs >= 61000;
}

export function resources(start, end, rssSamples, wallMs) {
  if (start.pid !== end.pid || start.databaseId !== end.databaseId || wallMs <= 0 || !rssSamples.length) throw new Error('invalid server snapshots');
  const cpuUserUs = end.cpu.user - start.cpu.user; const cpuSystemUs = end.cpu.system - start.cpu.system;
  return { source: 'server-child', pid: start.pid, wallMs, cpuUserUs, cpuSystemUs,
    cpuPercentOneCore: (cpuUserUs + cpuSystemUs) / (wallMs * 1000) * 100,
    rssStartBytes: start.rss, rssEndBytes: end.rss, rssMedianBytes: nearestRank(rssSamples, .5),
    rssSampledPeakBytes: Math.max(...rssSamples), rssSampleCount: rssSamples.length, rssCadenceMs: 100,
    processLifetimeMaxRSSKiB: end.maxRSS };
}
