# FORZA 1.0.0 · Rediseño integral (desde 0.9.2)

- **Punto de restauración:** la rama `respaldo/0.9.2-estable` apunta a `996fb08`, la 0.9.2 publicada. No se pudo crear la etiqueta `v0.9.2-estable` en GitHub (el proxy de esta sesión rechaza las etiquetas) y la rama la reemplaza.
- **Copia de referencia de los estilos anteriores:** `docs/referencia-0.9.2/estilos-0.9.2.css`.

## Cambios por pantalla
- **Sistema de diseño (`index.html`):** hoja de estilos reescrita en capas (tokens, base, tipografía, acciones, secciones y listas, pantallas, capas y anchos).
  - Paleta de carbón y grafito; el verde queda reservado.
  - Radios de 0, 8, 10, 12, 16 y 24 px, espaciado en base 4, movimiento con tokens.
  - `.card` pasó a ser una sección abierta con filete. `.feature` es la única superficie elevada.
  - Se quitaron las sombras, el desenfoque de la barra inferior y los gradientes de los gráficos (ahora el relleno es plano al 9 %).
- **Hoy:** tres niveles.
  1. Título, datos y «Editar sesión · Cambiar día»; el botón único «Empezar entrenamiento» queda fijo abajo.
  2. Mapa «Último entrenamiento» y una sola lista inteligente «Ejercicios de hoy»: objetivo o última carga real, prescripción y «fijo». Reemplaza a «Objetivos de hoy» y «Ejercicios recomendados», que repetían ejercicios.
  3. Semana compacta, último récord real (solo si existe) y accesos (Ejercicios, Otras actividades, Sesión libre, Respaldo).
  - «Entrenamiento pendiente» ofrece Continuar o Cerrarlo y nunca se cierra solo.
- **Biblioteca y «Agregar ejercicio»:** un mismo explorador.
  - Vistas Recientes, Favoritos, Por músculo y Todos.
  - Buscador visible que redibuja solo la lista y conserva el foco.
  - Filtros en un panel (hoja inferior en la biblioteca, en línea al agregar): músculo, equipamiento, solo disponibles en el gimnasio activo y archivados. Los filtros activos se ven compactos y se pueden quitar.
  - Filas abiertas con músculo, equipamiento y última carga real; favorito (estrella, guardado como `EX_PREF.fav` en el registro y en el respaldo); «En la sesión»; y «+» para sumar a la sesión abierta.
  - Se quitaron la palabra «Ficha» de cada fila y el conteo administrativo del encabezado, que ahora dice «125 ejercicios».
- **Semana:**
  - Métricas abiertas (entrenamientos, series duras, minutos activos).
  - Lista «Entrenamientos» con su estado.
  - Calendario con punto verde para completado, punto ámbar para en curso y borde para hoy, más una leyenda visual. Reemplaza el texto «Lima · completada…».
  - «Por músculo», con la explicación dentro de «Cómo se cuentan».
  - Otras actividades solo si hay datos.
  - Estado vacío: «Todavía no entrenaste esta semana.»
- **Progreso:**
  - Con un solo registro muestra «Tu punto de partida» (la carga real y la fecha) y «Repetí un ejercicio para ver tu evolución».
  - Explicaciones más cortas y lista «Sin avance».
  - Los récords personales se mudaron acá desde Hoy.
- **Ajustes:** lista agrupada (Perfil, Entrenamiento, Gimnasios y equipamiento, Apariencia y experiencia, Datos y respaldos) con navegación en profundidad, y «Acerca de FORZA» con la versión, la cantidad de ejercicios y las fichas revisadas.
- **Sesión y registro:**
  - Peso y repeticiones en 40–60 px, con controles de superficie y foco con anillo verde.
  - Fila activa de series con filete.
  - Superserie marcada con un filete a la izquierda, sin borde punteado.
  - Íconos SVG para pausa y reproducción.
  - «Omitir hoy» también en el menú del asa, sin gesto (ya estaba desde 0.9.0).
- **Descanso:**
  - Anillo más fino y cifras tabulares.
  - El flotante tiene un filete y ya no lleva sombra.
  - «¡EMPIEZA YA!» de 1,5 s, sin bloquear toques, con el bíceps FORZA.
  - El cálculo con reloj real no cambió.
- **Microcopy:** se aplicaron las equivalencias de `docs/FORZA_UI_RULES.md`.
- **Íconos:** una familia SVG (`ICON`, `svgI`). Se quitaron los caracteres usados como íconos (✕, ❚❚, ▶, ✎, ★ en títulos).

## Archivos modificados
- `index.html`: estilos.
- `app.js`: componentes, Hoy, explorador, Semana, Progreso, Ajustes, íconos y textos.
- `charts.js`: rellenos planos.
- `manifest.webmanifest`: color.
- `sw.js`: caché v19.
- `version.json` y `APP_VERSION`: 1.0.0.
- `mobile.test.mjs` y `tests/e2e/*`: selectores y textos nuevos.
- Nuevos:
  - `tests/e2e/redesign.mjs`
  - `tests/e2e/shots.mjs`
  - `docs/FORZA_*.md`
  - `docs/capturas/1.0/`
  - `AGENTS.md`
  - `CLAUDE.md`

## Decisiones de arquitectura
- Sin framework ni dependencias nuevas, y sin build: se mantiene la PWA ES-module.
- Los componentes se centralizaron dentro de `app.js`, en la sección «componentes», y no en un módulo nuevo. Cinco suites cargan `app.js` quitándole los `import` e inyectando módulos, y un módulo nuevo las rompería.
- Los nombres de variables CSS anteriores quedan como alias de los tokens nuevos, para no romper los estilos en línea de las vistas.
- El buscador redibuja solo `#exlist-*`, y un `change` con el mismo valor ya no redibuja. Así se corrigió que el primer toque en un resultado se perdiera después de escribir.

## Lo que no cambió
- El motor (`engine.js`), la progresión, la recuperación, el volumen, el registro de eventos, la persistencia, los perfiles y la nube (que sigue apagada).
- No hay eventos nuevos: el favorito usa `EX_PREF`, que ya existía.
- El catálogo tiene los mismos 125 ejercicios, con los mismos identificadores y en el mismo orden (verificado).

## Rendimiento
- El temporizador sigue actualizando solo sus nodos.
- La búsqueda ya no redibuja la pantalla entera.
- La hoja de estilos pasó de 29,6 KB a unos 33 KB, porque agrupa reglas que antes estaban dispersas y contradictorias.

## Limitaciones conocidas
- No se probó en un iPhone físico: Dynamic Island, teclado real de iOS y PWA instalada quedan pendientes.
- La miniatura anatómica por fila de la biblioteca no se hizo: no hay un recurso coherente por ejercicio y no se inventó uno.
- Explorar la biblioteca tocando el mapa no está implementado. El mapa abre el detalle del músculo, como antes, y la vista «Por músculo» cubre esa exploración.
- El filtro por gimnasio usa la lista «no disponible» de cada gimnasio. No hay más datos por gimnasio.
- Ajustes conserva el contenido interno de cada sección; solo cambió la navegación y el estilo.
- Los paneles de Cuerpo conservan su estructura con los estilos nuevos; no se rediseñó su contenido.
- El PR #10 (login) parte de 0.9.2. Para integrarlo hay que pasar por `main` 1.0.0 y subirlo a 1.0.1 con la caché v20.
