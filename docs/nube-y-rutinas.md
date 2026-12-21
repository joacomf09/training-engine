# Nube y generador de rutinas (P-18 + paso 5)

Estado al 21 dic 2026 (versión 0.9.0 en `claude/nube`, sin activar).

## Ya integrado
- **Respaldo con todo P-18.** Cada copia (archivo o nube) lleva el registro completo de eventos, salvo las fotos en la nube: `TEMPLATE` (rutinas guardadas), `WEEK_PLAN` (plan semanal), `EXERCISE` (ejercicios propios y su ficha), `EX_PREF` (notas de técnica, `fichaReview`, descansos), `PREF` (preferencias) y las sesiones con su `split`/`templateId`.
- **Probado** en `tests/e2e/cloud.mjs` con Supabase simulado: la rutina, el plan y el ejercicio propio se suben, se restauran en otro teléfono idénticos y la rutina restaurada se puede empezar.
- **Sin pérdidas.** El generador, la biblioteca y las 56 fichas funcionan sin cuenta y sin conexión (precargados). La nube es opcional y no se toca para entrenar.

## Para después (no implementado: decisión pendiente)
Hoy la nube es **respaldo versionado**, no sincronización. Si se pide usar dos teléfonos a la vez:
1. Tabla `events (user_id, id, ts, type, payload)` con la misma RLS que `backups`: cada evento una vez, por `id`.
2. **Subir**: eventos locales cuyo `id` no esté en la nube (cursor por `seq`). **Bajar**: los que falten en el teléfono.
3. **Fusión**: unión por `id` de evento. El registro es solo de agregado, así que no hay pisadas de filas. Al insertar eventos remotos se les da `seq` local nuevo y conservan su `id` y su `ts`.
4. **Conflictos**: `TEMPLATE`, `WEEK_PLAN`, `EXERCISE`, `PREF` y `EX_PREF` se resuelven por "gana la última edición". Para que eso dependa de `ts` y no del orden de llegada, el replay de esos tipos tendría que ordenar por `ts`. **Es un cambio de motor: revisarlo con Codex antes de hacerlo.**
5. **Biblia 7–8**: fichas revisadas por Cayo compartidas en solo lectura (tabla `fichas` común) y rutinas que Cayo asigna a un alumno, con acceso revocable.

## Búsqueda automática de fichas
Ver `lookup.js` y la evaluación en el repo privado (`FORZA/research/`). Por ahora: wger, gratis y sin clave, como **propuesta** a revisar.
