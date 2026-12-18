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
export const DEFAULT_GYM = {
  id: 'g1', name: 'Mi gimnasio',
  bar: 20, smithBar: 0,                       // kg de la barra olímpica y de la Smith (0 = anotás solo discos)
  plates: [25, 20, 15, 10, 5, 2.5, 1.25],     // discos disponibles (se asume que hay pares)
  dumbbells: '1-10:1, 12-40:2, 42.5-60:2.5',  // mancuernas: rango:paso
  machineStep: 5, cableStep: 2.5,
  unavailable: [],                            // ejercicios que este gimnasio no tiene
};
export const DEFAULT_SETTINGS = {
  rangeLow: 8, rangeWork: 10, rangeHigh: 20,
  hardRir: 3,           // D1: serie dura = RIR <= 3
  indirect: 0.5,        // D2: método fraccional
  phase: null, phaseFrom: null,
  gyms: [DEFAULT_GYM], activeGym: 'g1',
  priorities: [],       // músculos a especializar (+2 series por sesión)
  sessionMinutes: 75,
  meso: null,           // { start: 'YYYY-MM-DD', weeks: 5 } → la última semana es descarga
  restComp: 150, restIso: 90,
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
  E('delt_post', 'Deltoides posterior', { delt_post: 1 }, 'kg', 2.5),
  // Pecho
  E('press_banca', 'Press plano con barra', PUSH, 'kg', 2.5, 'comp'),
  E('press_banca_manc', 'Press plano con mancuernas', PUSH, 'kg', 2, 'comp'),
  E('press_inclinado_manc', 'Press inclinado con mancuernas', PUSH, 'kg', 2, 'comp'),
  E('press_inclinado_barra', 'Press inclinado con barra', PUSH, 'kg', 2.5, 'comp'),
  E('press_pecho_maquina', 'Press de pecho en máquina', PUSH, 'kg', 2.5, 'comp'),
  E('crossover_bajo', 'Crossover desde abajo', { pecho: 1 }, 'kg', 2.5),
  E('crossover_alto', 'Crossover desde arriba', { pecho: 1 }, 'kg', 2.5),
  E('vuelo_pecho', 'Vuelo de pecho', { pecho: 1 }, 'kg', 2.5),
  E('dips', 'Dips (máquina)', { triceps: 1, pecho: 0.5, delt_ant: 0.5 }, 'kg', 2.5, 'comp'),
  // Hombros
  E('press_militar', 'Press militar con barra', OHP, 'kg', 2.5, 'comp'),
  E('press_hombros', 'Press de hombros', OHP, 'kg', 2, 'comp'),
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
// Tipo de equipo: define qué cargas existen. barra = barra olímpica + discos; smith = barra Smith + discos;
// disco = máquina cargada con discos (sin barra); mancuerna = por mancuerna; maquina / polea = paso de la pila; pc = lastre.
const EQUIP = {
  barra: 'sentadilla_libre press_banca press_inclinado_barra peso_muerto peso_muerto_sumo rdl remo_barra press_militar hip_thrust biceps_barra',
  smith: 'sentadilla_smith',
  disco: 'hack prensa prensa_1p',
  mancuerna: 'estocadas remo_mancuerna press_banca_manc press_inclinado_manc press_hombros vuelo_lateral elev_frontal biceps_alternado martillo triceps_manc antebrazo_supino antebrazo_prono rotadores',
  polea: 'facepull crossover_bajo crossover_alto biceps_polea biceps_polea_1b triceps_polea triceps_cuerda triceps_polea_1b patada_polea delt_post',
  pc: 'dominadas core iso_hombros',
};
const EQUIP_OF = {};
for (const [k, v] of Object.entries(EQUIP)) for (const id of v.split(' ')) EQUIP_OF[id] = k;
for (const e of CATALOG) e.equip = EQUIP_OF[e.id] || 'maquina';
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
    { id: 'd2', name: 'Espalda · Bíceps', focus: { espalda: 12, biceps: 6, delt_post: 2 },
      anchors: [I('jalon', 3, 8, 10, 12), I('remo_maquina', 3, 8, 10, 11)],
      pool: [I('dominadas', 3, null, null, 8, { amrap: true, rir: 0, note: 'Al fallo' }), I('remo_barra', 3, 8, 10, 5), I('remo_mancuerna', 3, 8, 10, 4, { note: 'Por brazo' }), I('biceps_polea', 3, 12, 15, 9), I('martillo', 3, 8, 10, 7), I('facepull', 3, 12, 15, 4)] },
    { id: 'd3', name: 'Pecho · Tríceps', focus: { pecho: 10, triceps: 6, delt_lat: 3 },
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

// ---------- gimnasio y cargas posibles (Alpha Progression / Strong) ----------
export function activeGym(state) {
  const S = state.settings;
  return S.gyms.find(g => g.id === S.activeGym) || S.gyms[0] || DEFAULT_GYM;
}
export function parseDumbbells(txt) {
  const out = new Set();
  for (const part of String(txt || '').split(',')) {
    const m = part.trim().match(/^([\d.]+)\s*-\s*([\d.]+)\s*:\s*([\d.]+)$/);
    if (m) { const [a, b, st] = [+m[1], +m[2], +m[3]]; if (st > 0) for (let x = a; x <= b + 1e-9; x += st) out.add(Math.round(x * 100) / 100); }
    else if (+part > 0) out.add(+part);
  }
  return [...out].sort((a, b) => a - b);
}
// Lista de cargas posibles para un ejercicio en el gimnasio activo (en kg). null = sin restricción (otra unidad).
export function loadOptions(state, exId) {
  const ex = exInfo(state, exId), g = activeGym(state);
  if (ex.unit !== 'kg' && ex.unit !== 'pc') return null;
  const minPlate = Math.min(...(g.plates || [1.25]));
  const range = (from, step, to) => { const o = []; for (let x = from; x <= to + 1e-9; x += step) o.push(Math.round(x * 100) / 100); return o; };
  switch (ex.equip) {
    case 'barra': return range(g.bar, 2 * minPlate, 400);
    case 'smith': return range(g.smithBar, 2 * minPlate, 400);
    case 'disco': return range(0, 2 * minPlate, 500);
    case 'mancuerna': return parseDumbbells(g.dumbbells);
    case 'polea': return range(0, g.cableStep || 2.5, 200);
    case 'pc': return range(0, 2.5, 80);
    default: return range(0, g.machineStep || 5, 300);
  }
}
export function nextLoadUp(state, exId, load) {
  const opts = loadOptions(state, exId);
  const ex = exInfo(state, exId);
  if (!opts) return roundTo(load + (ex.inc || 1), ex.inc || 1);
  return opts.find(x => x > load + 1e-9) ?? load;
}
export function nearestLoad(state, exId, x, below) {
  const opts = loadOptions(state, exId);
  const ex = exInfo(state, exId);
  if (!opts) return roundTo(x, ex.inc || 1);
  const cand = below != null ? opts.filter(o => o < below - 1e-9) : opts;
  if (!cand.length) return opts[0] ?? x;
  return cand.reduce((b, o) => (Math.abs(o - x) < Math.abs(b - x) ? o : b), cand[0]);
}
export function stepLoad(state, exId, load, dir) {
  const opts = loadOptions(state, exId);
  if (!opts) { const inc = exInfo(state, exId).inc || 1; return Math.max(0, roundTo((load || 0) + dir * inc, inc)); }
  if (dir > 0) return opts.find(x => x > (load || 0) + 1e-9) ?? opts.at(-1);
  return [...opts].reverse().find(x => x < (load || 0) - 1e-9) ?? opts[0];
}
// Discos por lado (Strong). Greedy con los discos del gimnasio.
export function platesPerSide(state, exId, load) {
  const ex = exInfo(state, exId), g = activeGym(state);
  if (!['barra', 'smith', 'disco'].includes(ex.equip) || ex.unit !== 'kg') return null;
  const bar = ex.equip === 'barra' ? g.bar : ex.equip === 'smith' ? g.smithBar : 0;
  let side = (load - bar) / 2; if (side < 0) return null;
  const out = [];
  for (const p of [...g.plates].sort((a, b) => b - a)) while (side >= p - 1e-9) { out.push(p); side -= p; }
  return { bar, plates: out, rest: Math.round(side * 100) / 100 };
}
// Series de aproximación (Strong). Compuestos: 40/60/80 %; aislamiento: 60 %.
export function warmupSets(state, exId, work) {
  if (!(work > 0)) return [];
  const ex = exInfo(state, exId), g = activeGym(state);
  const plan = ex.kind === 'comp' ? [[0.4, 8], [0.6, 5], [0.8, 3]] : [[0.6, 10]];
  const out = [];
  if (ex.equip === 'barra' && work > g.bar * 1.6) out.push({ load: g.bar, reps: 10 });
  for (const [pct, reps] of plan) {
    const l = nearestLoad(state, exId, work * pct);
    if (l > 0 && l < work && !out.some(o => o.load === l)) out.push({ load: l, reps });
  }
  return out;
}

// ---------- récords (Hevy / Alpha Progression) ----------
export function prsForSet(state, set) {
  if (set.warmup || !(set.reps > 0)) return [];
  const prev = state.sets.filter(s => s.exId === set.exId && !s.warmup && s.seq < set.seq && s.id !== set.id);
  if (!prev.length) return [];
  const out = [];
  const load = +set.load || 0;
  if (load > 0 && load > Math.max(...prev.map(s => +s.load || 0))) out.push({ type: 'peso', value: load });
  const e = e1rm(load, set.reps, set.rir);
  const prevE = Math.max(0, ...prev.map(s => e1rm(s.load, s.reps, s.rir)?.value || 0));
  if (e && e.value > prevE) out.push({ type: 'e1RM', value: e.value });
  const sameOrMore = prev.filter(s => (+s.load || 0) >= load);
  if (sameOrMore.length && set.reps > Math.max(...sameOrMore.map(s => +s.reps))) out.push({ type: 'reps', value: set.reps });
  if (load > 0 && load * set.reps > Math.max(...prev.map(s => (+s.load || 0) * s.reps))) out.push({ type: 'volumen', value: load * set.reps });
  return out;
}
export function prHistory(state, exId) {
  const sets = state.sets.filter(s => s.exId === exId && !s.warmup).sort((a, b) => a.seq - b.seq);
  const out = [];
  for (const s of sets) { const p = prsForSet(state, s); if (p.length) out.push({ date: s.date, set: s, prs: p }); }
  return out;
}

// ---------- bloques y descarga (RP / Alpha Progression) ----------
export function mesoInfo(state, date) {
  const m = state.settings.meso;
  if (!m?.start || !(m.weeks >= 2)) return { active: false, week: null, weeks: null, deload: false, mult: 1, rirAdj: 0, cycleStart: null };
  const days = Math.floor((parseYmd(weekStart(date)) - parseYmd(weekStart(m.start))) / 864e5);
  if (days < 0) return { active: false, week: null, weeks: m.weeks, deload: false, mult: 1, rirAdj: 0, cycleStart: null, startsOn: m.start };
  const wIdx = Math.floor(days / 7);
  const cycle = Math.floor(wIdx / m.weeks);
  const week = (wIdx % m.weeks) + 1;
  const cycleStart = addDays(weekStart(m.start), cycle * m.weeks * 7);
  const L = m.weeks - 1;
  if (week === m.weeks) return { active: true, week, weeks: m.weeks, deload: true, mult: 0.5, rirAdj: 3, cycleStart, cycle: cycle + 1 };
  const mult = L <= 1 ? 1 : Math.round((0.85 + 0.3 * ((week - 1) / (L - 1))) * 100) / 100;
  return { active: true, week, weeks: m.weeks, deload: false, mult, rirAdj: week === 1 ? 1 : 0, cycleStart, cycle: cycle + 1 };
}

// ---------- sensaciones por músculo (RP) ----------
export const FEEDBACK_Q = {
  soreness: ['No tuve agujetas', 'Se fueron hace rato', 'Se fueron justo a tiempo', 'Todavía me duele'],
  pump: ['Poco bombeo', 'Bombeo medio', 'Mucho bombeo'],
  workload: ['Fácil', 'Justo', 'Duro', 'Demasiado'],
};
export function feedbackDelta(f) {
  if (f.soreness === 3 || f.workload === 3) return -2;
  if (f.workload === 2 && f.soreness >= 2) return 0;
  const score = (f.soreness <= 1 ? 1 : 0) + (f.pump === 0 ? 1 : 0) + (f.workload === 0 ? 1 : 0);
  return score >= 2 ? 2 : score === 1 ? 1 : 0;
}
// Ajuste acumulado de series por sesión para un músculo dentro del bloque actual.
export function volumeAdj(state, muscle, date) {
  const mi = mesoInfo(state, date);
  const from = mi.cycleStart || addDays(date, -42);
  let adj = 0;
  for (const f of state.feedback) if (f.muscle === muscle && f.date >= from && f.date < date && !state.sessions[f.sessionId]?.deload) adj += feedbackDelta(f);
  return Math.max(-4, Math.min(6, adj));
}

// ---------- recuperación por músculo (Fitbod; estimación) ----------
export function recoveryMap(state, now = new Date()) {
  const out = {};
  for (const [m] of MUSCLES) out[m] = 0;
  for (const s of state.sets) {
    if (!isHard(s, state.settings)) continue;
    const t = new Date(s.ts || s.date + 'T19:00:00'); const h = (now - t) / 36e5;
    if (h < 0 || h > 120) continue;
    for (const [m, w] of Object.entries(exInfo(state, s.exId).muscles)) if (m in out) out[m] += (w >= 1 ? 1 : state.settings.indirect) * Math.exp(-h / 30);
  }
  return Object.fromEntries(Object.entries(out).map(([m, f]) => [m, Math.max(0, Math.round(100 - f * 9))]));
}

// ---------- índice de fuerza (Fitbod/Alpha) ----------
// Promedio, entre ejercicios con ≥ 2 sesiones, del mejor e1RM hasta cada semana sobre el primero. 100 = punto de partida.
export function strengthIndex(state, weeks = 12, today) {
  const ws0 = weekStart(today);
  const ids = [...new Set(state.sets.filter(s => !s.warmup).map(s => s.exId))];
  const per = ids.map(id => exposures(state, id)).filter(x => x.length >= 2 && x[0].score > 0);
  const out = [];
  for (let i = weeks - 1; i >= 0; i--) {
    const we = addDays(ws0, 7 - i * 7);
    const ratios = per.map(xs => { const upto = xs.filter(x => x.date < we); if (!upto.length) return null; return Math.max(...upto.map(x => x.score)) / xs[0].score; }).filter(r => r != null);
    out.push({ ws: addDays(we, -7), value: ratios.length ? Math.round((ratios.reduce((a, b) => a + b, 0) / ratios.length) * 1000) / 10 : null, n: ratios.length });
  }
  return out;
}
export function weekHistory(state, weeks = 8, today) {
  const ws0 = weekStart(today);
  const out = [];
  for (let i = weeks - 1; i >= 0; i--) { const ws = addDays(ws0, -7 * i); out.push({ ws, ...weekSets(state, ws), swim: swimWeek(state, ws) }); }
  return out;
}

// Plan del día. Orden: fijos → accesorios de la última vez que hiciste ese día → resto del repertorio de Cayo
// (por frecuencia). Objetivo por músculo = foco del día × semana del bloque + ajuste por sensaciones + prioridad,
// recortado por el tope semanal. Tope de tiempo: compuestos ~3,5 min por serie, aislamiento ~2,5.
export function planDay(state, dayId, date) {
  const day = refDay(dayId); if (!day) return null;
  const S = state.settings, gym = activeGym(state);
  const mi = mesoInfo(state, date);
  const ws = weekStart(date);
  const before = { ...state, sets: state.sets.filter(s => s.date < date) };
  const done = weekSets(before, ws).frac;
  const target = {}, adjs = {};
  for (const [m, t] of Object.entries(day.focus)) {
    adjs[m] = mi.deload ? 0 : volumeAdj(state, m, date);
    const pri = (S.priorities || []).includes(m) ? 2 : 0;
    const base = Math.round(t * mi.mult) + adjs[m] + (mi.deload ? 0 : pri);
    target[m] = Math.max(0, Math.min(12, base, S.rangeHigh - (done[m] || 0)));
  }
  const unavailable = new Set(gym.unavailable || []);
  const prim = id => Object.entries(exInfo(state, id).muscles).filter(([, w]) => w >= 1).map(([m]) => m);
  const planned = {};
  const add = (it, sets) => { for (const [m, w] of Object.entries(exInfo(state, it.ex).muscles)) planned[m] = (planned[m] || 0) + sets * (w >= 1 ? 1 : S.indirect); };
  const need = m => (target[m] ?? 0) - (planned[m] || 0);
  const minutes = (it, sets) => sets * (exInfo(state, it.ex).kind === 'comp' ? 3.5 : 2.5);
  const budget = S.sessionMinutes || 75;
  const items = [];
  let total = 0, time = 0;
  const push = (it, sets, extra = {}) => {
    const ex = exInfo(state, it.ex);
    const rest = ex.rest || (ex.kind === 'comp' ? S.restComp : S.restIso);
    const fin = { ...it, ...extra, sets, rest, rir: Math.min(4, (it.rir ?? 1) + mi.rirAdj), deload: mi.deload };
    items.push(fin); add(it, sets); total += sets; time += minutes(it, sets);
  };
  for (const a0 of day.anchors) {
    let a = a0;
    if (unavailable.has(a.ex)) { const sub = day.pool.find(p => !unavailable.has(p.ex) && prim(p.ex).some(m => prim(a0.ex).includes(m))); if (!sub) continue; a = sub; }
    const n = Math.max(0, ...prim(a.ex).map(need));
    let sets = a.sets + (n > a.sets + 2 ? 1 : 0); // los fijos nunca bajan de lo que prescribe Cayo (salvo descarga)
    if (mi.deload) sets = Math.max(1, Math.ceil(a.sets / 2));
    push(a, sets, { anchor: true });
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
    if (unavailable.has(it.ex) || items.some(x => x.ex === it.ex)) continue;
    const n = Math.max(0, ...prim(it.ex).map(need));
    if (n < (mi.deload ? 1 : 2)) continue;
    let sets = Math.max(2, Math.min(it.sets, Math.ceil(n), REFERENCE.maxSets - total));
    if (mi.deload) sets = Math.max(1, Math.min(sets, Math.ceil(it.sets / 2)));
    if (time + minutes(it, sets) > budget) { sets = Math.floor((budget - time) / (exInfo(state, it.ex).kind === 'comp' ? 3.5 : 2.5)); if (sets < 2) continue; }
    push(it, sets);
  }
  for (const it of items) it.why = prim(it.ex).map(m => `${MUSCLE_LABEL[m]} ${fmt(done[m] || 0)} en la semana${adjs[m] ? ` · ajuste ${adjs[m] > 0 ? '+' : ''}${adjs[m]} por sensaciones` : ''}`).join(' · ');
  return { day, items, target, done, total, minutes: Math.round(time), meso: mi, gym };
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
    sessions: {}, sets: [], swims: [], bodies: [], weights: [], measures: [], photos: [], feedback: [],
    lastBackup: null, eventCount: events.length,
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
      case 'SESSION_START': st.sessions[p.id] = { id: p.id, date: p.date, dayId: p.dayId || null, routineId: p.routineId || null, plan: p.plan || null, gymId: p.gymId || null, mesoWeek: p.mesoWeek || null, deload: !!p.deload, supersets: [], start: ev.ts, end: null, note: '' }; break;
      case 'SUPERSET': { const se = st.sessions[p.sessionId]; if (se) { se.supersets = se.supersets.filter(x => x.a !== p.a && x.b !== p.b && x.a !== p.b && x.b !== p.a); if (!p.off) se.supersets.push({ a: p.a, b: p.b }); } break; }
      case 'FEEDBACK': st.feedback.push({ ...p, ts: ev.ts }); break;
      case 'MEASURE': st.measures.push({ ...p, ts: ev.ts }); break;
      case 'PHOTO': st.photos.push({ ...p, ts: ev.ts }); break;
      case 'SESSION_END': if (st.sessions[p.id]) { const se = st.sessions[p.id]; se.end = ev.ts; se.note = p.note || ''; const lp = se.pauses?.at(-1); if (lp && !lp.to) lp.to = ev.ts; } break;
      case 'SESSION_PAUSE': { const se = st.sessions[p.id]; if (se && !se.end) { se.pauses = se.pauses || []; const lp = se.pauses.at(-1); if (!lp || lp.to) se.pauses.push({ from: ev.ts, to: null }); } break; }
      case 'SESSION_RESUME': { const se = st.sessions[p.id]; const lp = se?.pauses?.at(-1); if (lp && !lp.to) lp.to = ev.ts; break; }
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
  st.measures = st.measures.filter(x => !deleted.has(x.id)).sort((a, b) => cmp(a.date, b.date));
  st.photos = st.photos.filter(x => !deleted.has(x.id)).sort((a, b) => cmp(a.date, b.date));
  st.feedback = st.feedback.filter(x => !deleted.has(x.id) && !deleted.has(x.sessionId));
  // migración suave: gimnasios sin campos nuevos
  st.settings.gyms = (st.settings.gyms?.length ? st.settings.gyms : [DEFAULT_GYM]).map(g => ({ ...DEFAULT_GYM, ...g }));
  if (!st.settings.gyms.some(g => g.id === st.settings.activeGym)) st.settings.activeGym = st.settings.gyms[0].id;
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

// Cronómetro de la sesión: tiempo desde el inicio menos las pausas. paused = hay una pausa abierta.
export function sessionElapsed(session, now = new Date()) {
  if (!session) return { ms: 0, paused: false };
  const end = session.end ? new Date(session.end) : now;
  let ms = end - new Date(session.start);
  let paused = false;
  for (const p of session.pauses || []) {
    const to = p.to ? new Date(p.to) : end;
    if (!p.to) paused = true;
    ms -= Math.max(0, to - new Date(p.from));
  }
  return { ms: Math.max(0, ms), paused };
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
    if (s.exId !== exId || s.warmup || state.sessions[s.sessionId]?.deload) continue;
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
    const next = nextLoadUp(state, exId, top);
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
      const next = nearestLoad(state, exId, top * 0.92, top);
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
