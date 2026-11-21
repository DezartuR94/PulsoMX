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

## Abrir la aplicación

Desde una terminal situada en la carpeta `PulsoMX`, ejecutar:

```bash
python3 -m http.server 8000
```

Abrir `http://localhost:8000/` en el navegador.

Si la terminal está situada en `FASE1` (la carpeta que contiene a `PulsoMX`), la dirección es `http://localhost:8000/PulsoMX/`.

## Ejecutar las pruebas

Desde la carpeta `PulsoMX`, ejecutar:

```bash
node tests/run-tests.mjs
```

El proyecto incluye 12 pruebas automatizadas: siete funcionales, cuatro de manejo básico de entradas y una de rendimiento. Los resultados de la ejecución se guardan en `evidence/`.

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

HTML, CSS y JavaScript para la aplicación; Node.js para las pruebas; Python para iniciar el servidor local y Gentle-Shell como agente de apoyo a la programación.
