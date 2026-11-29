import http from 'node:http';
import { performance } from 'node:perf_hooks';
import { sample } from './metrics.mjs';

// A private cookie jar and its own real TCP agent per client; nothing secret is returned to evidence.
export function session(base) {
  const agent = new http.Agent({ keepAlive: true, maxSockets: 1 });
  let cookie; let token;
  async function request(path, { method = 'GET', body } = {}) {
    const start = performance.now();
    return new Promise(resolve => {
      let status = 0; let finished = false; let timedOut = false;
      const finish = (data, error) => {
        if (finished) return;
        finished = true; clearTimeout(deadline);
        resolve({ status, ms: performance.now() - start, data, error });
      };
      const headers = { ...(cookie ? { Cookie: cookie } : {}) };
      if (method === 'POST') Object.assign(headers, { Origin: base, 'X-CSRF-Token': token ?? '', 'Content-Type': 'application/json' });
      const req = http.request(new URL(path, base), { method, headers, agent }, res => {
        status = res.statusCode;
        const received = res.headers['set-cookie']?.[0];
        if (received) cookie = received.split(';')[0];
        const chunks = []; let bytes = 0;
        res.on('data', chunk => {
          bytes += chunk.length;
          if (bytes > 1024 * 1024) { finish(null, 'invalid_body'); res.destroy(); }
          else chunks.push(chunk);
        });
        res.on('end', () => {
          let data;
          try { data = JSON.parse(Buffer.concat(chunks).toString('utf8')); }
          catch { return finish(null, 'invalid_body'); }
          finish(data);
        });
        res.on('error', () => finish(null, timedOut ? 'timeout' : 'network'));
      });
      const deadline = setTimeout(() => { timedOut = true; req.destroy(); finish(null, 'timeout'); }, 10000);
      req.on('error', () => finish(null, timedOut ? 'timeout' : 'network'));
      req.end(body === undefined ? undefined : JSON.stringify(body));
    });
  }
  return {
    request,
    async csrf() {
      const response = await request('/api/csrf');
      const valid = response.status === 200 && typeof response.data?.token === 'string' && /^[a-f0-9]{64}$/.test(response.data.token);
      if (valid) token = response.data.token;
      return sample({ ...response, valid });
    },
    async login(account) {
      const response = await request('/api/auth/login', { method: 'POST', body: { alias: account.alias, password: account.password } });
      const valid = response.data !== null && typeof response.data === 'object' && Object.keys(response.data).sort().join(',') === 'id,role' && typeof response.data.id === 'string' && response.data.role === 'ciudadano';
      return sample({ ...response, valid });
    },
    close() { agent.destroy(); }
  };
}
