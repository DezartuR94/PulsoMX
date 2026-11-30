# Registro de cambios

## 1.0.0 · Versión académica

**Publicación académica autorizada, no producción.** `package.json` y ambas versiones raíz del lock se alinean a **1.0.0**, sin cambios de dependencias, scripts o motores; se mantiene `private: true`, sin publicación npm. Candidato previo a publicación: no acredita commit, push, nuevo CI, reconstrucción Docker ni etiqueta ejecutados. La etiqueta `v1.0.0` queda condicionada al CI exitoso del nuevo SHA y a la verificación local con datos/volumen/secreto conservados.

### Acumulado respecto al primer prototipo

- Del prototipo HTML/CSS/JavaScript con reportes en `localStorage` a API protegida, SQLite, autenticación y roles: ciudadanía consulta/crea; administración también avanza estados y exporta.
- Frontend conectado al servidor; el tema permanece local. Los datos originales de `localStorage` no se importan, borran ni migran automáticamente.
- Docker/Compose local y CI existentes verificados en etapas anteriores; REN-01 aprobado históricamente, no vuelto a medir en este cierre. El CI exitoso de `97590d6` no valida cambios locales nuevos.

### Este cierre académico

- MOB-01: ajuste mínimo `overflow-wrap: anywhere` en metadatos de tarjetas para zona larga en móvil, sin recorte. RED real y dos pruebas seleccionadas GREEN; posteriormente, regresiones completas locales aprobadas: backend 244 + 12 originales, frontend 20, Docker unitario 10, CI unitario 29 e instrumentación REN-01 8. Conteos por grupo, no suma de casos únicos; ver [verificación final](evidence/actividad-2/lanzamiento/verificacion-final.md).
- Guía breve de inicio/uso/salud/detención, mantenimiento planificado, SemVer y condiciones del cierre Git autorizado.

Los informes enlazados y `propuesta-version.md` reflejan el cierre previo; la autorización posterior permite publicación, sin reescribir sus metadatos o resultados históricos. Autorización y pruebas nuevas: referencia local `evidence/actividad-2/lanzamiento/publicacion-1.0.0/`, excluida de la selección publicable. Verificar el run del SHA que se etiqueta en [GitHub Actions](https://github.com/DezartuR94/PulsoMX/actions), no reutilizar el CI histórico.

Ver [guía de Fase 4](docs/actividad-2-lanzamiento-mantenimiento.md), [incidencia/comparativa](evidence/actividad-2/lanzamiento/incidencia.md) y [cronología TDD histórica](docs/actividad-2-cronologia-tdd.md). Persisten HTTPS real pendiente, exportación en memoria y cuotas de un proceso; no se agregan funcionalidades ni dependencias.
