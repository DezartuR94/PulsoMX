> **Antecedente histórico.** Estado y resultados originales de esta etapa, no del cierre actual. Consultar la [entrega consolidada de Fase 2](fase-2-entrega-final.md).

# PulsoMX con Docker: despliegue HTTP local verificado

**Actividad Docker completada (T1–T4).** El padre construyó y ejecutó la imagen, verificó autenticación y persistencia tras recrear el contenedor, y obtuvo 256 pruebas de regresión y 10 pruebas Docker aprobadas. La verificación independiente T3 fue PASS, incluida la CLI interactiva real sin eco de contraseña. Es una demostración local, **no un despliegue de producción**.

Los contenedores de prueba quedaron detenidos; sus tres volúmenes se conservan. **No hay una instancia manual ya iniciada en localhost:3001**: seguir los pasos siguientes crea un proyecto distinto, sin cuentas precargadas y sin copiar la base local del estudiante.

## Iniciar y abrir la aplicación

Desde la raíz del proyecto, con Docker Desktop iniciado y el puerto 3001 libre, en una terminal Bash/Zsh:

```bash
export PULSOMX_DOCKER_PORT=3001
export SESSION_SECRET="$(node --input-type=module -e 'import {randomBytes} from "node:crypto"; process.stdout.write(randomBytes(48).toString("base64url"))')"
docker compose --env-file /dev/null build
docker compose --env-file /dev/null up -d --wait --wait-timeout 90
docker compose --env-file /dev/null ps
```

Abrir **http://127.0.0.1:3001**. `SESSION_SECRET` se genera con 48 bytes aleatorios y se exporta sin imprimirlo; no copiarlo a argumentos, capturas, archivos `.env` ni repositorio. Compose exige `${SESSION_SECRET:?}` sin valor de respaldo **en todas sus invocaciones**, incluso `ps` y `stop`. `--env-file /dev/null` evita cargar el `.env` del estudiante.

Conservar el mismo secreto externo durante las recreaciones para mantener sesiones. Rotarlo o generar otro invalida sesiones anteriores, pero no borra reportes. No guardar ni volcar cookies, tokens o contraseñas. Las variables runtime pueden ser visibles para un operador con acceso a Docker: esta solución no promete ocultarlas al administrador del equipo; por eso no se registran `compose config`, inspecciones completas del entorno ni history sin filtrar.

## Crear cuentas ficticias con contraseña oculta

Ejecutar dos veces, primero para `ciudadano` y después para `administrador`, eligiendo alias y contraseñas nuevos:

```bash
docker compose --env-file /dev/null exec pulsomx node scripts/create-user.mjs
```

`exec` de Compose asigna por defecto entrada interactiva y TTY; **no usar `-T` ni redirigir la entrada en este paso**. La CLI pregunta alias, rol, contraseña y confirmación; ambas entradas de contraseña están ocultas y exigen 15–128 caracteres. No admite credenciales por argumentos, variables de contraseña ni entrada redirigida. La prueba real por PTY y login fue recibida del verificador independiente; no se confunde con el hash-probe.

Las cuentas de los proyectos de prueba son sintéticas y sus contraseñas no se publican. No son cuentas del proyecto manual ni credenciales para el estudiante. El volumen manual nuevo empieza sin usuarios; no contiene cuentas o reportes copiados de `server/private`.

## Verificar, recrear y detener sin perder datos

En la misma terminal, conservando las variables:

```bash
node --input-type=module -e "const r=await fetch('http://127.0.0.1:3001/api/health'); console.log(r.status,await r.text())"
docker compose --env-file /dev/null exec -T pulsomx node scripts/docker-healthcheck.mjs
docker compose --env-file /dev/null ps
# Crear un reporte autenticado antes de recrear; comprobarlo después.
docker compose --env-file /dev/null up -d --force-recreate --wait --wait-timeout 90
# Detener sin eliminar el volumen:
docker compose --env-file /dev/null stop
unset SESSION_SECRET
```

Health debe responder `200 {"status":"ok"}`; el script termina con salida 0 cuando está sano. El proyecto manual predeterminado es `pulsomx-docker-local`, con volumen `pulsomx-docker-local_pulsomx-data`. `stop` conserva usuarios, sesiones y reportes. No eliminar volúmenes, no ejecutar prune ni intervenir otros contenedores. Si después se inicia desde otra terminal, volver a proporcionar el secreto externo requerido; el anterior no se recupera del repositorio.

## Decisiones del Dockerfile y Compose

| Tema | Implementación y prueba |
|---|---|
| Imagen y dependencias | Oficial `node:26.13.0-bookworm-slim`; `npm ci --omit=dev --ignore-scripts` desde el lockfile existente, sin cambios a dependencias. Primer build instaló 98 paquetes; nativos Linux ARM64 cargaron y ejecutaron SQL y Argon2 hash/verify reales. Sin toolchain ni Playwright runtime. |
| Contexto e imagen | `.dockerignore` deniega todo y permite archivos runtime; las excepciones de directorios vuelven a excluir sus descendientes. COPY explícito. No se copian bases privadas, `.env`, dependencias macOS, tests, evidencias, respaldos ni `.git`. |
| Usuario y persistencia | `USER node`, UID 1000. Directorio vacío `/data` creado en imagen con 0700 y propietario node antes del arranque; copy-up de metadatos al volumen nuevo. DB `/data/pulsomx.sqlite3` verificada 0600, UID 1000. Un volumen existente ajeno o inseguro falla cerrado; no hay entrypoint root, chown de otros datos ni 777. |
| Servicio y cierre | Un servicio `pulsomx`, un volumen nombrado, `init: true`, `EXPOSE 3000`, Node como comando y cierre SIGTERM. Sin servicios adicionales ni privilegios especiales. |
| Bind frente a publicación | Único cambio al código preexistente: `server/start.mjs` acepta `HOST=127.0.0.1` o `0.0.0.0`; predeterminado 127.0.0.1 y mensajes/errores PORT conservados. Compose usa 0.0.0.0 **dentro** del contenedor y publica sólo `127.0.0.1:3001:3000`. |
| HTTP local explícito | `NODE_ENV=development`, `ALLOW_INSECURE_LOCAL=true`, origen `http://127.0.0.1:3001`. La configuración auth no cambió: producción continúa rechazando HTTP incluso con opt-in. No se debilita HTTPS. |
| Salud y cuota | Fetch Node a `GET /api/health` cada 30 segundos; sigue consumiendo la cuota general existente de 120/min, sin excepción especial. |

`PULSOMX_DOCKER_PORT` permite elegir otro puerto libre válido y actualiza el origen local; nunca cambiar la publicación loopback por una interfaz externa. Mantener separada la DB Docker de la DB local.

## Resultados y ubicación exacta de evidencias

Todo está en LOCAL ONLY: `evidence/actividad-2/docker/README.md` ([alcance local](../evidence/fase-2/README.md#antecedentes-historicos-locales)):

- Verificación final directa (LOCAL ONLY: `evidence/actividad-2/docker/verificacion-final.md`; [alcance local](../evidence/fase-2/README.md#antecedentes-historicos-locales)): imagen/digest/versiones, build, salud, permisos, persistencia, recursos, archivos y doce entregables.
- Verificación independiente recibida (LOCAL ONLY: `evidence/actividad-2/docker/verificacion-recibida.md`; [alcance local](../evidence/fase-2/README.md#antecedentes-historicos-locales)): T3 PASS, CLI por PTY y controles complementarios atribuidos.
- `runs/runtime-BBQPfj/result.json`: PASS real del padre; misma sesión y UUID/estado persistentes tras recreate; contenedor detenido.
- `runs/regression-suite-FYX7wL/`: 244 backend + 12 originales = **256**, cero fallos. `runs/parent-final-focused-ejba15/`: **10/10 Docker** separados (7 deployment + 3 transporte); no se agregaron al conteo global de npm test.
- `runs/parent-final-preservation-FcVVxS/`: **2012 archivos/respaldos protegidos**; checkers y pruebas anteriores sin cambios. Las diferencias cronológicas aceptadas de etapas previas no se ocultan ni se alteran sus hashes.

Versiones verificadas: Node 26.13.0, npm 11.20.0, Linux ARM64, better-sqlite3 13.2.0, argon2 0.45.2. Muestra del padre: **0.04% CPU, 24.75 MiB / 3.825 GiB, 8 PIDs**. Muestra independiente distinta: **0.04% CPU, 25.85 MiB / 3.825 GiB, 8 PIDs**. Son observaciones iniciales/ociosas, no una prueba de carga ni acreditación de REN01.

### Cronología preservada, sin reconstruir TDD

Deployment tuvo RED real 5 fallos/2 controles antes del cambio y GREEN 7/7. Contexto: RED 1 fallo y GREEN 7/7. Transporte: RED 2 fallos/1 control y GREEN 3/3. No hubo refactor productivo acreditado. El subproceso de HOST inválido del RED original alcanzó su límite de 2 segundos como observación de comportamiento, no un timeout del runner seguido de reintentos.

`runs/runtime-e7eLKF/` conserva el primer FAIL: build correcto, pero `fetch failed` tras recreate antes de persistencia/stats. La hipótesis de conexión keep-alive antigua **no quedó demostrada**, pues no había cause.code. El driver se corrigió a `Connection: close`, conservando cookie/CSRF y sin reintentar mutaciones; la ejecución posterior `runtime-BBQPfj` pasó completamente. No se sobrescribe el fallo anterior.

Para reproducir las comprobaciones, si se autoriza una nueva ejecución (no es necesario para usar la guía):

```bash
node --test tests/docker/deployment.test.mjs tests/docker/runtime-transport.test.mjs
node scripts/docker-regression.mjs suite
node scripts/docker-runtime-check.mjs
node scripts/check-docker-baseline.mjs
git diff --check
```

El runtime driver crea proyecto y secreto propios, cuentas sólo sintéticas, registra resultados seguros, detiene su servicio y retiene su volumen. La regresión corre en copia temporal y guarda nueva evidencia sólo bajo Docker, sin sobrescribir evidencia anterior.

## Límites y punto de parada

- ARM64 fue verificado; otras arquitecturas no. Node tiene tag de versión fijo, **no digest fijado en Dockerfile**; el digest observado se registra como evidencia. Rebuild depende de red/registro/caché y no promete identidad byte a byte de imagen.
- Es HTTP local, no TLS/HTTPS productivo. No se validó carga, exportación masiva/memoria, escalado de cuotas entre procesos ni resolvió el feedback pendiente de overflow frontend; no se atribuyen esas mejoras a Docker.
- Las 19 pruebas frontend y salvedades TDD anteriores son históricas aceptadas, no se reejecutaron como parte de Docker; no hubo cambios de UI.
- Los tres volúmenes de prueba se retienen y están enumerados en la verificación final; no se eliminó ninguno. No se accedió a la DB privada del estudiante.

**Detenerse aquí: Docker y Compose. GitHub Actions requiere aprobación específica posterior.** No hubo commit, push, merge, funcionalidades nuevas ni mantenimiento del harness.
