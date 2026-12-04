> **Antecedente histórico.** Estado y resultados originales de esta etapa, no del cierre actual. Consultar la [entrega consolidada de Fase 2](fase-2-entrega-final.md).

# Actividad 2 · Acceso local seguro con sesiones

**Entrega aceptada con salvedad histórica de TDD.** La [cronología por prueba](actividad-2-cronologia-tdd.md) distingue los ciclos RED/GREEN observados, el refactor y los siete casos suplementarios posteriores. La aceptación no implica TDD completo. El estudiante pausa el desarrollo para verificar manualmente y recopilar capturas; no se autoriza todavía la API de reportes.

PulsoMX incorpora autenticación por alias ficticio, sesiones SQLite, CSRF y autorización reutilizable. **La interfaz sigue siendo el prototipo local de Fase 1:** no usa estas cuentas ni cambia su `localStorage`. No existe todavía API de reportes, administración pública ni integración frontend.

## Ruta rápida: crear cuentas y comprobar acceso

Usar Node.js **26.13.0 LTS Lithium** y npm **11.20.0**, desde la raíz del proyecto, con las dependencias del lockfile instaladas. No hay cuentas iniciales ni contraseñas predeterminadas.

```bash
npm run create-user
```

Introducir un alias ficticio (3–30 caracteres ASCII: letras, números, `_`, `-`), elegir `ciudadano` y escribir dos veces una contraseña propia de 15–128 puntos de código. Repetir el comando eligiendo `administrador`. El alias se convierte a minúsculas; la contraseña **no se recorta** y permite espacios, Unicode y pegado. No se muestra siquiera una máscara de su longitud; Ctrl+T no puede revelarla. Ctrl+C cancela. No pasar contraseñas por argumentos, entorno, tuberías ni archivos. `DB_PATH` permite seleccionar otra base privada; no se necesitan variables de sesión para crear cuentas.

Para la demostración **exclusivamente HTTP local**:

```bash
export PORT=3000
export APP_ORIGIN=http://127.0.0.1:3000
export ALLOW_INSECURE_LOCAL=true
export SESSION_SECRET="$(node --input-type=module -e 'import {randomBytes} from "node:crypto"; process.stdout.write(randomBytes(48).toString("base64url"))')"
npm start
```

No imprimir ni publicar `SESSION_SECRET`. Conservar el mismo secreto fuera del repositorio si se desea recuperar sesiones tras reiniciar; generar otro invalida sus cookies. El comando anterior produce un secreto nuevo cada vez. No hay secreto fijo de reserva en el arranque. Usar solo datos ficticios y no habilitar esta excepción en redes públicas.

En otra terminal, configurar el mismo origen (el helper no necesita el secreto):

```bash
export APP_ORIGIN=http://127.0.0.1:3000
npm run check:auth
npm run test:roles
curl -i http://127.0.0.1:3000/api/health
```

`check:auth` solicita alias/contraseña ocultos y comprueba CSRF → login 200 → me 200 → nuevo CSRF → logout 204 → me 401. Solo imprime estados e identidad mínima; nunca cookies o tokens. Ejecutarlo con cada cuenta. `test:roles` verifica los permisos con sesiones reales en una aplicación **aislada**, no agrega una ruta administrativa al servidor real.

Ayuda: `node scripts/create-user.mjs --help` y `node scripts/check-auth.mjs --help`. El aprovisionamiento falla con un error genérico ante duplicados, datos inválidos o cancelación; no revela SQL ni rutas. No se crearon cuentas en la base de desarrollo durante la verificación: todas las pruebas usaron bases temporales.

## Contrato de autenticación

| Petición | Contrato |
| --- | --- |
| `GET /api/csrf` | 200 `{token}`, 256 bits aleatorios asociados a sesión; `Cache-Control: no-store` |
| `POST /api/auth/login` | JSON con **solo** `alias` y `password`; origen exacto y `X-CSRF-Token`; 200 con `{id,role}` y cookie renovada |
| `GET /api/auth/me` | 200 `{id,role}` o 401 `Autenticación requerida.` |
| `POST /api/auth/logout` | Origen, CSRF y sesión autenticada; destruye sesión, limpia cookie y responde 204 sin cuerpo |

Login y logout rechazan primero origen/token ausentes o inválidos con 403 `Solicitud no permitida.`. Tras login se solicita de nuevo `/api/csrf`: el token anterior ya no sirve. Un origen debe coincidir exactamente en esquema, host y puerto; no se admite `null`, origen ausente ni CORS comodín. No se confía en `X-Forwarded-*`.

Con CSRF válido, login devuelve 400 para JSON malformado, arreglos, tipos, campos extra o política inválida; 413 sobre 16 KiB; 415 si no es `application/json`. Contraseña incorrecta, usuario inexistente y hash sintético inválido devuelven idéntico 401 `Credenciales inválidas.`. Los errores inesperados producen 500 `Error interno.`, sin trazas. Health sigue mínimo, sin cookie, y devuelve 503 si SQLite no está disponible. Las rutas de reportes y administración continúan 404, incluso con sesión.

## Cómo funciona y dónde revisar

| Control | Implementación y decisión |
| --- | --- |
| Contraseñas | `server/passwords.mjs`: Argon2id `m=19456 KiB,t=2,p=1`, sales de la biblioteca. Misma contraseña produce hashes distintos. Nunca SHA simple, cifrado reversible ni texto claro. Un hash ficticio por instancia permite trabajo Argon equivalente para alias inexistente; no es una cuenta. |
| Sesión | `server/session-store.mjs`: adaptador pequeño de `express-session.Store` sobre **el mismo** SQLite privado. Solo guarda UID, tiempos, CSRF y atributos de cookie; nunca contraseña, hash o rol. SQL constante y parámetros enlazados. |
| Caducidad | Máximo 30 minutos inactiva y 8 horas absolutas en servidor, incluso tras reiniciar. Touch no reinicia edad absoluta. La limpieza es perezosa en operaciones del almacén: no hay cron ni borrado de cuentas/reportes. |
| Revocación | Login regenera siempre SID y CSRF; logout elimina la sesión. Marcadores temporales de revocación impiden que un guardado concurrente antiguo resucite un SID. Touch nunca inserta filas eliminadas. Fallos de get/set/touch/destroy se comprueban antes de confirmar éxito. |
| Cookie | Opaca, `HttpOnly`, `SameSite=Lax`, `Path=/`, sin `Domain`. `Secure` para HTTPS; únicamente la demo loopback explícita permite omitirlo. `saveUninitialized:false`; health, estáticos y rechazos iniciales no crean cookies. |
| Permisos | `server/security.mjs`: `requireAuthentication(db)` consulta usuario y rol **en cada petición**; `requireRole(role)` solo acepta roles conocidos. No hay asignación de rol desde cliente; democión/eliminación se reflejan inmediatamente en peticiones posteriores. |
| Intentos | `server/rate-limit.mjs`: 5/alias normalizado y 30/IP por 15 minutos, antes del hash; 429 y `Retry-After`. Cada intento de credenciales de formato válido consume ambas cuotas, incluso si otra cuota ya lo bloqueó. JSON/CSRF rechazados no consumen cuota de credenciales. Dos mapas de hasta 10 000 entradas; expiran, no expulsan cuotas vigentes, saturación falla cerrada. IP viene del socket; contadores no se guardan ni registran y se reinician con el proceso. |
| Cabeceras | Helmet en todas las rutas. CSP permite módulos del mismo origen; en demo HTTP se omiten HSTS y `upgrade-insecure-requests` para no romper localhost. No cambia un byte de HTML/CSS/JS. |
| Configuración | `server/auth-config.mjs` y `server/start.mjs`: secreto externo de al menos 32 bytes de texto y origen canónico, validados antes de abrir DB/escuchar. El operador debe generar suficiente entropía (comando de 48 bytes arriba); medir longitud no prueba aleatoriedad. Producción rechaza HTTP incluso con opt-in. `createApp({db})` tiene exclusivamente una costura de pruebas con secreto aleatorio efímero por instancia, no una configuración operativa estable. |

### Dependencias fijadas

| Paquete | Versión | Licencia instalada |
| --- | --- | --- |
| `argon2` | 0.45.2 | MIT |
| `express-session` | 1.19.0 | MIT |
| `helmet` | 8.3.0 | MIT |
| `@inquirer/password` | 5.3.1 | MIT |
| `express` (conservado) | 5.3.0 | MIT |
| `better-sqlite3` (conservado) | 13.2.0 | MIT |

Registro primario npm consultado por el padre para compatibilidad/mantenimiento; metadatos instalados y compatibilidad nativa comprobados en `runs/native-*`. Referencias primarias: [argon2](https://www.npmjs.com/package/argon2), [express-session](https://www.npmjs.com/package/express-session), [Helmet](https://www.npmjs.com/package/helmet), [password](https://www.npmjs.com/package/@inquirer/password). Las versiones exactas están fijadas en `package.json` y `package-lock.json`.

Se evita `better-sqlite3-session-store@0.1.0` por antigüedad/licencia GPL-3.0 y `connect-sqlite3` porque añadiría otro driver. El adaptador local conserva el driver mantenido existente y las interfaces de express-session; **su mantenimiento y revisión son responsabilidad de este proyecto**, no de una biblioteca adicional. No implementa criptografía casera. npm avisó que los scripts nativos de Argon2/SQLite no estaban aprobados; ambos binarios funcionaron en la prueba nativa, sin autoaprobar scripts, reinstalar ni cambiar herramientas globales. `npm audit --omit=dev --fetch-timeout=10000 --fetch-retries=0` informó 0 vulnerabilidades en esta ejecución; no equivale a auditoría de seguridad ni garantiza ausencia de defectos.

## Compatibilidad autorizada: no ocultar rutas

El contrato anterior esperaba **404** para `POST /api/auth/login`, pues no existía. SEG-08 exige ahora **403** sin CSRF/origen, incluso antes de interpretar un cuerpo sin Content-Type. La autorización humana literal está en `odd/tasks/actividad-2-auth.md`, Log L2; la inspección anterior permanece intacta en `evidence/actividad-2/auth/compatibilidad.json` y en el respaldo de esta guía.

Solo se retiró ese POST del bucle 404 de `tests/backend/base.test.mjs` y se añadió la comprobación explícita 403, cuerpo genérico, sin cookie, me 401 y cuentas/reportes intactos. Se preservan los 11 nombres de pruebas, todos los archivos privados, `GET /api/auth/login` 404 y los otros POST 404. El router existe en todas las instancias; no se deshabilita para pasar pruebas. Las 12 pruebas originales son idénticas byte a byte, con verificación SHA-256 de sus fuentes y respaldos.

`check-start.mjs` solo recibió configuración legítima para ejecutar el nuevo arranque: secreto efímero no impreso, opt-in HTTP local y origen alineado al puerto. No se cambió ninguna aserción de arranque, health ni PORT. `test-original.mjs` solo cambia el destino de **nuevos** resultados a `auth/runs/original-*`; mantiene aislamiento y verificación de los ocho archivos fuente/evidencia originales del manifiesto, que incluyen las 12 pruebas. Ninguna evidencia anterior se sobrescribe.

## Verificación y evidencia

```bash
npm run test:auth
npm test
node scripts/check-start.mjs
python3 scripts/check-auth-tty.py
node scripts/check-auth-differential.mjs
node scripts/check-auth-baseline.mjs
```

Resultados y comandos reales: índice de evidencia (LOCAL ONLY: `evidence/actividad-2/auth/README.md`; [alcance local](../evidence/fase-2/README.md#antecedentes-historicos-locales)). El recorder conserva argv, exit real, stdout y stderr separados, Node y solo `NODE_ENV`; nunca vuelca todo el entorno. Los snapshots RED son texto con manifiestos SHA-256, sin bases, claves, credenciales, cookies ni tokens generados. No dependen de git HEAD (que todavía solo representa el frontend anterior).

La comparación diferencial usa los archivos respaldados anteriores, no git: estados/cuerpos/cookies de health, cinco archivos públicos, rutas privadas, otros POST y seis PORT inválidos se conservan. El único cambio esperado en los probes anteriores es POST login 404 → 403; las cabeceras Helmet son un cambio intencional comprobado aparte. La regresión original corre en copia aislada y dirige solo los resultados nuevos al área auth.

## Límites y siguiente paso

- La prueba Secure usa **un socket marcado cifrado en una aplicación aislada**: no es una prueba de despliegue TLS. `start` escucha HTTP en loopback; HTTPS real, terminación TLS y confianza de proxy requieren configuración de despliegue posterior. No se activa confianza indiscriminada para simular HTTPS.
- No hay MFA, recuperación de contraseña ni gestión remota de cuentas; no se afirma preparación para producción. Secreto y base requieren protección del sistema operativo; SQLite no se cifra por esta implementación.
- Contadores de un proceso, limpieza perezosa, sin disponibilidad distribuida ni prueba de carga/REN-01. Límite general 120/min y cuotas de creación de reportes se difieren a la API futura; esta entrega limita el trabajo costoso de login y tamaño del cuerpo.
- Pruebas de reportes, XSS en flujo integrado y permisos sobre exportación/cambio de estado quedan pendientes porque **esas rutas no existen**. No hay rutas diagnósticas de hashes o roles en producción.
- El ciclo RED/GREEN observado cubre HTTP/CSRF/sesión/límites, CLI y ajustes posteriores de errores del almacén, interacción de cuotas y charset JSON. Las pruebas suplementarias de hashing, configuración y middleware se añadieron después del primer GREEN como verificación adicional; no se afirma que cada una tenga un RED individual previo.
- No hubo mantenimiento del harness, Docker/CI, commit, push ni merge. Detenerse aquí: la API de reportes requiere otra autorización.
- La aceptación cierra la decisión académica de la entrega, sin eliminar las limitaciones de TDD, HTTPS, rendimiento o integración. Este cierre documental no ejecutó pruebas nuevas ni produjo capturas. En la verificación manual no mostrar contraseñas, hashes, secretos, cookies, tokens ni bases de datos.
