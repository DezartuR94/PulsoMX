# Fase 2 · Antigüedad del registro

## Uso y alcance

Cada tarjeta conserva su estado y fecha de registro y añade texto sencillo:
«Antigüedad del registro: Registrado hoy», «Hace 1 día» o «Hace 5 días».
Mide días calendario locales del navegador desde `createdAt`, no horas completas,
prioridad oficial ni tiempo abierto. Un reporte **Resuelto** sigue resuelto;
la antigüedad no mide cuánto tardó en resolverse. No se añaden otras innovaciones.

Fechas ausentes, tipos no textuales, marcas ambiguas sin zona o fechas imposibles
muestran «Fecha de registro no disponible». Una fecha posterior al reloj del
navegador, incluso del mismo día, muestra «Fecha de registro futura».
La fecha original válida continúa visible; una fecha inválida no se transforma
en enero de 1970. No se corrigen ni escriben datos en el servidor.

## Implementación y límites

- `js/report-age.mjs`: lógica pura con reloj inyectado; valida la marca ISO con
  zona y compara partes del calendario local, sin dividir horas transcurridas.
  Los cambios de horario de verano no convierten un día en cero o dos.
- `js/app.js`: texto real en los metadatos existentes, sin color de urgencia,
  iconos, tooltip obligatorio ni anuncios repetitivos. Reutiliza el ajuste de
  líneas y tamaño de texto existentes. Conserva categorías, estados y acciones.
- Se recalcula al cargar tarjetas, recuperar foco/visibilidad y cada minuto;
  al abandonar la página se cancela el temporizador y al restaurarla se reinicia.
  No consulta la API para actualizar la edad. Una pestaña suspendida se actualiza
  al volver; en primer plano el margen máximo normal es un minuto.
- Solo se admite el nuevo módulo exacto en `createApp`, `Dockerfile` y
  `.dockerignore`. No se sirven directorios. La propuesta de publicación incluye
  módulo, prueba y esta guía mediante la lista existente; no se ejecuta publicación.
- Sin dependencias, cambios de esquema ni cambios a `js/core.mjs` histórico.
  La exactitud depende del reloj y la zona del navegador, no de una fuente oficial.

## Pruebas reproducibles

Las pruebas usan datos ficticios y una copia aislada con dependencias existentes,
HOME y temporales propios. Ninguna suite se ejecuta sobre las evidencias históricas
originales. Los registros nuevos (comando, código, duración y salidas completas)
quedan en `evidence/fase-2/antiguedad/`; no son evidencia de despliegue Docker real.

- `node --test tests/backend/report-age.test.mjs`: ejemplos hoy/1/5, nulos,
  números, fechas imposibles, futuro y medianoche/DST con `TZ=America/New_York`.
- `PULSOMX_BROWSER_CHANNEL=chrome node --test --test-name-pattern='antigüedad|antiguedad' tests/frontend/browser.test.mjs`:
  Chrome real con reloj inyectado en el navegador, estado Resuelto y fecha
  conservados, ancho 1280/390/320, sin mutación de lista/resumen y cambio de día
  sin peticiones API. No se simula el límite únicamente en el reloj del servidor.
- Control de regresión: suites originales, públicas/privadas, frontend y cierre
  Docker/CI; diferencial contra `3d9a2bd`. Los conteos de las pruebas enfocadas
  se solapan con las suites, por lo que no deben sumarse como pruebas distintas.

## Key Learnings

- Un día calendario puede durar 23 o 25 horas; el tiempo transcurrido no sustituye
  la comparación de fechas locales.
- La validación debe preceder a `new Date`: JavaScript normaliza algunas fechas
  imposibles y convierte `null` en epoch.
- Mantener un módulo separado protege el contrato SHA del core histórico.
