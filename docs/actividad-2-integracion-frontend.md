> **Antecedente histórico.** Estado y resultados originales de esta etapa, no del cierre actual. Consultar la [entrega consolidada de Fase 2](fase-2-entrega-final.md).

# PulsoMX · Acceso y reportes conectados al servidor

**La interfaz ahora usa la API protegida y SQLite, no `localStorage` para reportes.** Ciudadanos y administradores consultan y crean; solo administración cambia estados y descarga JSON. Las pruebas locales pasaron con Chrome real aislado. La verificación independiente, su recomprobación focalizada y los controles finales directos del padre están completados. **Entrega aceptada expresamente por el usuario con su salvedad académica de TDD.** T5 está resuelta: RED agrupado y preservación suplementaria siguen sin demostrar test-first individual completo, pero su limitación fue aceptada, no borrada. El cierre T6 es solo documental; el estudiante pausa para verificación personal y nuevas capturas, aún no realizadas, sin autorizar la siguiente fase. Ver [aceptación y cronología frontend](actividad-2-cronologia-tdd.md#aceptacion-frontend). Ver el informe final (LOCAL ONLY: `evidence/actividad-2/frontend/verificacion-final.md`; [alcance local](../evidence/fase-2/README.md#antecedentes-historicos-locales)).

## Ruta rápida

Usar Node 26.13.0 y npm 11.20.0 con las dependencias del lockfile instaladas. Las cuentas existentes no fueron abiertas, modificadas ni utilizadas por las pruebas. No hay contraseñas predeterminadas. Para crear otras cuentas ficticias, seguir el aprovisionamiento interactivo de [autenticación](actividad-2-autenticacion.md); no pasar contraseñas por argumentos ni archivos.

En una terminal local:

```bash
export PORT=3000
export APP_ORIGIN=http://127.0.0.1:3000
export ALLOW_INSECURE_LOCAL=true
export SESSION_SECRET="$(node --input-type=module -e 'import {randomBytes} from "node:crypto"; process.stdout.write(randomBytes(48).toString("base64url"))')"
npm start
```

No imprimir ni publicar el secreto. Abrir `http://127.0.0.1:3000/`: sin sesión se llega a `login.html`. HTTP solo se permite en loopback para datos ficticios; no habilitar esta excepción en una red pública. Conservar el mismo secreto y `DB_PATH`, si se configuró, para mantener sesiones al reiniciar. Cambiar el secreto invalida cookies, no borra reportes.

### Comprobación manual con las cuentas del estudiante

1. Entrar como `ciudadano_demo` usando **la contraseña propia ya provisionada**, sin capturarla. Probar primero una contraseña incorrecta y comprobar el mensaje uniforme.
2. Confirmar rol ciudadano, ausencia de controles administrativos y de restablecimiento global. Crear un reporte ficticio con confirmación de privacidad; buscarlo, filtrar, cambiar página/tamaño y recargar. Debe persistir en servidor. El resumen cuenta todos los reportes, no solo los filtrados.
3. Cerrar sesión. Entrar como `admin_demo` con su contraseña propia. Avanzar **solo el ejemplo recién creado**: Pendiente → En seguimiento → Resuelto. Descargar JSON y conservarlo únicamente como archivo ficticio local; borrarlo por separado al finalizar la evaluación.
4. Alternar tema y recargar; verificar escritorio y móvil. Cerrar sesión y volver a `/`: debe pedir acceso nuevamente.
5. Para expiración manual, dejar pasar 30 minutos sin peticiones y luego consultar. La prueba automática evita la espera usando el reloj inyectable del servidor, sin simular un 401.

No mostrar contraseñas, cookies, tokens, secretos, bases ni herramientas de almacenamiento en capturas. Los tests automáticos **no** usan estas cuentas: generan otras efímeras en SQLite temporal y eliminan sus temporales al terminar.

### Demostrar XSS local sin ejecución

En un reporte ficticio nuevo usar como título y descripción:

```text
<img src=x onerror="window.__xss=1">
```

Elegir categoría y zona ficticias, confirmar privacidad y guardar. Se deben ver los caracteres literalmente, también al recargar, sin imagen ni manejador de eventos en la tarjeta. La prueba automatizada comprueba texto exacto, ausencia de elementos `img`, `script` y atributos `onerror` dentro de las tarjetas y marcador JavaScript sin cambio: **no depende solo de que CSP bloquee un sink inseguro**. No pegar código en la consola del navegador.

## Cómo se comunica la aplicación

| Paso | Implementación |
| --- | --- |
| Login | `js/login.js` obtiene CSRF, envía alias/contraseña mediante `fetch` y cookie del mismo origen, y obtiene **otro CSRF después del login** antes de redirigir. Borra el campo de contraseña. |
| Inicio de reportes | `js/app.js` mantiene contenido oculto hasta comprobar `/api/auth/me` y obtener su propio CSRF actual. 401 oculta datos y redirige a login. Fallos de red/500 no causan bucles de redirección. |
| Consulta | Lista paginada y resumen comunitario mediante GET; búsqueda máxima 60 caracteres, categorías/estados del core, páginas de 2/20/50, por defecto 20 y máximo 50. Una generación de consulta impide que respuestas antiguas reemplacen filtros nuevos. |
| Escrituras | POST y PATCH con JSON y `X-CSRF-Token` en memoria; el navegador envía Origin y cookie HttpOnly. No hay reintentos automáticos. Se reutilizan validación/constantes/`nextStatus` del core intacto. |
| Administración | Botones solo para administrador; el backend conserva autorización efectiva y devuelve 403 al ciudadano que fuerce PATCH/export. Exportación descarga DTO mínimos. |
| Presentación | Datos del usuario mediante `textContent`, nunca HTML; mensajes para validación, 401, 403, 409, 429, red y 500. Temas claro/oscuro y disposición responsiva originales conservados. |
| Persistencia | Reportes/cuentas/sesiones en SQLite del servidor. Solo se escribe `pulsomx-theme` en almacenamiento web; no se lee/importa/borra/sobrescribe `pulsomx-reports-v1`. Credenciales y CSRF no se persisten en almacenamiento web. |

La cookie de sesión es HttpOnly: JavaScript no la lee. El rol mostrado es mínimo, sin alias ni identidad del autor en reportes. El aviso aclara que los reportes están vinculados internamente con una cuenta, no promete anonimato. Retención propuesta, no borrado automático: cierre de evaluación y máximo 30 días después bajo confirmación; las exportaciones requieren eliminación separada. Sin analítica externa.

## Pruebas reproducibles y navegador portable

Playwright **1.58.2**, dependencia de desarrollo fijada, permite automatizar un navegador real sin añadir framework frontend. La instalación de Chromium agotó 180 segundos y el primer probe falló por un framework ausente: ambos antecedentes siguen intactos. No se reintentó esa instalación ni se reclasificó como RED. El usuario autorizó Chrome local; la comprobación mínima posterior pasó con **158.0.8127.37**.

```bash
# Mac autorizado: Chrome instalado, perfil efímero, sandbox habilitado.
export PULSOMX_BROWSER_CHANNEL=chrome
node scripts/test-frontend-browser.mjs --probe
npm run test:frontend
npm test
# Histórico: señalará la diferencia documental autorizada de cronología.
node scripts/check-frontend-baseline.mjs
node scripts/check-auth-differential.mjs
node scripts/check-reports-differential.mjs
node scripts/test-frontend-differential.mjs
```

En otro entorno con Chromium de Playwright ya instalado, omitir `PULSOMX_BROWSER_CHANNEL`: usa Chromium predeterminado. El cache se configura en `node_modules/.cache/ms-playwright`, excluido; no se cambia el home ni se consulta un perfil personal. No hay fallback automático ni instalaciones dentro de la suite. Todas las aperturas usan `chromiumSandbox:true`, perfil temporal administrado por Playwright y `browser.newContext()`, sin contexto persistente ni flags de evasión de seguridad. Las pruebas bloquean destinos fuera del origen local efímero; SQLite/cuentas y servidores son temporales, nunca la base privada existente. No se generan traces, HAR ni storageState.

Para guardar stdout, stderr y código real por separado:

```bash
node scripts/record-frontend.mjs etiqueta comando argumentos
```

Estos comandos documentan la operación y las ejecuciones anteriores; no se ejecutaron en el cierre de aceptación. La edición autorizada de cronología ahora difiere del baseline frontend congelado, cuyas copias/hashes permanecen intactos. No se modificó el checker ni se regeneró baseline para ocultarlo y no se afirma un nuevo PASS tras esta edición.

El recorder guarda solo argv autorizados, versión Node y resultado; no vuelca el entorno. `scripts/test-frontend-snapshot.mjs` conserva las fuentes y tests anteriores al primer RED. No pasar credenciales al recorder.

## Resultados observados y TDD

Ver índice de evidencia (LOCAL ONLY: `evidence/actividad-2/frontend/README.md`; [alcance local](../evidence/fase-2/README.md#antecedentes-historicos-locales)) y autorrevisión por Spec (LOCAL ONLY: `evidence/actividad-2/frontend/autorrevision.md`; [alcance local](../evidence/fase-2/README.md#antecedentes-historicos-locales)).

| Ejecución | Resultado |
| --- | --- |
| Captura previa | exit 0; 943 fuentes/evidencias preservadas antes de dependencias/UI |
| Smoke Chrome | exit 0; apertura/contexto/about:blank/cierre, sandbox activo |
| RED previo a producción | exit 1; 17 fallidas, 1 preservación aprobada |
| GREEN enfocado inicial | exit 0; 18/18 |
| GREEN final | exit 0; 19/19: 15 browser + 2 rutas HTTP + 2 compatibilidad de runners |
| `npm test` | exit 0; 244 backend + 12 originales = 256 resultados |
| Checker frontend y tres diferenciales | exit 0 cada uno |

Desglose backend actual: **92 principales (77 sin hijos + 15 contenedoras) + 152 subpruebas = 244**. Los contenedores ya están dentro de las principales. Las 12 originales usan runner separado y permanecen byte-idénticas. Frontend tiene 19 principales sin subpruebas; las dos de rutas HTTP también aparecen en backend: **no sumar ambas suites sin descontar ese solapamiento**. Las ejecuciones internas de originales dentro de compatibilidad son aserciones de dos pruebas contenedoras lógicas sin `t.test`, no otros 24 casos independientes añadidos al conteo de Node.

Todas las pruebas de los nuevos flujos estaban escritas antes de tocar UI/allowlist/runners. Muchos flujos fallaron inicialmente en el mismo requisito de entrada, la UI de sesión ausente: es **RED agrupado**, no fallo individual observado de cada aserción posterior. La prueba de rutas negativas preservadas ya pasaba. Después del primer GREEN se añadieron comprobación browser de privados/health y la instrumentación de lectura legacy como **PRESERVE suplementario**, sin nuevo comportamiento productivo ni RED individual. El fixture de compatibilidad pasó a copiar ambos runners cuando uno reutilizó al otro. **S2 queda parcial según la verificación independiente recibida:** el RED fue agrupado y hubo preservación suplementaria posterior; no se afirma TDD completo por regla. El usuario ahora aceptó explícitamente esta salvedad frontend en Log L12; no se infiere de las aceptaciones históricas. **No hubo REFACTOR productivo posterior a GREEN y no se declara uno.** Las salvedades históricas de autenticación y de las cuatro fronteras de reportes continúan intactas; no se genera evidencia retroactiva.

### Corrección documental y verificación independiente recibida

El conteo anterior de principales/subpruebas era incorrecto; el total 244 + 12 = 256 no cambia. Se derivó el desglose directamente de `runs/full-8rq8xL/stdout.txt`: `✔` sin sangría cuenta principales; `✔` con sangría cuenta subpruebas; los 15 `▶` abren contenedores cuyo cierre `✔` ya está contado. No se cambian stdout, resultados ni conteos históricos de autenticación/reportes. Log L9 conserva la afirmación original y Log L10 la aclara.

El padre transmitió el resultado del verificador `mx1h660s-5-ojgl`: seis comandos exit 0, frontend 19/19, backend 244 + originales 12, checker 943 y tres diferenciales aprobados; funcionalidad/seguridad verificadas con Chrome aislado. Es **evidencia recibida**, no una nueva ejecución del implementador. Detalle y comprobación documental (LOCAL ONLY: `evidence/actividad-2/frontend/verificacion-recibida.md`; [alcance local](../evidence/fase-2/README.md#antecedentes-historicos-locales)). La recomprobación focalizada recibida de `mx1hk539-7-ksen` cerró el bloqueo S13: conteo documental y checker exit 0, desglose 92/152 confirmado y 52 ejecuciones previas, 17 snapshots y 944 archivos de baseline reportados intactos. No fue otro barrido general. T3 está completada. La evaluación nativa fue unavailable/unassessable por alcance untracked no declarado; sin mantenimiento ni lifecycle nativo.

### Comprobación final directa del padre

La lectura de los `result.json` y stdout guardados confirma cinco controles directos del padre, todos exit 0 y stderr vacío: `parent-final-klnQtV` (`npm test`), `parent-frontend-NxGgwL` (`npm run test:frontend`, Chrome), `parent-preservation-fLwWkU` (943 entradas), `parent-counts-7BSBuX` y `parent-diffcheck-x3mLIY`. No son ejecuciones nuevas de este cierre documental. Conteo estructural del stdout **del padre**: 92 principales (77 sin hijos + 15 contenedoras) + 152 subpruebas = 244 backend, más 12 originales = 256; frontend 19 principales sin subpruebas y dos HTTP solapadas. Comandos, evidencias y archivos cambiados (LOCAL ONLY: `evidence/actividad-2/frontend/verificacion-final.md`; [alcance local](../evidence/fase-2/README.md#antecedentes-historicos-locales)).

T1–T4 están completadas y **T5/S2 fue resuelta con esta aceptación explícita**: «Acepto la entrega de integración del frontend con la salvedad académica de TDD documentada.» El pedido literal está en Log L12; T6 registra la aceptación en la [cronología](actividad-2-cronologia-tdd.md#aceptacion-frontend) y estos documentos. No hay decisión académica pendiente, nuevo código/pruebas, RED reconstruido ni REFACTOR inventado. La aceptación conserva la clasificación limitada de la evidencia y las salvedades de autenticación/reportes.

## Compatibilidad aprobada e integridad

- `scripts/test-original.mjs` verifica los ocho respaldos históricos con sus hashes originales y las fuentes actuales inmutables de core, `tests/run-tests.mjs` y evidencia original. Solo permite diferencias en las tres fuentes UI autorizadas. Copia **la UI actual**, no respaldos de UI, al temporal donde ejecuta las doce pruebas originales.
- `scripts/test-reports-original.mjs` reutiliza ese protocolo; resultados nuevos van exclusivamente a frontend. Las comprobaciones originales `CATEGORIES.includes` y `STATUSES.includes` siguen intactas y el código actual realmente aplica ambas listas a los DTO mostrados.
- `server/app.mjs` solo amplía el Map público: `login.html`, `js/login.js`, `js/api.mjs`, `js/theme.mjs`. No sirve directorios. La prueba base amplía su lista, conservando el nombre histórico «Solo los cinco archivos públicos conservan su contenido exacto» porque el diferencial verifica igualdad de nombres; ahora comprueba ocho archivos únicos mediante nueve rutas, incluido el alias `/`.
- Los checkers históricos y sus hashes/backups no se modificaron. El checker frontend verifica 943 respaldos y todo archivo protegido actual salvo diez fuentes exactas autorizadas; el tracker solo cambia Tasks y añade Log, sin alterar Specs/Log original. No permite directorios enteros de fuentes cambiantes.
- La cronología vigente difiere legítimamente de los baselines históricos de reportes y ahora de frontend por sus respectivas aceptaciones documentales posteriores. Las copias/versiones congeladas y hashes permanecen intactos; no se regenera el baseline ni se presenta nuevo PASS del checker tras esta edición autorizada. El resultado histórico 254 se conserva, no se sustituye por el combinado actual 256 = 244 backend + 12 originales.
- Los diferenciales auth/reportes permanecen sin cambios y usan `publicRoot` actual para ambas versiones. Por ello se añadió `test-frontend-differential.mjs`, con fuentes servidor y raíz pública **anteriores** del baseline frente a las actuales: solo admite nuevos GET públicos y bytes UI autorizados; preserva errores privados, métodos alternativos, cookie, CSP, health y autenticación.

## Límites y punto de detención

**Incidencia pendiente para retroalimentación y mantenimiento: desbordamiento móvil con textos largos sin cortes.** Limitación visual recibida, no bloqueante: el verificador probó título sintético ininterrumpido de 70 caracteres y zona de 50 en viewport de 390 px; observó ancho 537 px en la candidata frente a 1072 px en el baseline previo. Es overflow preexistente, aunque menor; la prueba con contenido normal en móvil/escritorio pasó. No se corrigió CSS ni se repitió navegador en esta corrección documental.

Sin HTTPS desplegado ni medición de carga/REN-01. La exportación backend y su descarga cargan el conjunto completo en memoria; las cuotas son de un solo proceso. Los errores HTTP artificiales prueban presentación y ausencia de reintentos; la expiración sí usa el reloj real inyectable del backend. Las pruebas de recarga frontend se complementan con la prueba backend de reinicio persistente ya incluida en la suite; no se ensayó el servidor privado del estudiante.

Las respuestas llegan por dos GET independientes de lista/resumen, por lo que no se promete una foto transaccional frente a cambios concurrentes de otros usuarios. No hay sondeo continuo de expiración: se detecta al siguiente acceso API. No hay recuperación de contraseña, registro público, migración de datos locales, reset global, Docker ni CI. No hubo mantenimiento del harness, commit, push, merge ni acceso a datos reales. Implementación detenida tras frontend; controles técnicos T1–T4 completados y disposición final del padre documentada. T5 está aceptada con la salvedad académica explícita y T6 cierra solo documentación; no se convierte evidencia incompleta en TDD pleno.

El estudiante se detiene para verificar personalmente la aplicación en navegador y recopilar nuevas capturas **antes de autorizar la siguiente fase**. No se afirman realizadas esas comprobaciones/capturas. Las dos screenshots automáticas existentes y las 26 capturas anteriores son evidencia histórica distinta. No hay autorización de más funcionalidades, mantenimiento del harness, Docker o CI.
