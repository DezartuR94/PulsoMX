> **Antecedente histórico.** Estado y resultados originales de esta etapa, no del cierre actual. Consultar la [entrega consolidada de Fase 2](fase-2-entrega-final.md).

# API protegida de reportes · Actividad 2

La API está implementada y verificada con datos sintéticos. Ciudadanos y administradores consultan y crean; solo administradores cambian estados y exportan. **Los hallazgos técnicos quedaron cerrados en la recomprobación independiente focalizada:** POST/PATCH rechazan parámetros query y el checker admite progreso legítimo del tracker sin debilitar Specs/Log. La comprobación final directa del responsable también pasó; ver el informe final (LOCAL ONLY: `evidence/actividad-2/reports/verificacion-final.md`; [alcance local](../evidence/fase-2/README.md#antecedentes-historicos-locales)). La suite actual pasa **254 comprobaciones** (242 backend + 12 originales). **El estudiante aceptó expresamente esta entrega con la salvedad histórica de TDD S7/S11:** cuatro fronteras se añadieron después del primer GREEN y pasaron sin RED previo. La aceptación específica de reportes no elimina esa limitación ni convierte esas comprobaciones en test-first. Ver el [desglose de cronología y conteos](actividad-2-cronologia-tdd.md#7-api-de-reportes-aceptación-con-salvedad-histórica-propia). No se reconstruyó evidencia histórica ni se ejecutaron pruebas en este cierre documental.

El frontend no se integró: sus reportes siguen en `localStorage`, separados de SQLite. No se importaron datos, modificaron cuentas/reportes existentes ni ejecutaron helpers contra el servidor del estudiante.

## Ruta rápida: demostración manual

Requiere las dependencias ya instaladas, Node **26.13.0 LTS Lithium** y npm **11.20.0**. No hay nuevas dependencias ni cambios del lockfile. Usar exclusivamente cuentas y texto ficticios; consultar [autenticación](actividad-2-autenticacion.md) para aprovisionamiento interactivo (`npm run create-user`). El helper no recibe contraseñas por argumentos, entorno, archivos ni tuberías.

En la terminal del servidor, configurar una vez:

```bash
export PORT=3000
export APP_ORIGIN=http://127.0.0.1:3000
export ALLOW_INSECURE_LOCAL=true
export SESSION_SECRET="$(node --input-type=module -e 'import {randomBytes} from "node:crypto"; process.stdout.write(randomBytes(48).toString("base64url"))')"
npm start
```

No imprimir ni publicar el secreto. HTTP solo es una excepción académica de loopback. SQLite usa por defecto `server/private/pulsomx.sqlite3`; opcionalmente configurar `DB_PATH` antes del arranque y conservar exactamente ese valor para el reinicio. El directorio inmediato debe ser privado, propio y dedicado; no apuntar a datos ajenos.

En otra terminal:

```bash
export APP_ORIGIN=http://127.0.0.1:3000
npm run check:reports
# Repetir con la otra cuenta ficticia.
node scripts/check-reports.mjs --help
```

1. Confirmar `si`: se creará **UN reporte ficticio nuevo**. `no`, otra respuesta o Ctrl+C cancelan. No modifica reportes preexistentes.
2. Introducir alias y contraseña. La contraseña no tiene eco ni máscara; Ctrl+T no la revela.
3. El ciudadano demuestra creación 201, lista/filtro/resumen 200, PATCH/exportación 403 con CSRF/origen válidos, rechazo de suplantación 400 sin cambios y logout 204 seguido de consulta 401.
4. El administrador crea su propio ejemplo y avanza **solo el folio que acaba de crear**, primero a En seguimiento y después a Resuelto. Comprueba exportación 200 y su lista exacta de campos; imprime solo el número de reportes, no su contenido ni un archivo descargado.

La salida contiene estados HTTP, rol mínimo y folio del ejemplo; nunca contraseñas, hashes, cookies, secretos ni tokens. Un fallo produce un error genérico y se intenta cerrar la sesión si ya había login. Un fallo después del POST puede dejar **ese único ejemplo nuevo**: no se borra automáticamente ni se vuelve a intentar su creación.

### Comprobar persistencia, sin crear otro ejemplo

Anotar el UUID mostrado como `Folio`. Detener el servidor con Ctrl+C y, **en la misma terminal y sin volver a generar el secreto ni cambiar DB_PATH**, ejecutar:

```bash
npm start
```

En la terminal del helper:

```bash
npm run check:reports -- --verify-id UUID
```

Sustituir `UUID` por el folio mostrado. Este modo inicia una sesión nueva, recorre páginas de 50 hasta encontrarlo e informa folio/estado; no crea ni cambia reportes. No existe GET individual por ID. Las operaciones de login/logout sí cambian sesiones, no negocio. Cambiar el secreto invalida cookies anteriores, pero no borra reportes: el helper puede volver a iniciar sesión.

## Endpoints y permisos

Todas las rutas son canónicas, sensibles a mayúsculas y sin barra final. Todos los resultados de reportes llevan `Cache-Control: no-store`.

| Método / ruta | Sin sesión | Ciudadano | Administrador |
| --- | --- | --- | --- |
| GET `/api/reports` | 401 | 200, lista paginada | Igual |
| GET `/api/reports/summary` | 401 | 200, resumen comunitario | Igual |
| POST `/api/reports` | 401 con CSRF/origen válidos; 403 sin ellos | 201 | 201 |
| PATCH `/api/reports/:id/status` | 401 con CSRF/origen válidos; 403 sin ellos | 403 | 200, 400, 404 o 409 |
| GET `/api/reports/export` | 401 | 403 | 200, arreglo JSON mínimo |

No hay registro público, asignación de roles, GET individual, edición libre, eliminación ni restablecimiento global. El rol/autor proceden del usuario actual consultado en SQLite en cada petición, no del cuerpo, DOM o cabeceras del cliente.

### Contratos exactos

**DTO de reporte:** solo `{id,title,category,zone,description,status,createdAt}`. No incluye `user_id`, autor, privacidad, `demo`, cuentas, hashes ni sesiones. El servidor genera UUID, fecha ISO y estado inicial `Pendiente`; guarda la relación interna con el usuario autenticado. No se alteró el esquema ni se migraron datos.

**Escrituras sin parámetros de consulta:** POST `/api/reports` y PATCH `/api/reports/:id/status` no admiten ningún parámetro query, incluidos valores inocuos o claves duplicadas (`?role=administrador`, `?status=Resuelto`, `?role=a&role=b`). Con controles de seguridad válidos devuelven 400 `Datos inválidos.`, sin crear ni cambiar reportes y sin consumir cuota de creación. Se reutiliza `noQuery` después de autenticación/rol y antes de JSON/cuota/SQL. Los parámetros permitidos de GET lista y el rechazo previo de parámetros en resumen/exportación no cambian.

**POST:** objeto JSON con exactamente `title`, `category`, `zone`, `description`, `privacy`. Los primeros cuatro son strings sin NUL; `privacy === true`. Se reutiliza `validateReport()` de `js/core.mjs`, después de exigir tipos exactos. Recorta extremos de título/zona/descripción y comprueba 5–70, 2–50 y 10–350 unidades UTF-16, respectivamente, como el core vigente. Categorías exactas: Alumbrado, Baches, Limpieza, Agua, Otro. Rechaza arreglos, null, campos ausentes/extra y suplantación de metadatos, rol o autor. Tildes, apóstrofos, `%_`, texto parecido a SQL y HTML se conservan literalmente; no se interpretan como SQL ni se renderizan como HTML. La futura integración deberá usar `textContent`.

**Lista:** respuesta `{items,page,limit,total}`, por defecto `{items:[],page:1,limit:20,total:0}` en base vacía. Acepta solamente:

| Parámetro | Regla |
| --- | --- |
| `query` | String de hasta 60 unidades UTF-16, sin NUL; vacío equivale a ausencia |
| `category` | Categoría exacta o `all` |
| `status` | Pendiente, En seguimiento, Resuelto o `all` |
| `page` | Entero positivo canónico, por defecto 1 |
| `limit` | Entero positivo canónico 1–50, por defecto 20 |

Sin ceros iniciales, exponentes, signos, decimales, valores vacíos, duplicados, objetos/brackets ni claves desconocidas. Enteros y producto page×limit deben ser seguros en JavaScript. Página fuera del conjunto: items vacío y total consistente. SQL hace COUNT y consulta limitada, sin cargar todo para paginar; orden estable `created_at DESC,id DESC`. La búsqueda reproduce el texto concatenado de título/descripción/zona del core: `normalizeText` quita tildes e ignora mayúsculas/minúsculas; `instr(normalize_text(...),normalize_text(?))` encuentra subcadenas. `%` y `_` no son comodines. Valores siempre enlazados; estructura SQL elegida desde constantes.

**Resumen:** exactamente `{total,open,progress,resolved}`, agregado SQL de todos los reportes comunitarios. **Exportación:** todos los DTO en arreglo, mismo orden estable, `Content-Disposition: attachment; filename="pulsomx-reportes.json"`. Ambos rechazan cualquier parámetro de consulta inesperado con 400 (exportación después de permisos).

**PATCH:** exactamente `{status}` con string de estado permitido. Solo `Pendiente → En seguimiento → Resuelto`. Repetir, retroceder, saltar o avanzar desde Resuelto produce 409. Un administrador autorizado con cuerpo válido recibe 404 si el ID no existe. La actualización SQL condiciona ID y estado predecesor, no calcula repetidamente el siguiente estado. Dos solicitudes simultáneas al mismo destino dan un 200 y un 409; no se promueven dos pasos.

### Seguridad y errores

Lecturas: sesión existente → autenticación. Escrituras: prevalidar Origin/cabecera → sesión → CSRF → autenticación → rol en PATCH → ausencia de query → MIME/JSON → validación. Se reutilizan `createAuth().middleware`, `csrfPrecheck`, `requireCsrf`, `requireAuthentication` y `requireRole`; no hay autenticación duplicada ni rutas administrativas de prueba en producción.

| Código | Uso y mensaje genérico |
| --- | --- |
| 400 | `Datos inválidos.`: objeto, parámetros, JSON o validación |
| 401 | `Autenticación requerida.` |
| 403 | `Solicitud no permitida.` por CSRF/origen; `Permiso denegado.` por rol |
| 404 | `No encontrado.`: ID autorizado inexistente o ruta no implementada |
| 409 | `Transición no permitida.` |
| 413 | `Contenido demasiado grande.`: más de 16 KiB |
| 415 | `Contenido no admitido.`: no application/json, charset/encoding no admitido |
| 429 | `Demasiadas solicitudes.` o `Demasiadas creaciones.`, con Retry-After |
| 500 | `Error interno.`: sin SQL, trazas ni rutas privadas |

Los rechazos no cambian reportes. Los tests comparan lista y resumen antes/después por API y siembran únicamente fixtures sintéticas para que filtros, PATCH, permisos, errores y competencia fallen por su propia expectativa en RED, no por un POST de preparación ausente.

### Cuotas

- General: **120 solicitudes/minuto/IP**, la 121.ª devuelve 429. Se aplica a toda la aplicación antes de sesiones, SQLite o hashing, incluido health y estáticos. Health conserva su contrato a volumen normal; no está exento bajo abuso.
- Creación: **10 intentos de creación válidos/minuto/usuario autenticado**, el 11.º devuelve 429. No se confía en UID ni IP de cabeceras; se usa usuario de DB y socket (costura IP exclusivamente de fábrica para pruebas).
- Ventana fija de 60 segundos desde el primer consumo; expiración exacta mediante el reloj de configuración existente. Retry-After se redondea hacia arriba, mínimo 1.
- Un POST solo consume creación después de CSRF, sesión, ausencia de parámetros query, tipo y validación estricta. Un fallo de escritura SQL posterior sí consume el intento válido. Los rechazos por cuota no incrementan su contador, pero toda petición consume cuota general mientras esta no esté agotada.
- Dos mapas separados, máximo 10 000 entradas cada uno. Se eliminan solo entradas expiradas; capacidad llena falla cerrada y no expulsa cuotas vigentes. La prueba usa capacidad pequeña mediante configuración de fábrica, no un flag de bypass operativo.
- Login conserva 5/alias y 30/IP/15 minutos, además de la nueva cuota general. Reiniciar restablece las cuotas en memoria, no los reportes.

## Compatibilidad aprobada y preservación

El documento de compatibilidad anterior se respaldó antes de reemplazarlo: `evidence/actividad-2/reports/baseline/source/docs/actividad-2-api-reportes.md`. El registro previo `reports/compatibilidad.json` permanece inmutable. Se copiaron las fuentes actuales **no confirmadas en Git** y se inventariaron 456 hashes de fuentes/configuración/pruebas/evidencias previas; no se utilizó HEAD como baseline del backend. No se abrieron bases privadas reales, `.env` ni secretos.

### Checker: corrección versionada y excepción exacta del tracker

`baseline/manifest.json` y todos sus respaldos permanecen inmutables. La decisión A del padre autoriza versionar únicamente la corrección del checker, no omitir su autocontrol:

| Fuente del hash | SHA-256 del checker | Comprobación actual |
| --- | --- | --- |
| `baseline/manifest.json` | `76e108fe30e5a33892d7ba266c01a21cc1f513760acc4271e3edabeb0314bb9d` | Respaldo original `baseline/source/scripts/check-reports-baseline.mjs` |
| `runs/correction-integrity-v1/manifest.json` | `26cf549ddcb38a261c991215212ead05845911e1a4ef0a5b51bfc149aa6931eb` | Código actual `scripts/check-reports-baseline.mjs` y copia `snapshots/correction-integrity-v1/scripts/check-reports-baseline.mjs` |

Las rutas abreviadas anteriores están bajo `evidence/actividad-2/reports/`. El manifiesto nuevo se creó una vez exclusivamente, con copia en el snapshot nuevo; no se regenera automáticamente ante discrepancias. El checker conserva la comparación del hash original de su respaldo y valida su versión actual contra el nuevo hash fijado.

Solo `odd/tasks/actividad-2-reports.md` tiene una excepción estructural: bytes anteriores a `## Tasks` idénticos al respaldo (incluidas Specs), Tasks mutable y cuerpo original de `## Log` como prefijo sin alteraciones; permite anexos al Log. No se ignoran carpetas ni otros Markdown. Conteo observado en el cierre funcional anterior a esta aceptación documental: **456 entradas, 45 respaldos originales SHA-256, 447 archivos actuales con hash original, 1 checker con hash autorizado, 1 tracker estructural y 7 fuentes mutables previamente autorizadas**. Probes aislados aceptaron progreso Tasks/anexo Log y rechazaron alteración de Specs, Log original y checker.

La actualización ahora autorizada de `docs/actividad-2-cronologia-tdd.md` cambia su hash actual respecto del baseline previo, que conserva la copia original. El checker puede señalar esa diferencia documental: no se cambió su código ni su hash autorizado para ocultarla, no se ejecutó en este cierre y no se afirma una nueva aprobación de preservación después de esta edición. Los resultados raw y snapshots siguen intactos.

### Expectativas anteriores autorizadas

| Archivo | Antes | Ahora aprobado |
| --- | --- | --- |
| `tests/backend/base.test.mjs` | GET reports en bucle 404 | 401 explícito, mismo mensaje de autenticación, sin cookie ni mutación |
| Igual | POST reports en bucle 404 | 403 explícito sin origen/CSRF, mismo mensaje genérico, me 401 y negocio intacto |
| `tests/backend/auth.test.mjs` | GET reports autenticado en bucle 404 | 200, colección paginada vacía y sin autor |
| `scripts/check-auth-differential.mjs` | Igualdad en GET/POST reports | Solo excepciones GET 404→401 y POST 404→403; conserva excepción anterior POST login y comparaciones restantes |

Autorización literal de `odd/tasks/actividad-2-reports.md`, Log L2:

> Autorizo específicamente la actualización de las expectativas obsoletas identificadas en los siguientes tres archivos:
>
> - tests/backend/base.test.mjs
> - tests/backend/auth.test.mjs
> - scripts/check-auth-differential.mjs
>
> Apruebo los siguientes cambios de contrato:
>
> - GET /api/reports sin sesión: 404 → 401.
> - POST /api/reports sin origen ni CSRF válidos: 404 → 403.
> - GET /api/reports con ciudadano autenticado: 404 → 200.
> - Actualizar la comparación diferencial para reconocer exclusivamente los cambios autorizados en la API de reportes.

Se conservaron los 11 nombres de base, los nombres de auth, GET login 404, otros POST 404, rutas privadas, SQLi, roles y todas las demás aserciones. Las 12 originales están intactas byte a byte. `test-reports-original.mjs` conserva el protocolo de verificación SHA-256 y aislamiento de `test-original.mjs` (que no se modificó), cambiando solo el destino de resultados nuevos al área reports. Los documentos de etapas anteriores son antecedentes históricos, no descripción del estado actual.

## Verificación real y límites

Ver índice de evidencia (LOCAL ONLY: `evidence/actividad-2/reports/README.md`; [alcance local](../evidence/fase-2/README.md#antecedentes-historicos-locales)), autorrevisión S1–S12 (LOCAL ONLY: `evidence/actividad-2/reports/autorrevision.md`; [alcance local](../evidence/fase-2/README.md#antecedentes-historicos-locales)) y registro exhaustivo de nombres/pruebas. Las ejecuciones guardan stdout, stderr, argv y código real por separado, con snapshots antes de cada RED; no contienen datos runtime secretos ni bases.

```bash
npm run test:reports
npm test
npm run test:roles
node scripts/check-start.mjs
python3 -B scripts/check-reports-tty.py
node scripts/check-auth-differential.mjs
node scripts/check-reports-differential.mjs
node scripts/check-reports-baseline.mjs
```

- Competencia comprobada con `Promise.all` sobre HTTP y lectura posterior; no es una prueba de carga multiinstancia ni distribuida.
- Exportación completa carga el arreglo en memoria; adecuada al alcance académico, no a conjuntos ilimitados. El helper de persistencia puede agotar la cuota general al recorrer miles de reportes; falla sin escribir negocio.
- No se midió REN-01 ni TLS real, disponibilidad distribuida, retención operativa o XSS ejecutado en navegador. Se conserva texto literal; la ejecución en navegador corresponde a la integración futura.
- Los tests nuevos usan bases/credenciales sintéticas y eliminan sus temporales. Se reutiliza el fixture de auth sin modificarlo. Algunos scripts previos usan `.tmp/` excluido y limpian su propio estado. Las nuevas pruebas usan temporales del sistema por la disciplina superior del entorno de trabajo, no datos del estudiante.
- La cronología es explícita: 198 pruebas enfocadas iniciales con pruebas escritas antes de producción; después se añadieron cuatro fronteras (query 60, query vacía, POST/PATCH exactamente 16 KiB), ya GREEN. No se afirma RED individual para esas cuatro ni para cada paso del contrato PTY secuencial. S7 no queda certificado como TDD íntegro.
- No hubo refactor de producción después de GREEN; no se inventa un ciclo REFACTOR. No hay instalaciones, cambios globales, frontend, Docker/CI, mantenimiento del harness, commit, push o merge.

Corrección S4/S7/S11: seis pruebas de POST/PATCH × tres queries se escribieron y fallaron antes de modificar producción (201/200 frente a 400); después pasaron 6/6. Ver registro nuevo `evidence/actividad-2/reports/runs/chronology-correction-qYbolx/registry.json`. El registro histórico `chronology-gPYzWe` y sus cinco nombres `not-observed` (cuatro fronteras más contenedor) permanecen intactos. Resultado actual: `test:reports` 209/209, `npm test` 242 backend + 12 originales, checker y diferencial aprobados. No se repitió PTY: el helper no cambió.

## Aceptación documental y lectura correcta del resultado

El estudiante aceptó la API con su nueva salvedad histórica; la decisión antes pendiente queda cerrada. Las cuatro comprobaciones suplementarias de `tests/backend/reports.test.mjs` son:

| Subprueba | Evidencia histórica |
| --- | --- |
| `query de 60 caracteres y limit 1` | Posterior al primer GREEN; sin RED previo |
| `query vacía equivale a ausencia` | Igual |
| `POST exactamente 16384 bytes` | Igual |
| `PATCH exactamente 16384 bytes` | Igual |

Los cuatro subcasos y su contenedor explican los cinco nombres `not-observed` del registro histórico. Las seis pruebas de corrección de query POST/PATCH sí conservan su RED previo y GREEN posterior en el registro correctivo. **No hubo etapa REFACTOR productiva posterior a GREEN en reportes y no se declara una nueva.**

Las **254 comprobaciones** son el resultado anterior preservado, no una ejecución nueva:

| Grupo | Cantidad |
| --- | ---: |
| Principales backend | 89: 74 sin hijos y 15 contenedoras |
| Subpruebas backend | 153 |
| Total backend contabilizado por Node | 242 = 89 + 153 |
| Pruebas originales de Fase 1, runner separado | 12 |
| Total combinado aprobado | 254 = 242 + 12; cero fallidas y omitidas |

Los 15 contenedores ya están dentro de las 89 principales; no se suman otra vez. El subconjunto de reportes es 209 = 56 principales (41 sin hijos y 15 contenedoras) + 153 subpruebas. No equivale a 254 casos principales independientes o requisitos distintos. El desglose proviene de leer `runs/parent-final-1HMaGC/stdout.txt`, sin ejecutar tests.

**Siguiente paso:** pausa del desarrollo para verificaciones manuales y capturas del estudiante; no se declaran realizadas por este cierre. La recomprobación independiente cerró ambos hallazgos técnicos y el resultado directo anterior sigue siendo `npm test`: 254/254, exit 0. Se conservan HTTPS real pendiente, rendimiento bajo carga no medido, XSS en navegador no comprobado, exportación en memoria, cuotas de un proceso y frontend no integrado. Evitar secretos, contraseñas, hashes, cookies y tokens en capturas. Sin cambios funcionales adicionales, mantenimiento del harness, commit, push ni merge. La integración del frontend requiere autorización posterior.
