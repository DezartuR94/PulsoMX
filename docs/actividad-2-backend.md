> **Antecedente histórico.** Estado y resultados originales de esta etapa, no del cierre actual. Consultar la [entrega consolidada de Fase 2](fase-2-entrega-final.md).

# Base local del backend · Actividad 2

Express sirve únicamente cinco rutas públicas y comprueba SQLite mediante `/api/health`. La interfaz sigue intacta y guarda reportes en `localStorage`: **todavía no es una aplicación multiusuario protegida**. SQLite empieza vacía y no importa esos datos.

## Iniciar y comprobar

Desde la raíz de PulsoMX, con Node.js **26.13.0 LTS (Lithium)** y npm **11.20.0**:

```bash
mkdir -p .tmp
export TMPDIR="$PWD/.tmp"
npm ci
npm start
```

Abrir <http://127.0.0.1:3000/>. En otra terminal:

```bash
curl -i http://127.0.0.1:3000/api/health
```

Resultado esperado: `200`, JSON `{"status":"ok"}`, sin versiones ni rutas internas. Si SQLite deja de estar disponible: `503` con `{"error":"Servicio no disponible."}`. Detener con `Ctrl+C`.

`PORT` admite enteros de 1 a 65535; el valor predeterminado es 3000. Siempre escucha en `127.0.0.1`, no en todas las interfaces. Ejemplo: `PORT=3001 npm start`.

## Archivos y datos privados

| Ruta | Responsabilidad |
| --- | --- |
| `server/app.mjs` | Factoría Express, health, lista pública exacta y errores genéricos |
| `server/start.mjs` | Configuración, escucha loopback y cierre de SQLite |
| `server/db.mjs`, `server/schema.sql` | Apertura privada, claves foráneas y esquema repetible |
| `server/private/pulsomx.sqlite3` | Base local predeterminada, excluida de Git y HTTP |
| `tests/backend/base.test.mjs` | HTTP real e integración con SQLite sintética |
| `scripts/test-original.mjs` | Verifica SHA-256 y ejecuta las originales sin modificarlas en copia aislada |
| `evidence/actividad-2/backend-base/` | Respaldos originales, manifiestos y ejecuciones nuevas |

La carpeta privada se crea con permisos POSIX `700` y el archivo con `600`. Al reabrir, se restringe el archivo propio; se rechaza un directorio existente accesible a otros, de otro propietario o enlazado, sin cambiar sus permisos. Se rechazan archivos enlazados. `DB_PATH` permite elegir un archivo dentro de un directorio privado dedicado; no usar un directorio compartido como contenedor inmediato. No se verifica cifrado de disco ni se implementan respaldos operativos.

Las tablas `users` y `reports` tienen campos obligatorios, alias ASCII normalizado único, roles, categorías, estados, longitudes y clave foránea. El almacenamiento exige alias en minúsculas; no normaliza silenciosamente entradas. SQL usa parámetros para valores variables. Las pruebas incluyen apóstrofos, texto parecido a inyección, reversión transaccional y reapertura del archivo. Los hashes de prueba son marcadores sintéticos, no credenciales: el hashing real y el aprovisionamiento siguen pendientes. La inicialización no migra destructivamente esquemas existentes.

Solo se sirven `/`, `/index.html`, `/css/styles.css`, `/js/app.js` y `/js/core.mjs`; no se publica la raíz ni directorios completos. Rutas alternativas y operaciones API todavía inexistentes responden `404` genérico. No usar `python -m http.server` sobre esta raíz para el backend.

## Pruebas y evidencia

```bash
npm run test:backend
npm run test:original
npm test
```

La regresión original se copia a un subdirectorio propio de `.tmp/`, con su propio `evidence/`, y ejecuta **sin cambios** `tests/run-tests.mjs` mediante el mismo Node. Verifica primero los hashes de las fuentes, las evidencias originales actuales y sus respaldos; conserva el nuevo resultado en `original-run-*/`, reenvía stdout/stderr/código real y limpia únicamente su temporal. No ejecutar directamente el runner original: sobrescribe la evidencia del estudiante.

Consultar la evidencia de esta iteración (LOCAL ONLY: `evidence/actividad-2/backend-base/README.md`; [alcance local](../evidence/fase-2/README.md#antecedentes-historicos-locales)) para comandos, entorno, resultados y snapshots RED reproducibles. `.cache/` y `.tmp/` están excluidos; npm usa caché local y los comandos registrados establecen `TMPDIR` dentro del proyecto. La ruta rápida también configura ese directorio temporal para instalaciones manuales.

## Dependencias fijadas y límites

| Dependencia | Motivo y fuente primaria |
| --- | --- |
| Express **5.3.0**, MIT, Node ≥18 | Servidor pequeño y mantenido; [sitio oficial](https://expressjs.com/), [metadatos del registro](https://registry.npmjs.org/express/5.3.0) |
| better-sqlite3 **13.2.0**, MIT, Node ≥22 | SQLite estable con consultas preparadas y transacciones; [repositorio oficial](https://github.com/WiseLibs/better-sqlite3), [metadatos](https://registry.npmjs.org/better-sqlite3/13.2.0) |
| Node.js **26.13.0 LTS** | Versión instalada compatible; [índice oficial](https://nodejs.org/dist/index.json). No se cambió el runtime global ni se usó `node:sqlite` RC. |

Solo hay dos dependencias directas de ejecución; las pruebas usan `node:test`, HTTP/fetch y assert integrados. Las dependencias transitivas están fijadas en `package-lock.json`. `npm audit` es una comprobación puntual, no garantía de ausencia de vulnerabilidades futuras; no se aplican actualizaciones automáticas.

No se implementaron login, sesiones, hashing, autorización, API de reportes, Docker ni CI. La interfaz todavía permite cambios y exportación locales sin permisos. No hay cuentas iniciales, datos personales, migración de `localStorage` ni despliegue público. Esperar revisión antes de continuar con identidad y autorización.
