# FORZA 1.0.0 · Informe de QA

**Entorno:** Linux, Node 22 y Chromium (Playwright) en modo móvil **simulado**. **No se probó en un iPhone físico.** Todos los datos son sintéticos y se usaron en contextos de navegador aislados. Ningún perfil real se tocó.

## Suites ejecutadas
| Suite | Resultado |
|---|---|
| `barra`, `body`, `cloud`, `engine`, `layout`, `lookup`, `mobile`, `profiles`, `regression`, `routines`, `sw` (`*.test.mjs`) | 11/11 OK |
| `supabase/rls.test.mjs` (PGlite) | OK |
| `tests/e2e/session.mjs`: sesión completa, recarga, sin red, respaldo e importación | OK |
| `tests/e2e/concurrency.mjs`: dos pestañas | OK |
| `tests/e2e/rutinas.mjs`: rutinas, biblioteca, fichas, wger simulado, sin red | OK |
| `tests/e2e/cloud.mjs`: dos cuentas con nube simulada | OK (una corrida falló por tiempo de espera; se agregó una espera explícita y pasó tres veces seguidas) |
| `tests/e2e/p19.mjs`: cierre, decisión de rutina, cargas serie por serie | OK |
| `tests/e2e/redesign.mjs`: rediseño, 11 anchos | OK |
| `tests/e2e/update.mjs`: 0.9.2 → 1.0.0 en el mismo origen con datos ficticios | OK (eventos intactos, sesión abierta conservada) |

## Lista obligatoria (50 puntos)
Las fórmulas son las mismas antes y después: `engine.js`, `routines.js` y `library.js` no cambiaron en la lógica. Las mismas suites de motor pasan con los mismos datos.

| # | Punto | Estado | Cubierto por |
|---|---|---|---|
| 01 | Apertura | OK | redesign |
| 02 | Datos anteriores | OK | update, session |
| 03 | Navegación | OK | redesign |
| 04 | Inicio de entrenamiento | OK | redesign, session |
| 05 | Sesión pendiente | OK | session (reabrir), p19 |
| 06 | Registro de serie | OK | session, redesign |
| 07 | Sin RIR | OK | redesign, regression |
| 08 | Peso | OK | session |
| 09 | Repeticiones | OK | session |
| 10 | Edición de serie anterior | OK | session, regression |
| 11 | Temporizador | OK | session, redesign |
| 12 | Segundo plano | OK, simulado con `visibilitychange` | redesign |
| 13 | Recuperación del temporizador tras recargar | OK, con reloj real (±1,5 s) | redesign |
| 14 | Fin del descanso | OK | regression, layout |
| 15 | Serie adicional | OK | regression |
| 16 | Siguiente ejercicio | OK | regression |
| 17 | Reordenar arrastrando | OK por lógica | layout; arrastre táctil real pendiente en iPhone |
| 18 | Deslizar para omitir | OK por lógica, con alternativa sin gesto | layout, p19; deslizamiento real pendiente |
| 19 | Agregar ejercicio | OK | redesign (desde la biblioteca), session (desde «Agregar») |
| 20 | Búsqueda | OK | redesign |
| 21 | Español e inglés, sin tildes | OK | redesign |
| 22 | Filtro muscular | OK | redesign |
| 23 | Filtro de equipamiento | OK | redesign |
| 24 | Favoritos (y tras recargar) | OK | redesign |
| 25 | kg/lb | OK | engine |
| 26 | Peso de barra | OK | barra |
| 27 | Discos | OK | barra |
| 28 | Superserie de pantorrillas | OK | regression |
| 29 | Pantorrillas independientes | OK | regression |
| 30 | Finalización | OK | p19 |
| 31 | Resumen final | OK | p19 |
| 32 | Guardado de cambios | OK | p19, regression |
| 33 | Historial | OK | session |
| 34 | Progresión de cargas | OK | engine, regression |
| 35 | Récords | OK | engine |
| 36 | Mapa muscular | OK | body, capturas |
| 37 | Semana | OK | mobile, capturas |
| 38 | Progreso | OK | mobile, capturas |
| 39 | Natación | OK | mobile, engine |
| 40 | Exportar respaldo | OK | session, rutinas |
| 41 | Restaurar (entorno de prueba) | OK | session, cloud |
| 42 | Sin conexión | OK | rutinas, session |
| 43 | Recarga | OK | redesign, session |
| 44 | Compatibilidad con datos anteriores | OK | update |
| 45 | Sin ejercicios duplicados | OK | redesign (Hoy), routines |
| 46 | Catálogo de Cayo íntegro | OK: 125 antes y 125 después | redesign |
| 47 | Mismos identificadores y orden | OK | redesign, con el catálogo exportado antes del cambio |
| 48 | Sin errores de consola | OK | redesign, shots (`errs: []`) |
| 49 | Sin desbordes en 320–1440 px (Hoy, Semana, Progreso, Cuerpo, Ajustes, Biblioteca) | OK | redesign |
| 50 | Actualización de la PWA (caché v19, `version.json` 1.0.0) | OK | sw, update; la instalación real en iPhone queda pendiente |

## Validación del catálogo de Cayo
- 125 ejercicios en `CATALOG`: 56 de la base y 69 agregados en 0.9.2.
- Mismos identificadores en el mismo orden que antes del rediseño (`/tmp` exportó el catálogo antes de cambiar nada y `redesign.mjs` lo compara).
- La búsqueda de los nombres de los PDF sigue cubierta por `routines.test.mjs`.

## Incidencias encontradas y resueltas durante el rediseño
1. La regla global de 16 px tapaba los números grandes del registro (problema de especificidad). Se reordenó y los campos de peso y reps volvieron a 40–60 px.
2. Al salir del buscador, el evento `change` redibujaba la lista y el primer toque sobre un resultado se perdía. Ahora no redibuja si el valor no cambió.
3. Con una sesión en curso no se podía abrir «Editar sesión». Se restituyó como «Preparar otra sesión», igual que en 0.9.x.
4. El aviso «Serie guardada» blanco tapaba contenido. Ahora es grafito con la acción en verde.

## Revisión visual (capturas en `docs/capturas/1.0/`, antes y después a 390 px)
- Hay una sola acción principal por pantalla.
- El verde se limita a esa acción, la serie activa, el descanso, el progreso y el récord.
- Se quitaron los bordes de caja y las sombras.
- La lista de Hoy no repite ejercicios.
- La biblioteca ya no muestra texto administrativo.
- Los estados vacíos tienen un mensaje y una acción, sin ceros de relleno.
- Nota: la captura «antes» de `05-sesion` muestra una sesión libre, por un error del guion de capturas de esa corrida. La comparación de sesión del día está en `15-sesion-dia` (solo después) y en `06`/`07`.

## Pendiente (no se pudo ejecutar acá)
- iPhone físico:
  - Dynamic Island y safe areas reales;
  - teclado numérico de iOS sobre los campos;
  - arrastre y deslizamiento táctil;
  - PWA instalada;
  - bloqueo de pantalla con el descanso en curso.
- VoiceOver real. Se revisaron etiquetas, `aria-pressed` y `aria-label`, pero no con un lector de pantalla.
- Medición de contraste con una herramienta. Los valores se calcularon a mano para los tokens principales.
