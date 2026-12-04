# Operación Docker local: ensayo aislado antes de actualizar

**Ejecutado y aprobado localmente.** La operación única terminó con exit 0 en aproximadamente 59 s; una verificación independiente posterior confirmó servicio saludable, volumen y huellas preservados y recuperación sintética consistente. [Resumen sanitizado](../evidence/fase-2/docker-resumen.json) y [alcance de la revisión](../evidence/fase-2/verificacion-independiente.md). No es producción pública ni acredita una release futura.

## Ruta de revisión y ejecución única

**Procedimiento de la ejecución registrada, no instrucciones para repetirla.** Los helpers privados no forman parte de la entrega pública y sus marcadores exclusivos impiden volver a ejecutarlos. Para una operación futura, usar el [procedimiento de actualización/rollback del consolidado](fase-2-entrega-final.md#9-despliegue-respaldo-actualización-y-rollback) y una nueva ventana autorizada.

1. El padre leyó completos los helpers privados de despliegue y UI antes de ejecutarlos.
2. Confirmar el contexto Docker local Unix y el servicio manual detenido limpiamente (`Exited 0`). Debe existir exactamente un servicio `pulsomx` del proyecto `pulsomx-docker-local`, con volumen `pulsomx-docker-local_pulsomx-data`, usuario no root y publicación exclusiva `127.0.0.1:3001:3000`.
3. Confirmar Docker/Compose con `--wait`, Node, dependencias locales y navegador del launcher existente disponibles. No se instalan dependencias ni navegadores. El selector opcional existente `PULSOMX_BROWSER_CHANNEL=chrome` debe decidirse antes de ejecutar; no hay fallback. No deben existir overrides ambientales `DOCKER_HOST`, `DOCKER_CONTEXT`, `DOCKER_TLS_VERIFY` ni `DOCKER_CERT_PATH`.
4. Confirmar que no existen los marcadores `evidence/fase-2/private/deploy.once`, `evidence/fase-2/private/ui.once` ni las cuatro evidencias finales indicadas abajo. Son exclusivos: **no sobrescribir ni borrar para reintentar**.
5. Solo después de la lectura y autorización del padre, ejecutar una vez desde la raíz:

   ```sh
   python3 evidence/fase-2/private/deploy.py
   ```

El padre puede supervisar esa ejecución en segundo plano. El script es secuencial; el éxito exige salida 0 y `passed: true` en ambos JSON. No se debe ejecutar el helper UI por separado ni suministrarle cookies del servicio manual.

## Secuencia acotada y barrera de actualización

| Etapa | Operación y control |
|---|---|
| Contexto | Valida socket Unix local y fija ese endpoint para las siguientes llamadas. Rechaza overrides en lugar de adivinar. |
| Antes | Captura `Config.Env` únicamente en memoria. Valida secreto externo de al menos 32 bytes, origen local, DB, volumen, puertos y usuario. Huella mediante el ID de imagen anterior, contenedor efímero sin red, volumen estudiantil **solo lectura**, sin iniciar la aplicación. |
| Imagen candidata | Construye el Dockerfile actual, que incluye `js/report-age.mjs`, bajo etiqueta exclusiva. No reemplaza ni borra la imagen anterior. |
| Fixture | Crea tres volúmenes nuevos con etiqueta propietaria: fixture, respaldo y restauración. Reutiliza los permisos `/data` de la imagen. Publica solo loopback en puerto efímero elegido por el SO; una colisión aborta, no busca otro puerto. |
| Negocio sintético | Reutiliza `openDatabase` y `createUser`; credenciales aleatorias por stdin privado, nunca argumentos. Login ciudadano/administrador, creación y consulta; ciudadano recibe 403 al exportar/cambiar estado y conserva huella de negocio; administrador avanza estados reales y exporta. Compara objetos completos, incluyendo ID, estado y `createdAt`. |
| UI candidata | Navegador real contra HTTP de la candidata, sin respuestas simuladas. Sesión sintética en memoria, dos reportes, estados `Resuelto` y `En seguimiento`. Verifica “Registrado hoy” y “Hace 5 días” adelantando **solo el reloj del navegador**, sin editar fechas almacenadas. Comprueba ancho móvil y controles del rol. |
| Respaldo/restauración | Detiene la fixture y usa el API consistente `better-sqlite3.backup`, abriendo el origen solo lectura: fixture → respaldo nuevo → restauración nueva. Nunca copia DB, cuentas ni secretos estudiantiles. Huellas de negocio, esquema e integridad idénticas. No depende de asumir que `docker stop` garantiza un cierre SQLite limpio. |
| Reinicio/rollback | Arranca restauración con candidata y las mismas cookies/secreto sintéticos; verifica autenticación persistida y objetos exactos. Detiene, arranca el **ID anterior** en ese mismo volumen sintético; verifica salud, lecturas, estados y ausencia del módulo de antigüedad. Detiene y vuelve a candidata; verifica otra vez persistencia y huellas. No vuelve a iniciar sesión para ocultar pérdida de sesión. |
| Barrera | Revalida ID/contenedor detenido, entorno completo y huella del volumen manual. Solo si todo lo anterior pasó se permite su primer montaje de aplicación RW. |
| Actualización | Se conserva `compose.yaml` original, su cadencia de health check y el tag normal del servicio, apuntándolo a la imagen candidata ya validada; el ID anterior se retiene. Compose recibe el mismo secreto por entorno del proceso, nunca por argumentos ni archivos. Se verifica entorno, volumen y puerto 3001 idénticos después. Así un futuro arranque normal no vuelve accidentalmente a la imagen anterior. |
| Después | Comprueba servicio saludable, usuario no root, puertos/volumen y entorno idénticos; probe nativo existente; health HTTP; reportes sin autenticar 401; rutas privadas 404; SHA de módulos públicos igual al fuente. Huellas de negocio/esquema/integridad antes y después idénticas. Deja el servicio manual funcionando si pasa. |

La huella canónica sigue el antecedente `evidence/actividad-2/lanzamiento/publicacion-1.0.0/rebuild-local.py`: todas las filas de `users` y `reports` ordenadas por ID, SHA-256 por tabla, esquema de tablas/índices ordenado por nombre e `integrity_check`. Solo salen conteos y hashes, nunca filas, hashes de contraseña individuales ni sesiones.

## Evidencias exclusivas al ejecutar

- `evidence/fase-2/docker-resumen.json`: selección publicable sanitizada con estado, conteos y controles de conservación. El registro detallado `docker.json` permanece local, fuera de la publicación; no se reescribe ni se confunde con otra ejecución.
- `evidence/fase-2/ui.json`: comprobaciones de UI y condición explícita del reloj sintético.
- `evidence/fase-2/desktop.png` y `evidence/fase-2/mobile.png`: sección de reportes sintéticos servida por la candidata; sin login, credenciales ni datos estudiantiles.

Los marcadores privados son modo 600. No se generan logs crudos, trazas, exports descargados, archivos de entorno, respaldos en el host ni directorios temporales. Las cuatro evidencias son creación exclusiva; una ejecución fallida puede dejar evidencia parcial con `passed: false`. No presentarla como aprobación.

## Fallos, rollback y mantenimiento

No hay reintentos de operaciones, fallback de navegador ni recuperación automática. La pausa de ocho segundos observa una sola vez la salud de cada fixture; los health checks y la espera acotada de Compose son observación de disponibilidad, no repetición de escrituras de negocio.

Ante fallo, se informa solo la etapa acotada: nunca el mensaje crudo de Docker, inspect, HTTP o navegador. El `finally` detiene únicamente contenedores con la etiqueta propietaria generada en esa ejecución. Los efímeros usan `--rm`; **ningún volumen ni imagen se elimina**. El servicio manual jamás se detiene desde cleanup. Un timeout de CLI no garantiza cancelación del trabajo del daemon: el padre debe inspeccionar la etapa y el estado real antes de decidir otra acción.

Antes de `manual-update`, el servicio manual sigue detenido e intacto. Si falla durante/después de esa etapa, su estado puede ser parcial: no afirmar servicio saludable ni preservación aprobada. No intentar reparar ni reiniciar indiscriminadamente. El padre debe revisar el estado sin divulgar el entorno.

El rollback **ensayado** es exclusivamente sintético. Un rollback manual posterior requeriría una nueva autorización acotada: verificar compatibilidad y huellas, capturar nuevamente el secreto solo en memoria, seleccionar el `oldImageId` registrado y conservar volumen/puerto/entorno; arrancar con Compose y comprobar salud y preservación. No sustituir la DB estudiantil por la sintética ni restaurar un respaldo sobre ella. No ejecutar `down -v`, prune, borrado de volúmenes/imágenes ni el helper histórico.

## Verificación durante la preparación

Únicamente análisis estático, sin imports/ejecución del helper Python, sin pycache, Docker, HTTP ni acceso a bases privadas:

```sh
python3 -c "from pathlib import Path; compile(Path('evidence/fase-2/private/deploy.py').read_text(), 'deploy.py', 'exec')"
node --check evidence/fase-2/private/verify-ui.mjs
```

En la preparación inicial solo se comprobó sintaxis; no había un RED significativo para una instrucción operativa con efectos reales. Posteriormente el padre ejecutó la secuencia completa una sola vez y observó PASS en Docker, flujos, UI, restauración, rollback y preservación. El verificador independiente confirmó estado actual y huellas sin repetir la actualización. Sintaxis válida por sí sola nunca se presentó como prueba de funcionamiento.

## Key Learnings

- Preservar datos exige comparar todas las filas y el esquema, no solo contar reportes.
- El rollback y el respaldo se ensayan con datos ficticios, sin copiar el volumen estudiantil.
- Mantener una sesión tras restaurar prueba tanto persistencia como conservación del secreto sintético; no se necesita autenticar cuentas existentes.
- El helper preparado no es evidencia de ejecución: los JSON y las dos capturas solo acreditan las etapas observadas cuando el padre lo ejecute.
