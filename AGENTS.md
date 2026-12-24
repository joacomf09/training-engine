# Instrucciones para agentes (Codex, Claude y otros)

Antes de cambiar la interfaz de FORZA, leé:
- `docs/FORZA_DESIGN_SYSTEM.md`: tokens, tipografía, componentes y movimiento. La única fuente de verdad visual es la sección «1. tokens» del `<style>` en `index.html`.
- `docs/FORZA_UI_RULES.md`: reglas obligatorias, patrones prohibidos, uso del verde y microcopy.
- `docs/FORZA_QA_REPORT.md`: cómo se verifica y qué no se pudo probar.

## Reglas mínimas
- No agregues tarjetas con borde, sombras, gradientes decorativos, emojis como íconos ni botones de inicio duplicados. Usá `ICON`, `sectionHead`, `emptyState`, `.feature` y las filas abiertas existentes.
- No cambies fórmulas deportivas, progresión, recuperación ni persistencia por motivos estéticos.
- El repositorio es público: ni datos personales ni credenciales. `main` está protegida: todo cambio entra por PR.
- Versión: `APP_VERSION` en `app.js` debe ser igual a `version.json`, y cada publicación sube la caché de `sw.js`.

## Antes de publicar
Corré todas las suites `node *.test.mjs` y las pruebas de `tests/e2e/` (incluida `redesign.mjs`). Una prueba en emulación no es una prueba en un iPhone físico: decilo así en el informe.
