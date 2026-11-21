import assert from "node:assert/strict";
import fs from "node:fs";
import { performance } from "node:perf_hooks";
import { createReport, filterReports, nextStatus, normalizeText, summarizeReports, validateReport } from "../js/core.mjs";

const results = [];
async function test(area, name, fn) {
  const start = performance.now();
  try { await fn(); results.push({ area, name, status: "APROBADA", durationMs: +(performance.now() - start).toFixed(3) }); }
  catch (error) { results.push({ area, name, status: "FALLIDA", detail: error.message, durationMs: +(performance.now() - start).toFixed(3) }); }
}

const valid = { title: "Luminaria apagada", category: "Alumbrado", zone: "Centro", description: "La luminaria no enciende por las noches.", privacy: true };
await test("Funcional", "Acepta un reporte válido", () => assert.equal(validateReport(valid).valid, true));
await test("Funcional", "Rechaza campos incompletos", () => assert.equal(validateReport({}).valid, false));
await test("Funcional", "Crea un reporte pendiente con fecha", () => { const r = createReport(valid, new Date("2026-11-19T10:00:00Z"), "r1"); assert.equal(r.status, "Pendiente"); assert.equal(r.id, "r1"); });
await test("Funcional", "Filtra por texto sin depender de acentos", () => { const list = [{ ...createReport(valid, new Date(), "r1"), title: "Iluminación pública" }]; assert.equal(filterReports(list, { query: "iluminacion" }).length, 1); });
await test("Funcional", "Filtra por categoría y estado", () => { const list = [{ ...createReport(valid, new Date(), "r1"), status: "Resuelto" }]; assert.equal(filterReports(list, { category: "Alumbrado", status: "Resuelto" }).length, 1); });
await test("Funcional", "Calcula el resumen por estado", () => assert.deepEqual(summarizeReports([{status:"Pendiente"},{status:"En seguimiento"},{status:"Resuelto"}]), { total: 3, open: 1, progress: 1, resolved: 1 }));
await test("Funcional", "El flujo de estado termina en Resuelto", () => { assert.equal(nextStatus("Pendiente"), "En seguimiento"); assert.equal(nextStatus("En seguimiento"), "Resuelto"); assert.equal(nextStatus("Resuelto"), "Resuelto"); });

const appSource = fs.readFileSync(new URL("../js/app.js", import.meta.url), "utf8");
const htmlSource = fs.readFileSync(new URL("../index.html", import.meta.url), "utf8");
await test("Seguridad", "La interfaz no inserta contenido con innerHTML", () => assert.equal(/\.innerHTML\s*=/.test(appSource), false));
await test("Seguridad", "Categorías y estados usan listas permitidas", () => { assert.ok(appSource.includes("CATEGORIES.includes")); assert.ok(appSource.includes("STATUSES.includes")); });
await test("Seguridad", "Los campos sensibles tienen límites de longitud", () => { assert.ok(htmlSource.includes('maxlength="70"')); assert.ok(htmlSource.includes('maxlength="350"')); });
await test("Seguridad", "No se solicita geolocalización ni contraseña", () => { assert.equal(/geolocation|type=["']password/i.test(htmlSource + appSource), false); });

await test("Rendimiento", "Filtra 10 000 reportes en menos de 200 ms", () => {
  const list = Array.from({ length: 10000 }, (_, i) => ({ ...createReport(valid, new Date(), `r${i}`), title: i % 2 ? "Bache" : "Luminaria", description: "Reporte general de prueba" }));
  const start = performance.now(); const found = filterReports(list, { query: "luminaria" }); const elapsed = performance.now() - start;
  assert.equal(found.length, 5000); assert.ok(elapsed < 200, `El filtro tardó ${elapsed.toFixed(1)} ms`);
});

const summary = { executedAt: new Date().toISOString(), environment: `${process.platform} ${process.version}`, total: results.length, passed: results.filter((r) => r.status === "APROBADA").length, failed: results.filter((r) => r.status === "FALLIDA").length, results };
fs.writeFileSync(new URL("../evidence/test-results.json", import.meta.url), JSON.stringify(summary, null, 2));
console.table(results);
console.log(`\nResultado: ${summary.passed}/${summary.total} pruebas aprobadas.`);
if (summary.failed) process.exitCode = 1;
