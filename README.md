# PulsoMX · Fase 1

Aplicación web para registrar y dar seguimiento a reportes vecinales. Desarrollada con HTML, CSS y JavaScript.

## Funciones

- Crear reportes con título, categoría, zona general y descripción.
- Validar el formulario y generar un folio con fecha y estado.
- Buscar reportes, combinar filtros y consultar el resumen por estados.
- Cambiar el estado: Pendiente → En seguimiento → Resuelto.
- Guardar registros en el navegador con `localStorage`.
- Exportar los reportes a un archivo JSON.
- Alternar entre diseño claro y oscuro.

## Autenticación del backend · Actividad 2

Con Node.js 26.13.0 LTS y npm 11.20.0, seguir la [guía de autenticación](docs/actividad-2-autenticacion.md): creación interactiva de cuentas ficticias, configuración externa del secreto y origen, arranque local y comprobación desde terminal.

```bash
npm run create-user
# Configurar SESSION_SECRET, APP_ORIGIN y la excepción HTTP local según la guía.
npm start
# En otra terminal con APP_ORIGIN configurado:
npm run check:auth
npm run test:roles
```

La [API protegida de reportes](docs/actividad-2-api-reportes.md) permite consultar, crear y resumir; solo administradores avanzan estados y exportan. Para comprobarla desde una terminal con `APP_ORIGIN` configurado: `npm run check:reports`. Pide confirmación antes de crear **un ejemplo ficticio propio**; `npm run check:reports -- --verify-id UUID` solo consulta su persistencia tras reiniciar.

La interfaz continúa usando `localStorage`: **no está integrada con el backend**. Health sigue en `GET /api/health`, sujeto al límite general de 120 solicitudes/minuto/IP. No servir la raíz completa con un servidor estático; la [guía de la base](docs/actividad-2-backend.md) y la guía de autenticación son antecedentes de etapas previas.

## Ejecutar las pruebas

Desde la carpeta `PulsoMX`, ejecutar:

```bash
npm test
```

Se ejecutan las pruebas nuevas del backend y las 12 originales (siete funcionales, cuatro de manejo básico de entradas y una de rendimiento). Las originales se ejecutan sin cambios en una copia aislada, después de verificar los respaldos SHA-256. Los nuevos resultados originales se guardan en `evidence/actividad-2/reports/runs/original-*`, sin sobrescribir evidencia anterior. El [índice de reportes](evidence/actividad-2/reports/README.md) registra RED/GREEN, regresión y la limitación explícita de cronología de cuatro fronteras suplementarias; no se afirma TDD completo. Pruebas enfocadas: `npm run test:reports`.

## Organización de archivos

| Archivo | Contenido |
| --- | --- |
| `index.html` | Estructura de la página y formulario |
| `css/styles.css` | Diseño y adaptación a pantallas |
| `js/app.js` | Interacción, almacenamiento y presentación de reportes |
| `js/core.mjs` | Validación, búsqueda, resumen y estados |
| `tests/run-tests.mjs` | Pruebas automatizadas |
| `evidence/` | Registro y reporte de las pruebas |

## Herramientas utilizadas

HTML, CSS y JavaScript para la aplicación; Node.js, Express y SQLite para la base del backend y las pruebas; Gentle-Shell como agente de apoyo a la programación.
