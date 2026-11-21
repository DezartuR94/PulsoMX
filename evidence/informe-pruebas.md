# Informe de pruebas de PulsoMX

**Ejecución:** 2026-11-21T18:55:50.373Z
**Entorno:** darwin v26.13.0
**Resultado general:** 12 de 12 pruebas aprobadas; 0 fallidas.

## Cobertura

- Funcionalidad: validación, creación, búsqueda, filtros, resumen y avance de estado.
- Seguridad factible para un MVP local: inserción segura de texto, listas permitidas, límites de entrada y ausencia de datos sensibles.
- Rendimiento: filtrado de 10 000 registros con umbral de 200 ms.

## Resultados

| Área | Prueba | Resultado | Tiempo medido |
|---|---|---:|---:|
| Funcional | Acepta un reporte válido | APROBADA | 0.189 ms |
| Funcional | Rechaza campos incompletos | APROBADA | 0.01 ms |
| Funcional | Crea un reporte pendiente con fecha | APROBADA | 4.497 ms |
| Funcional | Filtra por texto sin depender de acentos | APROBADA | 1.151 ms |
| Funcional | Filtra por categoría y estado | APROBADA | 0.025 ms |
| Funcional | Calcula el resumen por estado | APROBADA | 0.689 ms |
| Funcional | El flujo de estado termina en Resuelto | APROBADA | 0.019 ms |
| Seguridad | La interfaz no inserta contenido con innerHTML | APROBADA | 0.068 ms |
| Seguridad | Categorías y estados usan listas permitidas | APROBADA | 0.028 ms |
| Seguridad | Los campos sensibles tienen límites de longitud | APROBADA | 0.009 ms |
| Seguridad | No se solicita geolocalización ni contraseña | APROBADA | 0.784 ms |
| Rendimiento | Filtra 10 000 reportes en menos de 200 ms | APROBADA | 10.486 ms |

## Interpretación

La prueba de rendimiento aprobó el filtrado de 10 000 registros en menos de 200 ms. El umbral se aplica únicamente al filtrado, sin incluir la creación del conjunto de datos. El tiempo de la tabla corresponde a la prueba completa, incluida la creación de los registros y las aserciones; no es una medición exclusiva del filtro.

## Límites de la evidencia

- Las pruebas funcionales automatizadas validan la lógica, no sustituyen una prueba de usabilidad con personas reales.
- La revisión de seguridad es de alcance estático y local. No equivale a una auditoría de una aplicación con servidor.
- El prototipo no usa red, cuentas ni base de datos remota, por lo que no se probaron autenticación, cifrado en tránsito ni carga concurrente.