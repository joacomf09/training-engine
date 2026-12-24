# FORZA (training-engine)

> Diseño e interfaz: `docs/FORZA_DESIGN_SYSTEM.md` y `docs/FORZA_UI_RULES.md` (obligatorias). Agentes: `AGENTS.md`.

Registro de entrenamiento de pesas para el iPhone (PWA, sin servidor). Cuenta series duras por grupo muscular y semana, sugiere la carga de cada ejercicio por doble progresión, marca estancamientos y registra natación e InBody.

- Los datos viven solo en el teléfono (IndexedDB, log de eventos que no se editan). **Borrar el ícono borra los datos: respaldá desde Ajustes.**
- No se cargan rutinas: cada sesión se arma con una referencia de las rutinas del entrenador (2 ejercicios fijos por día + accesorios según el volumen semanal que falta).
- `engine.js` es el motor puro; pruebas con `node engine.test.mjs`.
- `body.js`: mapa muscular (formas del Atlas, 15 regiones). `charts.js`: gráficos SVG propios. `fonts/`: Chakra Petch e Inter (OFL) para funcionar sin conexión.
- Cambios y criterios de la 0.5.0: `docs/0.5.0-revision.md`.

## Publicar una versión
1. Subir `APP_VERSION` en `app.js` y `version.json` (iguales), y la caché en `sw.js`.
2. `node engine.test.mjs` y `cp app.js /tmp/x.mjs && node --check /tmp/x.mjs`.
3. Commit y push a `main`. GitHub Pages tarda ~10 min; después: Ajustes → Buscar actualización.
