// FORZA · preparar entrenamientos (P-18). Lógica pura, sin DOM: generador personalizado inspirado en SwimOS,
// divisiones (Full Body, Upper/Lower, Push/Pull/Legs), rutinas guardadas y planes semanales.
// No reemplaza la recomendación de Cayo (planDay): es un camino alternativo. Las sesiones usan el mismo registro.
import { REFERENCE, exInfo, allExercises, activeGym, exposures, MUSCLE_LABEL, weekStart, addDays, HINGE } from './engine.js';

// ---------- divisiones ----------
// Cada hueco pide un músculo principal y, opcionalmente, un tipo ('comp' multiarticular o 'iso' aislamiento).
// El orden importa: primero lo que más rinde, al final lo que se puede recortar si falta tiempo.
const S = (m, kind = null) => ({ m, kind });
export const SPLITS = {
  full:  { name: 'Full Body', zones: 'Todo el cuerpo en una sesión: piernas, empuje, tirón, hombros y brazos.', slots: [S('cuadriceps', 'comp'), S('espalda', 'comp'), S('pecho', 'comp'), S('isquios'), S('delt_lat', 'iso'), S('espalda', 'comp'), S('biceps', 'iso'), S('triceps', 'iso')] },
  upper: { name: 'Upper (torso)', zones: 'Pecho, espalda, hombros y brazos. Piernas descansan.', slots: [S('pecho', 'comp'), S('espalda', 'comp'), S('pecho', 'comp'), S('espalda', 'comp'), S('delt_lat', 'iso'), S('delt_post', 'iso'), S('biceps', 'iso'), S('triceps', 'iso')] },
  lower: { name: 'Lower (piernas)', zones: 'Cuádriceps, isquios, glúteos y gemelos.', slots: [S('cuadriceps', 'comp'), S('isquios', 'comp'), S('gluteos', 'comp'), S('cuadriceps', 'iso'), S('isquios', 'iso'), S('gemelos'), S('abdominales')] },
  push:  { name: 'Push (empuje)', zones: 'Pecho, hombros y tríceps: todo lo que empuja.', slots: [S('pecho', 'comp'), S('delt_ant', 'comp'), S('pecho', 'comp'), S('delt_lat', 'iso'), S('pecho', 'iso'), S('triceps', 'iso'), S('triceps', 'iso')] },
  pull:  { name: 'Pull (tirón)', zones: 'Espalda, deltoides posterior y bíceps: todo lo que tira.', slots: [S('espalda', 'comp'), S('espalda', 'comp'), S('espalda', 'comp'), S('delt_post', 'iso'), S('biceps', 'iso'), S('biceps', 'iso'), S('antebrazos')] },
  legs:  { name: 'Legs (piernas)', zones: 'Piernas completas y glúteos, con algo de core.', slots: [S('cuadriceps', 'comp'), S('isquios', 'comp'), S('cuadriceps', 'comp'), S('gluteos'), S('isquios', 'iso'), S('gemelos'), S('abdominales')] },
};
export const WEEK_SPLITS = {
  ppl: { name: 'Push / Pull / Legs', cycle: ['push', 'pull', 'legs'], how: 'Rota empuje, tirón y piernas. Con 6 días cada músculo se trabaja 2 veces por semana; con 3, una vez.', suggest: [1, 2, 3, 4, 5, 6] },
  ul:  { name: 'Upper / Lower', cycle: ['upper', 'lower'], how: 'Alterna torso y piernas. Con 4 días cada músculo se trabaja 2 veces por semana.', suggest: [1, 2, 4, 5] },
  fb:  { name: 'Full Body', cycle: ['full'], how: 'Todo el cuerpo cada sesión. Con 3 días alternos cada músculo se trabaja 3 veces por semana.', suggest: [1, 3, 5] },
};
export const GOALS = {
  hipertrofia: { name: 'Músculo (hipertrofia)', comp: [8, 10, 2], iso: [10, 12, 1] },
  fuerza:      { name: 'Fuerza', comp: [4, 6, 2], iso: [8, 10, 2] },
  resistencia: { name: 'Resistencia / tono', comp: [12, 15, 2], iso: [15, 20, 1] },
};
export const EQUIP_LABEL = { barra: 'Barra', smith: 'Smith', disco: 'Máquina con discos', mancuerna: 'Mancuernas', maquina: 'Máquina', polea: 'Polea', pc: 'Peso corporal' };

// Frecuencia y rango de cada ejercicio en las rutinas de Cayo: guía qué elegir primero.
const CAYO = {}, ANCHOR = new Set(REFERENCE.days.flatMap(d => d.anchors.map(a => a.ex)));
for (const d of REFERENCE.days) for (const it of [...d.anchors, ...d.pool]) {
  const c = CAYO[it.ex]; if (!c || (it.cayo || 0) > c.cayo) CAYO[it.ex] = { cayo: it.cayo || 0, lo: it.lo, hi: it.hi };
}

const primary = (x, m) => (x.muscles?.[m] || 0) >= 1;
function candidates(state, slot, opts, used) {
  const gym = activeGym(state); const off = new Set([...(gym.unavailable || []), ...(opts.busy || [])]);
  const equipOk = x => !opts.equip?.length || opts.equip.includes(x.equip);
  return allExercises(state)
    // add: ejercicios de Cayo sumados para agregar a mano; el generador sigue eligiendo de la base de siempre.
    .filter(x => !x.archived && !x.add && primary(x, slot.m) && !off.has(x.id) && !used.has(x.id) && equipOk(x))
    .map(x => {
      let score = (CAYO[x.id]?.cayo || 0) + (ANCHOR.has(x.id) ? 5 : 0) + Math.min(6, exposures(state, x.id).length);
      if (slot.kind && x.kind === slot.kind) score += 8;
      if (slot.kind && x.kind !== slot.kind) score -= 4;
      return { x, score };
    })
    .sort((a, b) => b.score - a.score || a.x.name.localeCompare(b.x.name, 'es'))
    .map(c => c.x);
}
function itemFor(state, x, goal, opts, why) {
  const g = GOALS[goal] || GOALS.hipertrofia; const k = x.kind === 'comp' ? 'comp' : 'iso';
  const [lo0, hi0, rir] = g[k];
  const cayo = goal === 'hipertrofia' ? CAYO[x.id] : null;
  const pri = (opts.priorities || []).some(m => primary(x, m));
  return { ex: x.id, sets: 3 + (pri ? 1 : 0), lo: cayo?.lo || lo0, hi: cayo?.hi || hi0, rir, rest: x.rest || (k === 'comp' ? state.settings.restComp : state.settings.restIso), why };
}

// Minutos estimados: aproximación en el primer multiarticular + por serie (trabajo + descanso) + cambio de ejercicio.
export function estimateMinutes(items, state) {
  let sec = 0;
  items.forEach((it, i) => {
    const x = exInfo(state, it.ex);
    if (i === 0 || (x.kind === 'comp' && i < 3)) sec += 120;
    const work = Math.round(((it.lo + it.hi) / 2) * 3.5 + 20);
    sec += it.sets * work + Math.max(0, it.sets - 1) * (it.rest || 90) + 60;
  });
  return Math.round(sec / 60);
}

// Genera una sesión editable para una división. opts: { minutes, goal, priorities[], equip[], busy[] }.
export function generateWorkout(state, split, opts = {}) {
  const sp = SPLITS[split]; if (!sp) throw new Error('División desconocida');
  const goal = opts.goal || 'hipertrofia'; const used = new Set(); const items = []; const warnings = [];
  const slots = [...sp.slots];
  for (const m of opts.priorities || []) if (!slots.some(s => s.m === m) && Object.values(SPLITS[split].slots).length) { /* prioridad fuera de la división: se avisa */ warnings.push(`${MUSCLE_LABEL[m] || m} no entra en ${sp.name}: elegí otra división para priorizarlo.`); }
  for (const slot of slots) {
    const [x] = candidates(state, slot, opts, used);
    if (!x) { warnings.push(`Sin ejercicio disponible para ${MUSCLE_LABEL[slot.m]} con el equipo elegido.`); continue; }
    used.add(x.id); if (HINGE.has(x.id)) for (const h of HINGE) used.add(h);
    items.push(itemFor(state, x, goal, opts, `${MUSCLE_LABEL[slot.m]}${slot.kind === 'comp' ? ' · multiarticular' : ''}`));
  }
  // Gemelos van en todas las divisiones de pierna: el recorte por tiempo no los quita.
  const fitted = fitToTime(state, items, opts.minutes, opts.priorities || [], LEG_SPLITS.includes(split) ? ['gemelos'] : []);
  if (fitted.cut) warnings.push(`Para entrar en ${opts.minutes} min se recortaron ${fitted.cut}.`);
  if (fitted.kept.length) warnings.push(`Se conservó el trabajo directo de ${fitted.kept.map(m => MUSCLE_LABEL[m] || m).join(', ')} por ser prioridad.`);
  for (const m of priorityGaps(state, fitted.items, opts.priorities || [])) if (slots.some(s => s.m === m)) warnings.push(`${MUSCLE_LABEL[m] || m} es prioridad pero no quedó ejercicio directo: agregalo.`);
  if (opts.minutes && estimateMinutes(fitted.items, state) > opts.minutes) warnings.push(`Aun recortada dura unos ${estimateMinutes(fitted.items, state)} min.`);
  return { split, name: sp.name, goal, items: fitted.items, minutes: estimateMinutes(fitted.items, state), warnings };
}
// Recorta para el tiempo: primero series de aislamiento, después de multiarticulares (mínimo 2 cada uno),
// y solo entonces quita ejercicios (mínimo 3), empezando por el final.
// Prioridades: nunca se quita el último ejercicio directo de un músculo prioritario. Si no entra sin sacrificarlo,
// no se quita y se avisa; la prioridad manda sobre el tiempo.
export function priorityCoverage(state, items, priorities = []) {
  return Object.fromEntries(priorities.map(m => [m, items.filter(it => (exInfo(state, it.ex).muscles[m] || 0) >= 1).length]));
}
export function priorityGaps(state, items, priorities = []) {
  return Object.entries(priorityCoverage(state, items, priorities)).filter(([, n]) => !n).map(([m]) => m);
}
export const LEG_SPLITS = ['lower', 'legs'];
export function fitToTime(state, items, minutes, priorities = [], protect = []) {
  if (!minutes) return { items, cut: '', kept: [] };
  let out = items.map(x => ({ ...x })); const cuts = []; const kept = new Set();
  const isPri = it => priorities.some(m => (exInfo(state, it.ex).muscles[m] || 0) >= 1);
  for (const comp of [false, true]) for (let i = out.length - 1; i >= 0 && estimateMinutes(out, state) > minutes; i--) {
    const it = out[i];
    if ((exInfo(state, it.ex).kind === 'comp') !== comp || it.sets <= 2) continue;
    if (isPri(it) && it.sets <= 3) continue; // la prioridad conserva su serie extra hasta el final
    it.sets--; cuts.push('series');
  }
  const lastDirect = (i) => priorities.filter(m => (exInfo(state, out[i].ex).muscles[m] || 0) >= 1 && out.filter(x => (exInfo(state, x.ex).muscles[m] || 0) >= 1).length === 1);
  while (out.length > 3 && estimateMinutes(out, state) > minutes) {
    let i = out.length - 1;
    const isProtected = j => protect.some(m => (exInfo(state, out[j].ex).muscles[m] || 0) >= 1);
    while (i >= 0 && (lastDirect(i).length || isProtected(i))) { lastDirect(i).forEach(m => kept.add(m)); i--; }
    if (i < 0) break;
    out.splice(i, 1); cuts.push('ejercicios');
  }
  const n = cuts.filter(c => c === 'ejercicios').length, s = cuts.filter(c => c === 'series').length;
  return { items: out, cut: [s && `${s} serie${s > 1 ? 's' : ''}`, n && `${n} ejercicio${n > 1 ? 's' : ''}`].filter(Boolean).join(' y '), kept: [...kept] };
}
// Cambia un solo ejercicio por la siguiente mejor opción para el mismo músculo, sin tocar el resto.
export function regenerateItem(state, items, index, opts = {}) {
  const cur = items[index]; if (!cur) return items;
  const x0 = exInfo(state, cur.ex);
  const m = Object.entries(x0.muscles).filter(([, w]) => w >= 1).map(([k]) => k)[0];
  const used = new Set(items.map(i => i.ex));
  const [x] = candidates(state, { m, kind: x0.kind }, opts, used);
  if (!x) return items;
  const out = items.map(i => ({ ...i }));
  out[index] = { ...out[index], ex: x.id, rest: x.rest || out[index].rest, why: cur.why };
  return out;
}

// ---------- plan semanal ----------
// Qué toca un día según el plan activo: la n-ésima sesión entrenable de la semana usa cycle[n % len].
export function planForDate(state, date) {
  const p = Object.values(state.weekPlans || {}).find(x => x.active && !x.archived); if (!p) return null;
  const dow = ((new Date(date + 'T12:00:00Z').getUTCDay() + 6) % 7) + 1; // 1 = lunes
  const days = [...p.days].sort((a, b) => a - b);
  const idx = days.indexOf(dow);
  const cycle = WEEK_SPLITS[p.split]?.cycle || [];
  const week = Math.floor((Date.parse(weekStart(date)) - Date.parse(weekStart(p.start || date))) / 6048e5);
  if (idx < 0) return { plan: p, rest: true, next: nextTraining(days, dow, cycle, week) };
  return { plan: p, split: cycle[(week * days.length + idx) % cycle.length], dow };
}
function nextTraining(days, dow, cycle, week) { const after = days.find(d => d > dow); return after ? { dow: after, split: cycle[(week * days.length + days.indexOf(after)) % cycle.length] } : { dow: days[0], split: cycle[((week + 1) * days.length) % cycle.length] }; }
export const DOW = ['', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
// Calendario de ejemplo de una semana para un plan.
export function weekPreview(split, days) {
  const cycle = WEEK_SPLITS[split]?.cycle || []; const ds = [...days].sort((a, b) => a - b);
  return [1, 2, 3, 4, 5, 6, 7].map(d => ({ dow: d, label: DOW[d], split: ds.includes(d) ? cycle[ds.indexOf(d) % cycle.length] : null }));
}

// Convierte una rutina guardada en el plan congelado de una sesión (copia: editarla hoy no cambia la plantilla).
// Dos sesiones se comparan solo si son equivalentes: mismo día de Cayo, misma rutina guardada,
// o (sin rutina guardada) misma división con los mismos ejercicios. Sesiones libres: no se comparan.
export function comparable(a, b) {
  if (!a || !b || a.id === b.id) return false;
  if (a.dayId || b.dayId) return !!a.dayId && a.dayId === b.dayId;
  // Misma rutina guardada Y mismos ejercicios efectivos (sin los omitidos, con los agregados):
  // una rutina editada o una sesión muy cambiada no se compara con la versión anterior.
  if (a.templateId || b.templateId) return !!a.templateId && a.templateId === b.templateId && sameExercises(a, b);
  if (!a.split || a.split !== b.split) return false;
  return sameExercises(a, b);
}
export function effectiveExercises(s) {
  const omitted = new Set(s?.layout?.omitted || []);
  const base = (s?.plan || []).map((it, i) => omitted.has('i' + i) ? null : it.ex).filter(Boolean);
  const extras = (s?.layout?.extras || []).filter(x => !omitted.has(x.slot)).map(x => x.ex);
  return [...new Set([...base, ...extras])].sort();
}
const sameExercises = (a, b) => { const x = effectiveExercises(a).join(), y = effectiveExercises(b).join(); return !!x && x === y; };

// Límites de una rutina editada a mano (los mismos que acepta el temporizador).
export const ITEM_LIMITS = { sets: [1, 10], lo: [1, 50], hi: [1, 50], rir: [0, 4], rest: [15, 900] };
export function validateItem(it) {
  const errors = [], L = ITEM_LIMITS;
  for (const k of Object.keys(L)) { const v = it[k]; if (!Number.isFinite(v) || !Number.isInteger(v) || v < L[k][0] || v > L[k][1]) errors.push(k); }
  if (!errors.includes('lo') && !errors.includes('hi') && it.hi < it.lo) errors.push('hi');
  return errors;
}
export function toSessionPlan(items, name) {
  return items.map(it => ({ ex: it.ex, sets: it.sets, lo: it.lo, hi: it.hi, rir: it.rir, rest: it.rest, note: it.note || '', why: it.why || name }));
}

// ---------- P-19 · cambios de la sesión frente al plan ----------
// finalItems: ítems de la sesión en su orden final, con { slot, ex (el ejecutado), omitted, free }.
// Solo lo omitido a propósito se quita; lo que quedó sin hacer por tiempo sigue en la rutina.
export function sessionDiff(plan, finalItems) {
  const orig = (plan || []).map((it, i) => ({ ...it, slot: 'i' + i }));
  const kept = finalItems.filter(it => !it.omitted);
  const origSlots = orig.map(o => o.slot);
  const finalOrig = kept.filter(it => origSlots.includes(it.slot)).map(it => it.slot);
  const expected = origSlots.filter(s => finalOrig.includes(s));
  const order = finalOrig.join() !== expected.join();
  const omitted = finalItems.filter(it => it.omitted && origSlots.includes(it.slot)).map(it => orig.find(o => o.slot === it.slot).ex);
  const added = kept.filter(it => !origSlots.includes(it.slot)).map(it => it.ex);
  const swaps = kept.filter(it => origSlots.includes(it.slot)).map(it => ({ from: orig.find(o => o.slot === it.slot).ex, to: it.ex })).filter(x => x.from !== x.to);
  return { order, omitted, added, swaps, changed: order || !!omitted.length || !!added.length || !!swaps.length };
}
// Guarda la prescripción BASE (sin descarga ni ajuste de RIR de la semana). Sesiones viejas sin base:
// si eran de descarga, se toma la prescripción de referencia (refItem) en lugar de la reducida.
export function itemsFromSession(finalItems, { deload = false, refItem = () => null } = {}) {
  return finalItems.filter(it => !it.omitted).map(it => {
    const ref = it.baseSets == null && (deload || it.deload) ? refItem(it.ex) : null;
    const sets = it.baseSets ?? ref?.sets ?? it.sets ?? 3, rir = it.baseRir ?? ref?.rir ?? ((deload || it.deload) ? 1 : it.rir) ?? 1;
    return { ex: it.ex, sets, lo: it.lo ?? 8, hi: it.hi ?? 12, rir, ...(it.rest ? { rest: it.rest } : {}), note: it.note || '' };
  });
}
