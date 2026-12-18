// Training Engine — motor puro (sin DOM). Se prueba con: node engine.test.mjs
// Todo el estado sale de replay(events). Los eventos nunca se editan.

export const SCHEMA_VERSION = 1;

export const MUSCLES = [
  ['cuadriceps', 'Cuádriceps'], ['isquios', 'Isquios'], ['gluteos', 'Glúteos'], ['aductores', 'Aductores'],
  ['gemelos', 'Gemelos'], ['pecho', 'Pecho'], ['espalda', 'Espalda'], ['lumbares', 'Lumbares'],
  ['delt_ant', 'Deltoides anterior'], ['delt_lat', 'Deltoides lateral'], ['delt_post', 'Deltoides posterior'],
  ['biceps', 'Bíceps'], ['triceps', 'Tríceps'], ['antebrazos', 'Antebrazos'], ['abdominales', 'Abdominales'],
];
export const MUSCLE_LABEL = Object.fromEntries(MUSCLES);

// Rangos de series fraccionales por semana (D7). Editables desde Ajustes.
export const DEFAULT_SETTINGS = {
  rangeLow: 8, rangeWork: 10, rangeHigh: 20,
  hardRir: 3,           // D1: serie dura = RIR <= 3
  indirect: 0.5,        // D2: método fraccional
  phase: null, phaseFrom: null,
};

// unit: 'kg' | 'lb' (lb por lado) | 'placas' | 'pc' (peso corporal; carga = lastre)
// inc: incremento mínimo en esa unidad. kind: 'comp' | 'iso'
const E = (id, name, muscles, unit = 'kg', inc = 2.5, kind = 'iso') => ({ id, name, muscles, unit, inc, kind });
const ROW = { espalda: 1, biceps: 0.5, delt_post: 0.5 };
const PUSH = { pecho: 1, triceps: 0.5, delt_ant: 0.5 };
const OHP = { delt_ant: 1, delt_lat: 0.5, triceps: 0.5 };

export const CATALOG = [
  // Piernas
  E('sentadilla_libre', 'Sentadilla libre', { cuadriceps: 1, gluteos: 0.5, aductores: 0.5 }, 'kg', 2.5, 'comp'),
  E('sentadilla_smith', 'Sentadilla en Smith', { cuadriceps: 1, gluteos: 0.5, aductores: 0.5 }, 'kg', 2.5, 'comp'),
  E('hack', 'Sentadilla hack / péndulo', { cuadriceps: 1, gluteos: 0.5 }, 'kg', 5, 'comp'),
  E('prensa', 'Prensa', { cuadriceps: 1, gluteos: 0.5 }, 'kg', 5, 'comp'),
  E('prensa_1p', 'Prensa a 1 pierna', { cuadriceps: 1, gluteos: 0.5 }, 'kg', 5, 'comp'),
  E('estocadas', 'Estocadas / búlgaras', { cuadriceps: 1, gluteos: 1 }, 'kg', 2, 'comp'),
  E('extension', 'Extensión de cuádriceps', { cuadriceps: 1 }, 'kg', 2.5),
  E('curl_sentado', 'Curl de isquios sentado', { isquios: 1 }, 'kg', 2.5),
  E('curl_tumbado', 'Curl de isquios tumbado', { isquios: 1 }, 'kg', 2.5),
  E('peso_muerto', 'Peso muerto con barra', { gluteos: 1, isquios: 0.5, lumbares: 1, cuadriceps: 0.5 }, 'kg', 2.5, 'comp'),
  E('peso_muerto_sumo', 'Peso muerto sumo', { gluteos: 1, aductores: 1, isquios: 0.5, cuadriceps: 0.5 }, 'kg', 2.5, 'comp'),
  E('rdl', 'Peso muerto rumano', { isquios: 1, gluteos: 1, lumbares: 0.5 }, 'kg', 2.5, 'comp'),
  E('hip_thrust', 'Hip thrust', { gluteos: 1 }, 'kg', 5, 'comp'),
  E('abduccion', 'Máquina abducción', { gluteos: 1 }, 'kg', 2.5),
  E('aduccion', 'Máquina aducción', { aductores: 1 }, 'kg', 2.5),
  E('gemelos', 'Gemelos', { gemelos: 1 }, 'kg', 5),
  E('lumbares', 'Lumbares en máquina', { lumbares: 1 }, 'kg', 2.5),
  // Espalda
  E('dominadas', 'Dominadas', { espalda: 1, biceps: 0.5 }, 'pc', 2.5, 'comp'),
  E('jalon', 'Jalón al pecho', { espalda: 1, biceps: 0.5 }, 'kg', 2.5, 'comp'),
  E('remo_barra', 'Remo con barra', ROW, 'kg', 2.5, 'comp'),
  E('remo_mancuerna', 'Remo con mancuerna', ROW, 'kg', 2, 'comp'),
  E('remo_maquina', 'Remo en máquina', ROW, 'kg', 2.5, 'comp'),
  E('remo_maquina_1b', 'Remo en máquina a 1 brazo', ROW, 'kg', 2.5, 'comp'),
  E('facepull', 'Face pull', { delt_post: 1 }, 'kg', 2.5),
  E('delt_post', 'Deltoides posterior (máquina/polea)', { delt_post: 1 }, 'kg', 2.5),
  // Pecho
  E('press_banca', 'Press plano con barra', PUSH, 'kg', 2.5, 'comp'),
  E('press_banca_manc', 'Press plano con mancuernas', PUSH, 'kg', 2, 'comp'),
  E('press_inclinado_manc', 'Press inclinado con mancuernas', PUSH, 'kg', 2, 'comp'),
  E('press_inclinado_barra', 'Press inclinado con barra', PUSH, 'kg', 2.5, 'comp'),
  E('press_pecho_maquina', 'Press de pecho en máquina', PUSH, 'kg', 2.5, 'comp'),
  E('crossover_bajo', 'Crossover desde abajo', { pecho: 1 }, 'kg', 2.5),
  E('crossover_alto', 'Crossover desde arriba', { pecho: 1 }, 'kg', 2.5),
  E('vuelo_pecho', 'Vuelo de pecho (máquina/mancuernas)', { pecho: 1 }, 'kg', 2.5),
  E('dips', 'Dips (máquina)', { triceps: 1, pecho: 0.5, delt_ant: 0.5 }, 'kg', 2.5, 'comp'),
  // Hombros
  E('press_militar', 'Press militar con barra', OHP, 'kg', 2.5, 'comp'),
  E('press_hombros', 'Press de hombros (Smith/mancuernas/máquina)', OHP, 'kg', 2, 'comp'),
  E('vuelo_lateral', 'Vuelo lateral', { delt_lat: 1 }, 'kg', 1),
  E('elev_frontal', 'Elevación frontal', { delt_ant: 1 }, 'kg', 1),
  // Brazos
  E('biceps_alternado', 'Bíceps alternado', { biceps: 1, antebrazos: 0.5 }, 'kg', 2),
  E('martillo', 'Bíceps martillo', { biceps: 1, antebrazos: 0.5 }, 'kg', 2),
  E('biceps_barra', 'Bíceps con barra', { biceps: 1 }, 'kg', 2.5),
  E('biceps_polea', 'Bíceps en polea', { biceps: 1 }, 'kg', 2.5),
  E('biceps_polea_1b', 'Bíceps en polea a 1 brazo', { biceps: 1 }, 'kg', 2.5),
  E('biceps_scott', 'Bíceps en banco Scott', { biceps: 1 }, 'kg', 2.5),
  E('triceps_barra_z', 'Tríceps con barra Z', { triceps: 1 }, 'kg', 2.5),
  E('triceps_polea', 'Tríceps en polea', { triceps: 1 }, 'kg', 2.5),
  E('triceps_cuerda', 'Tríceps en polea con cuerda', { triceps: 1 }, 'kg', 2.5),
  E('triceps_polea_1b', 'Tríceps en polea a 1 brazo', { triceps: 1 }, 'kg', 2.5),
  E('patada_polea', 'Patada de tríceps en polea', { triceps: 1 }, 'kg', 2.5),
  E('triceps_manc', 'Tríceps con mancuernas', { triceps: 1 }, 'kg', 2),
  E('antebrazo_supino', 'Antebrazos supino', { antebrazos: 1 }, 'kg', 2),
  E('antebrazo_prono', 'Antebrazos prono', { antebrazos: 1 }, 'kg', 2),
  E('antebrazo_giro', 'Giro de antebrazos con barra', { antebrazos: 1 }, 'kg', 1),
  // Accesorios
  E('core', 'Core (triple set)', { abdominales: 1 }, 'pc', 0),
  E('rotadores', 'Rotadores de hombro', {}, 'kg', 0.5),
  E('iso_hombros', 'Isométrico de hombros', {}, 'pc', 0),
];
const CATALOG_BY_ID = Object.fromEntries(CATALOG.map(e => [e.id, e]));

export function exInfo(state, exId) {
  const base = CATALOG_BY_ID[exId] || state?.customEx?.[exId] || { id: exId, name: exId, muscles: {}, unit: 'kg', inc: 2.5, kind: 'iso' };
  return { ...base, ...(state?.exPrefs?.[exId] || {}) };
}
export function allExercises(state) {
  return [...CATALOG, ...Object.values(state?.customEx || {})].map(e => exInfo(state, e.id));
}

// ---------- referencia: las 19 rutinas de Cayo (may 2023 → ago 2026) ----------
// cayo = en cuántas de las 19 rutinas aparece el ejercicio. Rangos y drops: los de sus versiones más recientes.
// focus = series fraccionales objetivo por sesión (propuesta de la especificación: reparte más espalda,
// isquios y cuádriceps, menos brazos y antebrazos que la rutina de agosto 2026; hablarlo con Cayo).
const I = (ex, sets, lo, hi, cayo, extra = {}) => ({ ex, sets, lo, hi, rir: extra.drop ? 0 : 1, cayo, ...extra });
export const REFERENCE = {
  name: 'Referencia Cayo (19 rutinas, 2023–2026)',
  maxExercises: 8, maxSets: 24,
  days: [
    { id: 'd1', name: 'Cuádriceps', focus: { cuadriceps: 8, gluteos: 4, gemelos: 3 },
      anchors: [I('prensa', 3, 10, 12, 10), I('hip_thrust', 4, 6, 8, 13)],
      pool: [I('extension', 3, 10, 12, 10, { note: '3 s de pausa arriba' }), I('sentadilla_libre', 3, 8, 10, 11, { note: 'Si molesta la rodilla: hack o Smith' }), I('estocadas', 2, 8, 8, 13, { note: 'Por pierna' }), I('gemelos', 3, 10, 10, 14, { drop: 2 }), I('abduccion', 3, 12, 15, 10), I('hack', 3, 8, 10, 2)] },
    { id: 'd2', name: 'Espalda · Bíceps', focus: { espalda: 12, biceps: 4, delt_post: 2 },
      anchors: [I('jalon', 3, 8, 10, 12), I('remo_maquina', 3, 8, 10, 11)],
      pool: [I('dominadas', 3, null, null, 8, { amrap: true, rir: 0, note: 'Al fallo' }), I('remo_barra', 3, 8, 10, 5), I('remo_mancuerna', 3, 8, 10, 4, { note: 'Por brazo' }), I('biceps_polea', 3, 12, 15, 9), I('martillo', 3, 8, 10, 7), I('facepull', 3, 12, 15, 4)] },
    { id: 'd3', name: 'Pecho · Tríceps', focus: { pecho: 8, triceps: 4, delt_lat: 3 },
      anchors: [I('press_banca', 3, 6, 8, 10, { note: '+1 serie de calentamiento' }), I('press_inclinado_manc', 3, 8, 10, 12)],
      pool: [I('crossover_bajo', 3, 10, 12, 5), I('press_pecho_maquina', 3, 10, 12, 5), I('vuelo_pecho', 3, 12, 15, 5), I('triceps_polea', 3, 10, 10, 12, { drop: 2 }), I('triceps_barra_z', 3, 8, 10, 11), I('vuelo_lateral', 3, 10, 12, 12)] },
    { id: 'd4', name: 'Isquios', focus: { isquios: 10, gluteos: 4, cuadriceps: 4, gemelos: 3 },
      anchors: [I('peso_muerto', 3, 6, 8, 12, { note: '+1 serie de calentamiento' }), I('curl_sentado', 3, 8, 10, 11)],
      pool: [I('rdl', 3, 10, 12, 9), I('curl_tumbado', 3, 10, 12, 8), I('sentadilla_smith', 3, 6, 8, 4, { note: 'Segundo estímulo de cuádriceps' }), I('hip_thrust', 3, 8, 10, 13, { note: '3 s de pausa arriba' }), I('estocadas', 2, 8, 8, 13, { note: 'Por pierna' }), I('gemelos', 3, 15, 20, 14), I('aduccion', 3, 12, 15, 9), I('lumbares', 2, 15, 20, 7)] },
    { id: 'd5', name: 'Hombros · Pecho', focus: { delt_lat: 6, delt_ant: 3, delt_post: 3, pecho: 4, espalda: 4 },
      anchors: [I('press_hombros', 3, 8, 10, 14), I('vuelo_lateral', 3, 10, 12, 12)],
      pool: [I('delt_post', 3, 12, 15, 13), I('remo_mancuerna', 3, 8, 10, 4, { note: 'Segundo estímulo de espalda (propuesta)' }), I('crossover_alto', 3, 10, 12, 5), I('vuelo_pecho', 3, 12, 15, 5), I('facepull', 3, 12, 15, 4), I('press_militar', 3, 8, 10, 9)] },
    { id: 'd6', name: 'Brazos', focus: { biceps: 6, triceps: 6, antebrazos: 3 },
      anchors: [I('biceps_barra', 3, 8, 10, 7), I('triceps_barra_z', 3, 8, 10, 11)],
      pool: [I('biceps_polea', 3, 12, 15, 9, { drop: 2 }), I('triceps_polea', 3, 10, 12, 12, { drop: 2 }), I('biceps_alternado', 3, 8, 10, 7), I('patada_polea', 3, 12, 12, 7), I('biceps_scott', 3, 10, 12, 6), I('dips', 3, 8, 10, 4), I('antebrazo_supino', 3, 12, 15, 10)] },
  ],
};
export const refDay = id => REFERENCE.days.find(d => d.id === id) || null;

// Próximo día de la rotación: el que sigue al último que hiciste.
export function nextRefDay(state) {
  const last = Object.values(state.sessions).filter(s => s.dayId && refDay(s.dayId)).sort((a, b) => cmp(b.start, a.start))[0];
  if (!last) return REFERENCE.days[0].id;
  const i = REFERENCE.days.findIndex(d => d.id === last.dayId);
  return REFERENCE.days[(i + 1) % REFERENCE.days.length].id;
}

// Plan del día. Orden: ejercicios fijos → los que hiciste la última vez este día → el resto del repertorio de Cayo
// (por frecuencia de uso). Se agrega un ejercicio solo si a sus músculos principales les faltan ≥ 2 series hoy.
export function planDay(state, dayId, date) {
  const day = refDay(dayId); if (!day) return null;
  const ws = weekStart(date);
  const before = { ...state, sets: state.sets.filter(s => s.date < date) };
  const done = weekSets(before, ws).frac;
  const S = state.settings;
  const target = {};
  for (const [m, t] of Object.entries(day.focus)) target[m] = Math.max(0, Math.min(t, S.rangeHigh - (done[m] || 0)));
  const planned = {};
  const add = (it, sets) => { for (const [m, w] of Object.entries(exInfo(state, it.ex).muscles)) planned[m] = (planned[m] || 0) + sets * (w >= 1 ? 1 : S.indirect); };
  const need = m => (target[m] ?? 0) - (planned[m] || 0);
  const items = [];
  let total = 0;
  for (const a of day.anchors) {
    const sets = Math.max(2, Math.min(a.sets, Math.ceil(Math.max(...Object.entries(exInfo(state, a.ex).muscles).filter(([, w]) => w >= 1).map(([m]) => need(m)), 0)) || a.sets));
    items.push({ ...a, sets, anchor: true }); add(a, sets); total += sets;
  }
  const lastSess = Object.values(state.sessions).filter(s => s.dayId === dayId && s.plan && s.date < date).sort((a, b) => cmp(b.start, a.start))[0];
  const prevIds = (lastSess?.plan || []).filter(p => !p.anchor).map(p => p.ex);
  const pool = [...day.pool].sort((a, b) => {
    const pa = prevIds.indexOf(a.ex), pb = prevIds.indexOf(b.ex);
    if (pa !== -1 || pb !== -1) return (pa === -1 ? 99 : pa) - (pb === -1 ? 99 : pb);
    return b.cayo - a.cayo;
  });
  for (const it of pool) {
    if (items.length >= REFERENCE.maxExercises || total >= REFERENCE.maxSets) break;
    if (items.some(x => x.ex === it.ex)) continue;
    const prim = Object.entries(exInfo(state, it.ex).muscles).filter(([, w]) => w >= 1).map(([m]) => m);
    const n = Math.max(0, ...prim.map(need));
    if (n < 2) continue;
    const sets = Math.max(2, Math.min(it.sets, Math.ceil(n), REFERENCE.maxSets - total));
    items.push({ ...it, sets }); add(it, sets); total += sets;
  }
  for (const it of items) {
    const prim = Object.entries(exInfo(state, it.ex).muscles).filter(([, w]) => w >= 1).map(([m]) => m);
    it.why = prim.map(m => `${MUSCLE_LABEL[m]} ${fmt(done[m] || 0)} en la semana`).join(' · ');
  }
  return { day, items, target, done, total };
}

// ---------- fechas ----------
export const pad = n => String(n).padStart(2, '0');
export const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const parseYmd = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
export function addDays(s, n) { const d = parseYmd(s); d.setDate(d.getDate() + n); return ymd(d); }
export function weekStart(s) { const d = parseYmd(s); const wd = (d.getDay() + 6) % 7; d.setDate(d.getDate() - wd); return ymd(d); }

// ---------- replay ----------
export function replay(events) {
  const st = {
    settings: { ...DEFAULT_SETTINGS }, exPrefs: {}, customEx: {}, routines: {}, activeRoutine: null,
    sessions: {}, sets: [], swims: [], bodies: [], weights: [], lastBackup: null, eventCount: events.length,
  };
  const deleted = new Set();
  const sorted = [...events].sort((a, b) => a.seq - b.seq);
  for (const ev of sorted) {
    const p = ev.payload || {};
    switch (ev.type) {
      case 'INIT': Object.assign(st.settings, p.settings || {}); break;
      case 'SETTINGS': Object.assign(st.settings, p); break;
      case 'EX_PREF': st.exPrefs[p.exId] = { ...(st.exPrefs[p.exId] || {}), ...p }; delete st.exPrefs[p.exId].exId; break;
      case 'EXERCISE': st.customEx[p.id] = p; break;
      case 'ROUTINE_VERSION': st.routines[p.id] = p; st.activeRoutine = p.id; break;
      case 'ROUTINE_ACTIVE': if (st.routines[p.id]) st.activeRoutine = p.id; break;
      case 'SESSION_START': st.sessions[p.id] = { id: p.id, date: p.date, dayId: p.dayId || null, routineId: p.routineId || null, plan: p.plan || null, start: ev.ts, end: null, note: '' }; break;
      case 'SESSION_END': if (st.sessions[p.id]) { st.sessions[p.id].end = ev.ts; st.sessions[p.id].note = p.note || ''; } break;
      case 'SET': st.sets.push({ ...p, seq: ev.seq, ts: ev.ts }); break;
      case 'SWIM': st.swims.push({ ...p, ts: ev.ts }); break;
      case 'BODY': st.bodies.push({ ...p, ts: ev.ts }); break;
      case 'WEIGHT': st.weights.push({ ...p, ts: ev.ts }); break;
      case 'BACKUP': st.lastBackup = ev.ts; break;
      case 'DEL': deleted.add(p.id); break;
    }
  }
  st.sets = st.sets.filter(s => !deleted.has(s.id) && !deleted.has(s.sessionId));
  for (const id of Object.keys(st.sessions)) if (deleted.has(id)) delete st.sessions[id];
  st.swims = st.swims.filter(x => !deleted.has(x.id)).sort((a, b) => cmp(a.date, b.date));
  st.bodies = st.bodies.filter(x => !deleted.has(x.id)).sort((a, b) => cmp(a.date, b.date));
  st.weights = st.weights.filter(x => !deleted.has(x.id)).sort((a, b) => cmp(a.date, b.date));
  return st;
}
const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

export function routine(state, id = state.activeRoutine) { return id ? state.routines[id] || null : null; }

// Sesión abierta: la última sin cierre que empezó hace menos de 14 h.
export function openSession(state, now = new Date()) {
  const open = Object.values(state.sessions).filter(s => !s.end).sort((a, b) => cmp(b.start, a.start))[0];
  if (!open) return null;
  return (now - new Date(open.start)) / 36e5 < 14 ? open : { ...open, stale: true };
}

export function sessionSets(state, sessionId) { return state.sets.filter(s => s.sessionId === sessionId).sort((a, b) => a.seq - b.seq); }

// ---------- series duras y conteo semanal ----------
export function isHard(set, settings = DEFAULT_SETTINGS) {
  if (set.warmup) return false;
  if (set.rir == null) return true; // sin RIR anotado se cuenta (el registro siempre lo pide)
  return set.rir <= settings.hardRir;
}

export function weekSets(state, ws) {
  const we = addDays(ws, 7);
  const direct = {}, frac = {}, days = {};
  for (const [m] of MUSCLES) { direct[m] = 0; frac[m] = 0; days[m] = new Set(); }
  let hardTotal = 0;
  for (const s of state.sets) {
    if (s.date < ws || s.date >= we || !isHard(s, state.settings)) continue;
    hardTotal++;
    const mus = exInfo(state, s.exId).muscles || {};
    for (const [m, w] of Object.entries(mus)) {
      if (!(m in frac)) continue;
      const wt = w >= 1 ? 1 : state.settings.indirect;
      frac[m] += wt;
      if (w >= 1) direct[m] += 1;
      days[m].add(s.date);
    }
  }
  const freq = Object.fromEntries(Object.entries(days).map(([m, d]) => [m, d.size]));
  return { ws, we, direct, frac, freq, hardTotal };
}

export function volumeStatus(n, settings = DEFAULT_SETTINGS) {
  if (n > settings.rangeHigh) return 'alto';
  if (n >= settings.rangeWork) return 'ok';
  if (n >= settings.rangeLow) return 'limite';
  return 'bajo';
}

export function swimWeek(state, ws) {
  const we = addDays(ws, 7);
  const list = state.swims.filter(x => x.date >= ws && x.date < we);
  const minutes = list.reduce((a, x) => a + (+x.minutes || 0), 0);
  const load = list.reduce((a, x) => a + (+x.minutes || 0) * (+x.rpe || 0), 0);
  const meters = list.reduce((a, x) => a + (+x.meters || 0), 0);
  return { count: list.length, minutes, load, meters, list };
}

// ---------- progresión ----------
// e1RM de Epley con repeticiones efectivas (reps + RIR). Fiable hasta 12 efectivas.
export function e1rm(load, reps, rir = 0) {
  const eff = (+reps || 0) + (rir == null ? 0 : Math.min(+rir, 4));
  if (!(load > 0) || !(reps > 0)) return null;
  return { value: Math.round(load * (1 + eff / 30) * 10) / 10, reliable: eff <= 12 };
}

// Una exposición = las series de trabajo de un ejercicio en una sesión.
export function exposures(state, exId) {
  const by = new Map();
  for (const s of state.sets) {
    if (s.exId !== exId || s.warmup) continue;
    if (!by.has(s.sessionId)) by.set(s.sessionId, []);
    by.get(s.sessionId).push(s);
  }
  return [...by.entries()].map(([sessionId, sets]) => {
    sets.sort((a, b) => a.seq - b.seq);
    return { sessionId, date: sets[0].date, sets, score: exposureScore(sets) };
  }).sort((a, b) => cmp(a.date, b.date) || a.sets[0].seq - b.sets[0].seq);
}

// Puntaje para comparar exposiciones del mismo ejercicio: mejor e1RM; sin carga (peso corporal), mejores reps efectivas.
export function exposureScore(sets) {
  let best = null;
  for (const s of sets) {
    const e = e1rm(s.load, s.reps, s.rir);
    const v = e ? e.value : (+s.reps || 0) + (s.rir == null ? 0 : Math.min(+s.rir, 4));
    if (best == null || v > best) best = v;
  }
  return best;
}

export const roundTo = (x, inc) => (inc > 0 ? Math.round(x / inc) * inc : x);
const fmt = n => (n == null ? '–' : String(Math.round(n * 100) / 100).replace('.', ','));

// D4: doble progresión con RIR. item = { sets, lo, hi, rir, amrap }
// opts.excludeSession: la sesión en curso no cuenta como "la última vez".
export function suggestion(state, exId, item = {}, opts = {}) {
  const ex = exInfo(state, exId);
  const xs = exposures(state, exId).filter(x => x.sessionId !== opts.excludeSession);
  const last = xs.at(-1);
  const target = item.rir ?? 1;
  if (!last) {
    return { load: null, reps: item.lo ?? null, rir: target, kind: 'nuevo',
      why: item.amrap ? 'Primera vez: al fallo, anotá lo que salga.' : `Primera vez: elegí una carga con la que llegues a ${item.lo ?? '?'} reps dejando ~${target} en reserva.` };
  }
  const top = Math.max(...last.sets.map(s => +s.load || 0));
  const atTop = last.sets.filter(s => (+s.load || 0) === top);
  const maxReps = Math.max(...atTop.map(s => +s.reps || 0));
  if (item.amrap || item.hi == null) {
    return { load: top, reps: maxReps + 1, rir: 0, kind: 'superar', why: `Al fallo: la última vez ${maxReps} reps con ${fmt(top)}. Buscá ${maxReps + 1}.` };
  }
  const needed = Math.max(1, item.sets || 1);
  const allAtTop = last.sets.length >= needed && last.sets.every(s => (+s.load || 0) === top && +s.reps >= item.hi);
  const minRir = Math.min(...last.sets.map(s => (s.rir == null ? target : +s.rir)));
  if (allAtTop && minRir >= target) {
    const next = roundTo(top + ex.inc, ex.inc || 0.5);
    return { load: next, reps: item.lo, rir: target, kind: 'subir', why: `Llegaste a ${item.hi} en todas las series con ${fmt(top)}: subí a ${fmt(next)} y empezá en ${item.lo}.` };
  }
  if (allAtTop) {
    return { load: top, reps: item.hi, rir: target, kind: 'consolidar', why: `Llegaste al tope pero más cerca del fallo que el objetivo (RIR ${target}): repetí ${fmt(top)} antes de subir.` };
  }
  const prev = xs.at(-2);
  const below = x => { const t = Math.max(...x.sets.map(s => +s.load || 0)); return { t, under: Math.max(...x.sets.filter(s => (+s.load || 0) === t).map(s => +s.reps)) < item.lo }; };
  if (prev) {
    const a = below(last), b = below(prev);
    if (a.under && b.under && a.t === b.t && top > 0) {
      const next = roundTo(top * 0.92, ex.inc || 0.5);
      return { load: next, reps: item.lo, rir: target, kind: 'bajar', why: `Dos sesiones por debajo de ${item.lo} reps con ${fmt(top)}: bajá a ${fmt(next)} (~8 %).` };
    }
  }
  const reps = Math.min(item.hi, maxReps + 1);
  return { load: top, reps, rir: target, kind: 'mantener', why: `Mismo peso (${fmt(top)}), buscá ${reps} reps en la primera serie.` };
}

// D5: estancado = las últimas 3 exposiciones no superan el mejor puntaje anterior.
export function stallInfo(state, exId) {
  const xs = exposures(state, exId);
  if (xs.length < 4) return { stalled: false, n: xs.length };
  const scores = xs.map(x => x.score);
  const bestBefore = Math.max(...scores.slice(0, -3));
  const bestRecent = Math.max(...scores.slice(-3));
  return { stalled: bestRecent <= bestBefore, n: xs.length, bestBefore, bestRecent };
}

export function stalls(state) {
  const ids = [...new Set(state.sets.map(s => s.exId))];
  return ids.map(id => ({ exId: id, ...stallInfo(state, id) })).filter(x => x.stalled);
}

export function progressSummary(state) {
  const ids = [...new Set(state.sets.filter(s => !s.warmup).map(s => s.exId))];
  return ids.map(id => {
    const xs = exposures(state, id);
    const first = xs[0]?.score, last = xs.at(-1)?.score;
    return { exId: id, name: exInfo(state, id).name, n: xs.length, first, last, lastDate: xs.at(-1)?.date,
      change: first && last ? Math.round((last / first - 1) * 1000) / 10 : null, stalled: stallInfo(state, id).stalled, points: xs.map(x => x.score) };
  }).sort((a, b) => cmp(b.lastDate || '', a.lastDate || ''));
}

// ---------- respaldo ----------
export function makeBackup(events, appVersion) {
  return { app: 'training-engine', schema_version: SCHEMA_VERSION, app_version: appVersion, exported_at: new Date().toISOString(), events };
}
export function parseBackup(text) {
  const j = JSON.parse(text);
  if (j.app !== 'training-engine' || !Array.isArray(j.events)) throw new Error('No es un respaldo de Training Engine');
  if (j.schema_version > SCHEMA_VERSION) throw new Error('El respaldo es de una versión más nueva de la app: actualizá primero');
  return j.events;
}

// Texto para auditar con una IA: contexto + CSV de series.
export function exportForAI(state, today) {
  const r = routine(state);
  const head = `Datos de Training Engine al ${today}. Rutina activa: ${r ? r.name : 'ninguna'}. Fase: ${state.settings.phase || 's/d'}.
Serie dura = RIR <= ${state.settings.hardRir}, sin calentamientos. Conteo fraccional: indirectas = ${state.settings.indirect}.
Analizá progresión por ejercicio, volumen semanal por músculo y estancamientos. Separá lo demostrado de lo supuesto.`;
  const rows = ['fecha,ejercicio,carga,unidad,reps,rir,calentamiento,drops,molestia'];
  for (const s of [...state.sets].sort((a, b) => cmp(a.date, b.date) || a.seq - b.seq)) {
    const ex = exInfo(state, s.exId);
    rows.push([s.date, `"${ex.name}"`, s.load ?? '', ex.unit, s.reps, s.rir ?? '', s.warmup ? 1 : 0, (s.drops || []).map(d => `${d.load}x${d.reps}`).join('|'), s.pain || ''].join(','));
  }
  const swims = ['fecha,minutos,esfuerzo,metros', ...state.swims.map(x => [x.date, x.minutes, x.rpe, x.meters ?? ''].join(','))];
  const body = ['fecha,peso,musculo_esqueletico,grasa,estandar', ...state.bodies.map(b => [b.date, b.weight ?? '', b.smm ?? '', b.fat ?? '', b.standard ? 1 : 0].join(','))];
  return `${head}\n\n## Series\n${rows.join('\n')}\n\n## Natación\n${swims.join('\n')}\n\n## InBody\n${body.join('\n')}\n`;
}
