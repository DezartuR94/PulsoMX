import { fork } from 'node:child_process';

export function serverChild() {
  const child = fork(new URL('./server-child.mjs', import.meta.url), [], { execArgv: [], env: {}, stdio: ['ignore', 'ignore', 'ignore', 'ipc'] });
  let sequence = 0; const pending = new Map(); let exited = false;
  const exit = new Promise(resolve => child.once('exit', code => {
    exited = true;
    for (const entry of pending.values()) { clearTimeout(entry.timer); entry.reject(new Error('server child exited')); }
    pending.clear(); resolve(code);
  }));
  child.on('error', () => {
    for (const entry of pending.values()) { clearTimeout(entry.timer); entry.reject(new Error('server child unavailable')); }
    pending.clear();
  });
  child.on('message', message => {
    const entry = pending.get(message.id);
    if (!entry) return;
    clearTimeout(entry.timer); pending.delete(message.id);
    if (message.type === 'fatal') entry.reject(new Error('server child failed'));
    else entry.resolve(message);
  });
  function call(type, payload = {}) {
    return new Promise((resolve, reject) => {
      if (!child.connected || exited) return reject(new Error('server child disconnected'));
      const id = ++sequence;
      const timer = setTimeout(() => { pending.delete(id); reject(new Error('server IPC timeout')); }, 30000);
      pending.set(id, { resolve, reject, timer });
      child.send({ ...payload, id, type }, error => {
        if (error && pending.has(id)) { clearTimeout(timer); pending.delete(id); reject(new Error('server IPC failed')); }
      });
    });
  }
  return {
    call,
    async close() {
      let acknowledged = false;
      if (child.connected && !exited) {
        try { acknowledged = (await call('stop')).removedOwnTemporaryDatabase === true; }
        catch { if (!exited) child.kill('SIGTERM'); }
      }
      const code = await exit;
      return { acknowledged, exitCode: code };
    }
  };
}
