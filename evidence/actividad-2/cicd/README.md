# Evidencia CI y cierre local · Actividad 2

**PASS local y REN-01 PASS; verificación independiente técnica PASS.** No se ejecutó GitHub Actions ni se autorizó publicar. Guía publicable para el estudiante: `docs/actividad-2-cicd.md`. T1–T4 concluidas en el alcance local; no hay implementación pendiente.

## Resultados directos del padre

- `PULSOMX_BROWSER_CHANNEL=chrome node scripts/ci/local-proof.mjs`: exit 0, aproximadamente 51 s; copia nueva de **89 archivos permitidos**, no checkout real de Git. `npm ci` real sin copiar/enlazar `node_modules`.
- Backend 244 + 12 originales = **256**; frontend **19**; Docker **10**; CI **11**; unidades de rendimiento **8**, todas aprobadas. Chrome local 158.0.8127.37 con sandbox; la etiqueta `browser-install` es una sonda local, no instalación de Chromium Linux.
- Build real, SQL/Argon2 nativos, UID 1000, permisos privados, Compose saludable, HTTP con cuentas sintéticas, artefactos y limpieza propia aprobados. Contenedor manual 3001 y volúmenes anteriores intactos. Solo se limpian recursos runtime nuevos con etiquetas comprobadas; no se asume eliminación de imágenes/caché global ni de la etiqueta de build local.
- REN-01 posterior y sin build concurrente: 1000 reportes, 20 login, 100 lecturas/10 clientes/limit50, p95 login **17.690625 ms ≤1000**, consultas **43.039084 ms ≤500**, cero errores/429, cuotas intactas, mismo PID/DB y limpieza confirmada. Resumen publicable: `evidence/actividad-2/rendimiento/README.md`.

## Coordenadas LOCAL-only, fuera de los 89 archivos

- `runs/local-yeFQVV/proof.json` y `results/runtime.json`: prueba directa; cada check tiene salida 0.
- `runs/local-yeFQVV/.cache/delivery/image.json` y `image.tar`: archivo de imagen LOCAL en caché ignorada; SHA-256 `06a8af32c61481fd14f27936ba0d30b9b87bffc672c0eb7c4ca66a4e94c61371`. Imagen `sha256:de3f4ce8fadfcf892ea130b75f09941912c09867a294f370844890610ddf4706`; OCI linux/arm64, no DB/secreto de ejecución. Ningún artefacto se subió remotamente.
- `evidence/actividad-2/rendimiento/runs/real-WxnmbO/result.json`: raw real inmutable; `status.json` allí es resumen derivado PASS, no nueva ejecución.
- `verificacion-recibida.md`: verificador `mx23soc7-o-1cab`, PASS técnico, 19 enfocadas + 3 probes propios no adoptados. No repitió build/Docker/benchmark.
- `verificacion-final.md`: síntesis documental y comprobaciones de cierre sin repetir suites ni cargas.
- `runs/unit-red.json` → `unit-green.json`: CI cinco fallos RED → once GREEN. Rendimiento conserva siete fallos RED → ocho GREEN en sus registros originales. No se reescribe esa cronología como REFACTOR.

## Preservación y publicación

Los **4109 archivos protegidos** permanecen sin cambios. El aparente mismatch de `runs/preservation-check.json` quedó explicado: `preservation.json` tiene SHA de archivo `86e7a572381b55302a6f544213697c6c96a95f9d5e190fee361524045059e25f` incluido su salto de línea final; el payload sin ese salto tiene SHA `4131317cad980ffc272ce519a4c0828640e825b45c49f27a9e1121e27373c990`. Inventario y registro histórico permanecen inmutables, sin corrupción.

La propuesta LOCAL está en `publication/manifest.json` (89 rutas/bytes/SHA/estado/motivo), `publication/review.md` y `publication/commands.txt` (git add literal completo, commit y push **NO ejecutados**). Se regenera con `node scripts/ci/publication-proposal.mjs` tras el último cambio de documentos incluidos. Los doce fixtures obligatorios están dentro de los 89; no se publican todos los archivos pendientes ni todos los archivos históricos. Bases, secretos, logs crudos, capturas, cachés, tar, inventario, ODD y estos registros locales quedan fuera. Los enlaces históricos de guías anteriores pueden permanecer solo localmente.

**Aprobar cada archivo acumulado backend/UI/Docker/configuración/docs antes de cualquier comando Git de publicación.** El detector es limitado, no un certificado de seguridad. Artefactos futuros: solo checks/runtime de esquema cerrado y archivo de imagen comprobado, separados, siete días, sin uploads ante fallos relevantes.

Límites: Actions remoto/Ubuntu/Chromium/runtime de acciones no ejecutados; `actionlint` y parser YAML completo no disponibles (solo comprobaciones estructurales); imagen física local ARM64, no prueba AMD64; REN-01 académico HTTP loopback, no producción. Tras aprobación y push autorizado, consultar GitHub → Actions → **PulsoMX CI and simulated delivery**. Este cierre se detiene antes de commit/push/merge/despliegue público.
