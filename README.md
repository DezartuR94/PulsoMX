# PulsoMX · Fase 2

Aplicación académica de reportes vecinales con HTML, CSS y JavaScript, API Express y SQLite. **Versión 1.0.0 privada (`private: true`), no producción pública ni publicación npm.**

## Empezar por aquí

- [Entrega técnica consolidada](docs/fase-2-entrega-final.md): estado, requisitos, pruebas, operación, manual y límites.
- [Evidencias seleccionadas](evidence/fase-2/README.md): escritorio/móvil, resultados finales y Docker saludable.
- [CHANGELOG](CHANGELOG.md): cambios actuales separados de los antecedentes.

La instancia académica fue verificada en **http://127.0.0.1:3001/**, solo loopback, con volumen y secreto existentes conservados. Abrirla sin recrear cuentas ni regenerar secretos. Consultar el [manual breve](docs/fase-2-entrega-final.md#10-manual-breve-de-usuario) y el [procedimiento de operación](docs/fase-2-entrega-final.md#9-despliegue-respaldo-actualización-y-rollback) antes de intervenirla. No servir la raíz con un servidor estático.

## Funciones y permisos

- Ciudadanía y administración consultan y crean reportes ficticios con folio y fecha.
- Búsqueda, filtros, paginación y resumen comunitario; solo administración avanza Pendiente → En seguimiento → Resuelto y exporta JSON.
- Antigüedad del registro: “Registrado hoy”, “Hace 1 día”, “Hace 5 días”; conserva el estado, no indica prioridad oficial ni tiempo abierto.
- Reportes, cuentas y sesiones en SQLite; `localStorage` solo conserva el tema. No hay migración automática de reportes antiguos.
- Contraseñas Argon2id, sesiones, CSRF, autorización servidor, validación y cuotas. No hay registro público ni contraseñas predeterminadas.

## Validación observada

[Pruebas locales sobre `83c5de6`](evidence/fase-2/checks.json): backend 248 + 12 originales, frontend 22 (dos HTTP compartidas), Docker 10, CI 40 e instrumentación 8; todos aprobados, sin fallos/omisiones. Son **338 resultados de runners sin las dos duplicadas**, incluidos contenedores de subpruebas, no 338 escenarios independientes. No sumar pruebas enfocadas o repetidas.

[REN-01 actual](evidence/fase-2/ren01.json): p95 login 15.657708 ms y lecturas 46.138084 ms, parámetros originales y cuotas activas; auditoría actual cero avisos. No son garantías de producción. [Docker y recuperación sintética](evidence/fase-2/docker-resumen.json) aprobados; no se respaldó la DB estudiantil.

Los comandos de prueba se documentan en el consolidado; requieren entorno aislado y dependencias/navegador existentes. No ejecutar directamente `tests/run-tests.mjs`: sobrescribe evidencia original. Las [guías anteriores](docs/actividad-2-planificacion.md) son antecedentes; sus resultados no se reescriben. Los registros no publicados se identifican como [históricos locales](evidence/fase-2/README.md#antecedentes-historicos-locales).

## Entrega Git verificable

[CI diagnóstico 47266994034](https://github.com/DezartuR94/PulsoMX/actions/runs/47266994034) aprobado en `3d9a2bd8c8467051aea19781c49cfc3ac23386d9`; la causa del fallo anterior de Chrome no se recuperó ni se reprodujo. Solo se mejoró el diagnóstico, sin debilitar controles.

[![CI main](https://github.com/DezartuR94/PulsoMX/actions/workflows/ci-cd.yml/badge.svg?branch=main)](https://github.com/DezartuR94/PulsoMX/actions/workflows/ci-cd.yml?query=branch%3Amain)

El estado definitivo se comprueba en [main](https://github.com/DezartuR94/PulsoMX/tree/main), su [CI exacto](https://github.com/DezartuR94/PulsoMX/actions) y la [release v1.0.0](https://github.com/DezartuR94/PulsoMX/releases/tag/v1.0.0). La política exige CI aprobado del SHA final, revisión, seguridad y preservación antes de publicar; el cuerpo de la release identifica el SHA y run aprobados. Un enlace por sí solo no demuestra publicación. No confundir la entrega simulada de CI con producción pública.

## Límites

HTTP solo local; sin HTTPS desplegado, alta disponibilidad, cuotas distribuidas ni estudio con personas. Exportación en memoria; retención bajo confirmación, no borrado automatizado. Capturas móviles emuladas, con cabecera sticky sobre parte de filtros. ChatGPT y Gentle-Shell apoyan el trabajo; el estudiante responde por revisión, explicación y protección de datos.

## Key Learnings

- CI histórico no aprueba el candidato final.
- Antigüedad, estado y prioridad son distintos.
- Preservar datos requiere más que comprobar salud o conteos.
