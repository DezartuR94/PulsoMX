# Evidencias seleccionadas · Fase 2

Selección mínima para evaluar la [entrega consolidada](../../docs/fase-2-entrega-final.md). Solo datos sintéticos y resúmenes revisados; no publicar carpetas completas, bases, secretos, helpers privados ni logs crudos. La inclusión definitiva de los dos JSON nuevos corresponde a la selección explícita de T6.

## Índice publicable

| Ruta exacta | Qué demuestra / límite |
|---|---|
| [desktop.png](desktop.png) | Escritorio, dos reportes ficticios de Docker/API real; estados y antigüedad. |
| [mobile.png](mobile.png) | Viewport móvil 390 px, no dispositivo físico; cabecera sticky/enlace de salto sobre parte de filtros. |
| [ui.json](ui.json) | UI sin mocks API, fecha/estado conservados y sin overflow horizontal. Reloj del navegador UTC: hoy y luego +5 días; no cinco días reales transcurridos. |
| [checks.json](checks.json) | Pruebas finales locales sobre `83c5de6`, comandos, salidas, duraciones y auditoría cero avisos. Candidato explícito nuevo para publicar, no log privado. |
| [ren01.json](ren01.json) | Datos crudos seguros de REN-01 actual: 1000 reportes, 20 login, 100 lecturas/diez clientes, cuotas activas y espera real. Candidato explícito nuevo; no garantía productiva. |
| [docker-resumen.json](docker-resumen.json) | Salud/preservación local, respaldo/restauración/rollback sintéticos; ningún respaldo de DB estudiantil. |
| [verificacion-independiente.md](verificacion-independiente.md) | Revisión independiente con separación de observaciones directas y resultados recibidos. |

Registro/seguimiento: las suites y el ensayo Docker cubren crear, consultar, avanzar y persistir reportes ficticios; las capturas muestran el resultado, no una grabación de todo el flujo. Antigüedad no significa prioridad ni tiempo abierto. No hay estudio de usabilidad con personas ni pruebas de lector de pantalla.

## GitHub y evidencia manual

- [CI diagnóstico 47266994034](https://github.com/DezartuR94/PulsoMX/actions/runs/47266994034): SUCCESS exacto de `3d9a2bd8c8467051aea19781c49cfc3ac23386d9`, todos los gates. No prueba causa histórica de Chrome ni valida cambios posteriores.
- [Actions vigente](https://github.com/DezartuR94/PulsoMX/actions) y [main vigente](https://github.com/DezartuR94/PulsoMX/tree/main): consultar SHA final y conclusión después de T6; no acreditados aún por este índice.
- [Release prevista v1.0.0](https://github.com/DezartuR94/PulsoMX/releases/tag/v1.0.0): **enlace condicional hasta publicación**; no afirmar publicada. Solo tras aprobación del SHA final de main y condiciones de entrega.

Si la rúbrica exige capturas de GitHub, el estudiante obtiene manualmente el run final con SHA visible y la vista de repositorio/release una vez realmente publicados. No hace falta repetir capturas de escritorio/móvil ya disponibles. No mostrar contraseñas, cookies, tokens, secretos, bases, exports ni configuración privada. La comprensión/exposición del estudiante y validación con dispositivo físico o lector de pantalla son manuales y no se declaran realizadas.

<a id="antecedentes-historicos-locales"></a>

## Antecedentes históricos locales

Las guías `docs/actividad-2-*.md` conservan resultados y decisiones de etapas previas. Algunos registros **LOCAL ONLY** se preservan en el equipo original, no están seleccionados para el checkout público y no son enlaces descargables. Un locator en código identifica el antecedente; no garantiza disponibilidad al evaluador. No crear archivos vacíos para simular evidencia ni publicar datos privados para reparar un enlace.

| Locator LOCAL ONLY | Contexto histórico |
|---|---|
| `evidence/actividad-2/backend-base/README.md` | Base, instalación y snapshots anteriores; los fixtures originales ya versionados se conservan. |
| `evidence/actividad-2/auth/` | Autenticación, salvedades TDD y resultados anteriores. |
| `evidence/actividad-2/reports/` | API, cronología y verificaciones anteriores. |
| `evidence/actividad-2/frontend/` | Integración, navegador y conteos históricos. |
| `evidence/actividad-2/docker/` | Primera validación Docker y volúmenes sintéticos históricos. |
| `evidence/actividad-2/cicd/runs/` | Registros locales históricos CI; ver enlaces remotos públicos cuando corresponda. |
| `evidence/actividad-2/rendimiento/runs/` | Medición REN-01 anterior, no reemplazada por la actual. |
| `evidence/actividad-2/lanzamiento/publicacion-1.0.0/` | Preparación histórica local, no prueba de publicación final. |
| `evidence/fase-2/antiguedad/` y `evidence/fase-2/ci/` | Raw de pruebas enfocadas; no sumar al inventario final ni publicar indiscriminadamente. |
| `evidence/fase-2/docker.json` | Detalle operativo solo local; usar resumen sanitizado público. |

Las dos capturas nuevas y los resúmenes actuales bastan para el alcance observado. Los históricos públicos ya versionados siguen siendo antecedentes; este índice no los reescribe ni los atribuye al candidato final.

## Key Learnings

- Un enlace publicable requiere un archivo seleccionado, no solo su existencia local.
- Las capturas con reloj controlado demuestran presentación, no cinco días reales de operación.
- Los resultados finales excluyen duplicaciones; la release exige su propia aprobación de SHA.
