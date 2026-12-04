> **Antecedente histórico.** Estado y resultados originales de esta etapa, no del cierre actual. Consultar la [entrega consolidada de Fase 2](fase-2-entrega-final.md).

# Fase 4 · Lanzamiento académico y mantenimiento

**Publicación académica 1.0.0 autorizada, no producción.** Paquete y lock se alinean a **1.0.0**; aplicación privada (`private: true`), sin publicación npm. Se reutilizan Docker y Compose existentes. Este documento prepara el candidato: no acredita commit, push, nuevo CI, reconstrucción ni etiqueta ya realizados. No se autorizan despliegues públicos.

## Iniciar sin alterar la instancia existente

Desde la raíz, con Docker disponible: comprobar primero la salud de la instancia conocida en `127.0.0.1:3001` e identificar su servicio y volumen. No reprovisionar cuentas. Los comandos siguientes son instrucciones para el responsable, **no pruebas de ejecución**.

**MOB-01 se corrigió y probó en fuentes y fixtures temporales.** Una imagen construida antes del parche necesita rebuild: `Dockerfile` copia `css/styles.css` al construir y Compose no monta las fuentes. La reconstrucción local está autorizada en este cierre y se confirma antes de etiquetar, conservando exactamente el mismo `SESSION_SECRET` externo y volumen. Antes y después, comparar huellas de datos/esquema y verificar salud, módulos nativos, CSS servido y vista móvil sintética sin escribir en la base existente. No afirmar preservación hasta obtener esas pruebas.

Requisitos para iniciar una instancia detenida del mismo proyecto:

- Recuperar desde la configuración externa protegida el **mismo `SESSION_SECRET`**, sin imprimirlo ni regenerarlo en cada inicio. Compose lo exige en todas las invocaciones; el arranque valida al menos 32 bytes de texto. Para el primer aprovisionamiento, seguir la [guía Docker](actividad-2-docker.md), no duplicar secretos ni bases existentes.
- Mantener `PULSOMX_DOCKER_PORT=3001` y el volumen del proyecto `pulsomx-docker-local`. No intervenir proyectos ajenos ni ocupar un puerto ya usado por otro servicio.
- `compose.yaml` fija `APP_ORIGIN=http://127.0.0.1:3001` para ese puerto, HTTP local explícito y DB `/data/pulsomx.sqlite3`. **No existe una variable `PUBLIC_ORIGIN`** en esta configuración.

```bash
# Solo cuando corresponda iniciar el servicio detenido y con SESSION_SECRET ya cargado:
export PULSOMX_DOCKER_PORT=3001
docker compose --env-file /dev/null up -d --wait --wait-timeout 90 pulsomx
docker compose --env-file /dev/null ps pulsomx
```

Para incorporar el CSS en la ventana autorizada, con las mismas variables y volumen: `docker compose --env-file /dev/null up -d --build --wait --wait-timeout 90 pulsomx`. Confirmar las verificaciones anteriores y conservar sus resultados locales antes de etiquetar; la instrucción no acredita una imagen nueva verificada.

No se propone un Docker nuevo: construcción inicial, CLI interactiva y detalles de persistencia están en la [guía Docker verificada](actividad-2-docker.md). `--env-file /dev/null` evita cargar un `.env`; no ejecutar `compose config`, volcar el entorno ni publicar secretos. El acceso del operador a Docker puede permitir ver variables runtime: no se promete ocultarlas al administrador del equipo.

## Verificar disponibilidad y utilizar

```bash
curl --silent --show-error --include http://127.0.0.1:3001/api/health
docker compose --env-file /dev/null exec -T pulsomx node scripts/docker-healthcheck.mjs
```

Esperado: HTTP **200** y cuerpo **`{"status":"ok"}`**; el script termina con exit 0. Si SQLite no está disponible, health responde **503** y `{"error":"Servicio no disponible."}`. Health no autentica al usuario ni acredita todos los flujos; consume la cuota general de 120 solicitudes/minuto/IP. Evitar sondeo intensivo.

1. Abrir **http://127.0.0.1:3001/**. Sin sesión, la interfaz solicita acceso en `login.html`.
2. Usar una cuenta ficticia ya provisionada y su contraseña propia, sin capturarla. Consultar resumen, buscar/filtrar y alternar tema: recorrido inicial sin cambiar reportes.
3. Ciudadanía y administración pueden consultar y crear; solo administración avanza estados y exporta. Si la evaluación requiere escribir, usar exclusivamente un ejemplo ficticio nuevo autorizado, nunca modificar reportes existentes para demostrar el flujo.
4. Cerrar sesión al terminar. No mostrar contraseñas, cookies, tokens, almacenamiento ni bases en capturas.

No recrear cuentas por defecto. Para un volumen **nuevo y vacío**, consultar la [CLI Docker con contraseña oculta](actividad-2-docker.md#crear-cuentas-ficticias-con-contraseña-oculta); para el flujo y cuentas ficticias preexistentes, la [guía de integración](actividad-2-integracion-frontend.md#comprobación-manual-con-las-cuentas-del-estudiante). La [guía de autenticación](actividad-2-autenticacion.md) conserva el aprovisionamiento manual local. Son antecedentes; sus estados antiguos no sustituyen este cierre.

## Detener conservando datos

Solo el responsable, cuando ya no necesite su servicio y conservando el secreto externo:

```bash
docker compose --env-file /dev/null stop pulsomx
```

`stop` conserva el volumen `pulsomx-docker-local_pulsomx-data`, usuarios y reportes. Al volver a iniciar, mantener el mismo secreto para conservar sesiones no expiradas. No eliminar volúmenes, ejecutar prune ni reemplazar la base. **No detener la instancia como demostración ni eliminar sus datos.**

## MOB-01 · Retroalimentación simulada

Escenario sintético en Chrome existente **158.0.8127.37**, Mac, emulación móvil **390×844**: título de 70 `T` y zona de 50 `Z`, sin espacios. No participaron personas ni dispositivos físicos; no hay testimonios.

| Observación real de T1 | Antes | Después |
|---|---:|---:|
| Ancho del documento | 537 px | 390 px |
| Ancho de tarjeta | 517.234375 px | 350 px |
| Zona | 467.234375 px / 1 línea | 300 px / 2 líneas |

Corrección única: `.report-meta span { overflow-wrap: anywhere; }`. Texto íntegro, sin ocultar ni recortar. RED real: una prueba seleccionada falló antes del CSS; GREEN: dos seleccionadas aprobadas, incluida preservación normal escritorio/móvil/temas. El diferencial normal de 1280/390 px y ambos temas no cambió geometría ni textos. **No equivale a suite completa ni aprobación Linux remota.**

- [Incidencia y cronología exacta](../evidence/actividad-2/lanzamiento/incidencia.md).
- [Comparativa antes/después](../evidence/actividad-2/lanzamiento/mobile-before-after.png): dos originales completos de 390×844, escala 1:1, sin recorte, en imagen de 840×1000.
- El después suplementario usa scroll para alinear la tarjeta; la cabecera sticky puede variar. El antes original permanece intacto. El primer control visual falló por redondeo subpíxel; se corrigió solo su tolerancia de alineación a <1 px, no el límite de ancho de la aplicación.

## Plan sencillo de mantenimiento

**Todo lo siguiente está planificado; no se ejecutaron actualizaciones, auditorías ni respaldos en este cierre.** Responsable: estudiante mantenedor, sin añadir funcionalidades.

| Área | Frecuencia propuesta | Acción acotada |
|---|---|---|
| Errores | En cada uso y antes de entrega | Registrar escenario ficticio, esperado/observado y severidad; reproducir aisladamente antes de corregir. |
| Dependencias | Mensual y ante avisos | Revisar versiones y avisos de paquetes/imagen; proponer cambios mínimos separados, revisar lock y probar antes de aprobar. No actualizar automáticamente. |
| Seguridad | Mensual y ante incidente | Revisar exposición loopback, permisos y exclusiones; no publicar secretos ni cambiar controles para hacer pasar pruebas. Rotar secretos solo con plan autorizado de invalidación de sesiones. |
| Respaldos | Antes de cambios de datos y semanal si hay uso | Copia consistente y restringida; verificar recuperación aislada antes de confiar en ella. |
| Pruebas | Antes de cada entrega y tras correcciones | Ejecutar backend/originales, frontend y regresiones aplicables; conservar salidas reales sin sobrescribir históricos. |

### Respaldo y recuperación propuestos

1. Acordar una ventana con el responsable. Detener limpiamente **solo su servicio** antes de copiar el contenido completo de `/data`, o usar una operación de backup consistente de SQLite. No copiar únicamente el `.sqlite3` activo omitiendo WAL/archivos auxiliares necesarios.
2. Guardar la copia fuera de Git, con acceso restringido y cifrado; no adjuntar DB ni exportaciones como evidencia pública. Mantener por separado la configuración externa necesaria, incluido el secreto de sesión, sin incluirla en logs ni manifiestos públicos.
3. Ensayar recuperación **solo en un volumen nuevo aislado**, con puerto/proyecto separados y datos ficticios. Verificar salud, lectura y permisos; nunca sobrescribir ni montar en escritura el volumen existente para este ensayo.
4. Registrar resultado sin datos privados. La retención y eliminación requieren confirmación del responsable; no hay borrado automático ni respaldo ejecutado por esta guía.

## Versionado y registro

SemVer: **MAJOR** rompe compatibilidad; **MINOR** añade capacidad compatible; **PATCH** corrige sin romper el contrato. Es una regla de clasificación, no un plan de nuevas funciones.

La autorización del estudiante alinea **1.0.0 académico privado** en paquete, lock y [CHANGELOG](../CHANGELOG.md); no certifica preparación productiva. Autoriza un commit coherente y push normal exclusivamente a `actividad-2-seguridad-devops`, sin merge ni force push. Selección: las 21 rutas exactas de la [propuesta histórica](../evidence/actividad-2/lanzamiento/propuesta-version.md), más `package.json` y `package-lock.json` (**23**, ninguna carpeta completa).

`propuesta-version.md`, los informes de verificación y la incidencia reflejan el cierre previo; la autorización posterior permite publicación. No reescribir esas evidencias de 0.1.0 para aparentar resultados nuevos. Autorización, snapshots, auditoría de selección y resultados nuevos se conservan como referencia local en `evidence/actividad-2/lanzamiento/publicacion-1.0.0/`, excluida de la selección publicable.

Antes de crear/publicar la etiqueta anotada `v1.0.0`, comprobar el **SHA completo del nuevo commit** y su run exitoso en [GitHub Actions](https://github.com/DezartuR94/PulsoMX/actions), además de la reconstrucción local verificada. La etiqueta debe apuntar exactamente a ese SHA, nunca al histórico; si ya existe, detenerse sin reemplazarla. No se requiere crear una GitHub Release ni desplegar un servicio público.

## Verificación y límites pendientes

El cierre previo ejecutó regresiones completas locales en una copia temporal completa, con dependencias existentes sin reinstalar: resultado y conteos históricos en la [verificación final](../evidence/actividad-2/lanzamiento/verificacion-final.md). No validan por sí solos el candidato con metadatos nuevos: comprobar el diff limitado a tres propiedades de versión y volver a ejecutar las regresiones en copia completa no oculta, con HOME/TMP aislados y dependencias existentes, sin regenerar históricos. Comandos reutilizables, **no reejecutados por esta edición documental**:

```bash
npm test
PULSOMX_BROWSER_CHANNEL=chrome npm run test:frontend
```

`npm test` cubre backend y originales; no sustituye frontend. El navegador usa las fixtures aisladas y sandbox existentes, nunca perfiles personales ni cuentas reales. La [guía de integración](actividad-2-integracion-frontend.md#pruebas-reproducibles-y-navegador-portable) explica el entorno sin nuevas instalaciones. La revisión independiente ejecutó además 2/2 seleccionadas (móvil y caso normal escritorio/móvil/temas); no repitió la suite completa del padre.

| Estado | Alcance |
|---|---|
| Docker/Compose | [Verificación histórica](actividad-2-docker.md); reconstrucción local autorizada, exigir pruebas nuevas antes de etiquetar. |
| CI | [Run 46319332941](https://github.com/DezartuR94/PulsoMX/actions/runs/46319332941), commit `97590d6`, exitoso histórico; **no aprueba los nuevos metadatos, CSS ni documentación**. Verificar run y SHA nuevos. |
| REN-01 | [Evidencia histórica](../evidence/actividad-2/rendimiento/README.md), aprobada anteriormente; no se volvió a medir. |
| Cierre previo | Regresiones y navegador independiente aprobados históricamente; aclaración de imagen leída por el padre, sin nueva reevaluación independiente. Auditar nuevamente las 23 rutas del candidato y conservar los históricos. |

HTTPS real no está implementado: HTTP loopback es solo demostración académica, sin publicación externa ni evasiones TLS. La exportación carga el conjunto completo en memoria y las cuotas son de un solo proceso; la medición finita histórica no garantiza carga masiva ni disponibilidad productiva. No hay migración automática de `localStorage`; datos originales y evidencias históricas se conservan. Las [salvedades TDD previas](actividad-2-cronologia-tdd.md) no se reescriben ni se convierten en pruebas retroactivas.

**Condición de cierre:** publicar solo la selección autorizada; etiqueta académica tras CI del nuevo SHA y verificación local. Sin merge, force push, funciones nuevas ni mantenimiento del harness. El resumen final debe enlazar commit, pipeline y etiqueta reales, comparativa móvil y limitaciones; no inferir éxito de instrucciones o antecedentes.
