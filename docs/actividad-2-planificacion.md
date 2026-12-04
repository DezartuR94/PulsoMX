> **Antecedente histórico.** Estado y resultados originales de esta etapa, no del cierre actual. Consultar la [entrega consolidada de Fase 2](fase-2-entrega-final.md).

# Actividad 2 · Planificación de seguridad y privacidad de PulsoMX

**Estado: propuesta para revisión; no implementada.** Se propone conservar HTML, CSS y JavaScript y agregar un único servidor Node.js con Express y SQLite. El servidor será la autoridad sobre cuentas, permisos y reportes; el navegador dejará de ser la fuente de datos confiable.

Proyecto individual académico de Ingeniería de Software, Tecmilenio. Repositorio: <https://github.com/DezartuR94/PulsoMX>. Rama inspeccionada: `actividad-2-seguridad-devops`.

## 1. Alcance y evidencia

Esta entrega es exclusivamente de diseño. No modifica código funcional, las 12 pruebas originales ni configuración de ejecución; no instala dependencias ni realiza commit, push o merge. No utiliza datos personales reales ni publica secretos.

Se inspeccionaron `README.md`, `index.html`, `js/core.mjs`, `js/app.js`, `tests/run-tests.mjs`, `.gitignore` y el inventario de archivos versionados. No se realizó un pentest ni una validación del despliegue remoto. Docker y Compose funcionan según el contexto proporcionado por el estudiante; no se verificaron aquí y no hay Dockerfile ni archivo Compose en los archivos versionados inspeccionados.

### Estructura existente

| Archivo o carpeta | Responsabilidad observada |
| --- | --- |
| `index.html` | Formulario, filtros, lista, aviso de privacidad y controles locales |
| `css/styles.css` | Presentación; no constituye una frontera de seguridad |
| `js/core.mjs` | Validación, creación, búsqueda, resumen y secuencia de estados |
| `js/app.js` | DOM, eventos, `localStorage`, exportación y restablecimiento |
| `tests/run-tests.mjs` | 7 pruebas funcionales, 4 de comprobaciones básicas de seguridad y 1 de rendimiento |
| `evidence/` | Informes y resultados anteriores; no equivalen a una ejecución nueva |
| `.gitignore` | Excluye dependencias, `.env`, claves y temporales |

**Pruebas:** las 12 aprobadas son un antecedente declarado por el usuario, no un resultado generado en esta revisión. Se comprobó estáticamente que existen 12 casos. No se ejecutó `node tests/run-tests.mjs`: el runner sobrescribe `evidence/test-results.json`, que ya tenía una modificación local al comenzar. Se preservó ese cambio previo.

## 2. Diagnóstico del estado actual

| ID | Control o hallazgo | Evidencia y alcance real |
| --- | --- | --- |
| H-01 | Renderizado de texto seguro como medida actual | `makeElement()` usa `textContent` y la lista usa `replaceChildren()` en `js/app.js`. Reduce XSS en esos puntos; no demuestra ausencia global de XSS. |
| H-02 | Límites y listas permitidas actuales | `validateReport()` en `js/core.mjs` exige título de 5–70, zona de 2–50 y descripción de 10–350 caracteres, categoría permitida y `privacy === true`. HTML refuerza longitudes; toda validación sigue siendo evadible en el cliente. |
| H-03 | Minimización inicial | `index.html` solicita zona general, advierte no escribir nombres, teléfonos ni domicilios y no solicita cuenta ni ubicación exacta. La casilla no detecta datos personales en texto libre. |
| H-04 | Recuperación parcial del almacenamiento | `loadReports()` captura JSON inválido y verifica arreglo, ID, categoría y estado. No valida completamente título, descripción, zona, fecha ni tamaño total de registros recuperados. No es una fuente confiable. |
| H-05 | Sin autenticación ni autorización | `buildCard()` permite avanzar cualquier reporte; exportación y restablecimiento son locales y no requieren rol. Es una limitación del prototipo, no una evasión de un servidor existente. |
| H-06 | Datos manipulables y accesibles localmente | `saveReports()` guarda en `localStorage`. Cualquier script del mismo origen o persona con acceso al perfil puede leer o alterar reportes. No hay aislamiento por cuenta ni respaldo central. |
| H-07 | Disponibilidad y consistencia limitadas | `saveReports()` no maneja errores de cuota o almacenamiento bloqueado. La recuperación de JSON inválido vuelve a ejemplos, no recupera datos perdidos. Las copias superficiales de los ejemplos comparten objetos mutables: revisar el restablecimiento en la fase funcional. |
| H-08 | Exportación sin control de privacidad | El botón exporta el arreglo completo. Puede incluir datos personales escritos accidentalmente y produce una copia fuera del control de la aplicación. |
| H-09 | Controles del futuro backend ausentes | No existe backend Express ni SQLite: sesiones, hashing, CSRF, parametrización SQL, permisos y límites de acceso están pendientes. SQLi y CSRF de sesiones son amenazas de la arquitectura propuesta, no exploits demostrados contra la versión estática. |
| H-10 | Exclusión de secretos parcial | `.gitignore` excluye `.env`, `*.pem` y `*.key`; no protege un secreto ya versionado ni cubre expresamente futuras bases SQLite y respaldos. No se auditó el historial de Git. |

Las pruebas actuales de seguridad buscan cadenas en el código; no ejercitan navegador, cookies ni peticiones hostiles. La prueba de rendimiento mide exclusivamente el filtrado de 10 000 reportes en memoria en menos de 200 ms; no mide HTTP, SQLite ni autenticación.

## 3. Requisitos identificados y criterios de aceptación

Todos los requisitos siguientes son **propuestos**. Los valores numéricos son decisiones académicas iniciales, no umbrales universales exigidos por OWASP. Se conservarán las reglas de reportes existentes salvo aprobación expresa de un cambio.

| ID | Requisito | Criterio de aceptación observable |
| --- | --- | --- |
| SEG-01 | Autenticación en servidor | Credenciales válidas crean sesión; incorrectas o usuario inexistente devuelven `401` y el mismo mensaje «Credenciales inválidas.», sin revelar existencia de cuentas. Las rutas protegidas sin sesión devuelven `401`. |
| SEG-02 | Contraseñas con hashing seguro | Usar Argon2id con mínimo `m=19456 KiB`, `t=2`, `p=1` y sal aleatoria por contraseña gestionada por biblioteca mantenida. Nunca almacenar ni registrar contraseñas en claro, cifrado reversible o SHA-256 simple. Una prueba de integración de persistencia, con base temporal, verifica formato y parámetros del hash; la API nunca devuelve hashes. |
| SEG-03 | Política sencilla de contraseñas | Entre 15 y 128 puntos de código Unicode; permitir espacios y pegado, sin reglas arbitrarias de composición ni truncado o recorte silencioso. Probar límites 14/15/128/129 con datos ficticios. |
| SEG-04 | Sesiones seguras y revocables | Sesión en servidor; cookie opaca `HttpOnly`, `SameSite=Lax`, `Path=/`, sin `Domain`, y `Secure` con HTTPS. Renovar ID al autenticar; invalidar el anterior, el cerrado y el expirado. Inactividad máxima 30 minutos y duración absoluta 8 horas, aplicadas por servidor. No guardar credenciales ni tokens de sesión en `localStorage`. |
| SEG-05 | Autorización en cada petición | Denegar por defecto. Consultar usuario y rol confiables en servidor. Solo administrador cambia estados o exporta; un ciudadano que fuerce la petición recibe `403`, aunque modifique DOM, cookie o cuerpo JSON. No existe endpoint público para asignar roles. |
| SEG-06 | Validación independiente del navegador | Exigir objeto JSON, tipos exactos, campos permitidos, límites actuales y categorías válidas. Rechazar arreglos, `null`, campos inesperados y suplantación de `id`, `status`, `createdAt`, `user_id` o `role`. `400` para datos inválidos, `413` para cuerpo mayor de 16 KiB y `415` para contenido no admitido. El servidor genera ID, fecha, autor y estado inicial. |
| SEG-07 | Prevenir XSS | Mantener reportes como texto plano y renderizarlos con `textContent`; no admitir HTML ni URLs activas proporcionadas por usuarios. Un texto como `<img src=x onerror=alert(1)>` se muestra literalmente y no ejecuta código en el navegador. CSP es defensa adicional, no sustituto. |
| SEG-08 | Protección CSRF | Token aleatorio asociado a sesión y validado en servidor mediante `X-CSRF-Token` en todas las operaciones de cambio, incluidos login y logout. Ausente, incorrecto o de otra sesión: `403`, sin mutación de negocio. Validar también origen contra el origen configurado. Ningún GET modifica reportes ni cuentas. |
| SEG-09 | Prevenir inyección SQL | Todas las consultas enlazan parámetros. Ordenación y nombres de columnas se eligen desde constantes, nunca desde SQL del cliente. Entradas como `' OR 1=1 --` no autentican ni alteran la estructura de consulta; un título válido con apóstrofo se conserva. |
| SEG-10 | Limitar intentos y consumo | Ventana de 15 minutos: máximo 5 intentos de login por identificador normalizado y 30 por IP; siguiente intento devuelve `429` y `Retry-After`. Aplicar también a usuarios inexistentes, antes de calcular hashes, con claves y memoria acotadas. Límite general inicial de 120 peticiones/minuto/IP y 10 creaciones/minuto/usuario. Probar con reloj controlado y ajustar tras medición. |
| SEG-11 | Integridad de estados | Solo permitir `Pendiente → En seguimiento → Resuelto`; no retroceder ni saltar. `409` ante transición inválida o estado ya cambiado. La escritura condiciona el estado anterior y evita avances duplicados. ID inexistente devuelve `404`. |
| SEG-12 | Configuración y errores seguros | Secreto de sesión aleatorio externo al repositorio; producción no arranca sin él. API no devuelve trazas, rutas internas ni SQL; errores inesperados devuelven `500` genérico. Base, respaldos y `.env` no son recursos estáticos ni archivos versionados. |
| PRI-01 | Minimizar datos | Cuenta con alias ficticio, contraseña protegida y rol; sin nombre real, email, teléfono, domicilio exacto, GPS ni documentos. Reportes conservan solo campos necesarios; respuestas no exponen hashes, sesiones ni vínculo interno con el autor. |
| PRI-02 | Informar y reducir exposición | Aviso visible explica finalidad académica, datos almacenados, acceso y retención; conservar confirmación de no incluir datos personales. No afirmar anonimato: el servidor vincula cuentas y reportes. No incorporar analítica ni recursos de rastreo externos. |
| PRI-03 | Retención y eliminación planificadas | Propuesta: eliminar datos ficticios de la demostración al cerrar la evaluación y, como máximo, 30 días después; logs técnicos a los 7 días. Expirar sesiones y contadores automáticamente. Documentar eliminación de base y copias bajo confirmación del responsable, nunca automática sobre datos actuales. No publicar bases ni respaldos como evidencia. |
| PRI-04 | Exportación y registros mínimos | Exportación solo administrador, con título, categoría, zona general, descripción, estado, folio y fecha; sin cuentas ni autor. Registrar solo evento, fecha, resultado e ID interno cuando sea necesario; sin cuerpos, contraseñas, cookies o tokens. IP para limitación solo temporal, no persistente en logs de aplicación. Advertir que exportaciones manuales requieren borrado separado. |
| REN-01 | Rendimiento académico medible | Con 1 000 reportes ficticios, páginas de máximo 50 y 10 clientes concurrentes: lecturas con p95 ≤500 ms y sin errores inesperados. Login válido secuencial p95 ≤1 s en 20 muestras, sin debilitar Argon2id para cumplir. Documentar equipo, versiones y recursos; incumplimiento exige análisis, no resultados inventados. |

## 4. Matriz de amenazas y riesgos

Activos: cuentas, contraseñas protegidas, sesiones, integridad de reportes, disponibilidad y privacidad. Límites de confianza: navegador → Express; Express → SQLite; sistema de archivos → archivos servidos. El navegador y sus datos siempre son no confiables.

Probabilidad e impacto: baja=1, media=2, alta=3. Producto: 1–2 bajo, 3–4 medio, 6–9 alto. Evaluación cualitativa previa a controles para el futuro sistema multiusuario; riesgo residual estimado, aún no medido.

| ID | Amenaza y escenario | P × I / nivel | Estrategia de defensa | Requisitos | Residual esperado |
| --- | --- | --- | --- | --- | --- |
| AM-01 | Suplantación por fuerza bruta o enumeración | 3 × 3 / alto | Mensaje uniforme, hash equivalente para usuario inexistente, límites por cuenta e IP, sesiones | SEG-01–04, SEG-10 | Medio: sin MFA y con alias predecibles |
| AM-02 | Ciudadano fuerza cambio de estado o rol | 3 × 3 / alto | Autorización servidor, denegación por defecto, campos permitidos y sin alta pública de administradores | SEG-05–06, SEG-11 | Bajo si cada ruta está cubierta |
| AM-03 | XSS almacenado en descripción o título | 2 × 3 / alto | Texto plano, DOM seguro, CSP y pruebas de navegador | SEG-06–07 | Bajo; depende de futuros puntos de salida |
| AM-04 | CSRF usa la sesión de un administrador | 2 × 3 / alto | Token de sesión, origen validado, SameSite y métodos seguros sin mutaciones | SEG-04, SEG-08 | Bajo; XSS puede eludir CSRF |
| AM-05 | Inyección SQL en login, filtros o reportes | 2 × 3 / alto | Parámetros, listas permitidas para estructura SQL, errores genéricos | SEG-06, SEG-09, SEG-12 | Bajo; requiere disciplina en nuevas consultas |
| AM-06 | Robo o fijación de sesión | 2 × 3 / alto | TLS, cookie protegida, renovación, expiración y logout servidor | SEG-04 | Medio en HTTP local; menor bajo HTTPS |
| AM-07 | Filtración por exportación, logs o texto libre | 3 × 2 / alto | Datos ficticios, mínimos campos, exportación restringida y retención | PRI-01–04 | Medio: no hay detección automática completa de datos personales |
| AM-08 | Saturación por hashes, cuerpos grandes o spam | 2 × 2 / medio | Límites previos al hash, tamaño de cuerpo, paginación, medición y cuotas | SEG-06, SEG-10, REN-01 | Medio: proceso y máquina únicos |
| AM-09 | Pérdida o exposición del archivo SQLite/secreto | 2 × 3 / alto | Directorio privado, mínimos permisos del SO, exclusión Git, copia ficticia y ensayo de restauración | SEG-12, PRI-03 | Medio: sin alta disponibilidad ni cifrado de disco verificado |
| AM-10 | Dos actualizaciones dejan un estado inconsistente | 2 × 2 / medio | Escritura condicionada por estado anterior y prueba de solicitudes competidoras | SEG-11 | Bajo con prueba de integración |
| AM-11 | Manipulación de reportes locales al migrar | 3 × 2 / alto | No importar automáticamente `localStorage`; iniciar base nueva con datos ficticios validados | SEG-06, PRI-01 | Bajo; no se confía en datos históricos locales |

## 5. Arquitectura propuesta

### Decisión: monolito pequeño, mismo origen

Un único proceso Node.js con Express sirve el frontend y `/api`. SQLite se guarda en un directorio privado con volumen persistente al usar Docker. No se necesitan React, TypeScript, Kubernetes, microservicios, Redis ni un contenedor separado de base de datos.

Se conserva `js/core.mjs` como lógica pura reutilizable donde corresponda; no se asume que su validación actual basta para el servidor: convierte valores a texto y debe complementarse con comprobación estricta de tipos. `js/app.js` usará `fetch` en lugar de persistir reportes localmente. Se podrá conservar `localStorage` únicamente para el tema visual.

```mermaid
flowchart TD
    U[Ciudadano o administrador con datos ficticios]
    subgraph Cliente[Zona no confiable: navegador]
        UI[HTML + CSS + app.js]
        THEME[localStorage: solo tema]
        UI --- THEME
    end
    U --> UI
    UI -->|Mismo origen: JSON, cookie y token CSRF| WEB
    subgraph Servidor[Un proceso Node.js + Express]
        WEB[Archivos estaticos permitidos y API]
        GUARD[Limites, sesion, CSRF, validacion y permisos]
        LOGIC[Servicios de autenticacion y reportes]
        REPO[Consultas parametrizadas]
        WEB --> GUARD --> LOGIC --> REPO
    end
    subgraph Privado[Fuera del directorio publico]
        DB[(SQLite: usuarios, reportes y sesiones)]
        ENV[Secreto de sesion externo]
    end
    REPO --> DB
    ENV --> GUARD
```

El dibujo representa componentes y límites de confianza, no servicios independientes. HTTPS es obligatorio fuera de la demostración local. Solo se sirven directorios explícitamente públicos: nunca la raíz completa del repositorio ni el directorio SQLite.

### Componentes y dependencias candidatas

| Componente | Propuesta sencilla |
| --- | --- |
| Entrada | `server/app.mjs` construye Express; `server/start.mjs` escucha y lee configuración |
| Seguridad | Middleware pequeño: sesión, CSRF, autorización, tipos y límites; cabeceras mediante Helmet |
| Sesiones | `express-session` con almacén SQLite compatible y mantenido; no usar su MemoryStore para la entrega persistente |
| Contraseñas | Biblioteca mantenida de Argon2id; sin criptografía casera. No sustituir algoritmo silenciosamente si no se instala |
| Persistencia | Un driver SQLite mantenido con consultas preparadas; seleccionar versión compatible con Node.js antes de instalar |
| Organización | `server/auth.mjs`, `server/reports.mjs`, `server/db.mjs`; separar más solo si existe necesidad real |
| Pruebas nuevas | `tests/backend/` con runner de Node.js y peticiones HTTP; una base temporal por suite, reloj controlable para expiración |
| Contenedores, después | Un Dockerfile y un servicio Compose; puerto publicado solo en `127.0.0.1`, usuario no privilegiado, volumen para SQLite y secreto externo |

Las bibliotecas son candidatas, no dependencias ya instaladas. Antes de programar se comprobarán mantenimiento, compatibilidad, licencia y avisos de seguridad; se fijarán versiones en lockfile. No se servirán dependencias desde CDN.

### Modelo mínimo de datos

| Tabla | Campos y restricciones propuestas |
| --- | --- |
| `users` | `id` generado por servidor, `alias` único normalizado (3–30 caracteres ASCII de letras, números, `_` y `-`), `password_hash`, `role` con CHECK de `ciudadano` o `administrador`, `created_at` |
| `reports` | `id`, `user_id` como clave foránea, `title`, `category`, `zone`, `description`, `status`, `created_at`; restricciones NOT NULL, longitudes y listas permitidas |
| Sesiones | Esquema del adaptador SQLite: identificador, datos mínimos de sesión y expiración; sin contraseñas. Acceso solo desde servidor |

Activar claves foráneas en cada conexión. No almacenar el texto de contraseña, ubicación exacta ni IP permanente. Una transacción o actualización condicional mantiene el flujo de estados. Los identificadores no sustituyen permisos y los hashes no se consideran datos públicos.

No habrá registro público en la primera entrega: un comando local de aprovisionamiento creará cuentas ficticias de ambos roles mediante entrada interactiva sin mostrar contraseñas. No dejar credenciales predeterminadas ni enviarlas por argumentos de terminal. Recuperación de contraseña, cambio de rol desde UI y MFA quedan fuera del alcance inicial; nunca se permitirá que el cliente elija su rol.

### Matriz de permisos propuesta

«Sin sesión» es un estado de acceso, no un tercer rol. Para reducir exposición, la consulta de reportes también exige autenticación. Ambos roles ven la misma información comunitaria mínima, sin identidad del autor.

| Operación | Sin sesión | Ciudadano | Administrador |
| --- | --- | --- | --- |
| Ver página estática e iniciar sesión | Sí | Sí | Sí |
| Obtener token CSRF de su sesión | Sí | Sí | Sí |
| Consultar, buscar, filtrar y ver resumen | No | Sí | Sí |
| Crear reporte | No | Sí | Sí |
| Avanzar estado | No | No | Sí |
| Exportar reportes mínimos | No | No | Sí |
| Editar/borrar reportes o administrar usuarios por API | No | No | No; fuera del alcance |
| Restablecer toda la base desde la web | No | No | No; solo procedimiento local confirmado |

Ocultar botones mejora la interfaz, pero no concede ni revoca permisos. Los permisos siempre se verifican en Express.

### Contrato HTTP inicial propuesto

| Método y ruta | Resultado esperado y control |
| --- | --- |
| `GET /api/csrf` | `200`, token asociado a sesión anónima o autenticada; `Cache-Control: no-store` |
| `POST /api/auth/login` | Alias y contraseña; CSRF, origen, límites y verificación del hash; `200` con identidad mínima tras regenerar sesión, `401` uniforme o `429` |
| `GET /api/auth/me` | `200` con ID y rol propios; `401` sin sesión |
| `POST /api/auth/logout` | CSRF y sesión; destruir sesión y borrar cookie; `204` |
| `GET /api/reports` | Sesión; filtros validados, paginación (máximo 50), `200`; no exponer `user_id` |
| `GET /api/reports/summary` | Sesión; `200` con conteos comunitarios |
| `POST /api/reports` | Sesión, CSRF y validación; `201` con reporte mínimo |
| `PATCH /api/reports/:id/status` | Administrador y CSRF; estado destino validado; `200`, `403`, `404` o `409` |
| `GET /api/reports/export` | Administrador; JSON de campos permitidos, descarga y `Cache-Control: no-store` |

Respuestas autenticadas no se almacenan en cachés compartidas. Tras login se obtiene un nuevo token CSRF vinculado a la sesión regenerada; el token de la sesión anterior no se reutiliza. Para probar permisos y datos se enviarán los demás elementos válidos (sesión, CSRF y origen) y se alterará una condición a la vez. Las pruebas de CSRF utilizarán usuarios con permisos suficientes para que un rechazo por rol no oculte un fallo CSRF.

## 6. Plan de pruebas y aceptación

### Ciclo TDD para la implementación posterior

1. Agregar un caso nuevo que exprese una regla y observar **RED** por la conducta faltante, no por un error de entorno.
2. Implementar el mínimo para obtener **GREEN**.
3. Refactorizar sin cambiar el contrato y ejecutar las pruebas relacionadas y la regresión original.
4. Guardar comandos, entorno, salida, código de salida y resultados reales. Nunca presentar una prueba planeada como aprobada.

No se cambia ni elimina `tests/run-tests.mjs`. Su comprobación «No se solicita geolocalización ni contraseña» inspecciona solo `index.html` y `js/app.js`: la pantalla futura de acceso puede estar en `login.html` y `js/login.js`, sin geolocalización y sin eliminar la protección de la pantalla de reportes. Esta separación no prueba seguridad de login: requiere pruebas nuevas explícitas. Si un cambio futuro entra en conflicto real con una prueba original, se detiene para revisión en vez de desactivarla o evadir su propósito.

| ID / tipo | Requisitos | Casos y aceptación planeada |
| --- | --- | --- |
| PR-01 · Regresión | H-01–03; reglas existentes | Ejecutar las 12 originales sin modificarlas en una copia aislada del proyecto, con directorio `evidence/` propio. Guardar resultado real; no sobrescribir evidencias del estudiante sin autorización. |
| PR-02 · TDD unitario | SEG-03, SEG-06, SEG-11 | Cada límite por debajo/en/en exceso; categoría desconocida, tipos incorrectos, espacios, `privacy` falso, campos extra, transiciones válidas e inválidas. Conservar tildes y apóstrofos legítimos. |
| PR-03 · Integración HTTP | SEG-01–05, SEG-12 | Login correcto/incorrecto/inexistente, cookie y rotación, ID previo rechazado, logout, 30 minutos de inactividad y 8 horas absolutas. Roles válidos y forjados en cada ruta protegida. Hash distinto con misma contraseña por sal; ninguna respuesta o log filtra secretos. |
| PR-04 · Funcional navegador | SEG-05, SEG-11, PRI-01–02 | Ciudadano inicia sesión, crea, busca y filtra; administrador avanza estados y exporta; resumen consistente; recargar conserva datos del servidor; ningún autor se expone. Sin sesión no se muestran datos comunitarios. |
| PR-05 · Seguridad XSS | SEG-07 | Crear contenido XSS como texto válido; verlo en tarjetas y tras recarga. Comprobar texto literal y ausencia de ejecución/eventos en navegador, no solo buscar `innerHTML` en fuentes. |
| PR-06 · Seguridad CSRF | SEG-08 | Login, logout, creación y cambio de estado: token ausente, alterado o de otra sesión; origen ajeno o `null`; todos rechazados con `403`. Caso válido funciona. GET no altera datos de negocio. |
| PR-07 · Seguridad SQL y permisos | SEG-05–06, SEG-09, SEG-11 | Inyección en alias, título, filtros e ID; apóstrofo legítimo; ciudadano fuerza PATCH/export; ID inexistente; estado forjado; dos avances competidores: uno `200` y otro `409`, sin salto adicional. |
| PR-08 · Límites y errores | SEG-06, SEG-10, SEG-12 | Umbrales exactos 5/6 y 30/31, restablecimiento tras ventana, múltiples IP para misma cuenta y cuentas distintas desde misma IP. Probar cuotas de creación y general, cuerpo excesivo y JSON roto. Error SQLite controlado: `500` genérico, sin escritura parcial. |
| PR-09 · Privacidad y persistencia | PRI-01–04, SEG-02, SEG-12 | Inspeccionar campos de respuestas/exportación y logs; prueba interna de integración del hash y esquema en SQLite temporal; HTTP no puede descargar base o `.env`. Reiniciar servidor conserva reportes/sesiones no expiradas; ensayar copia y restauración solo con base ficticia. |
| PR-10 · Rendimiento | REN-01, SEG-10 | Medir consulta y login por separado con límites activos; fixtures fuera del intervalo medido. Informar p50, p95, errores, memoria, concurrencia y entorno; no desactivar controles para mejorar resultados. |

En pruebas HTTP se verifican código, cuerpo y cabeceras relevantes; en comandos, salida estándar, errores y código de salida. Para rechazos, comparar antes/después por API los reportes, resumen y estados: no debe existir mutación de negocio. Los contadores de intentos o eventos de seguridad sí pueden cambiar según la regla y se comprueban mediante su efecto observable (`429` y recuperación de ventana). No exponer endpoints de inspección de hashes o contadores; la revisión del hash es una prueba interna específica de persistencia, no una API pública.

Usar exclusivamente cuentas y reportes sintéticos, base temporal separada y limpieza del estado de prueba. No realizar ataques contra GitHub, servicios externos ni datos del estudiante. Un escáner opcional no sustituye los casos anteriores ni autoriza una prueba remota.

**Salida de implementación aceptable:** controles trazados a requisitos, 12 pruebas originales preservadas, pruebas nuevas ejecutadas con evidencia real, diferencias académicas documentadas y ninguna credencial/base incluida en Git. Cualquier fallo o prueba no ejecutada se reporta como tal.

## 7. Secuencia de implementación recomendada, pendiente de aprobación

| Etapa | Trabajo acotado | Condición para continuar |
| --- | --- | --- |
| 0. Revisar este diseño | Aceptar permisos, consulta autenticada, cuentas locales, umbrales y retención | Aprobación del estudiante antes de programar |
| 1. Base de backend | Node.js LTS compatible, Express, estructura mínima, SQLite privada, esquema y pruebas aisladas | Regresión original preservada y prueba de persistencia real |
| 2. Identidad y sesión | Aprovisionamiento local seguro, Argon2id, login/logout, expiración, CSRF y límites | Pruebas de autenticación, fijación, CSRF y permisos en RED/GREEN |
| 3. Reportes protegidos | API validada, consultas preparadas, paginación y transiciones condicionadas | Integridad, autorización, SQLi y cuotas verificadas |
| 4. Integración frontend | `fetch`, pantalla de acceso separada, DOM seguro, exportación restringida y avisos actualizados | Recorrido ciudadano/administrador y pruebas XSS en navegador |
| 5. Entorno reproducible | Dockerfile y Compose simples, volumen, secretos externos, exclusiones Git y cabeceras | Arranque local, persistencia y acceso HTTP a archivos privados rechazado |
| 6. Evidencia final | Suite completa, rendimiento, copia/restauración ficticia y reporte de limitaciones | Resultados reales; corregir fallos antes de declarar finalización |

La base nueva no importa automáticamente `localStorage`, no borra sus reportes ni modifica sus evidencias. Cualquier migración o limpieza posterior necesita un diseño y aprobación específicos. La API no replica el botón actual de restablecimiento global. Commit, push y merge quedan expresamente prohibidos en esta fase.

## 8. Entorno académico frente a producción

| Tema | Demostración académica | Para un despliegue real |
| --- | --- | --- |
| Datos e identidad | Alias y reportes ficticios; sin verificación de personas | Análisis de finalidad, acceso, derechos y obligaciones legales aplicables; no afirmar cumplimiento legal por este documento |
| Transporte | HTTP solo en loopback y con datos ficticios; `Secure=false` únicamente en modo local explícito | HTTPS durante toda la sesión, `Secure=true`, HSTS y configuración validada de proxy; nunca habilitar confianza indiscriminada en cabeceras reenviadas |
| Usuarios | Cuentas locales de prueba y dos roles | Gestión del ciclo de cuentas, recuperación segura y MFA para administración según riesgo |
| Persistencia | SQLite en una máquina; no equivale a base cifrada | Permisos, cifrado de disco/respaldos, política de llaves, restauración y capacidad medidas |
| Disponibilidad | Un proceso y una máquina; sin SLA | Monitoreo, alertas, objetivos de recuperación y escalamiento solo si la carga lo justifica |
| Limitación de intentos | Contadores acotados de un proceso; reiniciar puede reiniciarlos | Persistencia/coordinación de límites si hay varias instancias, protección ante abuso distribuido |
| Operación | Docker facilita reproducibilidad, no garantiza seguridad | Actualizaciones, vulnerabilidades de dependencias/imágenes, secretos gestionados y revisión periódica |
| Evidencia | Pruebas locales con muestra y equipo documentados | Revisión independiente, pruebas en entorno representativo y respuesta a incidentes |

Fuera de alcance: adjuntos, geolocalización, redes sociales, registro público, correo, recuperación automática, dashboards complejos, microservicios y despliegue público. La casilla de privacidad no es un mecanismo automático de anonimización ni sustituye obligaciones legales. El administrador aún podría exportar texto sensible introducido por error; por eso no se usarán datos reales.

## 9. Referencias oficiales de OWASP

Consultadas para el diseño; no representan certificación ni resultados de pruebas. Los parámetros de Argon2id proceden de OWASP; cuotas, retención y metas de rendimiento son propuestas de este proyecto.

| Referencia | Aplicación en PulsoMX |
| --- | --- |
| [Password Storage Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html) | Argon2id, sal y parámetros mínimos; SEG-02 |
| [Authentication Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html) | Mensajes uniformes, política de contraseña y límites; SEG-01, SEG-03, SEG-10 |
| [Session Management Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html) | Cookies, renovación, expiración y prohibición de credenciales en almacenamiento web; SEG-04 |
| [Authorization Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html) | Mínimo privilegio y autorización por petición; SEG-05 |
| [Input Validation Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Input_Validation_Cheat_Sheet.html) | Validación sintáctica y semántica en servidor; SEG-06 |
| [Cross Site Scripting Prevention Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Cross_Site_Scripting_Prevention_Cheat_Sheet.html) | Puntos de salida seguros y texto plano; SEG-07 |
| [Cross-Site Request Forgery Prevention Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html) | Token sincronizado y defensas adicionales; SEG-08 |
| [SQL Injection Prevention Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/SQL_Injection_Prevention_Cheat_Sheet.html) | Consultas preparadas y parámetros; SEG-09 |
| [User Privacy Protection Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/User_Privacy_Protection_Cheat_Sheet.html) | Transparencia, protección de identidad y límites de privacidad; PRI-01–04 |

## 10. Lista de revisión antes de programar

- [ ] Confirmar que solo usuarios autenticados consultarán reportes y que no se mostrará identidad del autor.
- [ ] Confirmar dos roles y reserva de estados/exportación al administrador.
- [ ] Confirmar aprovisionamiento local sin registro público ni credenciales predeterminadas.
- [ ] Aceptar umbrales iniciales, retención y metas de rendimiento como propuestas ajustables con evidencia.
- [ ] Aprobar la secuencia de implementación y la preservación de las 12 pruebas originales.

**Punto de detención:** planificación completada para revisión. No iniciar programación hasta recibir aprobación expresa.
