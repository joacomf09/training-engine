# FORZA · Sistema de diseño (1.0)

**Dirección:** Premium Athletic Performance. El producto está pensado para alguien que entrena: lo usa con una mano, cansado y con poco tiempo entre series, en un gimnasio con luz cambiante.

**Única fuente de verdad:** el bloque `<style>` de `index.html`, sección «1. tokens». Ningún color, radio, espacio ni duración se escribe a mano fuera de esos tokens. La única excepción son las escalas del mapa muscular, que provienen del motor (`muscleRecency`).

## Paleta

| Token | Oscuro | Uso |
|---|---|---|
| `--bg` | `#0B0C0E` | Fondo (carbón, ~65 % de la pantalla) |
| `--bg-2` | `#111316` | Hojas inferiores |
| `--surface` | `#17191C` | Superficie: campos, controles segmentados, `.feature` |
| `--surface-2` | `#202328` | Botones secundarios, controles ± |
| `--surface-3` | `#292D32` | Selección en controles, avisos |
| `--line` / `--line-strong` | `#1F2226` / `#30343A` | Filetes separadores |
| `--ink` / `--sub` / `--mute` | `#F3F4F1` / `#A5AAB0` / `#8A9098` | Texto primario, secundario y terciario. `--mute` cumple AA (≈5,6:1) sobre `--bg` |
| `--accent` | `#C1FA32` | Verde FORZA, ~5 % de la pantalla (ver reglas) |
| `--accent-press` | `#A9DB27` | Estado presionado de la acción principal |
| `--ok` `--warn` `--bad` `--info` `--disabled` `--sore` `--gold` | — | Semánticos. Nunca son el único indicador: siempre van con texto o forma |

El modo claro (`data-theme=light` o `auto`) redefine los mismos tokens. En claro, `--hi` pasa a ser un verde oscuro (`#3D6B00`), porque el lima no alcanza contraste como texto sobre fondo blanco.

Los nombres anteriores (`--card`, `--card2`, `--soft`, `--soft2`, `--hi`, `--blue`) quedan como alias de compatibilidad, porque las vistas los usan en estilos en línea.

## Tipografía

Dos familias, ambas locales y con licencia OFL (`fonts/`):

- **Chakra Petch:** identidad, títulos en mayúsculas y cifras.
- **Inter:** texto funcional.

| Token | Tamaño | Uso |
|---|---|---|
| `--fs-timer` | 84–104 px | Descanso a pantalla completa |
| `--fs-weight` | 40–60 px | Peso y repeticiones en el registro |
| `--fs-title` / `.hero h1` | 32–48 px | Título de pantalla y del entrenamiento del día |
| `--fs-metric` | 28–36 px | Métricas abiertas (`.stat`, `.metric`) |
| `--fs-section` | 20 px | Títulos de sección (`h2`, `sectionHead`) |
| `--fs-ex` | 17 px | Nombres de ejercicio en listas |
| `--fs-body` / `--fs-sub` / `--fs-label` | 15 / 14 / 13 px | Texto, secundario y etiquetas |

- Todas las cifras usan `font-variant-numeric: tabular-nums` (clases `.num` y `.disp`, y también campos, tablas, temporizador y calendario), para que no salten al actualizarse.
- Las mayúsculas se reservan para la marca, los títulos de pantalla (`h1`) y las etiquetas (`.kicker`, `.lbl`).

## Espaciado y geometría

- **Espaciado:** escala de 4 px (`--s1` … `--s16`: 4, 8, 12, 16, 20, 24, 32, 40, 48, 64). Los márgenes laterales son de 16 px y respetan `safe-area`.
- **Densidad:** el registro de series es más denso (gaps de 8 px) que las pantallas de análisis (secciones separadas por 32 px).

| Token | Radio | Uso |
|---|---|---|
| `--r-row` | 0 | Filas de lista: separadas por filete, sin caja |
| `--r-input` | 8 px | Campos, chips, botones pequeños |
| `--r-btn2` | 10 px | Botones secundarios |
| `--r-btn` | 12 px | Acción principal |
| `--r-card` | 16 px | `.feature`, controles de peso y reps, descanso |
| `--r-sheet` | 24 px | Hojas inferiores |
| — | 50 % | Controles circulares (anillo del descanso) |

## Componentes (todos en `app.js`, sección «componentes»)

| Componente | Implementación |
|---|---|
| Íconos | `ICON` + `svgI()`: una familia, retícula de 24 px, trazo 1,75, extremos redondeados. Sin emojis |
| SectionHeader | `sectionHead(título, acción)` → `.secthead` |
| PrimaryAction | `.btn.primary`, y `#cta` fijo al alcance del pulgar en Hoy |
| SecondaryAction | `.btn` (relleno grafito), `.btn.ghost` (filete), `.textbtn` (solo texto) |
| IconButton | `.iconbtn` (44 × 44, `aria-label` obligatorio) |
| ExerciseRow | `.exrow` (biblioteca y «Agregar»), `.plan .it` (Hoy), `.item` (sesión) |
| ExerciseDetail | `sheetFicha()` |
| SetRow | `table.sets` (fila activa con filete verde a la izquierda) |
| WeightControl / RepetitionControl | `.vcard`, con campo numérico y botones ± (`.pm`) |
| RestTimer | `.rest`, `.ring` (panel), `#float` (flotante) y `#full` (pantalla completa) |
| ProgressIndicator | `.prog` (3 px) y `.vbar` (6 px, con marcas de rango) |
| MetricDisplay | `.stats/.stat` (abierta, con filetes) y `.metricline` (en línea) |
| MuscleMap | `muscleMap()` (`body.js`, recursos del Atlas) y `mapCard()` |
| BottomSheet | `#sheet .panel` |
| FilterPanel | `filterPanel()`: hoja `exFilters` en la biblioteca, panel en línea en «Agregar» |
| SegmentedControl | `.subtabs`, `.ranges`, `.seg` (RIR) |
| EmptyState | `emptyState(título, texto)`: mensaje breve y una acción real |
| Toast | `toast()` sobre `.toast` (grafito, la acción en verde) |
| BottomNavigation | `nav.tabs` |
| ConfirmationDialog | `armed()`: doble toque en el mismo botón |

## Movimiento

| Token | Duración | Uso |
|---|---|---|
| `--t-press` | 100 ms | Respuesta al toque (`scale(.98)`) |
| `--t-filter` | 150 ms | Filtros y selección |
| `--t-set` | 220 ms | Serie guardada, barra de progreso |
| `--t-expand` | 280 ms | Expansión |
| `--t-sheet` | 320 ms | Hoja inferior |
| — | 1,5 s | Fin del descanso («¡EMPIEZA YA!») |

- Curva: `--ease` (`cubic-bezier(.2,.7,.2,1)`).
- Solo se animan `transform` y `opacity`.
- `prefers-reduced-motion` y la preferencia «Reducir animaciones» (`body.still`) apagan todas las animaciones.

## Accesibilidad

- **Foco:** visible, con un contorno de 2 px en `--focus`.
- **Objetivos táctiles:** de 44 × 44 px o más. La prueba `tests/e2e/redesign.mjs` revisa los botones a 390 px.
- **Gestos:** todo lo que se hace con un gesto tiene alternativa sin gesto. El menú del asa ofrece «Subir», «Bajar» y «Omitir hoy».
- **Mapa muscular:** conserva una alternativa en lista («Lista») y un resumen para lectores de pantalla (`.srlist`).
- **Zoom:** no se desactiva. Los campos tienen 16 px o más, para que iOS no amplíe la página.
- **Estados:** nunca se comunican solo con el color. Van con texto («Completado», «En curso»), forma (punto o borde) o `aria-pressed`.

## Jerarquía visual

Cada pantalla tiene una acción principal (la única superficie verde grande), un título y secciones abiertas separadas por filetes. `.feature` es la única superficie elevada y se reserva para:

- un récord;
- el entrenamiento pendiente;
- los paneles de filtros;
- el descanso.
