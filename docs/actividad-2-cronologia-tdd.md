> **Antecedente histórico.** Estado y resultados originales de esta etapa, no del cierre actual. Consultar la [entrega consolidada de Fase 2](fase-2-entrega-final.md).

# Actividad 2 · Cronología real de autenticación, reportes y frontend

**Las tres entregas fueron aceptadas por el estudiante con sus respectivas salvedades de TDD.** La aceptación del frontend es ahora explícita y específica; no convierte evidencia agrupada o suplementaria en test-first individual. Las secciones 1–7 conservan sin cambios la historia aceptada de autenticación (**45/45**) y reportes (**254 comprobaciones**). La [sección 8](#aceptacion-frontend) registra frontend: suite combinada **256 = 244 backend + 12 originales** y suite frontend **19**, con dos HTTP solapadas. No hay ejecución nueva en esta actualización documental.

Las secciones 1–6 describen autenticación en `evidence/actividad-2/auth/` y la sección 7 reportes en `evidence/actividad-2/reports/`; sus referencias a frontend pendiente son históricas, no el estado actual. La sección 8 añade la aceptación y pausa actuales. Solo se leyeron salidas existentes: no se modificaron raw, fechas ni snapshots, no se reconstruyó RED y no se reejecutaron pruebas.

## 1. Cómo interpretar la clasificación

- **RED → GREEN observado:** la prueba estaba presente en una ejecución fallida anterior a la implementación o corrección correspondiente y después aprobó. Un caso agrupado puede fallar en su primera aserción: eso no demuestra un RED individual de todas sus aserciones o ampliaciones posteriores.
- **Suplementaria posterior:** verifica funcionalidad implementada después del primer GREEN, sin evidencia de un RED individual previo. Su aprobación es evidencia funcional, no de test-first.
- **REFACTOR observado:** se eliminó duplicación en fixtures reutilizando `createUser` y se ejecutaron las 22 pruebas nuevas. Que las suplementarias participaran de ese GREEN no cambia su origen posterior.

## 2. Pruebas del ciclo RED → GREEN inicial

Archivo: `tests/backend/auth.test.mjs`. Los nombres siguientes corresponden a **12 casos nuevos**; los dos de CSRF/Origin se generan para login y logout.

| Prueba | Evidencia histórica |
| --- | --- |
| CSRF anónimo: 256 bits, no-store; me no crea cookie ni cambia negocio | RED inicial → GREEN HTTP |
| Login rota SID y CSRF, identidad mínima; logout invalida ambos IDs y borra cookie | RED inicial → GREEN HTTP |
| Contraseña errónea, inexistente y hash sintético: mismo 401 sin filtración ni autenticación | RED inicial → GREEN HTTP |
| CSRF y Origin en login: ausente, incorrecto, otra sesión, null, ajeno y ausente | RED inicial → GREEN HTTP |
| CSRF y Origin en logout: ausente, incorrecto, otra sesión, null, ajeno y ausente | RED inicial → GREEN HTTP |
| JSON estricto: tipos, extra role, tamaño, formato, MIME; sin mutación ni sesión autenticada | RED inicial → GREEN HTTP; charset ampliado y corregido con ciclo propio posterior |
| SQLi y roles de cliente no alteran cuentas; alias normalizado permite mayúsculas | RED inicial → GREEN HTTP |
| Sesión persistente al cerrar/reabrir SQLite con mismo secreto; logout persiste | RED inicial → GREEN HTTP |
| Expiración exacta 30 min de inactividad y 8 h absolutas sin reinicio por touch | RED inicial → GREEN HTTP |
| Límite alias 5/6, múltiples IP, normalización y ventana exacta 15 minutos | RED inicial → GREEN HTTP |
| Límite IP 30/31 con alias distintos, cabeceras reenviadas no lo evaden | RED inicial → GREEN HTTP |
| Errores SQLite fallan cerrados sin rutas ni hashes | RED inicial → GREEN HTTP |

Fuentes preservadas:

- Snapshot anterior al RED: `snapshots/red-xDYf71/`, con manifiesto SHA-256.
- `runs/red-8HfJKm/`: exit **1**, **10 aprobadas y 13 fallidas**. Incluye los 12 casos anteriores y las 11 pruebas backend previas; el decimotercer fallo corresponde a la nueva expectativa autorizada del caso base.
- `runs/green-http-q3S7XD/`: exit **0**, **23/23 aprobadas** con esos mismos grupos.

Los fallos iniciales fueron respuestas 404 frente a la conducta requerida, no problemas de instalación. No se atribuye a ese RED cobertura individual de cada validación interna de Argon2id, configuración o middleware de roles: esas pruebas específicas pertenecen a la sección suplementaria.

## 3. Ciclos RED → GREEN específicos posteriores

| Prueba o ampliación | RED real preservado | GREEN real preservado |
| --- | --- | --- |
| `CLI help y rechazo noTTY/argumentos/entorno: salida exacta, sin crear cuentas` en `auth-foundation.test.mjs` | `runs/red-cli-Bx4GPC/` y `runs/red-cli-snapshot-0jNGoz/`: exit 1, 0/1; el stub devolvía 1 donde ayuda exigía 0 | `runs/green-foundation-8EezBe/`: exit 0, 7/7 en ese momento. El fallo inicial de ayuda no prueba RED independiente de cada ampliación posterior del CLI/helper |
| `Fallos de store get/set/touch/destroy devuelven 500 genérico antes de confirmar éxito` en `auth-foundation.test.mjs` | `runs/red-store-errors-wYgFpf/`: exit 1; 401 donde se exigía 500 | `runs/green-store-errors-KPo83c/`: exit 0, 1/1 |
| `Intentos ya bloqueados por alias también consumen la cuota IP de 30 solicitudes` en `auth.test.mjs` | `runs/red-throttle-interaction-ZaaU9v/`: exit 1; 401 donde correspondía 429 | `runs/green-throttle-interaction-FYjLZq/`: exit 0, 1/1 |
| Ampliación de `JSON estricto…`: charset no admitido | `runs/red-charset-Yf9oqA/`: exit 1; 500 donde correspondía 415 | `runs/green-charset-VlCYyM/`: exit 0, 1/1; es una ampliación del caso existente, no una prueba adicional en el total |

Los snapshots de esos ajustes siguen en `snapshots/red-cli-snapshot-i8YN06/`, `red-store-errors-7eZ1vF/`, `red-throttle-interaction-qPnEtp/` y `red-charset-TBd9Qp/`. Las salidas conservan el comando y código reales; no se generan RED nuevos para completar huecos históricos.

## 4. Pruebas suplementarias añadidas después del primer GREEN

Estos **7 casos** tienen aprobación funcional posterior, pero **no RED individual previo demostrado**:

| Archivo | Nombre de la prueba suplementaria |
| --- | --- |
| `tests/backend/auth-foundation.test.mjs` | Aprovisionamiento: límites Unicode 14/15/128/129, espacios, roles y duplicados sin mutación |
| `tests/backend/auth-foundation.test.mjs` | Middleware real: ciudadano 403, administrador 200, democión y eliminación en cada petición |
| `tests/backend/auth-foundation.test.mjs` | Configuración: secreto externo, HTTPS, HTTP solo loopback explícito y nunca producción |
| `tests/backend/auth-foundation.test.mjs` | Cookie Secure bajo socket cifrado aislado; X-Forwarded-Proto no se confía |
| `tests/backend/auth-foundation.test.mjs` | Store: revocación impide set/touch tardíos, expiración elimina datos y no renueva edad absoluta |
| `tests/backend/auth-foundation.test.mjs` | Contadores acotados: saturación falla cerrada sin expulsar cuota de alias vigente |
| `tests/backend/auth.test.mjs` | Helmet en rutas públicas y privadas: CSP compatible con módulos locales y sin HSTS en demo HTTP |

Los primeros seis están presentes en la suite de siete casos de `runs/green-foundation-8EezBe/`, junto con el caso CLI. El caso Helmet está aprobado en `runs/refactor-OzyQLC/` y en las ejecuciones finales; no figura en el RED inicial. La verificación interna de parámetros, sales y contraseña Unicode de Argon2id se encuentra en el caso de aprovisionamiento: **no se presenta como prueba interna test-first**.

## 5. REFACTOR y comprobación final

| Etapa ya ejecutada | Resultado conservado | Interpretación |
| --- | --- | --- |
| `runs/refactor-OzyQLC/` | exit 0, **22/22 nuevas** | Refactor de fixtures para reutilizar `createUser`, sin inventar un refactor por cada prueba |
| `runs/final-regression-DhW7oL/` | exit 0, **33 backend + 12 originales** | Regresión funcional completa |
| `runs/parent-final-BrgOe9/` | exit 0, **45/45** | Comprobación directa final del responsable en la etapa anterior |

Total de casos nuevos: **12 iniciales + 3 casos de ciclos específicos + 7 suplementarios = 22**. El ajuste de charset pertenece al caso JSON ya contado. Los 22 casos aprobaron tras el refactor, pero solo los grupos con RED documentado se identifican como tales.

Las 12 pruebas originales de Fase 1 permanecen intactas. De las 11 backend previas solo se adaptó el bloque autorizado de POST login: antes esperaba 404 por ruta inexistente; ahora exige 403 sin CSRF válido, sin cookie ni sesión autenticada y sin cambios en usuarios/reportes. Se mantienen GET login 404, archivos privados y demás rutas no implementadas. Los resultados anteriores a ese cambio y sus respaldos no se sustituyen.

## 6. Aceptación y pausa de autenticación (históricas)

Este apartado describe el cierre de autenticación anterior a la autorización e implementación de reportes; no describe el estado actual de la API.

El estudiante aceptó expresamente la entrega **con la salvedad histórica de TDD**. Esto cierra la decisión de aceptación, no elimina la salvedad ni permite afirmar TDD completo por regla. La solicitud literal está en `odd/tasks/actividad-2-auth.md`, Log L6.

Se conservan estas limitaciones:

- **HTTPS:** Secure se verificó con socket cifrado simulado; no existe evidencia de despliegue TLS real. La demostración HTTP es local y explícita.
- **Rendimiento:** no se verificaron carga concurrente ni las metas de rendimiento HTTP/REN-01. La prueba original de filtrado en memoria no demuestra rendimiento de autenticación o SQLite por HTTP.
- **Frontend:** no estaba integrado con las cuentas y continuaba con `localStorage`. En aquel cierre aún no había API de reportes; la API posterior se documenta en la sección 7 y el frontend sigue sin integrarse.

El estudiante realizará la verificación manual y recopilará capturas. **Todavía no se declara realizada esa verificación ni existen nuevas capturas generadas por este cierre.** No mostrar en capturas contraseñas, hashes, `SESSION_SECRET`, cookies, IDs de sesión, tokens CSRF ni archivos de base de datos.

En aquel cierre documental no se hicieron cambios funcionales, mantenimiento del harness, commit, push ni merge. La API de reportes todavía no estaba autorizada; su autorización e implementación posteriores se documentan a continuación.

## 7. API de reportes: aceptación con salvedad histórica propia

El estudiante aceptó expresamente: «Acepto la implementación de la API REST de reportes con la nueva salvedad histórica de TDD.» Esta aceptación es posterior y específica de reportes, no una extensión inferida de la aceptación de autenticación. Texto completo en `odd/tasks/actividad-2-reports.md`, Log L8.

### 7.1. Secuencia ya ejecutada, sin reconstrucciones

Todas las rutas abreviadas de esta sección pertenecen a `evidence/actividad-2/reports/`.

| Etapa histórica | Evidencia preservada | Resultado observado entonces |
| --- | --- | --- |
| RED API inicial | `runs/red-api-ZkssQn/` y su snapshot | 188 fallos, 1 regresión aprobada; exit 1 |
| RED API con fixtures separados, aún antes de implementar | `runs/red-api-seeded-trh7x6/` y su snapshot | 190 fallos, 1 regresión aprobada; exit 1 |
| RED CLI | `runs/red-cli-FwxS1F/` | 7 fallos; exit 1 |
| RED PTY | `runs/red-tty-sr5zVt/` | exit 1 por indicador funcional ausente del stub |
| GREEN enfocado inicial | `runs/green-reports-eLJfpv/` | 198/198; exit 0 |
| Verificación suplementaria posterior | `runs/supplemental-boundaries-xBhqgQ/` | 203/203; exit 0, sin RED previo para las cuatro fronteras siguientes |
| RED de la corrección POST/PATCH query | `runs/red-correction-write-query-wo1CHR/` y snapshot `snapshots/red-correction-write-query-T9c8YN/` | Seis pruebas principales fallidas, 201/200 frente a 400; exit 1, antes de editar producción |
| GREEN de la misma corrección | `runs/green-correction-write-query-ivmjAX/` | 6/6; exit 0 |
| Cierre completo posterior a correcciones | `runs/parent-final-1HMaGC/` | 242 backend + 12 originales = 254; exit 0 |

La corrección técnica de preservación también se conserva: `runs/red-correction-baseline-9FoA1p/` registra el fallo del checker, `runs/green-correction-baseline-mZvE1r/` su aprobación posterior y `runs/correction-integrity-v1/manifest.json` fija su versión corregida sin reemplazar hashes originales. La recomprobación independiente cerró ambos hallazgos técnicos; el informe final (LOCAL ONLY: `evidence/actividad-2/reports/verificacion-final.md`; [alcance local](../evidence/fase-2/README.md#antecedentes-historicos-locales)) distingue resultados directos y recibidos.

**No hubo REFACTOR productivo posterior a GREEN en reportes.** No se crea ni se afirma esa etapa. Los ajustes de fixtures del segundo RED ocurrieron antes de implementar y no se reclasifican como REFACTOR. El refactor de autenticación documentado en la sección 5 corresponde a otra etapa y conserva su evidencia real.

### 7.2. Las cuatro comprobaciones suplementarias aceptadas

Archivo: `tests/backend/reports.test.mjs`, grupo `S4/S5 suplementarias: fronteras inclusivas de transporte y consulta`.

| Nombre del subcaso | Qué comprueba | Cronología real |
| --- | --- | --- |
| `query de 60 caracteres y limit 1` | Frontera inclusiva de búsqueda y página de un resultado | Añadido después del primer GREEN; ya aprobaba, sin RED previo |
| `query vacía equivale a ausencia` | Búsqueda vacía con el mismo resultado que sin búsqueda | Igual |
| `POST exactamente 16384 bytes` | Cuerpo de creación en el límite de 16 KiB | Igual |
| `PATCH exactamente 16384 bytes` | Cuerpo de actualización en ese mismo límite | Igual |

El registro original `runs/chronology-gPYzWe/registry.json` conserva **197 nombres con fallo previo, 1 regresión que ya pasaba y 5 nombres sin RED observado**: los cuatro subcasos más su prueba principal contenedora. No son cinco fronteras distintas. El registro correctivo `runs/chronology-correction-qYbolx/registry.json` añade las seis correcciones con RED → GREEN real y referencia al registro anterior intacto.

La aceptación cierra la decisión de entrega, pero S7/S11 conservan su limitación histórica: no se afirma TDD íntegro por cada frontera. Tampoco un RED del primer paso de un flujo PTY demuestra un fallo individual de todos sus pasos.

### 7.3. Cómo interpretar las 254 comprobaciones

Desglose obtenido **leyendo**, sin ejecutar tests, la salida guardada en `runs/parent-final-1HMaGC/stdout.txt`:

| Elemento contado | Cantidad | Interpretación |
| --- | ---: | --- |
| Pruebas principales backend sin subpruebas | 74 | Casos de primer nivel sin hijos |
| Pruebas principales backend contenedoras | 15 | Cada una agrupa subpruebas; su resultado principal también cuenta |
| Subpruebas backend | 153 | Casos hijos, mostrados con sangría en la salida |
| **Total backend de Node** | **242** | **89 principales (74 + 15) + 153 subpruebas** |
| Pruebas originales de Fase 1 | 12 | Runner independiente `tests/run-tests.mjs`, sin modificaciones |
| **Total combinado** | **254** | **242 + 12; cero fallidas y cero omitidas** |

Los 15 contenedores ya están incluidos en las 89 principales: **no se vuelven a sumar**. El indicador `▶` abre un grupo y su cierre `✔` representa el resultado de esa misma prueba, no otra ejecución. Los 12 casos originales tampoco se incluyen en el resumen `ℹ tests 242` de Node: se ejecutan después mediante el runner original.

El subconjunto de reportes suma **209 = 56 principales (41 sin hijos + 15 contenedoras) + 153 subpruebas**; las otras 33 pruebas principales backend son la regresión anterior. Por tanto, 254 no significa 254 pruebas principales independientes ni 254 requisitos funcionales diferentes.

### 7.4. Preservación, límites y pausa actual

Este cierre solo actualiza documentación y el registro de tareas. Se mantienen los raw de RED/GREEN, snapshots, manifiestos originales, registros por nombre, correcciones y resultados finales; no se ejecutó un runner ni se creó evidencia retroactiva. Las expectativas autorizadas y las 12 pruebas originales no se modifican.

La actualización de este documento cambia legítimamente su SHA-256 respecto de la foto anterior en `reports/baseline/source/docs/actividad-2-cronologia-tdd.md`. Ese respaldo y su hash permanecen intactos. El checker versionado de reportes trata la cronología como inmutable en aquel baseline y puede señalar **esa diferencia documental autorizada**. No se ejecutó ni se modificó el checker para ocultarla ni se presenta una nueva aprobación de baseline tras esta edición; el último resultado de preservación sigue siendo el histórico `runs/parent-preservation-VDsCZH/`.

Limitaciones que se conservan:

- **HTTPS real:** no hay evidencia de despliegue TLS real; la prueba Secure previa usa un socket cifrado simulado.
- **Rendimiento bajo carga:** no se comprobó REN-01 ni carga concurrente representativa. La prueba original de filtrado en memoria no sustituye esas mediciones.
- **XSS en navegador:** se conserva contenido como texto en DTO; su ejecución/renderizado se comprobará al integrar el frontend.
- **Exportación en memoria:** el endpoint carga el conjunto completo; no hay streaming para volúmenes ilimitados.
- **Cuotas de un proceso:** contadores en memoria, sin coordinación distribuida; reiniciar los restablece.
- **Frontend:** continúa sin integrarse y usa `localStorage` por separado.

El estudiante realizará las verificaciones manuales de reportes y recopilará capturas antes de autorizar el frontend. No se presentan como realizadas en este cierre. Evitar en capturas contraseñas, hashes, secretos, cookies, IDs de sesión, tokens CSRF y archivos de base de datos.

**Trabajo pausado.** No se hicieron cambios funcionales adicionales, mantenimiento del harness, commit, push ni merge. La integración del frontend sigue sin autorización.

<a id="aceptacion-frontend"></a>

## 8. Frontend: aceptación académica y pausa

El estudiante aceptó específicamente: **«Acepto la entrega de integración del frontend con la salvedad académica de TDD documentada.»** El pedido completo y literal está en `odd/tasks/actividad-2-frontend.md`, Log L12. T5 queda resuelta por esta decisión explícita, no por extensión de las aceptaciones históricas de autenticación/reportes. T6 registra este cierre documental S2/S13. La limitación de evidencia S2 se conserva como salvedad aceptada; no se afirma TDD completo por cada regla/aserción.

### 8.1. Evidencia ejecutada antes, leída ahora

Todas las rutas abreviadas de esta sección están bajo `evidence/actividad-2/frontend/`. Son resultados históricos ya guardados, **no ejecuciones de este cierre**.

| Etapa real | Fuente preservada | Resultado observado entonces |
| --- | --- | --- |
| Snapshot previo a cambios UI/allowlist/runners | LOCAL ONLY: `evidence/actividad-2/frontend/snapshots/red-iPRbyc/manifest.json` ([alcance local](../evidence/fase-2/README.md#antecedentes-historicos-locales)) | Fuentes y pruebas anteriores a producción |
| RED de integración/compatibilidad | LOCAL ONLY: `evidence/actividad-2/frontend/runs/red-pOQV3a/stdout.txt` ([alcance local](../evidence/fase-2/README.md#antecedentes-historicos-locales)), `result.json` y stderr separado | exit 1; **17 fallidas y 1 preservación aprobada** |
| GREEN enfocado inicial | LOCAL ONLY: `evidence/actividad-2/frontend/runs/green-iEBe6J/stdout.txt` ([alcance local](../evidence/fase-2/README.md#antecedentes-historicos-locales)) | exit 0; **18/18** |
| GREEN con preservación suplementaria | `runs/green-final-r4XOoA/`, LOCAL ONLY: `evidence/actividad-2/frontend/runs/final-frontend-z9FXbv/stdout.txt` ([alcance local](../evidence/fase-2/README.md#antecedentes-historicos-locales)) | exit 0; **19/19** |
| Suite combinada final directa del padre | LOCAL ONLY: `evidence/actividad-2/frontend/runs/parent-final-klnQtV/stdout.txt` ([alcance local](../evidence/fase-2/README.md#antecedentes-historicos-locales)) | exit 0; **244 backend + 12 originales = 256** |
| Frontend final directo del padre | LOCAL ONLY: `evidence/actividad-2/frontend/runs/parent-frontend-NxGgwL/stdout.txt` ([alcance local](../evidence/fase-2/README.md#antecedentes-historicos-locales)) | exit 0; **19/19** |

**Desarrolladas antes de producción:** las pruebas de los 14 flujos browser iniciales y compatibilidad/rutas nuevas participaron del RED agrupado y GREEN inicial. Muchos flujos fallaron primero por la misma UI de sesión ausente; ese fallo no demuestra RED individual de cada aserción posterior. Las rutas nuevas fallaron con 404 frente a 200 y los runners rechazaban diferencias UI autorizadas. La prueba de rechazo de rutas preservadas ya pasaba.

**Suplementarias/PRESERVE, no test-first individual:** después del primer GREEN se añadió la comprobación browser de archivos privados/health y la instrumentación de lecturas de legacy, sin cambiar comportamiento productivo. Se conservan como preservación funcional posterior, no se les atribuye RED previo. El fixture de compatibilidad pasó a copiar ambos runners cuando se compartió el protocolo. **No hubo REFACTOR productivo posterior a GREEN en frontend; no se inventa uno.** Los fallos previos de instalación/probe Chromium fueron ambientales, no RED. No se genera evidencia retroactiva para completar esas limitaciones.

### 8.2. Diferencia y solapamiento de 256 y 19

Las **256** del pedido son el resultado **combinado de `npm test`**, no 256 pruebas backend por sí solas:

- **244 backend = 92 principales (77 sin hijos + 15 contenedoras) + 152 subpruebas**.
- **12 originales** de Fase 1, runner separado e intactas, contra UI actual: **244 + 12 = 256**.
- **19 frontend**, todas principales sin subpruebas: **15 de navegador real + 2 HTTP + 2 compatibilidad**.
- Las **2 HTTP también están incluidas en backend**: no sumar suites sin descontar el solapamiento. Los 15 contenedores backend ya están dentro de las 92 principales y no se suman otra vez.
- Compatibilidad invoca internamente las 12 originales como aserciones; eso **no añade otras 24 pruebas independientes de primer nivel** al conteo de Node. Estos conteos no son requisitos distintos ni un nuevo resultado de una sola ejecución combinando suites.

La corrección del desglose actual se documentó en Log L10 sin reescribir L9 ni raw. El histórico aceptado **254** y los conteos de las secciones 1–7 permanecen intactos; no se recalculan en esta aceptación.

### 8.3. Preservación y diferencia documental autorizada

Se conservan los RED/GREEN, resultados, snapshots, manifiestos y hashes originales; la verificación independiente y su recheck están atribuidos como recibidos, y las ejecuciones finales del padre como directas en el informe final (LOCAL ONLY: `evidence/actividad-2/frontend/verificacion-final.md`; [alcance local](../evidence/fase-2/README.md#antecedentes-historicos-locales)). No se modifican checkers para obtener un PASS.

Esta ampliación autorizada de cronología cambia legítimamente su SHA-256 **también respecto del baseline congelado de frontend** (`frontend/baseline/source/docs/actividad-2-cronologia-tdd.md`), además de la diferencia histórica ya documentada frente al baseline de reportes. Las copias y hashes congelados no cambian. Los siete documentos actuales autorizados en este cierre solo cambian dentro de sus superficies explícitas (incluida esta cronología); no se regenera ningún baseline. El checker frontend puede señalar esta nueva diferencia documental autorizada: **no se ejecutó ni se afirma un nuevo PASS de baseline tras esta edición**. Los PASS anteriores siguen siendo resultados anteriores, no prueba de identidad documental actual.

### 8.4. Incidencia pendiente y siguiente paso del estudiante

**Incidencia pendiente para la fase de retroalimentación y mantenimiento: desbordamiento móvil con textos largos sin cortes.** Resultado independiente recibido: título de 70 caracteres y zona de 50, viewport 390 px, ancho 537 px en candidata frente a 1072 px en baseline. Es preexistente, aunque menor; el recorrido con contenido normal escritorio/móvil pasó. Se registra, **no se corrige ni se vuelve a probar ahora**, y no autoriza iniciar esa fase.

Permanecen **HTTPS real**, **rendimiento bajo carga/REN-01 no medido**, **exportación en memoria** y **cuotas de un proceso**. La aceptación no elimina estos límites. Sin nuevos cambios funcionales, mantenimiento del harness, Git delivery, Docker ni CI.

El estudiante **se detiene a verificar personalmente desde el navegador y recopilar capturas antes de autorizar la siguiente fase**. Esos nuevos controles/capturas **no se declaran realizados**. Las dos capturas automáticas frontend ya existentes y las 26 capturas anteriores mencionadas en el contexto son evidencias históricas distintas, no las nuevas capturas personales. No mostrar secretos, cookies, tokens ni contraseñas. Se detiene aquí, sin autorización de la siguiente fase.
