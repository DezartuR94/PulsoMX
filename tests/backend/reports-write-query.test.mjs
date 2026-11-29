import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture } from './auth-support.mjs';
import { signed, write, input, view } from './reports-support.mjs';

for (const method of ['POST', 'PATCH']) {
  for (const query of ['role=administrador', 'status=Resuelto', 'role=a&role=b']) {
    test(`S4 corrección ${method} rechaza query ${query} sin mutación`, async t => {
      const f = await fixture(t);
      const { c } = await signed(f, 'administrador');
      const created = await write(c, '/api/reports', input);
      assert.equal(created.status, 201);
      const report = created.data;
      const before = await view(c);
      assert.deepEqual(before, {
        list: { items: [report], page: 1, limit: 50, total: 1 },
        summary: { total: 1, open: 1, progress: 0, resolved: 0 }
      });

      const path = method === 'POST' ? '/api/reports' : `/api/reports/${report.id}/status`;
      const body = method === 'POST' ? input : { status: 'En seguimiento' };
      const rejected = await write(c, `${path}?${query}`, body, { method });
      assert.equal(rejected.status, 400);
      assert.equal(rejected.text, '{"error":"Datos inválidos."}');
      assert.equal(rejected.headers.get('cache-control'), 'no-store');
      assert.deepEqual(await view(c), before);

      // La misma operación sin query conserva su contrato y valores completos.
      const accepted = await write(c, path, body, { method });
      assert.equal(accepted.status, method === 'POST' ? 201 : 200);
      if (method === 'PATCH') {
        const updated = { ...report, status: 'En seguimiento' };
        assert.deepEqual(accepted.data, updated);
        assert.deepEqual(await view(c), {
          list: { items: [updated], page: 1, limit: 50, total: 1 },
          summary: { total: 1, open: 0, progress: 1, resolved: 0 }
        });
      } else {
        assert.deepEqual(accepted.data, { ...report, id: accepted.data.id });
        assert.notEqual(accepted.data.id, report.id);
        const after = await view(c);
        assert.deepEqual(after.list, {
          items: [report, accepted.data].sort((a, b) => b.id.localeCompare(a.id)),
          page: 1, limit: 50, total: 2
        });
        assert.deepEqual(after.summary, { total: 2, open: 2, progress: 0, resolved: 0 });
        // Un rechazo de query no consume una de las diez creaciones válidas.
        for (let i = 0; i < 8; i++) assert.equal((await write(c, path, input)).status, 201);
        const quotaBefore = await view(c);
        const blocked = await write(c, path, input);
        assert.equal(blocked.status, 429);
        assert.equal(blocked.text, '{"error":"Demasiadas creaciones."}');
        assert.deepEqual(await view(c), quotaBefore);
      }
    });
  }
}
