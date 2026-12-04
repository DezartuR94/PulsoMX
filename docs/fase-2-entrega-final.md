# PulsoMX · Entrega técnica consolidada de Fase 2

**Versión 1.0.0 académica y privada; no producción.** La aplicación conserva su arquitectura, incorpora antigüedad del registro y tiene pruebas y operación Docker local aprobadas. Este informe reúne el cierre técnico observado, no declara una release publicada ni sustituye la evaluación del estudiante.

## 1. Estado y ruta de revisión

1. Revisar la [trazabilidad](#4-trazabilidad-de-requisitos) y los [resultados](#5-pruebas-resultados-y-seguridad).
2. Consultar el [índice de evidencias](../evidence/fase-2/README.md), con solo dos capturas actuales.
3. Abrir la instancia local según el [manual](#10-manual-breve-de-usuario). No recrearla para demostrarla.
4. Confirmar la entrega Git definitiva en los enlaces vivos de esta sección, no inferirla de un resultado anterior.

| Aspecto | Estado comprobado y límite |
|---|---|
| Código funcional | Antigüedad en `83c5de6`; operación y evidencias en `2a1bce0`, rama `actividad-2-seguridad-devops` al preparar este documento. |
| Pruebas locales | Suites completas sobre `83c5de6`, todas con salida 0; detalle en [checks.json](../evidence/fase-2/checks.json). No son CI del futuro SHA final. |
| Docker | Servicio saludable en `http://127.0.0.1:3001`, mismo volumen y secreto; dos usuarios y un reporte preservados. Estado observado, no disponibilidad perpetua. |
| CI diagnóstico | [Run 47266994034](https://github.com/DezartuR94/PulsoMX/actions/runs/47266994034): SUCCESS, todos los gates, SHA `3d9a2bd8c8467051aea19781c49cfc3ac23386d9`. No valida los cambios posteriores. |
| Integración final | El SHA y run definitivos se consultan en [Repositorio/main](https://github.com/DezartuR94/PulsoMX/tree/main) y [Actions](https://github.com/DezartuR94/PulsoMX/actions). La entrega exige integración segura y CI de ese SHA, no el run diagnóstico anterior. |
| Release prevista | [v1.0.0](https://github.com/DezartuR94/PulsoMX/releases/tag/v1.0.0), **enlace condicional hasta su publicación**. Exigir CI aprobado del SHA final de `main`, revisión, seguridad y persistencia antes de publicar. No sustituir etiquetas existentes. |

El SHA, run y release definitivos corresponderán al informe de entrega y al cuerpo de la release, si procede. No se inventan aquí para perseguir un documento que se actualice a sí mismo después de cada commit.

## 2. Objetivos, alcance y backlog final

**Objetivo:** demostrar registro y seguimiento vecinal con controles básicos verificables, preservación de datos y una sola mejora innovadora. Público: estudiante y evaluador académico; únicamente información ficticia.

Dentro del alcance: acceso por alias, dos roles, creación y consulta paginada, búsqueda/filtros, resumen, transición de estados y exportación administrativa; tema claro/oscuro, vista adaptable, antigüedad, pruebas aisladas y Docker loopback. No se importan ni borran los reportes originales de `localStorage`.

| Trabajo / prioridad de cierre | Resultado y siguiente acción |
|---|---|
| T1 · Diagnóstico CI | Concluido en lo observable: cinco categorías seguras, pipeline posterior aprobado. Causa histórica no recuperada; no se declara reparación de Chrome. |
| T2 · Antigüedad | Implementada, probada y revisada; sin esquema ni dependencias nuevos. |
| T3 · Validación aislada | Concluida: suites, auditoría y REN-01 actuales; no sumar repeticiones. |
| T4 · Operación local | Concluida: salud, preservación, flujos sintéticos, respaldo/restauración y rollback aislados. |
| T5 · Documentación | Este consolidado, índices y avisos históricos; revisión de lectura y enlaces, sin operaciones runtime. |
| T6 · Entrega Git | Criterio de cierre: selección explícita, revisión, push e integración segura; CI exacto de `main` y release solo si cumple. Su comprobante definitivo se conserva en GitHub y en el informe final, no en un SHA autorreferencial. |
| Mantenimiento posterior | HTTPS antes de salir de loopback; capacidad/exportación y límites distribuidos solo con necesidad y autorización. No implementados. |

No se añaden las otras propuestas de innovación, migraciones, registro público, adjuntos, recuperación de contraseña ni despliegue público.

## 3. Arquitectura y tecnologías conservadas

```text
Navegador (HTML/CSS/JS; localStorage solo para tema)
   │ mismo origen: fetch, cookie HttpOnly y token CSRF en memoria
Express (sesión → permisos → validación → servicios → SQL parametrizado)
   │
SQLite privada (cuentas, reportes, sesiones) en volumen Docker
```

El navegador es no confiable. El servidor genera folio, fecha, autor y estado; consulta el rol en cada petición. Solo sirve archivos públicos permitidos, nunca la raíz, base, respaldos o configuración. `js/core.mjs` histórico sigue intacto; `js/report-age.mjs` separa cálculo puro y presentación de `js/app.js`. No hay microservicios ni servicios externos de pago.

| Tecnología fijada | Función |
|---|---|
| Node 26.13.0 / npm 11.20.0 | Runtime y herramientas de la medición local; restricciones en `package.json`, lock existente. |
| Express 5.3.0 / better-sqlite3 13.2.0 | HTTP y SQLite parametrizada; SQLite observado 3.54.1. |
| argon2 0.45.2 | Argon2id, `m=19456 KiB,t=2,p=1`, sal de biblioteca. |
| express-session 1.19.0 / Helmet 8.3.0 | Sesiones con adaptador SQLite propio y cabeceras defensivas. |
| @inquirer/password 5.3.1 | Aprovisionamiento interactivo sin eco de contraseña; sin credenciales predeterminadas. |
| Playwright 1.58.2 / node:test | Navegador real y pruebas HTTP/unitarias; Playwright solo desarrollo. |
| Docker / Compose / GitHub Actions | Imagen Node fijada por tag, servicio no root y entrega CI simulada. No es publicación npm (`private: true`). |

El Dockerfile no fija digest de la imagen base; reconstruir depende del registro/caché. La verificación local ARM64 no demuestra todas las plataformas.

## 4. Trazabilidad de requisitos

Los **17 identificadores** proceden del [diseño histórico](actividad-2-planificacion.md#3-requisitos-identificados-y-criterios-de-aceptación): 12 SEG, cuatro PRI y REN-01. La matriz siguiente no crea nuevos IDs funcionales ni certifica seguridad. **C** = [checks.json](../evidence/fase-2/checks.json); **D** = [docker-resumen.json](../evidence/fase-2/docker-resumen.json); **V** = [verificación independiente](../evidence/fase-2/verificacion-independiente.md); **R** = [ren01.json](../evidence/fase-2/ren01.json).

| Requisito | Implementación | Prueba / esperado | Obtenido y evidencia |
|---|---|---|---|
| SEG-01 · Autenticación | `server/auth.mjs`, identidad servidor | Login válido 200; inválido/inexistente 401 uniforme; rutas protegidas 401 | Aprobado en backend; flujos sintéticos Docker. C, D. |
| SEG-02 · Hash seguro | `server/passwords.mjs`, Argon2id | Parámetros y sales correctos; sin hashes en API | Aprobado en integración con DB ficticia; no se debilita hash. C. |
| SEG-03 · Contraseña | Política 15–128 puntos Unicode, sin recorte | Límites 14/15/128/129, espacios y Unicode | Aprobado; aprovisionamiento local interactivo. C. |
| SEG-04 · Sesión | Store SQLite, cookie HttpOnly/SameSite, rotación y expiración | Revocar SID; 30 min inactiva/8 h absoluta; persistir al reiniciar | Aprobado backend y sesiones tras restauración sintética. Secure probado en socket cifrado aislado, no TLS desplegado. C, D. |
| SEG-05 · Autorización | `server/security.mjs`, rol consultado por petición | Ciudadano PATCH/export 403; administrador autorizado | Aprobado HTTP y Docker, sin mutación de negocio al rechazo. C, D. |
| SEG-06 · Validación | Tipos/campos exactos, límites, metadatos servidor | Inválidos 400; cuerpo excesivo 413; MIME 415; sin suplantación | Aprobado; cuotas/negocio observados en pruebas aplicables. C. |
| SEG-07 · XSS | Texto plano y `textContent`, CSP adicional | Payload literal; sin elementos ejecutables ni efectos | Aprobado navegador real; no depende solo de CSP. C. |
| SEG-08 · CSRF | Token de sesión y origen exacto en cambios | Ausente/incorrecto/ajeno 403 sin mutación de negocio | Aprobado login/logout/POST/PATCH. C. |
| SEG-09 · SQLi | Consultas preparadas y estructura constante | Inyección no autentica ni cambia consulta; apóstrofo se conserva | Aprobado HTTP/SQLite sintética. C. |
| SEG-10 · Consumo | 5/alias y 30/IP por 15 min; general 120/min; creación 10/min | Siguiente intento 429/Retry-After; ventanas/capacidad acotadas | Aprobado; contadores de un proceso, no protección distribuida. C, R. |
| SEG-11 · Estados | Escritura condicionada por estado anterior | Pendiente → En seguimiento → Resuelto; inválido 409; inexistente 404 | Aprobado, competencia un 200/un 409; flujo real sintético. C, D. |
| SEG-12 · Configuración | Secreto externo, errores genéricos, lista pública | Rechazar configuración insegura; privados 404, sin rutas/SQL | Aprobado; secreto conservado solo en memoria en operación. C, D, V. |
| PRI-01 · Minimización | Alias ficticio y DTO sin autor/cuentas | API no expone hashes/sesiones/relación interna | Aprobado en pruebas; texto libre aún puede contener datos sensibles. C. |
| PRI-02 · Aviso | Aviso académico y confirmación de privacidad, sin rastreo externo | Aviso visible; no prometer anonimato | Aprobado interfaz; no es evaluación legal ni estudio humano. C. |
| PRI-03 · Retención | Política de eliminación bajo confirmación; sesiones/contadores expiran | Retención propuesta: cierre + máximo 30 días; logs 7 días | **Parcial operativo:** política documentada, no eliminación ni calendario automatizados; no se borraron datos/copias existentes. C verifica expiración, no ejecución de la política. |
| PRI-04 · Exportación/logs | JSON mínimo solo administrador; registros sin secretos | DTO permitido, ciudadano 403; no autor ni credenciales | Aprobado controles automatizados; borrado separado de exports es responsabilidad del operador. C, D. |
| REN-01 · Rendimiento | Paginación ≤50 y benchmark aislado, cuotas reales | p95 login ≤1000 ms; lectura ≤500 ms, sin errores | PASS: 15.657708 / 46.138084 ms respectivamente. R, C. |

### Funciones sin identificadores formales y nueva antigüedad

| Función | Implementación / prueba | Resultado / evidencia |
|---|---|---|
| Registro y folio | Formulario → POST validado, SQLite; creación 201 y recarga | Aprobado backend, originales y navegador; C, D. |
| Consulta y seguimiento | Búsqueda sin tildes, filtros, páginas, resumen y estados | Aprobado; dos GET separados no son una foto transaccional. C. |
| Tema/exportación | Tema local; exportación por rol servidor | Regresión aprobada; exportación carga todo en memoria. C. |
| Antigüedad del registro | `createdAt` → módulo puro → texto accesible en tarjeta | Cuatro pruebas puras incluidas en backend y dos nuevas browser incluidas en frontend; aprobadas. C, [guía](fase-2-antiguedad.md), [UI](../evidence/fase-2/ui.json), V. |

## 5. Pruebas, resultados y seguridad

Son ejecuciones **ya observadas por el padre** en copia aislada, no comandos ejecutados por este cierre documental. No se tocaron bases del estudiante ni se sobrescribieron históricos. Comandos y duraciones exactas están en C.

| Comando registrado | Aprobadas | Fallidas / omitidas | Interpretación |
|---|---:|---:|---|
| `npm test` | 248 backend + 12 originales | 0 / 0 | Backend incluye seguridad, integración HTTP/SQLite y cuatro nuevas puras. |
| `npm run test:frontend` | 22 | 0 / 0 | 18 browser + 2 compatibilidad + 2 HTTP; estas últimas también están en backend. |
| `node --test tests/docker/deployment.test.mjs tests/docker/runtime-transport.test.mjs` | 10 | 0 / 0 | Configuración y transporte; no sustituye operación Docker real. |
| `node --test tests/ci/browser-diagnostics.test.mjs tests/ci/pipeline.test.mjs` | 40 | 0 / 0 | Diagnóstico sanitizado y gates. |
| `node --test tests/performance/ren01.test.mjs` | 8 | 0 / 0 | Instrumentación, no ocho benchmarks. |

Sin contar dos HTTP duplicadas: **248 + 12 + (22 − 2) + 10 + 40 + 8 = 338 resultados de runners**, incluidos contenedores de subpruebas; **no son 338 escenarios independientes**. No sumar pruebas enfocadas, repeticiones, probes independientes, medición REN-01 ni flujos Docker a ese inventario. Los resultados antiguos 254/256 y frontend 19/20 permanecen históricos, no se reemplazan en sus informes.

### Casos: esperado frente a obtenido

| Caso con datos ficticios | Esperado | Obtenido / evidencia |
|---|---|---|
| Acceso, registro, recarga y administración | Crear/consultar, persistir y avanzar solo con rol correcto | Aprobado suites y flujo Docker; C, D. |
| Rechazos CSRF/rol/validación | Error correcto, reportes y resumen sin cambios | Aprobado pruebas HTTP; C. Contadores de seguridad se verifican según su regla, no se exige que todos permanezcan intactos. |
| XSS almacenado | Mostrar caracteres sin ejecución, también al recargar | Aprobado Chrome aislado; C. |
| Hoy, un día y cinco días | “Registrado hoy”, “Hace 1 día”, “Hace 5 días” | Aprobado pruebas puras/browser; C y guía de antigüedad. |
| Fecha inválida/futura, medianoche y DST | Mensaje seguro, no normalizar fecha imposible; día calendario correcto | Aprobado pruebas unitarias y cambio de día en UI; C. |
| Reporte Resuelto | Conservar estado/fecha; no sugerir tiempo abierto | Aprobado suite y UI Docker; C, D, UI. |
| Restaurar y cambiar de imagen | Misma integridad, filas, reportes exactos y sesiones sintéticas | PASS, tres volúmenes separados, rollback anterior y retorno a candidata; D, V. |
| Móvil/escritorio | Texto legible, sin desbordamiento horizontal | Aprobado automatizado; capturas actuales 1440/390, pruebas adicionales 320. No prueba dispositivo físico, lector de pantalla ni personas. |

Auditoría actual: `npm audit --json --fetch-timeout=10000 --fetch-retries=0`, exit 0, **cero avisos de vulnerabilidad** en todas las severidades (C). Es una consulta puntual de dependencias; no pentest ni garantía de ausencia de defectos. No se desactivaron pruebas, sandbox, hashing ni cuotas.

### CI y causa histórica desconocida

El fallo antiguo de `browser-provision` no se reprodujo. Su stderr privado no fue recuperable en logs/artefactos públicos: no hay evidencia para atribuirlo a sandbox, timeout, bibliotecas o Chrome. Solo se añadieron cinco categorías cerradas de síntomas, sin cambiar navegador, sandbox ni tiempos. El run diagnóstico SUCCESS acredita funcionamiento en ese SHA, **no una reparación causal** ni el CI del futuro `main`. Ver [diagnóstico vigente](fase-2-ci.md).

Hubo revisión manual del código y revisiones técnicas independientes, con [alcance atribuido](../evidence/fase-2/verificacion-independiente.md). La revisión nativa no estuvo disponible por assets desactualizados/alcance untracked del harness; no se hizo mantenimiento ni se obtuvo autoridad nativa. No equivale a omitir las revisiones efectivamente realizadas.

## 6. Rendimiento observado y recursos

REN-01 actual: `node scripts/performance/ren01.mjs`, exit 0, PASS. [Datos crudos seguros](../evidence/fase-2/ren01.json), sin reescribir la medición histórica.

| Condición o métrica | Registro actual |
|---|---|
| Datos y tráfico | 1000 reportes, 20 cuentas/login secuenciales; 100 lecturas, diez clientes en diez oleadas, páginas de máximo 50. |
| Login p50 / p95 | 14.295042 / 15.657708 ms; objetivo p95 ≤1000 ms. |
| Lecturas p50 / p95 | 8.180375 / 46.138084 ms; objetivo p95 ≤500 ms. |
| Respuestas | 20 + 100 HTTP 200; cero errores y 429. |
| Comparabilidad | Mismos parámetros, hijo y DB entre fases; espera real de 61014.871542 ms monotónicos; cuotas intactas. |
| Entorno | Apple M3 ARM64, ocho núcleos lógicos, 8 GiB RAM, darwin 25.5.0; versiones de sección 3. Otras cargas del SO no completamente controladas. |
| CPU servidor | Autenticación 98.896885%; lecturas 81.670250%; 100% equivale a un núcleo lógico. |
| Pico RSS muestreado | Autenticación 73487376 bytes; lecturas 44651608 bytes, cadencia 100 ms (puede perder picos cortos). |

No se descartó el primer login ni se precalentó el hash ficticio perezoso. CPU de autenticación incluye preparación CSRF y renovación; latencia objetivo mide POST completo. Fixtures y espera quedan fuera de ventanas de latencia/CPU. Es HTTP loopback finito: no garantiza producción, TLS, redes públicas, cargas ilimitadas ni capacidad distribuida.

Administración de recursos: un proceso, una DB, dependencias fijadas, uso de herramientas locales existentes y sin servicios de pago. El ensayo conserva tres volúmenes sintéticos y la imagen anterior: ocupan disco, no eliminarlos automáticamente. El estudiante debe inventariarlos antes de cualquier limpieza autorizada; no se inventan costo, horas ni ahorro cuantitativo.

## 7. Gestión, planificación y riesgos

### Cambios y prácticas inspiradas en CMMI

Se aplican trazabilidad requisito→prueba→evidencia, backlog acotado, control de versiones, revisiones y registro de riesgos/resultados. Son **prácticas inspiradas en CMMI, sin evaluación de madurez ni certificación**.

Un cambio futuro requiere describir motivo y aceptación, revisar impacto en seguridad/datos, probar con fixtures, conservar evidencias, revisar diff y autorizar entrega. Separar unidades coherentes; nunca adición global de archivos. No regenerar baselines para ocultar diferencias documentales legítimas ni reescribir salvedades TDD históricas. CI debe bloquear entregas con fallos.

| Plan o cronología | Naturaleza y registro |
|---|---|
| Estimación inicial | 4–6 unidades y 900–1400 líneas autorales: estimación de planificación, no esfuerzo medido ni compromiso cumplido. |
| Secuencia | T1 diagnóstico → T2 antigüedad → T3 pruebas → T4 operación → T5 documentación → T6 entrega condicional. Sin fechas de trabajo inventadas. |
| Registro real T3 | Job aislado exit 0, aproximadamente 1 min 49 s; cada comando conserva duración en checks.json. No son horas trabajadas. |
| Registro real T4 | Una operación exit 0, aproximadamente 59 s; incluye ensayo sintético y actualización preservada. No mide tiempo humano. |
| Desviación | Causa histórica de Chrome no recuperable; se cerró observación operativa sin fabricar causa. El cierre Git requiere su propio comprobante externo. No existe registro completo de horas para comparar estimado vs. real. |

### Matriz de riesgos vigente

Evaluación **cualitativa propuesta**, no probabilidades medidas: probabilidad/impacto baja=1, media=2, alta=3; producto 1–2 bajo, 3–4 medio, 6–9 alto. Responsable de seguimiento: estudiante mantenedor.

| Riesgo | P × I inicial | Mitigación / evidencia | Residual y acción |
|---|---|---|---|
| Pérdida de DB/secreto al actualizar | 2×3 alto | Huellas completas, mismo volumen/secreto, imagen previa; D | Medio: no existe respaldo de DB estudiantil en este ensayo; planificar copia autorizada. |
| Exposición de datos o credenciales | 2×3 alto | Loopback, permisos, selección sanitizada, sin bases/logs privados | Medio: revisar texto libre y exports, nunca publicar secretos. |
| Acceso/CSRF/XSS/SQLi | 2×3 alto | Roles, tokens, DOM seguro, parámetros y pruebas; C | Medio: nuevas rutas exigen revisión; no certificación. |
| CI final no aprobado | 2×3 alto | Exigir run exacto del SHA final de main | Medio hasta T6; bloquear release ante fallo. |
| Causa de Chrome sin evidencia | 2×2 medio | Categorías seguras y causa desconocida explícita | Medio; investigar solo si reaparece, sin hipótesis convertidas en hechos. |
| Saturación de proceso/exportación | 2×2 medio | Cuotas/paginación y REN-01 finito | Medio; memoria y límites no distribuidos. |
| Reloj/zona incorrectos o confusión de prioridad | 2×2 medio | Etiqueta de registro, futuro explícito, estado conservado | Medio: depende del navegador, no antigüedad oficial. |
| Evaluación móvil incompleta | 2×2 medio | Viewports y dos capturas sintéticas | Medio: revisar teclado/lector/dispositivo; cabecera sticky sobre filtros en captura móvil. |

## 8. Innovación y uso responsable de IA

La única innovación implementada mide **días calendario locales desde `createdAt`**, no horas completas, urgencia ni duración abierto. Mantiene el estado original, incluso Resuelto. Fechas inválidas muestran “Fecha de registro no disponible”; futuras, “Fecha de registro futura”. Se recalcula al cargar, volver a foco/visibilidad y cada minuto sin peticiones API adicionales; depende del reloj/zona del navegador. No modifica SQLite ni incorpora dependencias. Detalle y límites en la [guía de antigüedad](fase-2-antiguedad.md).

ChatGPT sirve de apoyo para estructurar explicaciones, contrastar requisitos y preparar material académico. Gentle-Shell apoya inspección, implementación y verificaciones acotadas; su salida no sustituye evidencia ni autoridad de revisión. El estudiante mantiene la responsabilidad de revisar exactitud, ejecutar solo acciones autorizadas, proteger datos, citar apoyo de IA según la institución y explicar decisiones con sus propias palabras. Este informe **no afirma que el estudiante ya comprendió personalmente cada línea**, ni atribuye opiniones o pruebas humanas inexistentes. No enviar secretos o datos personales a la IA; contrastar sugerencias con código, documentación primaria y pruebas reales.

## 9. Despliegue, respaldo, actualización y rollback

**Tres conceptos distintos:** Docker local es la demostración académica actual; CI prepara una imagen comprobada como entrega simulada; producción pública no está desplegada ni autorizada. La operación actual y sus barreras están en la [guía operativa](fase-2-operacion.md).

Resultados: servicio `pulsomx` del proyecto `pulsomx-docker-local`, UID 1000, volumen `pulsomx-docker-local_pulsomx-data`, único puerto `127.0.0.1:3001:3000`, health 200. Huellas de todas las filas de usuarios/reportes y esquema iguales antes/después, integridad `ok`; no se inició sesión en cuentas existentes ni se escribieron sus reportes. D y V documentan observación, no acceso privado público.

### Procedimiento futuro seguro (instrucciones, no ejecución nueva)

1. **Preparar ventana:** responsable identifica proyecto/volumen/puerto, imagen actual y anterior por ID; conserva configuración y el mismo secreto fuera de Git sin imprimirlo. No reutilizar helpers privados de ejecución única. Si falta identificación o autorización, detenerse.
2. **Preservar antes:** obtener conteos, huellas canónicas de todas las filas de negocio ordenadas por ID, esquema e integridad mediante acceso autorizado y sanitizado. No volcar filas, entorno ni hashes individuales de contraseña. Una cuenta de filas no basta.
3. **Respaldar consistentemente:** para una base autorizada, usar la API de backup SQLite existente (`better-sqlite3.backup`) a un destino privado nuevo; o un procedimiento de parada/copia completa consistente revisado. No copiar solo un archivo SQLite activo ignorando WAL. Proteger/cifrar copia y mantener secreto por separado; ninguna copia va a Git. **Aquí solo se respaldaron datos sintéticos, nunca DB estudiantil.**
4. **Restaurar aislado:** usar un volumen nuevo, proyecto/puerto loopback distintos y datos ficticios; comprobar `integrity_check`, esquema, huellas, objetos completos y sesiones con el mismo secreto sintético. Nunca restaurar sobre el volumen existente como prueba. El ensayo actual fixture→respaldo→restauración pasó en tres volúmenes; se conservaron.
5. **Validar candidata:** construir sin reemplazar imagen anterior; ejecutar suites y flujos sintéticos con roles, CSRF, persistencia y antigüedad. Comparar origen/puerto/volumen/secreto antes de cualquier montaje RW del volumen existente. Un fallo bloquea la actualización.
6. **Actualizar autorizado:** solo tras las barreras anteriores, usar Compose existente y la candidata validada, mismo volumen y secreto externo. Como referencia operativa, con variables correctas ya cargadas: `docker compose --env-file /dev/null up -d --wait --wait-timeout 90 pulsomx`. El comando por sí solo no construye ni selecciona una candidata: confirmar antes el ID de imagen y la configuración del servicio sin volcar secretos.
7. **Comprobar después:** salud, HTTP, UID, puerto, imagen, módulo servido y huellas de negocio/esquema/integridad. Si difieren, parar la entrega e investigar; no reintentar escrituras ni declarar preservación. Conservar la imagen anterior y no rotar el secreto para ocultar pérdida de sesiones.
8. **Rollback autorizado:** verificar compatibilidad de esquema (este cambio no lo altera), seleccionar el ID anterior retenido y asociarlo al servicio Compose con el mismo volumen/entorno. Arrancar y comprobar salud, reportes exactos y sesiones no expiradas. En el ensayo se volvió a la imagen anterior y luego a la candidata sobre volumen **sintético**, ambos PASS. No se ejecutó rollback sobre datos estudiantiles. Una restauración de DB no es un rollback de imagen y exige decisión independiente.

No ejecutar `down -v`, prune, borrado de imágenes/volúmenes ni restauraciones destructivas. Si falta respaldo operativo, compatibilidad o imagen anterior, no improvisar comandos. Estos pasos requieren operador autorizado; no son automatización reutilizable ni recuperación productiva certificada.

## 10. Manual breve de usuario

1. Con Docker local ya saludable, abrir **http://127.0.0.1:3001/**. Si no responde, el responsable revisa salud antes de iniciar/recrear nada; no generar un secreto nuevo para “arreglar” el acceso.
2. Entrar con cuenta ficticia provisionada y contraseña propia. No hay registro público ni contraseña predeterminada; no capturar el acceso ni herramientas de almacenamiento.
3. Consultar resumen, buscar texto, combinar categoría/estado y recorrer páginas. El resumen es comunitario, no solo de los resultados filtrados. Alternar tema si se desea.
4. Para registrar, usar título, categoría, zona general y descripción ficticios, confirmar privacidad y guardar. Anotar folio; recargar conserva el reporte en servidor. No incluir nombres, teléfono, dirección exacta ni GPS.
5. Leer estado y antigüedad por separado: “Hace 5 días” significa fecha de registro, no prioridad oficial. Resuelto no vuelve a abierto.
6. Administración puede avanzar **solo un ejemplo nuevo autorizado**: Pendiente → En seguimiento → Resuelto; también exportar JSON mínimo. Ciudadanía no tiene esos permisos. No usar reportes existentes para la demostración de cambios.
7. Cerrar sesión. Guardar exports solo localmente y eliminarlos de forma separada cuando corresponda bajo confirmación. No detener el servicio como demostración.

La evidencia de flujos ya existe con datos aislados. No es necesario repetirlos contra el volumen estudiantil. Ante 429 esperar el plazo indicado; ante 409 recargar; ante 401 volver al acceso. No repetir automáticamente una creación tras un fallo incierto.

## 11. Mantenimiento, desafíos y límites

| Frecuencia propuesta, no ejecutada | Responsable / acción |
|---|---|
| Cada uso y antes de entrega | Estudiante: salud, loopback, escenario ficticio y esperado/observado; no sondeo intensivo de health (consume cuota). |
| Antes de cualquier cambio de datos | Operador autorizado: copia consistente y ensayo aislado, huellas antes/después y plan de retorno. |
| Semanal si existe uso | Revisar necesidad de respaldo privado y recuperación; retención/eliminación con confirmación, nunca automática sobre datos actuales. |
| Mensual y ante avisos | Revisar dependencias/imagen, permisos, exposición y auditoría; proponer parches mínimos y probar antes de actualizar. |
| Cada cambio/entrega | Suites pertinentes, revisión manual e independiente y CI exacto; conservar registros sanitizados y antecedentes. |

Desafíos resueltos: separar antigüedad de prioridad/estado; comparar días de calendario con DST; proteger el core histórico mediante módulo puro; descontar suites compartidas; verificar todas las filas y esquema, no solo conteos; ensayar recuperación sin copiar datos existentes. Frente a Chrome se eligió reconocer límites de evidencia, no modificar seguridad por conjeturas.

Límites: HTTP loopback sin HTTPS desplegado, SQLite y cuotas de un proceso, exportación completa en memoria, sin alta disponibilidad/SLA, cifrado de disco no verificado, sin migración automática de datos locales. Retención de datos/reportes es política, no borrado operativo ejecutado. El respaldo probado no protege por sí solo la base estudiantil. Las pruebas móviles son emuladas; en la captura móvil la cabecera sticky y enlace de salto cubren parte de filtros, aunque las tarjetas se leen y no hay overflow horizontal. No hubo personas, dispositivo físico ni lector de pantalla. Las salvedades TDD históricas siguen en la [cronología](actividad-2-cronologia-tdd.md).

## 12. Evidencias y pendientes manuales

El [índice publicable](../evidence/fase-2/README.md) distingue rutas exactas, alcance, históricos locales y condiciones de captura. Escritorio/móvil, flujos sintéticos, pruebas y Docker ya tienen evidencia útil: **no se requieren más screenshots redundantes**. Para cierre, el estudiante debe consultar GitHub y, solo tras T6, conservar si la rúbrica lo exige una captura del run del SHA final de `main` y otra de repositorio/release efectivamente publicada. No confundir el run diagnóstico con esa aprobación; no capturar secretos, bases o sesiones. La presentación personal y cualquier comprobación humana permanecen manuales, no acreditadas por automatización.

## 13. Futuro conceptual, retrospectiva y recomendaciones

**Industria 4.0 (conceptual):** sensores/IoT podrían aportar observaciones vecinales, pero antes habría que definir consentimiento, autenticidad, minimización y responsabilidad de los datos. No hay sensores, integración ni automatización industrial implementados.

**Escalabilidad (conceptual):** medir primero carga representativa; solo con necesidad justificar streaming de exportación, límites coordinados y otra estrategia de persistencia. No se proponen migraciones en esta entrega ni se promete que multiplicar contenedores resuelva consistencia.

**Computación cuántica (conceptual):** su relevancia futura sería evaluar estándares y riesgos criptográficos cuando las plataformas evolucionen, no acelerar esta aplicación por declararlo. No hay algoritmos cuánticos, hardware ni migración poscuántica implementados; no sustituir Argon2id ni TLS por criptografía casera.

Retrospectiva: el alcance pequeño permitió probar una mejora sin rehacer arquitectura. Reutilizar antecedentes evita trabajo duplicado, siempre que sus estados se etiqueten como históricos. La recuperación aislada y revisión independiente aportan evidencia más sólida que instrucciones no ejecutadas. Se debe mejorar la captura diagnóstica segura y el registro de esfuerzo desde el inicio; no reconstruir horas o RED faltantes después.

Recomendaciones: cerrar T6 con SHA/run exactos y release condicional; después priorizar operación segura y pruebas manuales de accesibilidad antes de ampliar funciones. Mantener resultados esperados y obtenidos juntos y explicar límites en Word/PowerPoint sin convertir pruebas locales en garantías productivas.

## Key Learnings

- Un resultado aprobado pertenece a un código y entorno concretos; CI histórico no valida el SHA final.
- Antigüedad del registro, estado y prioridad son conceptos distintos; la interfaz debe conservar esa distinción.
- Preservación requiere filas, esquema y recuperación verificables, no solo un contenedor saludable.
- La IA apoya el trabajo; el estudiante responde por revisión, explicación y protección de la información.
