# Propuesta de cierre 1.0.0 · Solo revisión

**Nada de lo siguiente se ejecutó. No es autorización para Git ni despliegue.** Versión académica privada, no producción. Las regresiones locales están aprobadas; el estudiante decide tras la lectura y control documental final del padre (ver [verificación final](verificacion-final.md)). Detenerse ante cualquier fallo o falta de aprobación. Rama prevista: `actividad-2-seguridad-devops`. Sin merge.

## 1. Decidir metadatos por separado

`package.json` y `package-lock.json` permanecen en **0.1.0**. Aprobar la propuesta documental o una etiqueta no cambia esos archivos. Solo si el estudiante autoriza explícitamente también el cambio de metadatos, podría ejecutar en el futuro:

```bash
npm version 1.0.0 --no-git-tag-version --ignore-scripts
```

Eso solo actualizaría metadatos, sin crear commit/etiqueta ni certificar producción. Exige revisar manualmente el diff de ambos archivos y volver a validar antes de agregarlos. **No ejecutarlo ahora.** No hay aprobación implícita para dependencias o scripts de ciclo de vida.

## 2. Revisar y seleccionar archivos exactos

Primero confirmar rama, revisar el diff y aprobar **cada ruta**. La lista curada siguiente contiene **21 rutas exactas**, candidatas únicamente después del control final de privacidad del padre; no incluye toda la carpeta de evidencia. Las 19 rutas preliminares fueron revisadas; se añaden exclusivamente los dos informes de verificación. Los documentos actualizados y esos informes requieren la lectura final del padre. Los PNG contienen solo datos sintéticos según T1.

```bash
git branch --show-current
git diff --check
git diff -- css/styles.css tests/frontend/browser.test.mjs README.md
# SOLO tras aprobación explícita de todas las rutas siguientes:
git add -- \
  css/styles.css \
  tests/frontend/browser.test.mjs \
  README.md \
  CHANGELOG.md \
  docs/actividad-2-lanzamiento-mantenimiento.md \
  evidence/actividad-2/lanzamiento/propuesta-version.md \
  evidence/actividad-2/lanzamiento/verificacion-final.md \
  evidence/actividad-2/lanzamiento/verificacion-independiente.md \
  evidence/actividad-2/lanzamiento/incidencia.md \
  evidence/actividad-2/lanzamiento/red-result.json \
  evidence/actividad-2/lanzamiento/green-result.json \
  evidence/actividad-2/lanzamiento/mobile-before.json \
  evidence/actividad-2/lanzamiento/mobile-after.json \
  evidence/actividad-2/lanzamiento/differential.json \
  evidence/actividad-2/lanzamiento/visual.json \
  evidence/actividad-2/lanzamiento/mobile-before.png \
  evidence/actividad-2/lanzamiento/mobile-after.png \
  evidence/actividad-2/lanzamiento/mobile-after-focused.png \
  evidence/actividad-2/lanzamiento/mobile-before-after.png \
  evidence/actividad-2/lanzamiento/regression-screenshots/desktop-dark.png \
  evidence/actividad-2/lanzamiento/regression-screenshots/mobile-dark.png
git diff --cached --stat
git diff --cached
```

Solo si se autorizó y revisó el cambio opcional anterior, agregar **por separado** `git add -- package.json package-lock.json`. No usar `git add .`, `-A`, globs ni directorios completos. No incluir `odd/`, bases, secretos, logs crudos, inventarios/baselines, scripts temporales ni el historial de otras etapas. Los JSON propuestos son resultados mínimos, no dumps de entorno; revisar sus bytes antes de aprobarlos.

`differential.mjs` lee Git `97590d6` solo para un scratch aislado: **no se propone como test versionado** ni como dependencia de pruebas comprometidas. Los demás helpers locales, `verify-integrity.mjs`, `integrity-docs.json`, `docs-check.json`, `docs-check-final.json` y salidas locales quedan fuera de esta selección. La incidencia conserva referencias a la evidencia local detallada; publicar este subconjunto no hace disponibles esos helpers/logs ni todos los enlaces históricos. No regenerar históricos para resolverlo.

## 3. Commit y push futuros, nunca automáticos

Una vez que el padre confirme el cierre documental T3 y el estudiante autorice, si el índice contiene exclusivamente lo aprobado, propuesta Conventional Commit:

```bash
git commit -m "fix(ui): corrige desbordamiento móvil y documenta cierre académico"
git push origin actividad-2-seguridad-devops
```

Ejecutar solo estando en esa rama y con aprobación explícita del estudiante para ambos pasos. Revisar el índice antes del commit; no reutilizar una propuesta vieja con archivos adicionales. El push de rama permitirá una **nueva ejecución real de CI del nuevo SHA**. Su éxito debe observarse antes de proponer la etiqueta: no basta el antecedente [46319332941](https://github.com/DezartuR94/PulsoMX/actions/runs/46319332941) de `97590d6`.

## 4. Etiqueta anotada solo sobre el SHA nuevo aprobado

El estudiante debe fijar el SHA completo del **nuevo commit**, comprobar que su ejecución CI específica aprobó y autorizar expresamente etiqueta y push. Bloque siguiente deliberadamente incompleto: sin reemplazar el marcador y confirmar esas condiciones, falla cerrado. Nunca etiquetar `HEAD` por comodidad ni el commit histórico.

```bash
(
  set -eu
  SHA_APROBADO='REEMPLAZAR_POR_SHA_NUEVO_DE_40_HEX_TRAS_CI_Y_APROBACION'
  printf '%s\n' "$SHA_APROBADO" | grep -Eq '^[0-9a-f]{40}$' || exit 1
  test "$SHA_APROBADO" != '97590d662b54f6ceafb421bf796e90e49c8cca83' || exit 1
  test "$(git branch --show-current)" = 'actividad-2-seguridad-devops' || exit 1
  test "$(git rev-parse actividad-2-seguridad-devops)" = "$SHA_APROBADO" || exit 1
  git tag -a v1.0.0 "$SHA_APROBADO" -m "PulsoMX 1.0.0: cierre académico privado; no producción"
  git push origin refs/tags/v1.0.0
)
```

El bloque **no verifica CI por sí mismo**: ese requisito exige revisión humana previa del run y SHA exactos. Si ya existe `v1.0.0`, detenerse; no reemplazarla, no forzar y no usar `--tags`. La etiqueta no publica un servicio ni sustituye la decisión sobre metadatos. Sin nueva aprobación: conservar únicamente la propuesta y detenerse.
