# Verificación final local · Cierre académico

**Regresiones locales completas aprobadas; 1.0.0 sigue siendo propuesta académica sin publicar, no producción.** Este informe resume pruebas reales del padre y la revisión independiente recibida; su redacción no ejecutó pruebas adicionales. Paquete y lock permanecen en **0.1.0**.

## Resultados completos del padre

Job22 terminó con exit **0**, aproximadamente **31 s**. Se usó una copia completa de 92 fuentes rastreadas actuales en directorio temporal no oculto, HOME/TMP aislados y dependencias existentes sin cambios. La configuración npm se copió opacamente, sin mostrar contenido. No se reinstalaron dependencias ni se ejecutaron red, nuevo build/despliegue Docker, CI remoto o benchmark REN-01. El temporal propio fue eliminado.

| Grupo / comando ejecutado en la copia | Resultado |
|---|---|
| `npm test` | Backend **244/244** + originales **12/12** = **256** |
| `PULSOMX_BROWSER_CHANNEL=chrome npm run test:frontend` | **20/20**: 16 navegador + 2 HTTP + 2 compatibilidad |
| `node --test tests/docker/deployment.test.mjs tests/docker/runtime-transport.test.mjs` | Docker unitario **10/10** |
| `node --test tests/ci/browser-diagnostics.test.mjs tests/ci/pipeline.test.mjs` | CI unitario **29/29** |
| `node --test tests/performance/ren01.test.mjs` | Instrumentación REN-01 **8/8**, no nueva medición |

Todos los grupos: exit 0, cero fallos, omisiones o timeouts. Las dos pruebas HTTP de frontend también están en backend: **no sumar las suites como casos únicos**. Chrome existente **158.0.8127.37**, Mac, sandbox y fixtures aisladas; no prueba Linux ni una nueva imagen.

Traza local conservada: `runs/parent-corrected-gnym_snp/proof.json`. Los paths de runs/helpers/logs de este informe son referencias locales, no enlaces ni archivos seleccionados para publicar.

## Incidente del primer aislamiento, preservado

Job21 falló: backend **241/244** (3 fallos; originales no alcanzados), frontend **2/20** (18 fallos), CI **28/29** (1 fallo); Docker **10/10** e instrumentación REN **8/8** aprobaron. Registro local intacto: `runs/parent-final-fr8rog0b/proof.json`.

El contraste público con la aplicación real y SQLite en memoria probó **HTTP 500 en copia bajo directorio oculto frente a 200 en directorio visible**: `sendFile` rechazaba el ancestro oculto. Además, CI fallaba por ENOENT al omitir la configuración npm rastreada. Evidencia local: `isolation-incident.json`.

Solo se corrigió la preparación de la copia: ubicación no oculta y cierre completo de 92 archivos. Sin cambios de aplicación, seguridad, CSS o tests entre ambos jobs. No fue RED de producto ni timeout del proceso ni repetición ciega; el fallo original no se borró.

## MOB-01 y evidencia visual

Simulación sintética, sin personas ni dispositivos físicos: título de 70 `T`, zona de 50 `Z`, viewport **390×844**. RED auténtico: una prueba seleccionada falló antes del CSS. Corrección mínima: `.report-meta span { overflow-wrap: anywhere; }`; GREEN posterior **2/2 seleccionadas**, incluida preservación normal escritorio/móvil/temas.

Documento **537→390 px**, tarjeta **517.234375→350 px**, zona **467.234375→300 px / dos líneas**; texto íntegro sin ocultar ni recortar. Diferencial normal a 1280/390 px y ambos temas idéntico en geometría/textos, sin errores JS/consola.

[Comparativa](mobile-before-after.png) **840×1000**: dos originales completos **390×844**, escala 1:1, sin recortes. El padre y el verificador la abrieron y confirmaron visualmente desbordamiento antes/envoltura después. El después suplementario usa scroll; la cabecera sticky puede variar. Antes original intacto.

El primer control de alineación visual falló por **288.703125 frente a 289 px**; se ajustó únicamente la tolerancia visual a <1 px, conservando ambos intentos y sin relajar el assert de ancho de la aplicación. No fue RED de producto ni refactor. [Incidencia y cronología T1](incidencia.md); las salvedades históricas TDD permanecen intactas.

## Revisión independiente y aclaración S1

[Informe recibido](verificacion-independiente.md), verificador `mx2i6c9f-1i-zy4f`: ejecutó por su cuenta **2/2 seleccionadas**, exit 0, **7.78 s**, Chrome con sandbox. Verificó layout compartido normal escritorio/móvil/temas (Risk: item 3) y MOB-01. La suite completa del padre fue recibida, no reejecutada por él. La evaluación nativa no estuvo disponible por el alcance untracked del repositorio; no se intentó mantenimiento ni se inventó autoridad de revisión. La verificación independiente sí se ejecutó.

Su dictamen inicial fue **FAIL documental; navegador PASS**. Único bloqueo S1: no distinguir fuentes corregidas de imagen Docker previa. La [guía](../../../docs/actividad-2-lanzamiento-mantenimiento.md#iniciar-sin-alterar-la-instancia-existente) ya aclara que MOB-01 se probó solo en fuentes/fixtures; la imagen existente conserva el CSS anterior porque Dockerfile lo copia y Compose no monta fuentes.

Incorporarlo al servicio requiere un rebuild futuro aprobado, en ventana acordada, conservando exactamente secreto y volumen. **No se reconstruyó, reinició ni verificó una imagen nueva.** El padre leyó la aclaración y dio por resuelto el único hallazgo S1 mediante comprobación documental. No se atribuye una nueva reevaluación independiente ni se repitieron pruebas funcionales.

## Preservación, privacidad y cobertura

El control independiente observó **25 históricos y 88 otras fuentes intactos**, 92/92 fuentes iguales a la copia probada, HEAD `97590d6` e índice vacío. Las únicas fuentes rastreadas modificadas de esta etapa son CSS, test navegador y README; esta última vuelve a cambiar solo para reflejar el cierre documental.

La selección preliminar de 19 archivos tenía hashes/tamaños coincidentes y cero patrones privados comprobados; seis PNG sin chunks textuales/EXIF y 24 enlaces/fragmentos válidos recibidos. No es certificación universal de secretos. La [propuesta](propuesta-version.md) pasa a **21 rutas** añadiendo únicamente estos dos informes. **Control final del padre aprobado:** 21 rutas seleccionadas sin patrones privados comprobados, enlaces y fragmentos válidos, 25 históricos y 88 otras fuentes intactos. Es un control acotado, no certificación universal de secretos. Traza local: `publication-review-final.json`.

| Spec | Entrega y límite |
|---|---|
| S1 | Inicio/uso/salud/detención documentados con Compose existente; distinción fuentes/imagen aclarada, sin despliegue público. |
| S2 | MOB-01 reproducible, corrección mínima y comparación auténtica; pruebas enfocadas y completas locales aprobadas. |
| S3 | Plan de errores/dependencias/seguridad/respaldos/pruebas, SemVer y CHANGELOG; mantenimiento planificado, no ejecutado. |
| S4 | Regresiones e independiente observados; propuesta Git explícita. Control documental final del padre aprobado, sin operaciones Git. |
| S5 | Guía, incidencia, imagen y este resumen; comandos futuros en propuesta revisable. |
| S6 | Sin nuevas funciones/dependencias/controles, mantenimiento del harness ni cambios a datos/cuentas/volúmenes existentes. Históricos preservados; sin escrituras Git. |

El CI **46319332941 / 97590d6** y REN-01 son antecedentes históricos, no validación remota de los cambios locales ni nueva medición. Un nuevo CI del SHA aprobado será requisito de una eventual etiqueta, no de esta entrega únicamente propuesta. Persisten HTTPS real pendiente, exportación en memoria y cuotas de un proceso.

**Detenerse aquí:** sin commit, push, tag, merge, cambios de versión ni despliegue. El estudiante conserva la decisión; no se inicia otra etapa.
