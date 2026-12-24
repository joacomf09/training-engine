# FORZA · Reglas de interfaz (obligatorias)

Este documento es para cualquier persona o agente que agregue o cambie pantallas. Si una regla choca con un pedido, se pregunta antes de romperla.

## Patrones prohibidos
- Tarjetas por defecto. `.card` es una **sección abierta**: sin fondo, con filete arriba. No crear cajas con borde para agrupar.
- Contenedores dentro de contenedores, y cuadrículas automáticas de tres tarjetas iguales con métricas. En su lugar, `.stats` (abierta) o `.metricline`.
- Bordes alrededor de cada elemento, sombras decorativas, brillos, glassmorphism y gradientes decorativos.
- Píldoras (`.pill`) como decoración. Se usan solo para un estado puntual (por ejemplo «propio» o «Molestias»).
- Emojis o caracteres como íconos funcionales. Se usa `ICON` (SVG).
- Botones de inicio duplicados en Hoy: el único es `#cta`.
- Información administrativa en encabezados (conteos de revisión, fuentes internas). El estado editorial va dentro de cada ficha y en Ajustes › Acerca de FORZA.
- Estados vacíos llenos de ceros, guiones o tarjetas vacías.
- Elementos que parecen funcionar pero no hacen nada.

## Uso del verde (`--accent`)
Se usa solo para:
- la acción principal;
- la serie activa;
- el temporizador;
- el progreso completado;
- un récord;
- la recomendación de progresión;
- un indicador mínimo de selección (ícono de la pestaña activa, punto del calendario).

No se usa para:
- filtros, pestañas o controles segmentados (ahí la selección es `--ink` o `--surface-3`);
- botones secundarios;
- fondos grandes.

## Tarjetas
Solo `.feature` (fondo `--surface`, radio de 16 px) y únicamente para:
- el entrenamiento pendiente;
- un récord;
- el descanso;
- los paneles de filtros;
- un aviso que requiere acción.

## Listas
- Filas abiertas con filete inferior (`.item`, `.exrow`, `.plan .it`).
- Cada fila: nombre (17 px), dato secundario (14 px) y, si existe, la última carga real.
- Nunca se muestran valores de ejemplo como si fueran datos.

## Microcopy
- Español con voseo, breve, deportivo y directo. Sin textos de documentación técnica en pantalla. Las explicaciones largas van en `<details>` («Cómo se cuentan»).
- Equivalencias fijadas:

| Antes | Ahora |
|---|---|
| «Falta historial» | «Tu punto de partida» |
| «Quedó una sesión abierta…» | «Entrenamiento pendiente» |
| «Seguir en ella» | «Continuar» |
| «Preparar entrenamiento» | «Editar sesión» |
| «Natación y actividad complementaria» | «Otras actividades» |
| «Último entrenamiento por músculo» | «Último entrenamiento» |
| «Sin actividad de fuerza esta semana» | «Todavía no entrenaste esta semana.» |

- Las advertencias de almacenamiento local, respaldo y privacidad no se ocultan nunca. Se escriben de forma breve y con una acción.
- Nada se atribuye a Cayo sin una fuente documentada. Las fichas pendientes de revisión no se presentan como validadas.

## Interacción
- El registro de una serie tiene, como máximo, un toque entre «Guardar» y el inicio del descanso. El RIR nunca es obligatorio.
- Todo gesto (arrastrar, deslizar) tiene una alternativa con botones.
- El buscador redibuja solo la lista (`#exlist-*`). Nunca se vuelve a dibujar la pantalla entera mientras se escribe, ni al salir del campo.
- El temporizador actualiza solo sus nodos (`tick`). Nunca dispara `render()` por segundo y se calcula con el reloj real (`TM.end − Date.now()`).
- Las acciones destructivas piden doble toque (`armed`) y quedan separadas del resto.

## Mobile first
- Se prueba a 320, 375, 390, 393, 402, 414, 430, 440, 768, 1024 y 1440 px (`tests/e2e/redesign.mjs`).
- Sin desplazamiento horizontal. Solo `.hscroll`, `.daychips` y `.toggle` se desplazan a propósito.
- `safe-area` arriba, abajo y a los lados. La barra inferior no tapa contenido: `body` reserva el espacio.
- Campos numéricos con `inputmode` adecuado y 16 px o más.
- Contenido con un ancho máximo de 600 px: en tablet y escritorio no se estira.

## Antes de publicar un cambio de interfaz
1. `node` con todas las suites `*.test.mjs`.
2. Las pruebas de `tests/e2e/` en Chromium simulado.
3. Capturas con `tests/e2e/shots.mjs` y revisión con las preguntas del QA (`docs/FORZA_QA_REPORT.md`).
4. No decir «probado en iPhone» si solo se probó en emulación.
