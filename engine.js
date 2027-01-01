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
  sessionMinutes: 90,
  meso: null,           // { start: 'YYYY-MM-DD', weeks: 5 } → la última semana es descarga
  restComp: 150, restIso: 90, restBig: 90, restSmall: 60,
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
  // De las rutinas de Cayo (todas las que faltaban): para agregar en cualquier día.
  { ...E("sentadilla_goblet", "Sentadilla goblet", {"cuadriceps": 1, "gluteos": 0.5}, "kg", 2, "comp"), add: true, equip: "mancuerna" },
  { ...E("sentadilla_bulgara", "Sentadilla búlgara", {"cuadriceps": 1, "gluteos": 1}, "kg", 2, "comp"), add: true, equip: "mancuerna" },
  { ...E("estocadas_caminando", "Estocadas caminando", {"cuadriceps": 1, "gluteos": 1}, "kg", 2, "comp"), add: true, equip: "mancuerna" },
  { ...E("estocada_smith", "Estocadas en Smith", {"cuadriceps": 1, "gluteos": 1}, "kg", 2.5, "comp"), add: true, equip: "smith" },
  { ...E("sentadilla_isometrica", "Sentadilla isométrica", {"cuadriceps": 1}, "pc", 0, "iso"), add: true, equip: "pc" },
  { ...E("prensa_horizontal", "Prensa horizontal", {"cuadriceps": 1, "gluteos": 0.5}, "kg", 5, "comp"), add: true, equip: "maquina" },
  { ...E("gemelos_sentado", "Gemelos sentado", {"gemelos": 1}, "kg", 5, "iso"), add: true, equip: "maquina" },
  { ...E("hip_thrust_maquina", "Hip thrust en máquina", {"gluteos": 1}, "kg", 5, "comp"), add: true, equip: "maquina" },
  { ...E("hip_thrust_1p", "Hip thrust a 1 pierna", {"gluteos": 1, "isquios": 0.5}, "kg", 2, "iso"), add: true, equip: "pc" },
  { ...E("patada_gluteo", "Patada de glúteo en máquina", {"gluteos": 1}, "kg", 2.5, "iso"), add: true, equip: "maquina" },
  { ...E("extension_cadera", "Extensión de glúteos y espalda baja", {"gluteos": 1, "lumbares": 1, "isquios": 0.5}, "pc", 2.5, "iso"), add: true, equip: "pc" },
  { ...E("caminata_lateral", "Caminata lateral con banda", {"gluteos": 1}, "pc", 0, "iso"), add: true, equip: "pc" },
  { ...E("peso_muerto_manc", "Peso muerto con mancuernas", {"gluteos": 1, "isquios": 0.5, "lumbares": 1, "cuadriceps": 0.5}, "kg", 2, "comp"), add: true, equip: "mancuerna" },
  { ...E("rdl_bstance", "Peso muerto rumano B-stance", {"isquios": 1, "gluteos": 1}, "kg", 2, "comp"), add: true, equip: "mancuerna" },
  { ...E("jalon_supino", "Jalón supino", {"espalda": 1, "biceps": 1}, "kg", 2.5, "comp"), add: true, equip: "maquina" },
  { ...E("jalon_1b", "Jalón a 1 brazo", {"espalda": 1, "biceps": 0.5}, "kg", 2.5, "iso"), add: true, equip: "polea" },
  { ...E("dominada_neutra", "Dominada agarre neutro", {"espalda": 1, "biceps": 0.5}, "pc", 2.5, "comp"), add: true, equip: "pc" },
  { ...E("remo_polea", "Remo en polea", {"espalda": 1, "biceps": 0.5, "delt_post": 0.5}, "kg", 2.5, "comp"), add: true, equip: "polea" },
  { ...E("remo_alto", "Remo alto en máquina", {"espalda": 1, "delt_post": 0.5, "biceps": 0.5}, "kg", 2.5, "comp"), add: true, equip: "maquina" },
  { ...E("remo_t", "Remo con barra olímpica (T)", {"espalda": 1, "biceps": 0.5, "delt_post": 0.5}, "kg", 2.5, "comp"), add: true, equip: "barra" },
  { ...E("pull_down", "Pull down con brazos extendidos", {"espalda": 1}, "kg", 2.5, "iso"), add: true, equip: "polea" },
  { ...E("pull_over", "Pull over con mancuerna", {"espalda": 1, "pecho": 0.5}, "kg", 2, "iso"), add: true, equip: "mancuerna" },
  { ...E("vuelo_plano_manc", "Vuelo plano con mancuernas", {"pecho": 1}, "kg", 2, "iso"), add: true, equip: "mancuerna" },
  { ...E("vuelo_inclinado_manc", "Vuelo inclinado con mancuernas", {"pecho": 1, "delt_ant": 0.5}, "kg", 2, "iso"), add: true, equip: "mancuerna" },
  { ...E("press_banca_cerrado", "Press plano agarre cerrado", {"triceps": 1, "pecho": 1, "delt_ant": 0.5}, "kg", 2.5, "comp"), add: true, equip: "barra" },
  { ...E("press_militar_smith", "Press militar en Smith", {"delt_ant": 1, "delt_lat": 0.5, "triceps": 0.5}, "kg", 2.5, "comp"), add: true, equip: "smith" },
  { ...E("press_hombros_maquina", "Press de hombros en máquina", {"delt_ant": 1, "delt_lat": 0.5, "triceps": 0.5}, "kg", 2.5, "comp"), add: true, equip: "maquina" },
  { ...E("press_arnold", "Press Arnold", {"delt_ant": 1, "delt_lat": 0.5, "triceps": 0.5}, "kg", 2, "comp"), add: true, equip: "mancuerna" },
  { ...E("vuelo_lateral_polea", "Vuelo lateral en polea", {"delt_lat": 1}, "kg", 2.5, "iso"), add: true, equip: "polea" },
  { ...E("vuelo_lateral_maquina", "Vuelo lateral en máquina", {"delt_lat": 1}, "kg", 2.5, "iso"), add: true, equip: "maquina" },
  { ...E("elevacion_l", "Elevación en L", {"delt_lat": 1, "delt_ant": 0.5}, "kg", 1, "iso"), add: true, equip: "mancuerna" },
  { ...E("elevacion_v", "Elevación en V", {"delt_lat": 1, "delt_ant": 0.5}, "kg", 1, "iso"), add: true, equip: "mancuerna" },
  { ...E("elev_frontal_cuerda", "Elevación frontal con cuerda", {"delt_ant": 1}, "kg", 2.5, "iso"), add: true, equip: "polea" },
  { ...E("elev_frontal_disco", "Elevación frontal con disco", {"delt_ant": 1}, "kg", 2.5, "iso"), add: true, equip: "mancuerna" },
  { ...E("delt_post_manc", "Deltoides posterior con mancuernas", {"delt_post": 1}, "kg", 1, "iso"), add: true, equip: "mancuerna" },
  { ...E("delt_post_maquina", "Deltoides posterior en máquina", {"delt_post": 1}, "kg", 2.5, "iso"), add: true, equip: "maquina" },
  { ...E("biceps_inclinado", "Bíceps inclinado", {"biceps": 1}, "kg", 2, "iso"), add: true, equip: "mancuerna" },
  { ...E("biceps_concentrado", "Bíceps concentrado", {"biceps": 1}, "kg", 2, "iso"), add: true, equip: "mancuerna" },
  { ...E("biceps_barra_z", "Bíceps con barra Z", {"biceps": 1}, "kg", 2.5, "iso"), add: true, equip: "barra" },
  { ...E("biceps_cuerda", "Bíceps con cuerda en polea", {"biceps": 1, "antebrazos": 0.5}, "kg", 2.5, "iso"), add: true, equip: "polea" },
  { ...E("martillo_polea", "Bíceps martillo en polea", {"biceps": 1, "antebrazos": 0.5}, "kg", 2.5, "iso"), add: true, equip: "polea" },
  { ...E("biceps_polea_alta", "Bíceps en polea alta", {"biceps": 1}, "kg", 2.5, "iso"), add: true, equip: "polea" },
  { ...E("press_triceps_z", "Press de tríceps con barra Z", {"triceps": 1, "pecho": 0.5}, "kg", 2.5, "comp"), add: true, equip: "barra" },
  { ...E("triceps_copa", "Tríceps copa", {"triceps": 1}, "kg", 2, "iso"), add: true, equip: "mancuerna" },
  { ...E("triceps_triangulo", "Tríceps en polea con triángulo", {"triceps": 1}, "kg", 2.5, "iso"), add: true, equip: "polea" },
  { ...E("triceps_banco", "Tríceps banco a banco", {"triceps": 1, "pecho": 0.5, "delt_ant": 0.5}, "pc", 2.5, "comp"), add: true, equip: "pc" },
  { ...E("crunch", "Abdominal crunch", {"abdominales": 1}, "pc", 0, "iso"), add: true, equip: "pc" },
  { ...E("crunch_declinado", "Abdominal crunch en banco declinado con peso", {"abdominales": 1}, "kg", 2.5, "iso"), add: true, equip: "mancuerna" },
  { ...E("crunch_maquina", "Abdominal crunch en máquina", {"abdominales": 1}, "kg", 2.5, "iso"), add: true, equip: "maquina" },
  { ...E("crunch_polea", "Abdominal crunch en polea", {"abdominales": 1}, "kg", 2.5, "iso"), add: true, equip: "polea" },
  { ...E("twist_ruso", "Abdominal twist con peso", {"abdominales": 1}, "kg", 1, "iso"), add: true, equip: "mancuerna" },
  { ...E("oblicuos", "Abdominales oblicuos", {"abdominales": 1}, "pc", 0, "iso"), add: true, equip: "pc" },
  { ...E("oblicuos_polea", "Oblicuos en polea", {"abdominales": 1}, "kg", 2.5, "iso"), add: true, equip: "polea" },
  { ...E("oblicuos_maquina", "Oblicuos en máquina", {"abdominales": 1}, "kg", 2.5, "iso"), add: true, equip: "maquina" },
  { ...E("bicicleta", "Abdominal bicicleta", {"abdominales": 1}, "pc", 0, "iso"), add: true, equip: "pc" },
  { ...E("vela", "Abdominal vela", {"abdominales": 1}, "pc", 0, "iso"), add: true, equip: "pc" },
  { ...E("rodilla_pecho", "Abdominal rodilla al pecho", {"abdominales": 1}, "pc", 0, "iso"), add: true, equip: "pc" },
  { ...E("tocar_talon", "Abdominal tocar talón", {"abdominales": 1}, "pc", 0, "iso"), add: true, equip: "pc" },
  { ...E("tocar_pies_peso", "Abdominal tocar pies con peso", {"abdominales": 1}, "kg", 1, "iso"), add: true, equip: "mancuerna" },
  { ...E("pasar_pelota", "Abdominal pasar pelota", {"abdominales": 1}, "pc", 0, "iso"), add: true, equip: "pc" },
  { ...E("jack_knife", "Abdominal jack knife", {"abdominales": 1}, "pc", 0, "iso"), add: true, equip: "pc" },
  { ...E("colgado_piernas", "Elevación de piernas colgado", {"abdominales": 1}, "pc", 0, "iso"), add: true, equip: "pc" },
  { ...E("colgado_rodillas", "Rodillas al pecho colgado", {"abdominales": 1}, "pc", 0, "iso"), add: true, equip: "pc" },
  { ...E("dead_bug", "Dead bug", {"abdominales": 1}, "pc", 0, "iso"), add: true, equip: "pc" },
  { ...E("molino", "Abdominal molino", {"abdominales": 1}, "pc", 0, "iso"), add: true, equip: "pc" },
  { ...E("plank", "Plancha", {"abdominales": 1}, "pc", 0, "iso"), add: true, equip: "pc" },
  { ...E("plank_lateral", "Plancha lateral", {"abdominales": 1}, "pc", 0, "iso"), add: true, equip: "pc" },
  { ...E("dragon_flag", "Dragon flag", {"abdominales": 1}, "pc", 0, "iso"), add: true, equip: "pc" },
  { ...E("rodillo", "Rodillo abdominal", {"abdominales": 1}, "pc", 0, "iso"), add: true, equip: "pc" },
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
for (const e of CATALOG) e.equip = EQUIP_OF[e.id] || e.equip || 'maquina';
const CATALOG_BY_ID = Object.fromEntries(CATALOG.map(e => [e.id, e]));

export function exInfo(state, exId) {
  const base = CATALOG_BY_ID[exId] || state?.customEx?.[exId] || { id: exId, name: exId, muscles: {}, unit: 'kg', inc: 2.5, kind: 'iso' };
  const pref = state?.exPrefs?.[exId] || {};
  const out = { ...base, ...pref };
  // 1.0.2: unidad por gimnasio (p. ej. mancuernas en libras en un gimnasio y en kilos en otro). Gana sobre la unidad general.
  const gu = pref.unitGym?.[state?.settings?.activeGym];
  if (gu === 'kg' || gu === 'lb') out.unit = gu;
  if (out.unit === 'lb' && out.equip === 'mancuerna' && pref.inc == null) out.inc = 5;
  return out;
}
export function allExercises(state) {
  return [...CATALOG, ...Object.values(state?.customEx || {})].map(e => exInfo(state, e.id));
}

// ---------- referencia: las 19 rutinas de Cayo (may 2023 → ago 2026) ----------
// cayo = en cuántas de las 19 rutinas aparece el ejercicio. Rangos y drops: los de sus versiones más recientes.
// focus = series fraccionales objetivo por sesión (propuesta de la especificación: reparte más espalda,
// isquios y cuádriceps, menos brazos y antebrazos que la rutina de agosto 2026; hablarlo con Cayo).
// 1.0.2: variantes de bisagra de cadera (peso muerto y rumano). El plan automático no pone dos el mismo día.
// 1.0.5 · Descanso: el último que el usuario dejó para ese ejercicio; si no, 1:30 músculos grandes y 1:00 chicos.
export const BIG_MUSCLES = new Set(['cuadriceps', 'isquios', 'gluteos', 'espalda', 'pecho', 'lumbares']);
export function restDefault(state, exId) {
  const ex = exInfo(state, exId), S = state.settings;
  if (ex.rest) return ex.rest;
  const main = Object.entries(ex.muscles || {}).sort((a, b) => b[1] - a[1])[0]?.[0];
  return BIG_MUSCLES.has(main) ? (S.restBig ?? 90) : (S.restSmall ?? 60);
}
export const HINGE = new Set(['peso_muerto', 'peso_muerto_sumo', 'peso_muerto_manc', 'rdl', 'rdl_bstance']);
const ABS_ROTATION = ['crunch_polea', 'colgado_piernas', 'plank', 'crunch_maquina', 'oblicuos_polea', 'rodillo', 'dead_bug', 'plank_lateral'];
const I = (ex, sets, lo, hi, cayo, extra = {}) => ({ ex, sets, lo, hi, rir: extra.drop ? 0 : 1, cayo, ...extra });
export const REFERENCE = {
  name: 'Referencia Cayo (19 rutinas, 2023–2026)',
  maxExercises: 10, maxSets: 28,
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
// Nombre visible de una sesión: día de Cayo, rutina guardada o libre.
export function sessionName(se) { return refDay(se?.dayId)?.name || se?.name || 'Libre'; }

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
  const k = setKey(state, set);
  const prev = state.sets.filter(s => s.exId === set.exId && !s.warmup && s.seq < set.seq && s.id !== set.id && setKey(state, s) === k);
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
  const key = currentKey(state, exId);
  const sets = state.sets.filter(s => s.exId === exId && !s.warmup && setKey(state, s) === key).sort((a, b) => a.seq - b.seq);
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
// P-19: el día de Cayo con versión personal usa los ejercicios y la prescripción de esa versión;
// la periodización (descarga y RIR del mesociclo) sigue aplicándose. Sin versión: plan original.
export function planDayFor(state, dayId, date) {
  const base = planDay(state, dayId, date); if (!base) return base;
  const tid = state.dayVersions?.[dayId], t = tid && state.templates?.[tid];
  if (!t || t.archived || !t.items?.length) return base;
  const mi = base.meso;
  // La versión guarda la prescripción base; el ciclo (descarga, RIR de la semana) se aplica solo al empezar.
  const items = t.items.map(it => ({ ...it, sets: mi?.deload ? Math.max(1, Math.ceil(it.sets / 2)) : it.sets, rir: Math.min(4, (it.rir ?? 1) + (mi?.rirAdj || 0)), deload: !!mi?.deload, personal: true, baseSets: it.sets, baseRir: it.rir ?? 1 }));
  return { ...base, items, total: items.reduce((n, x) => n + (x.sets || 0), 0), personal: t.id, personalName: t.name };
}
// P-19: cargas reales de la última vez, serie por serie (solo trabajo, mismo contexto de máquina/unidad/gimnasio).
// Prefiere la última sesión comparable; si en esa se omitió el ejercicio, usa el último historial disponible.
export function lastActuals(state, exId, { excludeSession = null, prefer = null } = {}) {
  const xs = exposures(state, exId).filter(x => x.sessionId !== excludeSession);
  if (!xs.length) return null;
  const pick = (prefer && [...xs].reverse().find(x => prefer(x.sessionId))) || xs.at(-1);
  return { sessionId: pick.sessionId, date: pick.date, comparable: !!(prefer && prefer(pick.sessionId)), sets: pick.sets.map(s => ({ load: +s.load || 0, reps: s.reps, rir: s.rir ?? null })) };
}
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
  // 1.0.5 · Hipertrofia: se parte del día completo de Cayo (sus ejercicios y series). Solo se recorta cuando un músculo
  // pasaría de ~11 series en la sesión (por encima rinde poco), cuando la semana llega al máximo del rango, o por tiempo.
  // Lo que faltó en la semana se recupera solo: el día siguiente que trabaja ese músculo tiene margen hasta 11.
  const SESSION_CAP = 11;
  const cap = m => { const pri = (S.priorities || []).includes(m) ? 2 : 0; const adj = mi.deload ? 0 : (adjs[m] ?? volumeAdj(state, m, date));
    return Math.max(0, Math.min(Math.round(SESSION_CAP * mi.mult) + adj + (mi.deload ? 0 : pri), S.rangeHigh - (done[m] || 0))); };
  const room = m => cap(m) - (planned[m] || 0);
  const minutes = (it, sets) => sets * (exInfo(state, it.ex).kind === 'comp' ? 3.5 : 2.5);
  const budget = S.sessionMinutes || 75;
  const items = [];
  let total = 0, time = 0;
  const push = (it, sets, extra = {}) => {
    const ex = exInfo(state, it.ex);
    const rest = restDefault(state, it.ex);
    // baseSets/baseRir: la prescripción sin ajustes del ciclo (descarga, RIR de la semana). Es lo que se guarda en una rutina.
    const fin = { ...it, ...extra, sets, rest, rir: Math.min(4, (it.rir ?? 1) + mi.rirAdj), deload: mi.deload, baseSets: extra.baseSets ?? sets, baseRir: it.rir ?? 1 };
    items.push(fin); add(it, sets); total += sets; time += minutes(it, sets);
  };
  for (const a0 of day.anchors) {
    let a = a0;
    if (unavailable.has(a.ex)) { const sub = day.pool.find(p => !unavailable.has(p.ex) && prim(p.ex).some(m => prim(a0.ex).includes(m))); if (!sub) continue; a = sub; }
    const n = Math.max(0, ...prim(a.ex).map(need));
    let sets = a.sets + (n > a.sets + 2 ? 1 : 0); // los fijos nunca bajan de lo que prescribe Cayo (salvo descarga)
    const normal = sets;
    if (mi.deload) sets = Math.max(1, Math.ceil(a.sets / 2));
    push(a, sets, { anchor: true, baseSets: normal });
  }
  // Gemelos están previstos en todos los días de pierna, incluso si el objetivo semanal ya se alcanzó.
  const calves=day.pool.find(it=>it.ex==='gemelos');
  if (calves && !items.some(it=>it.ex==='gemelos')) {
    push(calves, mi.deload ? Math.max(1,Math.ceil(calves.sets/2)) : calves.sets, { baseSets: calves.sets });
  }
  // 1.0.2: hip thrust en todos los días de pierna (énfasis en glúteos de Joaquín), aunque el día no lo traiga fijo.
  const legDay = ['cuadriceps', 'isquios', 'gluteos'].some(m => (day.focus[m] || 0) > 0) || !!calves;
  if (legDay && !items.some(it => it.ex === 'hip_thrust') && !unavailable.has('hip_thrust')) {
    const ht = day.pool.find(it => it.ex === 'hip_thrust') || I('hip_thrust', 3, 8, 10, 0);
    push(ht, mi.deload ? 2 : ht.sets, { anchor: true, baseSets: ht.sets });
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
    if (HINGE.has(it.ex) && items.some(x => HINGE.has(x.ex))) continue; // peso muerto y rumano: uno solo por día
    const n = Math.min(...prim(it.ex).map(room));
    if (n < (mi.deload ? 1 : 2)) continue;
    let sets = Math.max(2, Math.min(it.sets, Math.floor(n), REFERENCE.maxSets - total));
    if (mi.deload) sets = Math.max(1, Math.min(sets, Math.ceil(it.sets / 2)));
    if (time + minutes(it, sets) > budget) { sets = Math.floor((budget - time) / (exInfo(state, it.ex).kind === 'comp' ? 3.5 : 2.5)); if (sets < 2) continue; }
    push(it, sets, { baseSets: mi.deload ? it.sets : sets });
  }
  // Abdominales: si están recuperados y la semana no llegó al rango, se proponen 1–2 ejercicios al final del día.
  // Rotan respecto de la última vez que se entrenaron. No cuentan contra el tope de ejercicios del día.
  if (!items.some(it => prim(it.ex).includes('abdominales'))) {
    const refNow = date === ymd(new Date()) ? new Date() : new Date(parseYmd(date).getTime() + 12 * 36e5);
    const rec = recoveryMap(before, refNow).abdominales ?? 100;
    const absDone = done.abdominales || 0;
    if (rec >= 90 && absDone < (S.rangeHigh || 20) / 2) {
      const lastAbs = [...before.sets].reverse().find(x => (exInfo(state, x.exId).muscles.abdominales || 0) >= 1);
      const lastIds = new Set(lastAbs ? before.sets.filter(x => x.date === lastAbs.date && (exInfo(state, x.exId).muscles.abdominales || 0) >= 1).map(x => x.exId) : []);
      const opts = ABS_ROTATION.filter(id => !unavailable.has(id) && state.catalog?.[id] !== null).sort((x, y) => (lastIds.has(x) ? 1 : 0) - (lastIds.has(y) ? 1 : 0));
      const want = absDone < 4 && budget - time >= 12 ? 2 : 1;
      for (const id of opts.slice(0, want)) {
        const it = I(id, 3, 12, 15, 0, { abs: true });
        push(it, mi.deload ? 2 : 3, { baseSets: 3 });
      }
    }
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
    settings: { ...DEFAULT_SETTINGS }, prefs: {}, exPrefs: {}, customEx: {}, templates: {}, weekPlans: {}, dayVersions: {}, routines: {}, activeRoutine: null,
    sessions: {}, sets: [], swims: [], bodies: [], weights: [], measures: [], photos: [], feedback: [],
    lastBackup: null, eventCount: events.length,
  };
  const deleted = new Set(), seenSet = new Set(), edits = [], rests = new Map();
  const sorted = [...events].sort((a, b) => a.seq - b.seq);
  for (const ev of sorted) {
    const p = ev.payload || {};
    switch (ev.type) {
      case 'INIT': Object.assign(st.settings, p.settings || {}); break;
      case 'SETTINGS': Object.assign(st.settings, p); break;
      case 'PREF': Object.assign(st.prefs, p); break;
      case 'EX_PREF': st.exPrefs[p.exId] = { ...(st.exPrefs[p.exId] || {}), ...p }; delete st.exPrefs[p.exId].exId; break;
      case 'EXERCISE': st.customEx[p.id] = { ...(st.customEx[p.id] || {}), ...p }; break;
      // P-18: rutinas guardadas y planes semanales. Un evento con el mismo id reemplaza la versión anterior.
      case 'TEMPLATE': st.templates[p.id] = { ...(st.templates[p.id] || {}), ...p }; break;
      // P-19: versión personal de un día de Cayo (null = volver a la original; la versión queda guardada).
      case 'DAY_VERSION': if (p.dayId) st.dayVersions[p.dayId] = p.templateId || null; break;
      // P-19: la decisión sobre la rutina al cerrar es única por sesión (una confirmación repetida no hace nada).
      case 'SESSION_DECISION': { const se = st.sessions[p.sessionId]; if (se && !se.decision) se.decision = { choice: p.choice, templateId: p.templateId || null, ts: ev.ts }; break; }
      case 'WEEK_PLAN': if (p.active) for (const w of Object.values(st.weekPlans)) w.active = false; st.weekPlans[p.id] = { ...(st.weekPlans[p.id] || {}), ...p }; break;
      case 'ROUTINE_VERSION': st.routines[p.id] = p; st.activeRoutine = p.id; break;
      case 'ROUTINE_ACTIVE': if (st.routines[p.id]) st.activeRoutine = p.id; break;
      case 'SESSION_START': if (st.sessions[p.id]) break; st.sessions[p.id] = { id: p.id, date: p.date, dayId: p.dayId || null, routineId: p.routineId || null, plan: p.plan || null, gymId: p.gymId || null, mesoWeek: p.mesoWeek || null, deload: !!p.deload, name: p.name || null, templateId: p.templateId || null, split: p.split || null, supersets: [], start: ev.ts, end: null, note: '' }; break;
      case 'SESSION_LAYOUT': {
        const se = st.sessions[p.sessionId]; if (!se || se.end) break;
        const clean = xs => Array.isArray(xs) ? [...new Set(xs.filter(x => typeof x === 'string'))] : [];
        se.layout = { order: clean(p.order), omitted: clean(p.omitted), extras: Array.isArray(p.extras) ? p.extras.filter(x=>x && typeof x.slot==='string' && x.slot.startsWith('x') && typeof x.ex==='string').map(x=>({slot:x.slot,ex:x.ex})) : [] };
        break;
      }
      case 'SUPERSET': { const se = st.sessions[p.sessionId]; if (se) { se.supersetTouched = [...new Set([...(se.supersetTouched || []), p.a, p.b])]; se.supersets = se.supersets.filter(x => x.a !== p.a && x.b !== p.b && x.a !== p.b && x.b !== p.a); if (!p.off) se.supersets.push({ a: p.a, b: p.b }); } break; }
      case 'FEEDBACK': st.feedback.push({ ...p, ts: ev.ts }); break;
      case 'MEASURE': st.measures.push({ ...p, ts: ev.ts }); break;
      case 'PHOTO': st.photos.push({ ...p, ts: ev.ts }); break;
      case 'SESSION_END': if (st.sessions[p.id]) { const se = st.sessions[p.id]; se.end = p.at && p.at > se.start && p.at < ev.ts ? p.at : ev.ts; se.note = p.note || ''; const lp = se.pauses?.at(-1); if (lp && !lp.to) lp.to = ev.ts; } break;
      // 1.0.3: reabrir una sesión cerrada para agregar o corregir series. El tiempo cerrado cuenta como pausa.
      case 'SESSION_REOPEN': { const se = st.sessions[p.id]; if (se && se.end) { se.pauses = se.pauses || []; se.pauses.push({ from: se.end, to: ev.ts }); se.reopenedAt = ev.ts; delete se.end; } break; }
      case 'SESSION_PAUSE': { const se = st.sessions[p.id]; if (se && !se.end) { se.pauses = se.pauses || []; const lp = se.pauses.at(-1); if (!lp || lp.to) se.pauses.push({ from: ev.ts, to: null }); } break; }
      case 'SESSION_RESUME': { const se = st.sessions[p.id]; const lp = se?.pauses?.at(-1); if (lp && !lp.to) lp.to = ev.ts; break; }
      case 'SET': {
        if (seenSet.has(p.id)) break; // idempotente: un mismo id nunca crea dos series
        seenSet.add(p.id);
        // Contexto de comparación (0.5.0). Si la serie no lo trae, se toma del estado en ese momento del log:
        // unidad del ejercicio vigente entonces y gimnasio de la sesión. El evento original no se toca.
        const unit = p.unit ?? st.exPrefs[p.exId]?.unit ?? CATALOG_BY_ID[p.exId]?.unit ?? st.customEx[p.exId]?.unit ?? 'kg';
        const gymId = p.gymId ?? st.sessions[p.sessionId]?.gymId ?? null;
        st.sets.push({ ...p, unit, gymId, ctxInferred: p.unit == null || p.gymId == null, seq: ev.seq, ts: ev.ts });
        break;
      }
      case 'SET_EDIT': edits.push({ ...p, ts: ev.ts }); break;
      // Una medición por serie; terminar el descanso después del cero actualiza la misma medición.
      case 'SET_REST': if (Number.isInteger(p.seconds) && p.seconds >= 0) rests.set(p.id, p.seconds); break;
      case 'SWIM': st.swims.push({ ...p, ts: ev.ts }); break;
      case 'BODY': st.bodies.push({ ...p, ts: ev.ts }); break;
      case 'WEIGHT': st.weights.push({ ...p, ts: ev.ts }); break;
      case 'BACKUP': st.lastBackup = ev.ts; break;
      case 'DEL': deleted.add(p.id); break;
    }
  }
  // Correcciones: cada SET_EDIT reemplaza solo los campos que trae; la serie conserva id, orden y fecha.
  const EDITABLE = ['load', 'reps', 'rir', 'warmup', 'drops', 'pain', 'exId', 'machine'];
  for (const e of edits) { const s = st.sets.find(x => x.id === e.id); if (!s) continue; for (const k of EDITABLE) if (k in e) s[k] = e[k]; s.edited = e.ts; }
  st.sets = st.sets.filter(s => !deleted.has(s.id) && !deleted.has(s.sessionId));
  for (const s of st.sets) if (!s.warmup && rests.has(s.id)) s.restSeconds = rests.get(s.id);
  // Con un solo gimnasio configurado, una serie sin gimnasio es inequívoca.
  if ((st.settings.gyms || []).length <= 1) for (const s of st.sets) if (!s.gymId) s.gymId = (st.settings.gyms?.[0] || DEFAULT_GYM).id;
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
  return (now - new Date(open.reopenedAt || open.start)) / 36e5 < 14 ? open : { ...open, stale: true };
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

// Layout visual: las series conservan su slot original aunque cambie la posición.
export function orderedSessionItems(items, layout = {}) {
  const rank = new Map((layout.order || []).map((slot,i)=>[slot,i]));
  return [...items].sort((a,b)=>(rank.get(a.slot)??Infinity)-(rank.get(b.slot)??Infinity));
}
// Promedio histórico de descansos medidos por reloj; no inventa datos para series antiguas.
export function restAverage(state, exId, from = '0000-01-01', to = '9999-12-31') {
  const values = state.sets.filter(s => s.exId === exId && !s.warmup && s.date >= from && s.date <= to && Number.isInteger(s.restSeconds) && s.restSeconds >= 0).map(s => s.restSeconds);
  return { count: values.length, seconds: values.length ? Math.round(values.reduce((a,b) => a+b,0)/values.length) : null };
}
export function sessionSets(state, sessionId) { return state.sets.filter(s => s.sessionId === sessionId).sort((a, b) => a.seq - b.seq); }

// ---------- series duras y conteo semanal ----------
export function isHard(set, settings = DEFAULT_SETTINGS) {
  if (set.warmup) return false;
  if (set.rir == null) return true; // sin RIR anotado se cuenta como estimación de serie de trabajo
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

// ---------- comparabilidad (0.5.0) ----------
// Dos series se comparan solo si comparten unidad y, en equipos que cambian de un gimnasio a otro
// (máquina, polea, máquina de discos, Smith), también gimnasio. No se convierte kg ↔ lb: 'lb' es por lado
// y 'placas' no tiene equivalencia, así que no representan la misma magnitud que 'kg'.
const GYM_BOUND = new Set(['maquina', 'polea', 'disco', 'smith']);
// Los registros antiguos conservan su clave original sin máquina asignada.
export function machineFor(state, exId, gymId = state.settings.activeGym) {
  return gymBound(state, exId) ? state.exPrefs[exId]?.machines?.[gymId] || '' : '';
}
// Máquinas con historial (o elegidas) para un ejercicio en un gimnasio, con cuántas series tiene cada una.
export function machinesOf(state, exId, gymId = state.settings.activeGym) {
  const m = new Map();
  for (const s of state.sets) if (s.exId === exId && !s.warmup && s.gymId === gymId) m.set(s.machine || '', (m.get(s.machine || '') || 0) + 1);
  const cur = machineFor(state, exId, gymId); if (!m.has(cur)) m.set(cur, 0);
  return [...m.entries()].map(([name, n]) => ({ name, n, current: name === cur })).sort((a, b) => (a.name === '' ? -1 : b.name === '' ? 1 : a.name.localeCompare(b.name, 'es')));
}
export function ctxKey(state, exId, unit, gymId, machine = '') {
  const ex = exInfo(state, exId);
  return GYM_BOUND.has(ex.equip) ? `${unit}@${gymId || '?'}${machine ? '#' + encodeURIComponent(machine) : ''}` : String(unit);
}
export const setKey = (state, s) => ctxKey(state, s.exId, s.unit, s.gymId, s.machine);
export const currentKey = (state, exId) => ctxKey(state, exId, exInfo(state, exId).unit, state.settings.activeGym, machineFor(state, exId));
export const gymBound = (state, exId) => GYM_BOUND.has(exInfo(state, exId).equip);
// Contextos con historial para un ejercicio, para avisar cuando el actual no tiene datos pero otro sí.
export function contexts(state, exId) {
  const m = new Map();
  for (const s of state.sets) if (s.exId === exId && !s.warmup) { const k = setKey(state, s); m.set(k, (m.get(k) || 0) + 1); }
  return [...m.entries()].map(([key, n]) => ({ key, n, current: key === currentKey(state, exId) }));
}

// ---------- progresión ----------
// e1RM de Epley con repeticiones efectivas (reps + RIR). Fiable hasta 12 efectivas.
export function e1rm(load, reps, rir = 0) {
  const eff = (+reps || 0) + (rir == null ? 0 : Math.min(+rir, 4));
  if (!(load > 0) || !(reps > 0)) return null;
  return { value: Math.round(load * (1 + eff / 30) * 10) / 10, reliable: eff <= 12 };
}

// Una exposición = las series de trabajo de un ejercicio en una sesión.
// 0.5.0: solo series comparables (mismo contexto). opts.key: clave de contexto; por defecto la actual; null = todas.
export function exposures(state, exId, opts = {}) {
  const key = opts.key === undefined ? currentKey(state, exId) : opts.key;
  const by = new Map();
  for (const s of state.sets) {
    if (s.exId !== exId || s.warmup || state.sessions[s.sessionId]?.deload) continue;
    if (key !== null && setKey(state, s) !== key) continue;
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
  const prevBest = atTop.find(s => +s.reps === maxReps);
  const prevRef = { load: top, reps: maxReps, rir: prevBest?.rir ?? null, date: last.date };
  const painHold = painRepeated(xs);
  const base = r => ({ ...r, prev: prevRef, focus: r.focus ?? (r.load != null && r.load !== top ? 'load' : r.reps != null && r.reps > maxReps ? 'reps' : null), painHold });
  // 0.5.2: con molestias en 2 de las últimas 3 sesiones se suspenden solo las propuestas de AUMENTO
  // (más carga o más repeticiones). Bajar, consolidar o repetir siguen disponibles (brief p. 11, punto 05).
  const out = r => {
    const up = (r.load != null && r.load > top) || (r.load === top && r.reps != null && r.reps > maxReps);
    if (painHold && up) return base({ load: top, reps: maxReps, rir: Math.max(1, target), kind: 'molestia', focus: null,
      why: `Molestias en 2 de las últimas 3 sesiones: no propongo subir. Repetí ${fmt(top)} × ${maxReps} o bajá si molesta. Revisalo con Cayo.` });
    return base(r);
  };
  if (item.amrap || item.hi == null) {
    return out({ load: top, reps: maxReps + 1, rir: 0, kind: 'superar', why: `Al fallo: la última vez ${maxReps} reps con ${fmt(top)}. Buscá ${maxReps + 1}.` });
  }
  const needed = Math.max(1, item.sets || 1);
  const allAtTop = last.sets.length >= needed && last.sets.every(s => (+s.load || 0) === top && +s.reps >= item.hi);
  const missingRir = last.sets.some(s => s.rir == null);
  const minRir = Math.min(...last.sets.map(s => (s.rir == null ? -Infinity : +s.rir)));
  if (allAtTop && missingRir) {
    return out({ load: top, reps: item.hi, rir: target, kind: 'consolidar',
      why: `Llegaste al tope de reps con ${fmt(top)}. Sin RIR completo no puedo confirmar margen para subir: mantené la carga o ajustala según tus sensaciones.` });
  }
  if (allAtTop && minRir >= target) {
    const next = nextLoadUp(state, exId, top);
    const jump = top > 0 ? (next - top) / top : 0;
    return out({ load: next, reps: item.lo, rir: target, kind: 'subir', why: `Llegaste a ${item.hi} en todas las series con ${fmt(top)}: subí a ${fmt(next)} y empezá en ${item.lo}.`,
      ...(jump > 0.1 ? { bigJump: Math.round(jump * 100), alt: { load: top, reps: item.hi, why: `El salto mínimo disponible es +${Math.round(jump * 100)} %: podés mantener ${fmt(top)} una sesión más.` } } : {}) });
  }
  if (allAtTop) {
    return out({ load: top, reps: item.hi, rir: target, kind: 'consolidar', why: `Llegaste al tope pero más cerca del fallo que el objetivo (RIR ${target}): repetí ${fmt(top)} antes de subir.` });
  }
  const prev = xs.at(-2);
  const below = x => { const t = Math.max(...x.sets.map(s => +s.load || 0)); return { t, under: Math.max(...x.sets.filter(s => (+s.load || 0) === t).map(s => +s.reps)) < item.lo }; };
  if (prev) {
    const a = below(last), b = below(prev);
    if (a.under && b.under && a.t === b.t && top > 0) {
      const next = nearestLoad(state, exId, top * 0.92, top);
      return out({ load: next, reps: item.lo, rir: target, kind: 'bajar', why: `Dos sesiones por debajo de ${item.lo} reps con ${fmt(top)}: bajá a ${fmt(next)} (~8 %).` });
    }
  }
  const reps = Math.min(item.hi, maxReps + 1);
  return out({ load: top, reps, rir: target, kind: 'mantener', why: reps > maxReps ? `Mismo peso (${fmt(top)}): sumá 1 repetición, buscá ${reps}.` : `Mismo peso (${fmt(top)}), buscá ${reps} reps en la primera serie.` });
}
// Molestias repetidas: alguna serie con molestia en al menos 2 de las últimas 3 exposiciones.
export function painRepeated(xs) { return xs.slice(-3).filter(x => x.sets.some(s => s.pain)).length >= 2; }

// Ajuste entre series (0.5.0, opcional). Usa la última serie de trabajo de este ejercicio en la sesión.
// Nunca sube por una sola serie buena; si quedó bajo el rango o más cerca del fallo que el objetivo,
// ofrece mantener o bajar un paso y explica por qué.
export function intraSuggestion(state, exId, item = {}, sessionId) {
  const key = currentKey(state, exId);
  const done = state.sets.filter(s => s.sessionId === sessionId && s.exId === exId && !s.warmup && setKey(state, s) === key).sort((a, b) => a.seq - b.seq);
  const last = done.at(-1); if (!last) return null;
  const target = item.rir ?? 1;
  const underRange = item.lo != null && +last.reps < item.lo;
  const underRir = last.rir != null && +last.rir < target;
  if (underRange || underRir) {
    const down = stepLoad(state, exId, +last.load || 0, -1);
    const why = underRange ? `La serie ${done.length} quedó en ${last.reps} reps, debajo de ${item.lo}.` : `La serie ${done.length} quedó a RIR ${last.rir}, más cerca del fallo que el objetivo (${target}).`;
    return { kind: 'ajuste', why: why + ' Elegí: mantener o bajar un paso.', last, options: [
      { id: 'mantener', label: `Mantener ${fmt(last.load)}`, load: +last.load || 0, reps: Math.max(+last.reps || 0, item.lo ?? 0) },
      ...(down < (+last.load || 0) ? [{ id: 'bajar', label: `Bajar a ${fmt(down)}`, load: down, reps: item.lo ?? last.reps }] : []),
    ] };
  }
  return { kind: 'seguir', why: `Serie ${done.length}: ${fmt(last.load)} × ${last.reps}. Repetí la carga.`, last, options: [{ id: 'mantener', label: `Mantener ${fmt(last.load)}`, load: +last.load || 0, reps: +last.reps }] };
}

// D5: estancado = las últimas 3 exposiciones no superan el mejor puntaje anterior.
export function stallInfo(state, exId) {
  const xs = exposures(state, exId);
  if (xs.length < 4) return { stalled: false, n: xs.length };
  const scores = xs.map(x => x.score);
  const bestBefore = Math.max(...scores.slice(0, -3));
  const bestRecent = Math.max(...scores.slice(-3));
  return { stalled: bestRecent <= bestBefore, n: xs.length, bestBefore, bestRecent, recent: xs.slice(-3) };
}

export function stalls(state) {
  const ids = [...new Set(state.sets.map(s => s.exId))];
  return ids.map(id => ({ exId: id, ...stallInfo(state, id) })).filter(x => x.stalled);
}

// ---------- mapa muscular por días de calendario (Atlas, 0.5.0) ----------
// Independiente de recoveryMap: mide días desde la última serie dura que trabajó el músculo (directa o indirecta).
export const RECENCY_COLORS = ['#C4FF30', '#C4FF30', '#90AC44', '#59633F', '#414751'];
export const NO_DATA_COLOR = '#414751';
export const daysBetween = (a, b) => Math.round((parseYmd(b) - parseYmd(a)) / 864e5);
export function recencyLabel(days) { return days == null ? 'Sin datos' : days === 0 ? 'Hoy' : days === 1 ? 'Ayer' : `Hace ${days} días`; }
export function muscleRecency(state, today) {
  const out = {};
  for (const [m] of MUSCLES) out[m] = { date: null };
  for (const s of state.sets) {
    if (!isHard(s, state.settings) || !s.date || s.date > today) continue;
    for (const [m, w] of Object.entries(exInfo(state, s.exId).muscles)) if (w > 0 && out[m] && (!out[m].date || s.date > out[m].date)) out[m].date = s.date;
  }
  for (const m of Object.keys(out)) {
    const d = out[m].date ? daysBetween(out[m].date, today) : null;
    Object.assign(out[m], { days: d, color: d == null ? NO_DATA_COLOR : RECENCY_COLORS[Math.min(d, 4)], label: recencyLabel(d) });
  }
  return out;
}
// Detalle de un músculo: último día, ejercicios y series de ese día, volumen semanal, historial y molestias declaradas.
export function muscleDetail(state, muscle, today) {
  const rec = muscleRecency(state, today)[muscle];
  const byDate = new Map();
  for (const s of state.sets) {
    if (!isHard(s, state.settings) || s.date > today) continue;
    const w = exInfo(state, s.exId).muscles[muscle]; if (!(w > 0)) continue;
    if (!byDate.has(s.date)) byDate.set(s.date, { date: s.date, direct: 0, indirect: 0, ex: new Map() });
    const d = byDate.get(s.date); w >= 1 ? d.direct++ : d.indirect++;
    d.ex.set(s.exId, (d.ex.get(s.exId) || 0) + 1);
  }
  const history = [...byDate.values()].sort((a, b) => cmp(b.date, a.date)).map(d => ({ ...d, exercises: [...d.ex.entries()].map(([exId, n]) => ({ exId, name: exInfo(state, exId).name, n })) }));
  const w = weekSets(state, weekStart(today));
  const fb = state.feedback.filter(f => f.muscle === muscle).sort((a, b) => cmp(b.date, a.date))[0];
  const sore = fb && fb.soreness === 3 && daysBetween(fb.date, today) <= 7 ? { date: fb.date } : null;
  return { muscle, name: MUSCLE_LABEL[muscle], ...rec, last: history[0] || null, history: history.slice(0, 8), week: { frac: w.frac[muscle], direct: w.direct[muscle], freq: w.freq[muscle] }, recovery: recoveryMap(state)[muscle], sore };
}
// Qué ejercicios aportaron a un músculo en una semana (Progreso › Músculos).
export function weekBreakdown(state, ws, muscle) {
  const we = addDays(ws, 7), m = new Map();
  for (const s of state.sets) {
    if (s.date < ws || s.date >= we || !isHard(s, state.settings)) continue;
    const w = exInfo(state, s.exId).muscles[muscle]; if (!(w > 0)) continue;
    const r = m.get(s.exId) || { exId: s.exId, name: exInfo(state, s.exId).name, direct: 0, indirect: 0 };
    w >= 1 ? r.direct++ : r.indirect++; m.set(s.exId, r);
  }
  return [...m.values()].map(r => ({ ...r, frac: r.direct + r.indirect * state.settings.indirect })).sort((a, b) => b.frac - a.frac);
}

// ---------- progreso por período (0.5.0) ----------
export const RANGES = [['4s', '4 sem', 28], ['12s', '12 sem', 84], ['6m', '6 meses', 182], ['1a', '1 año', 365], ['todo', 'Todo', null]];
export function rangeFrom(today, key) { const r = RANGES.find(x => x[0] === key); return r && r[2] ? addDays(today, -r[2] + 1) : '0000-01-01'; }
export function exerciseTimeline(state, exId, from = '0000-01-01', to = '9999-12-31') {
  return exposures(state, exId).filter(x => x.date >= from && x.date <= to).map(x => {
    const top = Math.max(...x.sets.map(s => +s.load || 0));
    const atTop = x.sets.filter(s => (+s.load || 0) === top);
    const best = atTop.reduce((b, s) => (+s.reps > +b.reps ? s : b), atTop[0]);
    return { date: x.date, sessionId: x.sessionId, top, reps: +best.reps, rir: best.rir ?? null, e1rm: x.score, volume: x.sets.reduce((a, s) => a + (+s.load || 0) * (+s.reps || 0), 0), sets: x.sets,
      reliable: x.sets.every(s => (+s.reps || 0) + Math.min(+(s.rir ?? 0), 4) <= 12) };
  });
}
// Resumen comparable: para cada ejercicio con ≥ 2 sesiones comparables en el período, primera vs última (mejor e1RM).
// La curva usa la misma base: en cada semana, promedio de (último puntaje hasta esa semana / primer puntaje del período)
// entre los ejercicios que ya tienen dato; el último punto coincide con el porcentaje del titular.
export function periodSummary(state, today, rangeKey) {
  const from = rangeFrom(today, rangeKey);
  const ids = [...new Set(state.sets.filter(s => !s.warmup && s.date >= from && s.date <= today).map(s => s.exId))];
  const per = [], single = [];
  for (const id of ids) {
    const tl = exerciseTimeline(state, id, from, today);
    if (tl.length >= 2 && tl[0].e1rm > 0) per.push({ exId: id, name: exInfo(state, id).name, tl, first: tl[0], last: tl.at(-1), pct: Math.round((tl.at(-1).e1rm / tl[0].e1rm - 1) * 1000) / 10 });
    else if (tl.length === 1) single.push({ exId: id, name: exInfo(state, id).name, tl });
  }
  per.sort((a, b) => b.pct - a.pct);
  const overall = per.length ? Math.round((per.reduce((a, p) => a + p.tl.at(-1).e1rm / p.tl[0].e1rm, 0) / per.length - 1) * 1000) / 10 : null;
  const start = per.length ? per.map(p => p.first.date).sort()[0] : null;
  const curve = [];
  if (start) for (let ws = weekStart(start); ws <= today; ws = addDays(ws, 7)) {
    const we = addDays(ws, 6) < today ? addDays(ws, 6) : today;
    const r = per.map(p => { const upto = p.tl.filter(x => x.date <= we); return upto.length ? upto.at(-1).e1rm / p.tl[0].e1rm : null; }).filter(x => x != null);
    curve.push({ ws, value: r.length ? Math.round((r.reduce((a, b) => a + b, 0) / r.length) * 1000) / 10 : null, n: r.length });
  }
  return { from, to: today, overall, per, single, curve, coverage: { compared: per.length, total: ids.length }, stalls: stalls(state).filter(x => x.recent.at(-1).date >= from) };
}
// Rango y RIR de referencia para un ejercicio: el de Cayo si está en la referencia, si no 3 × 8–12 a RIR 1.
export function refItem(exId) {
  for (const d of REFERENCE.days) { const it = [...d.anchors, ...d.pool].find(x => x.ex === exId); if (it) return it; }
  return { ex: exId, sets: 3, lo: 8, hi: 12, rir: 1 };
}
// Meta por ejercicio (EX_PREF goal { load, reps }): mejor carga lograda con al menos esas reps, en el contexto actual.
export function goalProgress(state, exId) {
  const g = exInfo(state, exId).goal; if (!g?.load) return null;
  const ok = exposures(state, exId).flatMap(x => x.sets).filter(s => +s.reps >= (g.reps || 1));
  const best = ok.length ? Math.max(...ok.map(s => +s.load || 0)) : null;
  return { ...g, best, pct: best != null ? Math.round((best / g.load) * 100) : null };
}

// ---------- integridad, CSV y verificación de respaldo (0.5.0) ----------
export function stateCounts(state) {
  return { sesiones: Object.keys(state.sessions).length, series: state.sets.length, nados: state.swims.length, inbody: state.bodies.length, pesos: state.weights.length, medidas: state.measures.length, fotos: state.photos.length, sensaciones: state.feedback.length,
    rutinas: Object.values(state.templates || {}).filter(t => !t.archived).length, planes: Object.keys(state.weekPlans || {}).length, ejercicios: Object.keys(state.customEx || {}).length,
    preferencias: Object.keys(state.prefs || {}).filter(k => !k.startsWith('_')).length, ajustesEjercicio: Object.keys(state.exPrefs || {}).length, gimnasios: (state.settings.gyms || []).length };
}
// 0.6.1: las preferencias de 0.6.0 vivían solo en localStorage (te.forza), fuera del respaldo.
// Devuelve los eventos que las pasan al registro. Idempotente: solo copia claves que el registro no tiene,
// y los descansos por ejercicio (rests → EX_PREF.rest) una única vez, sin pisar un descanso explícito.
export function prefsMigration(state, ls) {
  const src = ls && typeof ls === 'object' ? ls : {};
  const { rests, ...rest } = src;
  const have = state.prefs || {};
  const patch = Object.fromEntries(Object.entries(rest).filter(([k, v]) => !k.startsWith('_') && have[k] === undefined && v !== undefined));
  const first = !have._migratedLS;
  const out = [];
  if (first || Object.keys(patch).length) out.push(['PREF', { ...patch, ...(first ? { _migratedLS: true } : {}) }]);
  if (first) for (const [exId, sec] of Object.entries(rests || {})) {
    const v = Number(sec);
    if (!(v >= 15 && v <= 900)) continue;
    if (state.exPrefs?.[exId]?.rest != null) continue;
    out.push(['EX_PREF', { exId, rest: v }]);
  }
  return out;
}
// Revisa un respaldo en una base temporal (replay en memoria) antes de reemplazar nada.
export function verifyBackup(events) {
  const errors = [];
  const seqs = new Set();
  for (const e of events) {
    if (!Number.isInteger(e.seq) || e.seq < 1) { errors.push('Evento sin número de orden válido'); break; }
    if (seqs.has(e.seq)) { errors.push('Números de orden repetidos'); break; }
    seqs.add(e.seq);
    if (typeof e.type !== 'string' || !e.ts) { errors.push('Evento sin tipo o fecha'); break; }
  }
  let counts = null;
  try { counts = stateCounts(replay(events)); } catch (e) { errors.push('No se pudo reconstruir: ' + e.message); }
  return { ok: !errors.length, errors, counts, events: events.length };
}
// CSV de series (sin fotos ni medidas).
export function exportCSV(state) {
  const q = v => { const t = String(v ?? ''); return /[",\n;]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; };
  const gyms = Object.fromEntries(state.settings.gyms.map(g => [g.id, g.name]));
  const rows = [['fecha', 'sesion', 'dia', 'ejercicio', 'carga', 'unidad', 'gimnasio', 'reps', 'rir', 'calentamiento', 'drops', 'molestia', 'corregida', 'maquina', 'descanso_segundos'].join(',')];
  for (const s of [...state.sets].sort((a, b) => cmp(a.date, b.date) || a.seq - b.seq)) {
    const se = state.sessions[s.sessionId];
    rows.push([s.date, s.sessionId, refDay(se?.dayId)?.name || '', exInfo(state, s.exId).name, s.load ?? '', s.unit, gyms[s.gymId] || '', s.reps, s.rir ?? '', s.warmup ? 1 : 0, (s.drops || []).map(d => `${d.load}x${d.reps}`).join('|'), s.pain || '', s.edited ? 1 : 0, s.machine || '', s.restSeconds ?? ''].map(q).join(','));
  }
  return rows.join('\n') + '\n';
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
  if (j.app !== 'training-engine' || !Array.isArray(j.events)) throw new Error('Respaldo incompatible con FORZA');
  if (j.schema_version > SCHEMA_VERSION) throw new Error('El respaldo es de una versión más nueva de la app: actualizá primero');
  return j.events;
}

// Texto para auditar con una IA: contexto + CSV de series.
export function exportForAI(state, today) {
  const r = routine(state);
  const head = `Datos de FORZA al ${today}. Rutina activa: ${r ? r.name : 'ninguna'}. Fase: ${state.settings.phase || 's/d'}.
Serie dura = RIR <= ${state.settings.hardRir}, sin calentamientos. Si falta RIR, se cuenta como estimación de serie de trabajo. Conteo fraccional: indirectas = ${state.settings.indirect}.
Analizá progresión por ejercicio, volumen semanal por músculo y estancamientos. Separá lo demostrado de lo supuesto.`;
  const rows = ['fecha,ejercicio,carga,unidad,reps,rir,calentamiento,drops,molestia'];
  for (const s of [...state.sets].sort((a, b) => cmp(a.date, b.date) || a.seq - b.seq)) {
    const ex = exInfo(state, s.exId);
    rows.push([s.date, `"${ex.name}"`, s.load ?? '', s.unit || ex.unit, s.reps, s.rir ?? '', s.warmup ? 1 : 0, (s.drops || []).map(d => `${d.load}x${d.reps}`).join('|'), s.pain || ''].join(','));
  }
  const swims = ['fecha,minutos,esfuerzo,metros', ...state.swims.map(x => [x.date, x.minutes, x.rpe, x.meters ?? ''].join(','))];
  const body = ['fecha,peso,musculo_esqueletico,grasa,estandar', ...state.bodies.map(b => [b.date, b.weight ?? '', b.smm ?? '', b.fat ?? '', b.standard ? 1 : 0].join(','))];
  return `${head}\n\n## Series\n${rows.join('\n')}\n\n## Natación\n${swims.join('\n')}\n\n## InBody\n${body.join('\n')}\n`;
}

// ---------- 1.0.2 · gemelos: rodilla flexionada (sentado, sóleo) vs extendida (de pie, gastrocnemio) ----------
// No hay una constante publicada para convertir cargas entre máquinas: el factor se calibra con los datos de la persona
// (mejor e1RM flexionada / mejor e1RM extendida). Sin datos de ambas, se usa 0,70 como estimación inicial (con la rodilla
// a 90° el gastrocnemio aporta poco y el par de flexión plantar cae). Siempre se informa como estimación.
export const CALF_VARIANTS = { flex: 'gemelos_sentado', ext: 'gemelos' };
export const CALF_DEFAULT_RATIO = 0.7;
const bestE1 = (state, exId) => Math.max(0, ...state.sets.filter(x => x.exId === exId && !x.warmup).map(x => e1rm(+x.load, x.reps, x.rir)?.value || 0));
export function calfRatio(state) {
  const f = bestE1(state, CALF_VARIANTS.flex), e = bestE1(state, CALF_VARIANTS.ext);
  return f > 0 && e > 0 ? { ratio: Math.round(f / e * 100) / 100, calibrated: true } : { ratio: CALF_DEFAULT_RATIO, calibrated: false };
}
// Carga en "equivalente extendido" (para comparar ambas variantes en una sola escala).
export function calfEquivalent(state, exId, load, reps, rir) {
  const v = e1rm(+load, reps, rir)?.value; if (!v) return null;
  const { ratio, calibrated } = calfRatio(state);
  return { e1rmExt: Math.round((exId === CALF_VARIANTS.flex ? v / ratio : v) * 10) / 10, ratio, calibrated };
}
// Esfuerzo de gemelos en una sesión: promedio de las 3 mejores series del día respecto de la mejor marca histórica
// (ambas en equivalente extendido). 100 % = igualó su mejor marca.
export function calfEffort(state, sessionId) {
  const ids = new Set(Object.values(CALF_VARIANTS));
  const eq = x => calfEquivalent(state, x.exId, x.load, x.reps, x.rir)?.e1rmExt || 0;
  const all = state.sets.filter(x => ids.has(x.exId) && !x.warmup);
  const today = all.filter(x => x.sessionId === sessionId).map(eq).sort((a, b) => b - a).slice(0, 3);
  const best = Math.max(0, ...all.map(eq));
  if (!today.length || !best) return null;
  return { pct: Math.round(today.reduce((a, b) => a + b, 0) / today.length / best * 100), sets: today.length };
}
