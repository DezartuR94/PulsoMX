# Registro de cambios

## 1.0.0 · Estado vigente de Fase 2

**Académico privado, no producción ni publicación npm.** Paquete/lock en 1.0.0. Trabajo desarrollado secuencialmente en `actividad-2-seguridad-devops`; integración segura en `main` y publicación condicionadas al CI exacto final. El SHA y run definitivos se verifican en GitHub y en el cuerpo de la release, no mediante un commit autorreferencial. [Entrega consolidada](docs/fase-2-entrega-final.md) e [índice de evidencia](evidence/fase-2/README.md).

- Indicador de antigüedad desde `createdAt`, separado del estado/prioridad; módulo puro, sin dependencias ni esquema nuevos (`83c5de6`).
- Diagnóstico Chrome: cinco categorías sanitizadas; [run 47266994034](https://github.com/DezartuR94/PulsoMX/actions/runs/47266994034) SUCCESS exacto de `3d9a2bd8c8467051aea19781c49cfc3ac23386d9`. Fallo antiguo no reproducido, causa no recuperable; no se declara reparación de Chrome ni aprobación del futuro SHA final.
- Pruebas aisladas actuales: 248 backend + 12 originales, frontend 22 (dos HTTP compartidas), Docker 10, CI 40 e instrumentación 8; todos exit 0, cero fallos/omisiones. 338 resultados sin duplicadas, incluidos contenedores, no escenarios independientes; [checks.json](evidence/fase-2/checks.json).
- Auditoría actual cero avisos; REN-01 repetido con parámetros originales: p95 login 15.657708 ms, lecturas 46.138084 ms; [datos seguros](evidence/fase-2/ren01.json), sin garantía de producción.
- Docker local saludable en loopback 3001, volumen/secreto y huellas completas conservados; respaldo/restauración/rollback solo sintéticos PASS. No respaldo de DB estudiantil; [resumen](evidence/fase-2/docker-resumen.json).
- Documentación consolidada, antecedentes etiquetados y enlaces públicos seleccionados. Revisión manual e independiente realizadas; nativa no disponible, sin autoridad nativa ni mantenimiento del harness.

Exigir CI del SHA final de [main](https://github.com/DezartuR94/PulsoMX/tree/main) en [Actions](https://github.com/DezartuR94/PulsoMX/actions) antes de publicar. [v1.0.0 prevista](https://github.com/DezartuR94/PulsoMX/releases/tag/v1.0.0): **enlace condicional hasta publicación**. El resultado anterior no valida este cierre. Permanecen HTTP local, exportación en memoria, cuotas de un proceso y límites de pruebas humanas/accesibilidad.

## Antecedente · 1.0.0 académico antes de Fase 2

> Registro histórico: las afirmaciones siguientes describen su etapa, no el estado vigente. Se conservan los resultados originales.

**Publicación académica autorizada, no producción.** `package.json` y ambas versiones raíz del lock se alinean a **1.0.0**, sin cambios de dependencias, scripts o motores; se mantiene `private: true`, sin publicación npm. Candidato previo a publicación: no acredita commit, push, nuevo CI, reconstrucción Docker ni etiqueta ejecutados. La etiqueta `v1.0.0` queda condicionada al CI exitoso del nuevo SHA y a la verificación local con datos/volumen/secreto conservados.

### Acumulado respecto al primer prototipo

- Del prototipo HTML/CSS/JavaScript con reportes en `localStorage` a API protegida, SQLite, autenticación y roles: ciudadanía consulta/crea; administración también avanza estados y exporta.
- Frontend conectado al servidor; el tema permanece local. Los datos originales de `localStorage` no se importan, borran ni migran automáticamente.
- Docker/Compose local y CI existentes verificados en etapas anteriores; REN-01 aprobado históricamente, no vuelto a medir en este cierre. El CI exitoso de `97590d6` no valida cambios locales nuevos.

### Este cierre académico

- MOB-01: ajuste mínimo `overflow-wrap: anywhere` en metadatos de tarjetas para zona larga en móvil, sin recorte. RED real y dos pruebas seleccionadas GREEN; posteriormente, regresiones completas locales aprobadas: backend 244 + 12 originales, frontend 20, Docker unitario 10, CI unitario 29 e instrumentación REN-01 8. Conteos por grupo, no suma de casos únicos; ver [verificación final](evidence/actividad-2/lanzamiento/verificacion-final.md).
- Guía breve de inicio/uso/salud/detención, mantenimiento planificado, SemVer y condiciones del cierre Git autorizado.

Los informes enlazados y `propuesta-version.md` reflejan el cierre previo; la autorización posterior permite publicación, sin reescribir sus metadatos o resultados históricos. Autorización y pruebas nuevas: referencia local `evidence/actividad-2/lanzamiento/publicacion-1.0.0/`, excluida de la selección publicable. Verificar el run del SHA que se etiqueta en [GitHub Actions](https://github.com/DezartuR94/PulsoMX/actions), no reutilizar el CI histórico.

Ver [guía de Fase 4](docs/actividad-2-lanzamiento-mantenimiento.md), [incidencia/comparativa](evidence/actividad-2/lanzamiento/incidencia.md) y [cronología TDD histórica](docs/actividad-2-cronologia-tdd.md). Persisten HTTPS real pendiente, exportación en memoria y cuotas de un proceso; no se agregan funcionalidades ni dependencias.

## Key Learnings

- Conservar resultados históricos no significa atribuirlos al código actual.
- La publicación exige CI del SHA final, no una ejecución anterior.
