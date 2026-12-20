# Arquitectura de FORZA

## Registro y recuperación

La interfaz de `app.js` registra eventos en IndexedDB. El motor puro de `engine.js` reconstruye el estado mediante `replay(events)`. Las correcciones se representan como eventos. Preservá el orden de la secuencia y verificá la restauración con datos sintéticos antes de cambiar el esquema.

| Contrato | Valor que debe conservarse |
|---|---|
| Origen y ruta | https://joacomf09.github.io/training-engine/ |
| IndexedDB | training-engine |
| Almacén y clave | events, seq |
| Identificador de respaldo | training-engine |
| Prefijo de localStorage | te. |
| Familia de caché | training-engine-vN |

El nombre visible es FORZA. Los identificadores históricos mantienen la continuidad de los datos. El respaldo se genera a partir de eventos. Las preferencias en `te.forza` requieren una migración pendiente. La copia por portapapeles excluye fotos.

## Interfaz

`mobile.js` incluye validaciones y comparaciones. `body.js` representa 15 regiones musculares con el atlas. `charts.js` genera gráficos SVG. Chakra Petch e Inter se sirven localmente desde `fonts/`.

## Actualizaciones

Para publicar una versión de aplicación, igualá APP_VERSION de app.js con version.json e incrementá el sufijo de caché en sw.js. Revisá la lista shell, applyUpdate() en app.js y sw.test.mjs al agregar recursos necesarios sin conexión. Comprobá instalación incompleta, recuperación y recarga offline. Abrí una PR siguiendo [AGENTS.md](AGENTS.md).
