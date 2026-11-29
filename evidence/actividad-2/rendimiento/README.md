# REN-01: medición real PASS

**REN-01 aprobado localmente.** El padre ejecutó la medición real después de terminar la prueba CI pesada; no se tocó el contenedor manual de `127.0.0.1:3001`, sus cuentas, bases ni volúmenes. GitHub Actions no se ha ejecutado y la publicación sigue detenida para aprobación.

## Comandos y registros de procedencia

Comandos históricos de la actividad, no nuevas ejecuciones de este cierre documental:

```bash
node --test tests/performance/ren01.test.mjs
node scripts/performance/ren01.mjs
```

El segundo comando tarda **al menos 61 segundos**, más preparación, autenticación y lecturas. No admite argumentos ni ajustes de espera/muestras por entorno. No necesita navegador, Docker, cuentas reales ni servicios externos. No ejecutar junto con compilaciones o pruebas pesadas. La espera es real, no una simulación.

La salida indica un archivo nuevo `evidence/actividad-2/rendimiento/runs/real-<único>/result.json`. Cada ejecución crea su propio directorio y escribe con exclusión de archivos existentes. El JSON registra el comando y código de salida: **0 = PASS; 1 = FAIL**. Una opción desconocida produce código 2 y ayuda en stderr, sin iniciar el servidor ni crear evidencia.

Leer el JSON completo antes de afirmar que REN-01 pasó: `authentication.pass`, `reads.pass`, `sameChildAndDatabase`, `cleanup` y `status`. Un fallo conserva muestras y crea `adjustment.md`; no hay reintentos automáticos. Una interrupción capturada también intenta cerrar y limpiar. Un SIGKILL/corte de energía no permite garantizar limpieza: el padre debe revisar únicamente el temporal `pulsomx-ren01-*` de esa ejecución, nunca otras bases.

## Resultado real observado

Registro **LOCAL, no incluido en la propuesta de 89 archivos**: `runs/real-WxnmbO/result.json`, inmutable; comando `node scripts/performance/ren01.mjs`, exit 0, estado PASS, 62295.268708 ms internos (aproximadamente 63 s de ejecución). `status.json` es un resumen documental actualizado con ese enlace y procedencia, no una nueva medición.

| Fase | Muestras | p50 | p95 | Objetivo p95 | Errores / 429 |
|---|---:|---:|---:|---:|---:|
| Login POST válido | 20 | 16.295750 ms | 17.690625 ms | ≤1000 ms | 0 / 0 |
| Lecturas | 100 | 10.611209 ms | 43.039084 ms | ≤500 ms | 0 / 0 |

1000 reportes sintéticos y 20 alias; 20 POST secuenciales válidos, incluyendo el primero de 34.299041 ms sin descartarlo; CSRF previo fuera del temporizador POST. Las 20 preparaciones y 20 renovaciones también fueron HTTP 200, sin errores. Se consumieron 60 peticiones generales de autenticación, 20 intentos/IP y uno/alias, sin cambiar cuotas. Espera real: 61033.297875 ms monotónicos y 61004 ms de pared. Después, 100 lecturas HTTP 200 en diez oleadas de diez clientes independientes: `limit=50`, páginas 1–20 repetidas cinco veces. Mismo PID servidor 23811 y misma identidad opaca de DB entre fases; `sameChildAndDatabase=true`, limpieza confirmada, exit 0. Ningún objetivo falló: no se necesita ajuste del código de rendimiento ni de Argon2/cuotas.

| Recursos del servidor | Autenticación | Lecturas |
|---|---:|---:|
| CPU (% de UN núcleo lógico) | 95.639161% | 77.645589% |
| RSS inicial (bytes) | 68702792 | 41587776 |
| RSS mediana (bytes) | 71750576 | 44684376 |
| RSS final / pico muestreado (bytes) | 73585728 / 73585728 | 48420240 / 48420240 |
| Pico muestreado (MiB aproximados) | 70.18 | 46.18 |
| Ventana CPU | 400.001417 ms | 219.698250 ms |
| Muestras RSS / cadencia | 5 / 100 ms | 4 / 100 ms |

El máximo de vida del proceso es 110672 KiB en ambas fases: incluye fixtures y **no** es pico de fase. CPU es del PID servidor, no del driver ni de Docker; 100% significa un núcleo, no toda la máquina. Equipo Apple M3, darwin 25.5.0, ARM64, 8 núcleos lógicos, 8589934592 bytes RAM (8 GiB); Node 26.13.0, npm 11.20.0, SQLite 3.54.1, better-sqlite3 13.2.0 y Argon2 0.45.2. CI pesado terminó primero; otras cargas del SO no se controlaron completamente. La antigua observación manual Docker de 0.08% CPU/134.8 MiB no pertenece a REN-01.

La verificación independiente recibida `mx23soc7-o-1cab` recalculó muestras/percentiles/cuotas/recursos desde el raw y confirmó PASS, sin repetir el benchmark. Sus pruebas enfocadas y probes no son muestras adicionales de rendimiento. Guía publicable: `docs/actividad-2-cicd.md`; detalle recibido **solo LOCAL**: `evidence/actividad-2/cicd/verificacion-recibida.md`.

## Qué se mide

| Regla | Implementación fija |
|---|---|
| Datos | 1,000 reportes sintéticos; categorías/estados válidos; fechas e identificadores ficticios. Inserción transaccional antes de medir, reutilizando `seed` existente. |
| Aislamiento | Un proceso hijo nuevo, SQLite en un directorio privado recién creado del sistema temporal; nunca `server/private`, cuentas, bases o volúmenes existentes. |
| Autenticación | 20 cuentas ficticias diferentes mediante `createUser`, alias normalizados, contraseñas aleatorias; 20 POST válidos secuenciales, un intento por alias. Argon2id existente: memoria 19456 KiB, tiempo 2, paralelismo 1. |
| Sesiones | Cada cliente tiene cookie/CSRF privados en memoria y agente TCP propio. CSRF inicial y renovación posterior a cada login. Se conservan al menos 10 sesiones autenticadas independientes. |
| Lecturas | 100 GET reales: diez oleadas de diez peticiones simultáneas; páginas 1–20 repetidas cinco veces, `limit=50`. Se exige 200, total 1000, 50 elementos y campos DTO exactos sin autor. |
| Percentiles | Nearest-rank: ordenar las N duraciones y tomar posición `ceil(p*N)`, empezando en 1. p50/p95 incluyen primera muestra, errores y atípicos; ninguna muestra se descarta. |
| Umbrales | p95 de lecturas ≤500 ms; p95 de POST login ≤1000 ms; todas las muestras esperadas y cero errores. Un 429 siempre cuenta como error. |
| Tiempo HTTP | Reloj monotónico real; desde antes de abrir/enviar la petición hasta completar y analizar todo el cuerpo. Límite total por petición de 10 segundos, sin reintentos. |

La fábrica usa los controles y cuotas predeterminados de `createApp`; solo configura secreto efímero, origen loopback dinámico y la autorización HTTP local que ya admite el producto. No inyecta `now`, IP, capacidades ni límites. Readiness por IPC, sin sondeos HTTP ni peticiones health/logout adicionales. Las cuentas se comunican por IPC, nunca por argumentos o archivos de configuración. Contraseñas, secreto, cookies y tokens viven solamente en memoria. Los hashes necesarios para autenticar existen únicamente en la SQLite temporal, que se cierra y elimina al terminar; **nunca se guardan en las evidencias**.

### Presupuesto de cuotas

- Autenticación: 20 GET CSRF + 20 POST login + 20 GET renovación = **60 peticiones generales**, bajo 120/minuto.
- Por alias: **1 de 5 intentos**; por la IP real del socket: **20 de 30 intentos/15 minutos**. No se falsean IP ni reloj.
- Tras finalizar toda la fase de autenticación: **≥61000 ms reales de espera**, fuera de latencias y ventanas CPU.
- Lecturas: **100 peticiones**, bajo las 120 de la nueva ventana. No se reinicia servidor/DB ni se resetean contadores.
- Cada fallo, incluso en CSRF, queda registrado. Si no quedan diez sesiones válidas, las lecturas se omiten explícitamente y el resultado falla, sin presentar lecturas anónimas como éxito.

## CPU, memoria y equipo

Las métricas se obtienen **del PID servidor**, no del generador. IPC abre/cierra dos ventanas CPU y comprueba identidad de PID/base entre fases. La espera tiene sus propios tiempos monotónico y de pared, separados.

- CPU: deltas `process.cpuUsage()` usuario/sistema en microsegundos. Porcentaje = CPU / tiempo de pared de la fase; **100% equivale a un núcleo lógico**, no al equipo entero.
- Ventana de autenticación: incluye CSRF inicial, POST, renovación y límites IPC. La latencia objetivo mide solo POST. Se excluyen preparación y hashes de las cuentas. El verificador predeterminado crea un hash ficticio de manera perezosa en el primer login: **ese trabajo sí se incluye en el primer POST y en CPU**, sin precalentamiento ni modificación de seguridad.
- RSS: bytes de `memoryUsage().rss` al inicio/final y cada 100 ms; mediana nearest-rank y pico **muestreado**, no pico continuo garantizado. `resourceUsage().maxRSS` se etiqueta por separado en KiB como máximo **de toda la vida del proceso**, que puede incluir preparación; no se presenta como pico de la fase.
- Equipo: plataforma, versión del SO, arquitectura, modelo CPU, núcleos lógicos, RAM total, Node/npm, paquetes SQLite/Argon2 y versión de SQLite; carga media del SO al inicio/final. No se registran hostname, rutas personales, entorno completo ni identificadores del equipo.

Referencia de unidades: [Node process.resourceUsage](https://nodejs.org/api/process.html#processresourceusage), [process.cpuUsage](https://nodejs.org/api/process.html#processcpuusagepreviousvalue), [process.memoryUsage](https://nodejs.org/api/process.html#processmemoryusage).

## Evidencia disponible

| Archivo | Resultado observado |
|---|---|
| `runs/focused-red-zVcRrw/result.json` | RED: 7 pruebas, 7 fallos esperados antes de implementar. Se omitieron stacks con rutas absolutas personales; se conservaron resultados concretos. |
| `runs/focused-green-lNfrlz/result.json` | GREEN: 8 pruebas aprobadas, incluidas sesión HTTP real, fixture de 1000, IPC/métricas del servidor, limpieza y rechazo de página >50. No ejecuta el benchmark completo. |
| `runs/environment-version-check/result.json` | Corrección de la consulta segura de versión npm; no es una medición de rendimiento. |
| `runs/real-WxnmbO/result.json` | PASS real del padre: 20 login, 100 lecturas, objetivos cumplidos, cero errores/429 y limpieza confirmada. |
| `status.json` | PASS documental derivado del raw anterior; no nueva ejecución. |

Los registros de `runs/` y `status.json` son referencias LOCAL-only: permanecen fuera de la propuesta de publicación; este README sí está entre los 89 archivos.

Los tests cubren percentiles y fronteras, 429/errores/timeouts, exclusión de secretos, concurrencia, páginas, identidad/espera y CPU del servidor. Solo el CLI real ejecuta la espera obligatoria; las pruebas deterministas comprueban la política sin simular un benchmark aprobado.

## Límites y siguiente paso

Esta es una prueba académica HTTP loopback con carga corta; no demuestra TLS, red pública, escalabilidad distribuida ni rendimiento de producción. La carga ajena del SO no está completamente controlada y el contenedor manual permanece intacto. La muestra anterior de Docker del estudiante no es evidencia REN-01.

Si falla un objetivo, conservar el JSON y revisar carga externa/recursos y la fase afectada antes de proponer una optimización mínima demostrable. Si aparecen 429, corregir el presupuesto o la espera del arnés, **no las cuotas del producto**. Nunca reducir Argon2id, ocultar errores, descartar muestras o relajar los objetivos para aprobar.

T1 (instrumentación), T2 (prueba real), T3 (verificación independiente) y T4 (síntesis documental) concluyeron dentro del alcance local autorizado; no hay tareas de implementación abiertas. No se repitieron pruebas, Docker ni benchmark para este cierre. No se ha ejecutado GitHub Actions ni publicado nada. El siguiente paso es exclusivamente la revisión y aprobación humana de los 89 archivos y de los comandos propuestos antes de cualquier commit/push; no se autoriza publicarlos automáticamente.
