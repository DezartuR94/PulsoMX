# Fase 2 · T1: diagnóstico de Chrome en CI

## Estado: diagnóstico aprobado en CI, causa histórica desconocida

El [run 47266994034](https://github.com/DezartuR94/PulsoMX/actions/runs/47266994034) terminó **SUCCESS** en el SHA exacto `3d9a2bd8c8467051aea19781c49cfc3ac23386d9`, con todos los gates aprobados. El fallo anterior **no se reprodujo** y su stderr privado no es recuperable mediante las fuentes públicas: no se identificó causa histórica ni se acredita una reparación de Chrome. El cambio solo añade cinco categorías diagnósticas seguras, sin modificar sandbox, navegador o timeouts. Este run no valida los cambios posteriores ni el futuro SHA final de `main`; exigir su propia aprobación. Ver [entrega consolidada](fase-2-entrega-final.md).

La ejecución [46551661536](https://github.com/DezartuR94/PulsoMX/actions/runs/46551661536), del commit `b8f6a7b84b6351147599480706e2d63da8053303`, terminó en fallo. La consulta de metadatos, logs públicos y el artefacto `pulsomx-browser-diagnostics` permite afirmar:

- `install` y `backend`: exit 0.
- `browser-dependencies`: exit 0, 41068 ms.
- `browser-provision`: exit 1, 16718 ms; Chrome alojado, versión no recuperada.
- Presupuesto disponible para el probe: 558931 ms; `timedOut: false`.
- stdout: 0 bytes; stderr: 3598 bytes, sin truncamiento; eventos: `[]`.

El stderr privado se excluye deliberadamente de los artefactos. Los logs públicos no contienen el error de Playwright/Chrome. No se puede distinguir un timeout interno de lanzamiento, un rechazo del sandbox, un ejecutable ausente, una biblioteca ausente u otro cierre del proceso. La duración por sí sola **no demuestra ninguna de estas causas**. El éxito histórico del run `46319332941` corresponde a otro commit y no valida este candidato.

## Cambio mínimo y señal esperada

El constructor existente de diagnósticos reconoce cinco nuevas categorías cerradas, exclusivamente en `browser-provision` de la estrategia Chrome alojada:

| Evento | Señal literal reconocida en los streams privados |
| --- | --- |
| `browser-launch-timeout` | `browserType.launch: Timeout <n>ms exceeded.` |
| `browser-executable-missing` | Error de `browserType.launch` por ejecutable inexistente o distribución `chrome` no encontrada |
| `browser-sandbox-error` | `No usable sandbox!` o `Failed to move to new namespace:` |
| `browser-shared-library-error` | `error while loading shared libraries:` |
| `browser-target-closed` | `browserType.launch: Target page, context or browser has been closed` |

Son síntomas, no un diagnóstico causal. En particular, un cierre del target no explica por qué terminó Chrome. El timeout de Playwright es distinto del campo `timedOut`, que sigue indicando solamente el timeout observado por el runner externo. Pueden aparecer varias categorías; texto desconocido sigue produciendo `[]`. La clasificación conserva el límite existente de lectura; si un stream está truncado, la ausencia de una categoría tampoco descarta el síntoma.

No se publican mensajes, rutas, nombres de bibliotecas, variables de entorno ni nuevos campos. El validador cerrado existente acepta únicamente estos identificadores adicionales. Se conservan los códigos de salida, el presupuesto monotónico de 600000 ms, el timeout del launcher de 15000 ms, `chromiumSandbox: true`, los canales predeterminados, las pruebas frontend y el bloqueo de entrega tras cualquier fallo. La instalación predeterminada y los probes locales no reciben las nuevas categorías. No hay fallback ni reintentos.

## Validación y siguiente paso

Runner autorizado, en copia aislada completa de las fuentes versionadas con dependencias existentes sin modificar:

```sh
node --test tests/ci/browser-diagnostics.test.mjs tests/ci/pipeline.test.mjs
```

Las pruebas cubren cada categoría, salida desconocida, privacidad, conservación de stderr privado, códigos de salida, presupuesto, validador y ausencia de entrega por el pipeline público. También conservan los eventos anteriores del instalador y de dependencias del sistema. Los registros exactos de RED/GREEN y comparación diferencial se conservan privadamente en `evidence/fase-2/ci/`; deben revisarse antes de seleccionar evidencias publicables.

La entrega diagnóstica ya fue observada en el run SUCCESS citado. RED/GREEN: 40 resultados finales aprobados; revisión independiente de esos 40 y probes complementarios, sin sumarlos al inventario de suites. No se conserva evidencia pública suficiente para probar causa o corrección del fallo original: S2 solo queda satisfecho en su parte diagnóstica/operativa, no causal. Si reaparece, las categorías podrán guiar investigación sin convertir síntomas en causa. T2–T6 y Docker/datos no forman parte de esa ejecución T1. Los raw en `evidence/fase-2/ci/` son LOCAL ONLY; consultar el [índice público y alcance local](../evidence/fase-2/README.md#antecedentes-historicos-locales).

## Key Learnings

- Un pipeline posterior aprobado no prueba por qué falló el anterior.
- La clasificación de síntomas preserva privacidad sin sustituir una causa demostrada.
