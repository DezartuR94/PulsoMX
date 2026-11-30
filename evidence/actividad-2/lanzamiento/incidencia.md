# MOB-01 · Retroalimentación simulada

Simulación académica con datos sintéticos, emulación móvil Chrome y ninguna persona/dispositivo físico participante. No es encuesta ni testimonio. Caso: título `T`×70, zona `Z`×50, categoría Alumbrado y descripción ficticia; límites públicos vigentes. Alta mediante formulario real, lectura de confirmación por API y SQLite/cuentas/contextos desechables de la fixture existente. Sin servicio o cuentas previas.

## Causa y corrección mínima

La primera hipótesis quedó respaldada: la zona sin espacios imponía un mínimo intrínseco a la tarjeta. Bastó **una línea** en `css/styles.css`:

```css
.report-meta span { overflow-wrap: anywhere; }
```

No fue necesario modificar mínimos de tarjeta/pista/header, ocultar overflow, truncar texto, alterar validadores, controles de seguridad ni introducir dependencias. No hubo refactor artificial. Regresión pública escrita y fallida antes de corregir CSS; GREEN carga la hoja real modificada, sin inyectar estilos.

| Medida CSS px | Antes | Después |
|---|---:|---:|
| Viewport configurado | 390×844 | 390×844 |
| clientWidth / visualViewport.width | 390 / 390 | 390 / 390 |
| Documento scrollWidth | 537 | 390 |
| Rejilla width / scrollWidth | 350 / 517 | 350 / 350 |
| Tarjeta width / right | 517.234375 / 537.234375 | 350 / 370 |
| Zona, ancho de caja / líneas | 467.234375 / 1 | 300 / 2 |

`isMobile:true`, `hasTouch:true`, touchPoints 1, tema claro. Antes innerWidth se amplió a 537 por desbordamiento; después 390. La prueba exige cadenas literales completas, tarjeta y cada línea de texto dentro del viewport, y ausencia de ocultamiento/recorte. Todos esos asserts pasan tras la corrección.

## Evidencia observada

- RED anterior: `node evidence/actividad-2/lanzamiento/run-red.mjs`, exit 1, 1 prueba ejecutada/fallida (7.34 s); **no se volvió a ejecutar**. Salidas/command hijo en `red.*` y `red-result.json`. Antes auténtico conservado: `mobile-before.png/json`.
- GREEN + PRESERVE: `node evidence/actividad-2/lanzamiento/run-green.mjs`, exit 0, **2 seleccionadas/2 aprobadas**, 7.03 s. Regresión nueva más caso existente normal escritorio/móvil/tema persistente/legacy. Comando hijo y salidas en `green-result.json` y `green.*`. No suite completa ni tests deshabilitados.
- Diferencial: `PULSOMX_BROWSER_CHANNEL=chrome node evidence/actividad-2/lanzamiento/differential.mjs`, exit 0. Copia temporal del CSS base975, hash igual al baseline; servido por ruta de origen exacto en navegador aislado. Variante actual carga CSS real. Misma fixture pública, nuevo contexto/DB por variante; temporal eliminado en finally. Geometría y textos normales idénticos en escritorio1280/móvil390 y claro/oscuro, sin errores JS/consola. Folio UUID aleatorio se excluye de comparación textual, no se modifica. Caso largo usa métricas originales RED/GREEN, diferencia esperada 537→390; no recrea antes. Detalle en `differential.json`.
- Visual: `PULSOMX_BROWSER_CHANNEL=chrome node evidence/actividad-2/lanzamiento/visual.mjs`, exit 0 tras corregir una aserción de alineación demasiado estricta (288.703125 frente a 289 px por redondeo móvil; primer fallo exit1 guardado en `visual-attempt1.*`). No fue fallo de la aplicación/CSS. El ajuste admite <1 px, conserva valor medido, sin alterar imagen.
- Comparativa: **`mobile-before-after.png`**, 840×1000. Canvas de Chrome existente, sin librerías nuevas. Dos originales completos 390×844 a escala1:1, sin recorte ni máscaras. Antes original; después suplementario `mobile-after-focused.png` capturado fresco con idéntico escenario, alineando tarjeta cerca de y289 mediante scroll únicamente. Cabecera sticky puede diferir por posición de scroll; se conserva, no se reconstruye. Se conserva también `mobile-after.png` original del GREEN, cuyo encuadre deja parte inferior fuera del viewport; métricas en `mobile-after.json` y `visual.json`. Folios aleatorios diferentes corresponden a fixtures independientes.
- Capturas de preservación en `regression-screenshots/`: único cambio al caso existente es destino de screenshots, alejándolo de históricos frontend. Assert originales intactos. Captura antes/después solo con flag explícito y rechaza sobrescribir una fase existente; ejecución ordinaria no genera esos PNG.

## Integridad, privacidad y alcance

Baseline original inmutable: 92 rastreados inventariados/91 hashes; `.npmrc` excluido sin leer. Los 25 hashes históricos y los 22 congelados previos se conservan; cambios esperados únicamente CSS/test. Comprobación final en `integrity-final.json` mediante `node evidence/actividad-2/lanzamiento/verify-integrity.mjs`; índice vacío y sin scratch/cachés nuevos. Primer inventario fallido de parte A quedó explicado en `part-a-reproduction.md`.

Las imágenes solo muestran reportes sintéticos, sin login/contraseñas, cookies, CSRF, headers ni contenidos de almacenamiento; salidas con prefijo privado del proyecto redactado. Las pruebas usan Chrome existente con sandbox y allowlist de red de la fixture. No se accede a DB privada/perfil personal ni se modifica seguridad. Sin commit/push/etiqueta/merge. Sin afirmación de nueva aprobación remota: CI46319332941 pertenece solo a975.

**Cobertura:** S2 completo para esta incidencia; S4 parcial (checks enfocados, diferencial e integridad; padre ejecutará suite completa y cierre); S5 parcial (evidencia preparada, guía/resumen global pendientes T2); restricciones S6 respetadas. Riesgo compartido: el selector aplica también en escritorio, cuyos casos normales claro/oscuro preservaron geometría; regresiones amplias aún responsabilidad del padre. No se inició otra fase.

## Key Learnings

1. Una zona válida sin espacios puede ampliar el mínimo intrínseco de una tarjeta grid/flex.
2. Envoltura local fue suficiente: no se necesitaron min-width ni recortes globales.
3. En móvil, innerWidth ampliado no debe ser el único umbral contra overflow.
4. El diferencial normal confirmó igualdad en ambas anchuras/temas; datos largos cambiaron solo como se esperaba.
5. Capturas auténticas y aisladas requieren preservar históricos y distinguir alineación de viewport de recorte de contenido.
