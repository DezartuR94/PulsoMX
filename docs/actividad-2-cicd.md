> **Antecedente histórico.** Estado y resultados originales de esta etapa, no del cierre actual. Consultar la [entrega consolidada de Fase 2](fase-2-entrega-final.md).

# CI/CD y rendimiento de PulsoMX · Actividad 2

**Alternativa mínima preparada: Chrome instalado del runner; nueva prueba remota pendiente.** La segunda ejecución real [46315107025](https://github.com/DezartuR94/PulsoMX/actions/runs/46315107025), del commit `575aa5d0d65d7e6eae1bc62cc9a6102f02e6cfe6`, probó que **APT aprobó** (25978 ms) y **la descarga del binario expiró** (exit 143, timeout observado, 574098 ms; presupuesto restante 574020 ms). El artefacto sanitizado `15331997790` se validó y subió; frontend, Docker y entrega no se alcanzaron. El único evento de descarga fue `download-start`: **la causa exacta de red/CDN sigue desconocida**, no se afirma caída del CDN. La primera ejecución `46310259146` (commit `0cf0be982ac6f98b592937a2d7e1d146ff355e05`, instalación combinada 143/600026 ms) y ambas evidencias fallidas se conservan inmutables. No se afirma que esta alternativa ya funcione en Linux.

Las secciones 2–6 conservan el contexto histórico de la validación/publicación inicial de 89 archivos, anterior a esa ejecución; sus frases de autorización y estado remoto no describen el estado actual. La publicación aprobada posterior de 90 archivos y la evidencia fallida no se regeneran ni sobrescriben con esta corrección. El padre conserva la revisión, commit/push autorizado, observación remota y cierre; no hay merge ni mantenimiento.

## Corrección actual: qué comprobar

1. El workflow selecciona explícitamente `PULSOMX_CI_BROWSER_CHANNEL: chrome`. Solo se acepta ese valor con **`CI=true` y `GITHUB_ACTIONS=true` exactos**; cualquier otro valor/envolvente falla antes de crear estado. `browser-dependencies` mantiene `npx --no-install playwright install-deps chromium`; después `browser-provision` ejecuta `node scripts/test-frontend-browser.mjs --probe` con `PULSOMX_BROWSER_CHANNEL=chrome`. La sonda abre un contexto efímero/headless real con sandbox y debe producir una versión numérica válida en la frase exacta del launcher. Si falta Chrome, falla la sonda o falta/contradice la versión, se bloquea: **sin fallback ni descarga/reintento**. Ambos gates preceden al frontend, que conserva todas sus pruebas con el mismo canal Chrome.
   Sin la selección explícita del workflow, el modo portátil sigue usando Chromium: `browser-provision` ejecuta `npx --no-install playwright install chromium` y registra etapa `binary-download`, no validación de Chrome instalado.
2. Ambos comparten **600000 ms**, no diez minutos por fase: un reloj monotónico fija el inicio; cada fase recibe solo el presupuesto restante. Un presupuesto agotado impide lanzar la segunda fase. Los JSON indican `budgetMs`, `allocatedMs`, `elapsedMs`, duración, exit y timeout solo cuando el wrapper observó `ETIMEDOUT`.
3. El workflow valida diagnósticos con `always()` solo cuando existen archivos y sube únicamente los dos nombres JSON permitidos si esa validación aprobó. Una primera fase fallida puede producir solo su JSON. No convierte el job fallido en éxito; resultados completos e imagen siguen requiriendo todos los gates aprobados. Limpieza propia permanece `always()`.

**Privacidad y procedencia:** `.cache/pulsomx-ci/private/` sigue siendo privado. El artefacto separado `pulsomx-browser-diagnostics` conserva siete días únicamente `diagnostics/browser-dependencies.json` y, si existe, `diagnostics/browser-provision.json`. El esquema cerrado añade `browserChannel` (`chrome`/`chromium`) y `browserVersion` (cuatro componentes numéricos acotados o `null`); nunca copia texto arbitrario, rutas, URLs, variables ni cuerpos. La versión se extrae de una única frase exacta del launcher en stdout no truncado, nunca de metadatos del runner. La etapa hospedada es `installed-browser-validation` con procedencia `hosted-remote-installed-chrome`; el modo de descarga conserva `binary-download`/`remote-install`. Dependencias y descarga sin sonda registran versión `null`; una sonda hospedada aprobada exige versión válida. Los eventos son categorías fijas: bloqueo APT, repositorio APT, DNS, conexión expirada, TLS, inicio/error de descarga y `browser-version-invalid` para salida sin identidad válida. No prueban por sí solos causa raíz. Los JSON históricos `browser-download.json` conservan su esquema anterior ligado al validador del commit `575aa5d`; no se reescriben para adoptar este contrato. Cada stream se inspecciona hasta 1048576 bytes, indica truncamiento y omite líneas desconocidas; puede perder eventos posteriores al límite. Campos, archivos adicionales y symlinks se rechazan. El validador independiente `node scripts/ci/browser-diagnostics.mjs` no exige imagen ni runtime exitosos; en CI rechaza procedencia local.

**Sin debilitamientos:** mismo lock Playwright 1.58.2, `PLAYWRIGHT_BROWSERS_PATH=node_modules/.cache/ms-playwright`, sandbox habilitado, suites y gates existentes. El launcher no se modifica ni admite un `executablePath` arbitrario. La selección de Chrome remoto **no es `--local-chrome`**: conserva APT, exige el entorno CI y valida el navegador antes de la suite. La opción local sigue prohibida en CI y sin instalar APT/descargar en macOS; registra `local-probe-not-linux-install` (dependencias: marcador sin instalación; provisión: sonda local). El validador remoto rechaza esa procedencia. Ninguna prueba local ni fixture equivale a aprobación Linux.

**Alternativas oficiales, versión 1.58.2:** [browsers.md](https://raw.githubusercontent.com/microsoft/playwright/v1.58.2/docs/src/browsers.md) documenta separar `install-deps` e `install` y admite Google Chrome estable mediante `channel: 'chrome'`. La [lista oficial Ubuntu 24.04 del runner](https://raw.githubusercontent.com/actions/runner-images/main/images/ubuntu/Ubuntu2404-Readme.md), imagen `20261122.23.1`, enumera Chrome `158.0.8127.36` y Chromium `158.0.8127.0`. Esa lista demuestra disponibilidad declarada, **no ejecución ni versión realmente observada**: el canal hospedado puede actualizarse y no es el binario exacto de Chromium incluido por Playwright. Por ello se exige sonda y versión real por ejecución. Ante la descarga expirada demostrada se prefiere este canal oficial preinstalado, manteniendo APT y todas las pruebas, sin instalar Chrome globalmente ni cambiar AppArmor/sysctl/seccomp/TLS. `PLAYWRIGHT_DOWNLOAD_CONNECTION_TIMEOUT` corresponde a conexión lenta demostrada, que aquí no se ha demostrado: no se agrega ni aumenta timeout, proxy, espejo ni opciones TLS. [ci.md](https://raw.githubusercontent.com/microsoft/playwright/v1.58.2/docs/src/ci.md) y [docker.md](https://raw.githubusercontent.com/microsoft/playwright/v1.58.2/docs/src/docker.md) ofrecen `mcr.microsoft.com/playwright:v1.58.2-noble`, con navegadores y dependencias del SO (el paquete npm se instala aparte). El root predeterminado desactiva sandbox; no es una sustitución aceptable. Nonroot/seccomp, Node 26 y acceso al Docker CLI exigirían trabajo de entorno adicional. La imagen queda como alternativa revisada, no adoptada: no se descargó ni probó.

**Copia candidata (92 rutas exactas):** `candidatePaths()` del generador incluye ahora los dos archivos nuevos y `docs/actividad-2-cronologia-tdd.md`, además del cierre anterior y los 12 fixtures. Inspección sin escribir propuesta: `node --input-type=module -e "import {candidatePaths} from './scripts/ci/publication-proposal.mjs'; console.log(JSON.stringify(candidatePaths(process.cwd()), null, 2))"`. Copiar exactamente esa lista a un directorio temporal nuevo antes de `npm ci` o pruebas largas. Solo dentro de una copia aislada se puede ejecutar `PULSOMX_BROWSER_CHANNEL=chrome node scripts/ci/local-proof.mjs`: ese helper llama al generador y **no debe ejecutarse en la raíz real**, pues sobrescribiría la propuesta histórica. La corrección no publica un nuevo manifiesto ni prueba un run remoto.

## 1. Qué significa el pipeline

**CI** comprueba automáticamente que instalación, pruebas y construcción funcionan. **CD**, en esta actividad, prepara una imagen Docker comprobada como archivo de entrega: es una **entrega simulada**, no un despliegue público ni una publicación en un registro.

`.github/workflows/ci-cd.yml` tiene un job en Ubuntu 24.04: se activa con push a `actividad-2-seguridad-devops` y `main`, y con PR hacia `main`. Usa `contents: read`, checkout sin credenciales persistidas y acciones oficiales fijadas por SHA completo. No concede OIDC ni escritura en registros.

| Etapa | Qué hará en GitHub Actions |
|---|---|
| Preparación | Node 26.13.0 desde `.nvmrc`, npm 11; `npm ci` con el lock existente. |
| Backend | `npm test`: backend y regresión original aislada. |
| Frontend | Playwright 1.58.2 del lock: dependencias APT, sonda del Chrome instalado y luego `npm run test:frontend`. Selección explícita del workflow, versión comprobada, canal `chrome` y sandbox habilitado; ninguna descarga de Chromium en esta estrategia. |
| Regresiones | Dos archivos Docker existentes, pruebas CI y pruebas unitarias de la instrumentación REN-01. El benchmark no se mide mientras se construye la imagen. |
| Construcción | Docker build real; SQL nativo y hash/verificación Argon2; UID 1000, `/data` 700, DB 600. |
| Simulación | Compose con proyecto aleatorio, volumen NUEVO y puerto libre en loopback, distinto de 3001; `--env-file /dev/null`; secreto aleatorio de 48 bytes solo en memoria. Cuentas ficticias mediante `openDatabase`/`createUser`. |
| Comprobaciones | Health, identidad de imagen, montaje privado, rutas públicas/privadas, login/CSRF, reporte sintético y permisos ciudadano/administrador. |
| Limpieza | `finally` y paso `always()`, con etiquetas y nombres exactos verificados antes de eliminar solamente contenedores, red y volumen nuevos del proyecto. Sin `prune` ni limpieza de volúmenes anteriores. |
| Entrega | Después de pruebas y limpieza aprobadas, `docker image save` de la imagen comprobada; nunca exporta un contenedor, una base ni un volumen. |

Cualquier fallo relevante bloquea la entrega y los uploads de resultados completos/imagen; solo el diagnóstico sanitizado validado puede subirse tras fallo. El primer código de fallo se conserva: no hay `continue-on-error` ni tuberías que oculten errores. La limpieza no implica eliminar imágenes antiguas ni toda la caché de construcción: la etiqueta de la imagen del proyecto puede permanecer en Docker local. El contenedor manual del estudiante en `127.0.0.1:3001` y sus volúmenes anteriores no se tocaron.

## 2. Resultados reales de la validación local

El padre ejecutó `PULSOMX_BROWSER_CHANNEL=chrome node scripts/ci/local-proof.mjs`: exit **0**, aproximadamente **51 s**. Preparó una **copia nueva de los 89 archivos permitidos**, no un checkout real de Git. Ejecutó `npm ci` real, sin copiar ni enlazar `node_modules`. El build Docker, las dependencias nativas, Compose saludable, HTTP sintético, seguridad de artefactos y limpieza propia aprobaron.

| Comprobación | Resultado | Duración del wrapper |
|---|---:|---:|
| Instalación limpia | aprobada | 4590 ms |
| Backend + originales | 244 + 12 = **256** | 5465 ms |
| Navegador local | Chrome **158.0.8127.37**, sandbox habilitado | 4513 ms |
| Frontend | **19/19** | 16162 ms |
| Docker | **10/10** | 1938 ms |
| CI | **11/11** | 2362 ms |
| Instrumentación REN-01 | **8/8** | 744 ms |

El nombre `browser-install` del resultado local representa una **sonda de Chrome ya instalado**, no una descarga de Chromium. Esta prueba no demuestra Ubuntu, Chromium Linux ni el runtime Node 24 de las acciones de GitHub.

Identidad Docker observada: `sha256:de3f4ce8fadfcf892ea130b75f09941912c09867a294f370844890610ddf4706`. SHA-256 del archivo local de imagen: `06a8af32c61481fd14f27936ba0d30b9b87bffc672c0eb7c4ca66a4e94c61371`. La verificación independiente comprobó físicamente la cadena OCI índice → manifiesto → configuración, plataforma **linux/arm64**, sin archivos privados/DB de ejecución. La identidad de imagen puede ser la del índice OCI, no el digest de configuración. **No se ha subido ningún artefacto remoto.**

## 3. REN-01: objetivos cumplidos

El padre ejecutó después `node scripts/performance/ren01.mjs`: exit **0**, resultado **PASS**, aproximadamente 63 s. Se usaron 1000 reportes sintéticos, 20 alias ficticios y una SQLite temporal privada. El mismo PID servidor **23811** y la misma identidad opaca de base permanecieron entre fases; cierre confirmado y salida 0 eliminaron su base propia. No se usaron cuentas, bases ni volúmenes del estudiante.

| Fase | Muestras | p50 | p95 | Objetivo p95 | Errores / HTTP 429 |
|---|---:|---:|---:|---:|---:|
| POST login válido | 20 secuenciales | 16.295750 ms | **17.690625 ms** | ≤1000 ms | 0 / 0 |
| Consulta paginada | 100, 10 clientes concurrentes | 10.611209 ms | **43.039084 ms** | ≤500 ms | 0 / 0 |

Percentiles nearest-rank: ordenar y tomar `ceil(N*p)`, no promediar. Todas las muestras fueron HTTP 200; se incluyó el primer login de **34.299041 ms**, sin descartar atípicos ni precalentar el verificador. CSRF queda fuera del temporizador POST; preparación y renovación también tuvieron cero errores.

Las cuotas reales no se cambiaron: autenticación consume 60 solicitudes generales, 20 intentos/IP y uno/alias; después hubo **61033.297875 ms monotónicos** de espera real (61004 ms de pared). Las 100 lecturas siguientes fueron diez oleadas de diez sesiones independientes, `limit=50`, páginas 1–20 repetidas cinco veces. Ambas fases quedan dentro de 120 solicitudes/minuto; no se falsearon IP/reloj, reinició el servidor ni reiniciaron contadores.

### CPU, memoria y condiciones

Son métricas del **proceso servidor**, no del generador ni de Docker stats. **100% de CPU equivale a un núcleo lógico**, no al equipo completo de ocho núcleos.

| Fase | CPU de un núcleo | RSS inicial / mediana / final | Pico RSS muestreado | Ventana / muestras |
|---|---:|---:|---:|---:|
| Autenticación | 95.639161% | 68702792 / 71750576 / 73585728 bytes | 73585728 bytes ≈70.18 MiB | 400.001417 ms / 5 |
| Lecturas | 77.645589% | 41587776 / 44684376 / 48420240 bytes | 48420240 bytes ≈46.18 MiB | 219.698250 ms / 4 |

RSS se tomó al inicio/final y cada 100 ms; puede omitir picos más cortos. El máximo de vida del proceso, **110672 KiB**, incluye fixtures y no es el pico de ninguna fase. CPU de autenticación incluye CSRF y renovaciones, aunque el objetivo de latencia mide solo POST. Preparación/hashes de cuentas y espera no pertenecen a las ventanas medidas; el hash ficticio perezoso del primer login sí se incluye.

Equipo: Apple M3, darwin 25.5.0, ARM64, ocho núcleos lógicos, 8 GiB RAM; Node 26.13.0, npm 11.20.0, SQLite 3.54.1, better-sqlite3 13.2.0, Argon2 0.45.2. La prueba CI pesada terminó antes del benchmark; otras cargas del SO no estuvieron completamente controladas. La observación manual anterior de Docker (0.08% CPU, 134.8 MiB) es histórica y separada, **no una métrica REN-01**. No falló ningún objetivo, por lo que no se requiere ajustar el código de rendimiento, Argon2 ni las cuotas.

## 4. Artefactos y evidencias

Los dos uploads configurados para una futura ejecución aprobada conservan siete días:

- `pulsomx-safe-results`: únicamente `checks.json` y `runtime.json`, con nombres de comprobaciones, salida, duración, booleanos e identidad de imagen.
- `pulsomx-checked-image`: únicamente `image.tar` y `image.json`, con identidad y SHA-256 comprobados. Imagen sin secreto ni DB de ejecución.

Los esquemas y las listas permitidas rechazan campos/payloads adicionales. Los logs de pruebas pueden contener comparaciones de credenciales efímeras: stdout/stderr crudos quedan **solo localmente en caché excluida**, nunca como artefactos ni en la propuesta de publicación. No subir trazas, HAR, cookies, storageState, `.env`, bases, perfiles, capturas, cachés o directorios completos. La detección automática es limitada y **no certifica seguridad**: sigue siendo necesaria la revisión humana.

Ubicaciones **LOCALES, deliberadamente fuera de los 89 archivos propuestos** (no serán enlaces disponibles en el futuro checkout publicado):

| Registro local | Qué demuestra |
|---|---|
| `evidence/actividad-2/cicd/runs/local-yeFQVV/proof.json` y `results/runtime.json` | Prueba directa del padre: instalación limpia, suites y runtime aprobados. |
| `evidence/actividad-2/cicd/runs/local-yeFQVV/.cache/delivery/image.json` e `image.tar` | Archivo de imagen LOCAL; caché ignorada, no publicación. |
| `evidence/actividad-2/rendimiento/runs/real-WxnmbO/result.json` | Todas las muestras y recursos REN-01 originales, inmutables. |
| `evidence/actividad-2/cicd/verificacion-recibida.md` | Informe independiente recibido, sin fingir repetir sus pruebas. |
| `evidence/actividad-2/cicd/verificacion-final.md` | Síntesis documental y comprobaciones finitas de cierre. |
| `evidence/actividad-2/rendimiento/status.json` | Resumen PASS con procedencia; no reemplaza el JSON real. |

Las cronologías originales se conservan: CI **5 fallos RED → 11 GREEN** (`cicd/runs/unit-red.json`, `unit-green.json`); rendimiento **7 fallos RED → 8 GREEN** (`rendimiento/runs/focused-red-zVcRrw/`, `focused-green-lNfrlz/`). No son resultados retroactivos de una nueva fase REFACTOR. El verificador independiente `mx23soc7-o-1cab` informó **PASS técnico**, 19 pruebas enfocadas y tres probes adicionales propios; estos tres no se adoptaron ni aumentan las 11+8 pruebas del proyecto. No repitió build, Docker ni benchmark.

**Preservación reconciliada:** los 4109 archivos del inventario permanecen sin cambios. El SHA del archivo `preservation.json`, incluido su salto de línea final, es `86e7a572381b55302a6f544213697c6c96a95f9d5e190fee361524045059e25f`; el payload sin ese salto tiene SHA `4131317cad980ffc272ce519a4c0828640e825b45c49f27a9e1121e27373c990`. La diferencia registrada inicialmente en `runs/preservation-check.json` no era corrupción. Ese registro histórico y el inventario se conservan sin editar.

## 5. Archivos y propuesta de publicación

La lista exacta LOCAL está en `evidence/actividad-2/cicd/publication/manifest.json`: **89 rutas**, bytes, SHA-256, estado tracked/untracked/modified y motivo. `publication/review.md` facilita la revisión y `publication/commands.txt` contiene el **git add completo con cada ruta literal entre comillas**, seguido de commit y push propuestos. No se ha ejecutado ninguno.

Las piezas nuevas son `.github/workflows/ci-cd.yml`, seis helpers en `scripts/ci/`, `tests/ci/pipeline.test.mjs`, cinco módulos en `scripts/performance/`, `tests/performance/ren01.test.mjs`, esta guía y los dos README de evidencia. La propuesta también incluye el trabajo acumulado backend/UI/Docker, configuración raíz y guías seleccionadas: aprobarlo archivo por archivo. **No todos los archivos de `git status` deben publicarse.**

Dentro de los 89 hay exactamente **12 fixtures históricos obligatorios**, ya revisados: `evidence/actividad-2/backend-base/original/manifest.json`, sus ocho respaldos (`index.html`, `css/styles.css`, `js/app.js`, `js/core.mjs`, `tests/run-tests.mjs` y tres evidencias originales), más los tres archivos raíz `evidence/informe-pruebas.md`, `evidence/test-console.txt`, `evidence/test-results.json`. Sus bytes/hashes se preservan. No se necesitan todos los archivos históricos para que CI funcione. Las guías antiguas pueden referirse a historial conservado solo localmente; no se afirma que todos esos enlaces se publiquen.

El generador existente `node scripts/ci/publication-proposal.mjs` solo escribe la propuesta, no muta el índice ni Git. Se regeneró después de los últimos cambios de documentos incluidos; cualquier cambio posterior de esos 89 archivos requiere regenerarla. No usar adición global ni globs. El historial ODD, inventario, raw de pruebas, nuevas verificaciones locales, status, cachés y archivo de imagen quedan fuera de la propuesta, conservados localmente. El cierre T4 cambia solo documentación/propuesta, no código, tests, workflow, dependencias ni producto.

**Detenerse aquí:** revisar `commands.txt` y aprobar cada archivo antes de autorizar cualquier adición, commit o push a `actividad-2-seguridad-devops`. No se autoriza un merge ni un despliegue público.

## 6. Consultar la ejecución real después de aprobar

Tras aprobar archivos y autorizar explícitamente la publicación, el push propuesto activará el workflow. En GitHub: repositorio → **Actions** → **PulsoMX CI and simulated delivery** → ejecución del commit publicado. Revisar conclusión, pasos y ambos artefactos. Hasta observarla no afirmar éxito remoto ni compatibilidad efectiva del runner Ubuntu/Chromium. Actualmente **GitHub Actions NO ejecutado**.

Acciones oficiales verificadas por el padre, referencias `v7` de tipo commit: checkout `3d3c42e5aac5ba805825da76410c181273ba90b1`, setup-node `949feb2413d6458794dcd2491c4babbbce0c15c1`, upload-artifact `cf430e030ddbb5b0abf93d22962f4752f3646cd9`. Fuentes: [checkout](https://api.github.com/repos/actions/checkout/git/ref/tags/v7), [setup-node](https://api.github.com/repos/actions/setup-node/git/ref/tags/v7), [upload-artifact](https://api.github.com/repos/actions/upload-artifact/git/ref/tags/v7), sus README oficiales `https://raw.githubusercontent.com/actions/{checkout,setup-node,upload-artifact}/main/README.md` y [Playwright CI](https://playwright.dev/docs/ci).

Limitaciones intencionales: validación YAML estructural, sin `actionlint` ni parser YAML completo disponibles; no prueba remota de Ubuntu/Chromium/runtime de acciones; imagen física local linux/arm64, no prueba ejecutada linux/amd64; REN-01 finito HTTP loopback, sin TLS/red pública/carga distribuida ni garantía de producción. T1–T4 quedan concluidas dentro del alcance local autorizado, sin tareas de implementación abiertas. La publicación continúa **no autorizada**, conforme al punto de detención solicitado.
