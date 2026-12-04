# Fase 2 · Revisión independiente y alcance de las pruebas

## Resultado

Sin bloqueadores en las unidades verificadas. Revisión técnica independiente recibida; no es una certificación de seguridad ni aprobación de una release futura.

| Unidad | Observación independiente | Alcance y límite |
|---|---|---|
| Diagnóstico CI | 40 resultados aprobados, exit 0; comparación con base de 29; probes de privacidad y CLI | Solo categorías fijas. No prueba causa ni reparación de Chrome. |
| Antigüedad | 16 resultados enfocados y 2 browser aprobados; 2 probes suplementarios y 15 respuestas HTTP conservadas | Los probes adicionales no se suman al inventario del proyecto. |
| Flujo real de antigüedad | Crear reporte, avanzar hasta Resuelto, exportar y recargar sin DTOs simulados | Chrome aislado; fecha/estado conservados; texto legible a 320 px. |
| Operación Docker | Servicio healthy, UID/GID 1000, único puerto loopback 3001, volumen existente y módulo servido idéntico | No se inició sesión con cuentas existentes ni se consultó `/api/csrf`. |
| Preservación | Huellas de todas las filas de usuarios/reportes, esquema e integridad antes/después de sus probes, idénticas al registro del padre | Dos cuentas y un reporte existentes. No se publican filas ni hashes individuales de contraseñas. |
| Recuperación | Tres volúmenes sintéticos observados en solo lectura: fixture, respaldo y restauración con huellas iguales | La ejecución de restauración/rollback y persistencia de sesiones se recibió del padre y se revisó; no se repitió. |

## Fuente y separación de evidencias

- Diagnóstico: verificador `mx8heta4-4-52yx`; candidato `3d9a2bd`.
- Antigüedad: verificador `mx8hxce1-6-3tfo`; candidato posteriormente confirmado en `83c5de6`.
- Operación: verificador `mx8ik1dr-8-9g57`; ejecución padre exit 0 en aproximadamente 59 s.
- Comprobaciones operativas: GET health 200; reportes sin sesión 401; rutas privadas 404; SHA del módulo igual al fuente; imagen anterior retenida.
- La igualdad del secreto se comprobó solo en memoria durante la operación del padre; el verificador no volvió a exponerlo.
- Las suites completas del padre se registran por separado en [checks.json](checks.json). No sumar ejecuciones repetidas ni probes independientes a su inventario.
- La revisión nativa no estuvo disponible por assets desactualizados del harness/alcance no declarado; no se hizo mantenimiento ni se obtuvo una autoridad de aprobación nativa. Esto se distingue de las revisiones independientes efectivamente realizadas.

## Capturas

[Escritorio](desktop.png) y [móvil](mobile.png) muestran dos reportes sintéticos de la imagen candidata, uno Resuelto y otro En seguimiento. El navegador tuvo reloj controlado en UTC: primero se verificó hoy y después se adelantó cinco días para demostrar el indicador. No pasaron cinco días reales ni se editaron fechas de SQLite.

Son capturas de la sección de reportes; el móvil es emulación de viewport, no dispositivo físico. Su cabecera sticky y enlace de salto aparecen superpuestos sobre una parte de los filtros durante la captura; las tarjetas y sus estados son legibles. No se hicieron pruebas con personas ni lector de pantalla.
