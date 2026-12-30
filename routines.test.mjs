// P-18: generador, divisiones, plan semanal, rutinas guardadas, ejercicios propios y fichas.
import assert from 'node:assert/strict';
import * as E from './engine.js';
import * as R from './routines.js';
import * as L from './library.js';

let seq = 0;
const ev = (type, payload) => ({ seq: ++seq, id: 'e' + seq, ts: '2027-01-11T18:00:00Z', type, payload, v: 1 });
const base = [ev('INIT', { settings: E.DEFAULT_SETTINGS })];
const st0 = E.replay(base);
const prim = (id, m) => (E.exInfo(st0, id).muscles[m] || 0) >= 1;

// Cada división cubre sus zonas y respeta el tiempo.
for (const [k, sp] of Object.entries(R.SPLITS)) {
  const w = R.generateWorkout(st0, k, { minutes: 60 });
  assert.ok(w.items.length >= 3, k);
  assert.ok(w.minutes <= 60, `${k} entra en 60 min`);
  assert.equal(new Set(w.items.map(i => i.ex)).size, w.items.length, `${k} sin repetidos`);
  const first = sp.slots[0].m; assert.ok(prim(w.items[0].ex, first), `${k} empieza por ${first}`);
}
// Upper de 35 min: entra, sin bajar de 2 series, y cubre pecho y espalda.
const up = R.generateWorkout(st0, 'upper', { minutes: 35 });
assert.ok(up.minutes <= 35); assert.ok(up.items.every(i => i.sets >= 2));
assert.ok(up.items.some(i => prim(i.ex, 'pecho')) && up.items.some(i => prim(i.ex, 'espalda')));
// Objetivo fuerza cambia los rangos; prioridades suman una serie.
const fz = R.generateWorkout(st0, 'push', { goal: 'fuerza' });
assert.equal(fz.items.find(i => E.exInfo(st0, i.ex).kind === 'comp').lo, 4);
const pri = R.generateWorkout(st0, 'pull', { priorities: ['biceps'] });
assert.ok(pri.items.filter(i => prim(i.ex, 'biceps')).every(i => i.sets === 4));
// Solo mancuernas: ningún ejercicio de otro equipo; si falta equipo para un músculo, avisa.
const db = R.generateWorkout(st0, 'full', { equip: ['mancuerna'] });
assert.ok(db.items.every(i => E.exInfo(st0, i.ex).equip === 'mancuerna'));
assert.ok(db.warnings.some(w => /Sin ejercicio disponible/.test(w)));
// Máquina ocupada (no disponible en el gimnasio): no se propone.
const busy = E.replay([...base, ev('SETTINGS', { gyms: [{ ...E.DEFAULT_GYM, unavailable: ['jalon', 'remo_maquina'] }] })]);
assert.ok(R.generateWorkout(busy, 'upper').items.every(i => !['jalon', 'remo_maquina'].includes(i.ex)));
// Regenerar uno solo: mismo músculo, el resto intacto.
const reg = R.regenerateItem(st0, up.items, 1);
assert.notEqual(reg[1].ex, up.items[1].ex);
assert.ok(prim(reg[1].ex, Object.entries(E.exInfo(st0, up.items[1].ex).muscles).find(([, w]) => w >= 1)[0]));
assert.deepEqual(reg.filter((_, i) => i !== 1), up.items.filter((_, i) => i !== 1));
assert.notEqual(reg, up.items, 'no muta el original');

// Plan semanal PPL lun–sáb: lunes push, martes pull, domingo descanso con próximo día.
const plan = [...base, ev('WEEK_PLAN', { id: 'W1', name: 'PPL', split: 'ppl', days: [1, 2, 3, 4, 5, 6], start: '2027-01-11', active: true })];
const sp = E.replay(plan);
assert.equal(R.planForDate(sp, '2027-01-11').split, 'push');
assert.equal(R.planForDate(sp, '2027-01-12').split, 'pull');
assert.equal(R.planForDate(sp, '2027-01-14').split, 'push');
const sun = R.planForDate(sp, '2027-01-17'); assert.equal(sun.rest, true); assert.equal(sun.next.split, 'push');
// Una sesión aislada no cambia el calendario del plan.
const withSession = E.replay([...plan, ev('SESSION_START', { id: 'S1', date: '2027-01-11', name: 'Brazos', plan: [] })]);
assert.equal(R.planForDate(withSession, '2027-01-12').split, 'pull');
// Activar otro plan desactiva el anterior.
const two = E.replay([...plan, ev('WEEK_PLAN', { id: 'W2', name: 'UL', split: 'ul', days: [1, 2, 4, 5], start: '2027-01-11', active: true })]);
assert.equal(Object.values(two.weekPlans).filter(w => w.active).length, 1);
assert.equal(R.planForDate(two, '2027-01-11').split, 'upper');
assert.deepEqual(R.weekPreview('ul', [1, 2, 4, 5]).map(d => d.split), ['upper', 'lower', null, 'upper', 'lower', null, null]);

// Rutina guardada: empezar crea una copia; editar la sesión no cambia la plantilla.
const tplItems = up.items.map(x => ({ ...x }));
const sessPlan = R.toSessionPlan(tplItems, 'Upper 35');
sessPlan[0].sets = 9;
assert.notEqual(tplItems[0].sets, 9);
let st = E.replay([...base, ev('TEMPLATE', { id: 'T1', name: 'Upper 35', split: 'upper', items: tplItems }), ev('TEMPLATE', { id: 'T1', name: 'Upper corto' })]);
assert.equal(st.templates.T1.name, 'Upper corto'); assert.equal(st.templates.T1.items.length, tplItems.length, 'editar el nombre conserva los ejercicios');
st = E.replay([...base, ev('TEMPLATE', { id: 'T1', name: 'X', items: tplItems }), ev('TEMPLATE', { id: 'T1', archived: true })]);
assert.equal(E.stateCounts(st).rutinas, 0, 'archivada no cuenta como activa');
// La sesión desde una rutina conserva nombre y plantilla; su nombre visible no depende de Cayo.
const ss = E.replay([...base, ev('SESSION_START', { id: 'S2', date: '2027-01-12', name: 'Upper 35', templateId: 'T1', plan: sessPlan })]).sessions.S2;
assert.equal(E.sessionName(ss), 'Upper 35'); assert.equal(ss.templateId, 'T1');
assert.equal(E.sessionName({ dayId: 'd1' }), 'Cuádriceps'); assert.equal(E.sessionName({}), 'Libre');

// Ejercicio propio: renombrar conserva id e historial; archivar lo oculta sin borrar series.
let ce = [...base, ev('EXERCISE', { id: 'u_1', name: 'Remo en T', muscles: { espalda: 1, biceps: 0.5 }, unit: 'kg', inc: 2.5, kind: 'comp', equip: 'barra', custom: true }),
  ev('SESSION_START', { id: 'S3', date: '2027-01-12', plan: [] }), ev('SET', { id: 's1', sessionId: 'S3', date: '2027-01-12', exId: 'u_1', load: 40, reps: 10, rir: 1 }),
  ev('EXERCISE', { id: 'u_1', name: 'Remo en T (agarre neutro)' })];
let sc = E.replay(ce);
assert.equal(E.exInfo(sc, 'u_1').name, 'Remo en T (agarre neutro)'); assert.equal(E.exInfo(sc, 'u_1').equip, 'barra', 'renombrar conserva el resto');
assert.equal(sc.sets.filter(s => s.exId === 'u_1').length, 1);
sc = E.replay([...ce, ev('EXERCISE', { id: 'u_1', archived: true })]);
assert.equal(E.exInfo(sc, 'u_1').archived, true); assert.equal(sc.sets.length, 1, 'archivar conserva el historial');
// El generador puede usar ejercicios propios (no archivados).
assert.ok(R.generateWorkout(E.replay(ce.slice(0, 2)), 'pull', { equip: ['barra'] }).items.some(i => i.ex === 'u_1'));

// Fichas: las 56 del catálogo, búsqueda por alias en inglés, duplicados y búsqueda externa sin datos personales.
assert.equal(E.CATALOG.filter(x => !L.FICHAS[x.id]).length, 0, 'todas las fichas');
for (const [id, f] of Object.entries(L.FICHAS)) { assert.ok(f.desc && f.setup && f.steps.length >= 2 && f.errors.length >= 1 && f.tips.length >= 1, id); for (const a of f.alt) assert.ok(E.CATALOG.some(x => x.id === a), id + '→' + a); }
const all = E.allExercises(st0);
assert.equal(L.searchExercises(all, 'lat pulldown')[0].id, 'jalon', 'lat pulldown → jalón primero');
// 1.0.2: palabras clave y búsqueda tolerante para todos los ejercicios
assert.equal(L.searchExercises(all, 'outductores')[0].id, 'abduccion', 'outductores → abducción');
assert.ok(L.searchExercises(all, 'sentadila').some(x => x.id === 'sentadilla_libre'), 'un error de tipeo');
assert.ok(L.searchExercises(all, 'pantorilla').some(x => x.id === 'gemelos'), 'pantorrilla mal escrita');
assert.ok(L.searchExercises(all, 'culo').some(x => x.id === 'hip_thrust'), 'por músculo coloquial');
assert.equal(L.searchExercises(all, 'zzqx').length, 0, 'sin inventar resultados');
assert.ok(L.searchExercises(all, 'press inclinado').length >= 2);
assert.ok(L.similarExercises(all, 'Prensa 45').some(x => x.id === 'prensa'), 'detecta duplicado');
assert.equal(L.similarExercises(all, 'Hiperextensión inversa reverse').length, 0);
assert.equal(L.fichaOf(st0, E.exInfo(st0, 'prensa')).status, 'Pendiente de revisión por Cayo');
const own = E.replay([...base, ev('EX_PREF', { exId: 'prensa', ficha: { tips: ['Asiento en 4'], source: 'propia' } })]);
assert.deepEqual(L.fichaOf(own, E.exInfo(own, 'prensa')).tips, ['Asiento en 4']);
assert.ok(L.fichaOf(own, E.exInfo(own, 'prensa')).steps.length, 'las notas propias se suman a la ficha base');
const u = L.videoSearchUrl('Remo en T', 'neutro', 'Barra'); assert.match(u, /^https:\/\/www\.youtube\.com\/results\?search_query=Remo%20en%20T%20neutro%20Barra/);

// Respaldo: rutinas, planes, ejercicios propios y fichas viajan y se restauran iguales.
const full = [...ce, ev('TEMPLATE', { id: 'T1', name: 'Upper', items: tplItems }), ...plan.slice(1), ev('EX_PREF', { exId: 'prensa', ficha: { tips: ['x'] } })];
const back = E.parseBackup(JSON.stringify(E.makeBackup(full, '0.8.0')));
const a = E.replay(full), b = E.replay(back);
assert.deepEqual(E.stateCounts(a), E.stateCounts(b));
assert.deepEqual(b.templates, a.templates); assert.deepEqual(b.weekPlans, a.weekPlans); assert.deepEqual(b.customEx, a.customEx);
assert.equal(E.stateCounts(a).rutinas, 1); assert.equal(E.stateCounts(a).planes, 1); assert.equal(E.stateCounts(a).ejercicios, 1);
// Auditoría 10:11 · 1. Las prioridades sobreviven al recorte por tiempo.
for (const m of [35, 30]) {
  const w = R.generateWorkout(st0, 'upper', { minutes: m, priorities: ['triceps'] });
  assert.ok(w.items.some(i => prim(i.ex, 'triceps')), `upper ${m} min conserva tríceps prioritario`);
  assert.equal(R.priorityGaps(st0, w.items, ['triceps']).length, 0);
  assert.ok(w.warnings.some(x => /Tríceps/.test(x)), 'avisa que conservó la prioridad');
}
const two2 = R.generateWorkout(st0, 'upper', { minutes: 30, priorities: ['triceps', 'biceps'] });
assert.ok(two2.items.some(i => prim(i.ex, 'triceps')) && two2.items.some(i => prim(i.ex, 'biceps')), 'dos prioridades se conservan');
assert.ok(R.generateWorkout(st0, 'upper', { minutes: 35 }).items.every(i => !prim(i.ex, 'triceps')), 'sin prioridad, el recorte sigue igual');
assert.deepEqual(R.priorityGaps(st0, [{ ex: 'press_banca' }], ['triceps', 'pecho']), ['triceps']);
assert.ok(R.generateWorkout(st0, 'upper', { priorities: ['gluteos'] }).warnings.some(x => /no entra en Upper/.test(x)), 'prioridad fuera de la división: avisa');
// Auditoría 10:11 · 2. Solo se comparan sesiones equivalentes.
const S = (id, o) => ({ id, plan: [{ ex: 'jalon', sets: 3, lo: 8, hi: 10, rir: 1 }], ...o });
assert.equal(R.comparable(S('a', { templateId: 'T1' }), S('b', { templateId: 'T2' })), false, 'Upper y Lower guardadas no se comparan');
assert.equal(R.comparable(S('a', { templateId: 'T1' }), S('b', { templateId: 'T1' })), true, 'misma rutina sí');
assert.equal(R.comparable(S('a', {}), S('b', {})), false, 'sesiones libres no se comparan');
assert.equal(R.comparable(S('a', { templateId: 'T1' }), S('b', {})), false);
assert.equal(R.comparable(S('a', { dayId: 'd1' }), S('b', { dayId: 'd1' })), true, 'mismo día de Cayo sí');
assert.equal(R.comparable(S('a', { dayId: 'd1' }), S('b', { templateId: 'T1' })), false, 'Cayo y rutina propia no');
const pl = exs => exs.map(ex => ({ ex }));
assert.equal(R.comparable(S('a', { split: 'upper', plan: pl(['jalon', 'press_banca']) }), S('b', { split: 'upper', plan: pl(['press_banca', 'jalon']) })), true, 'misma división y ejercicios sí');
assert.equal(R.comparable(S('a', { split: 'upper', plan: pl(['jalon']) }), S('b', { split: 'upper', plan: pl(['remo_maquina']) })), false, 'misma división con otros ejercicios no');
assert.equal(R.comparable(S('a', { split: 'upper', plan: pl(['jalon']) }), S('b', { split: 'lower', plan: pl(['jalon']) })), false);
assert.equal(E.replay([...base, ev('SESSION_START', { id: 'Sx', date: '2027-01-12', split: 'upper', plan: [] })]).sessions.Sx.split, 'upper');
// P2 auditoría 10:49: misma rutina guardada con ejercicios distintos no se compara.
{
  const pl = xs => xs.map(ex => ({ ex, sets: 3, lo: 8, hi: 10, rir: 1 }));
  const a = { id: 'a', templateId: 'T', plan: pl(['jalon', 'remo_t']) };
  assert.equal(R.comparable(a, { id: 'b', templateId: 'T', plan: pl(['remo_t', 'jalon']) }), true, 'mismo contenido en otro orden: comparable');
  assert.equal(R.comparable(a, { id: 'c', templateId: 'T', plan: pl(['jalon', 'curl']) }), false, 'misma plantilla, otro ejercicio: no comparable');
  assert.equal(R.comparable(a, { id: 'd', templateId: 'T', plan: pl(['jalon', 'remo_t', 'curl']), layout: { omitted: ['i2'] } }), true, 'omitido no cuenta');
  assert.equal(R.comparable(a, { id: 'e', templateId: 'T', plan: pl(['jalon']), layout: { extras: [{ slot: 'x1', ex: 'remo_t' }] } }), true, 'extra agregado sí cuenta');
  assert.deepEqual(R.validateItem({ sets: 3, lo: 8, hi: 10, rir: 1, rest: 120 }), []);
  assert.deepEqual(R.validateItem({ sets: 0, lo: 8, hi: 6, rir: 5, rest: 10 }).sort(), ['hi', 'rest', 'rir', 'sets']);
}
// 0.9.2: todos los ejercicios de las rutinas de Cayo se encuentran para agregarlos en cualquier día.
{
  const CAYO_PDF = ["abdominal bicicleta", "abdominal colgado piernas estiradas", "abdominal colgado rodilla al pecho alternado", "abdominal crunch", "abdominal crunch c/ peso banco inclinado", "abdominal crunch maquina", "abdominal crunch máquina", "abdominal crunch normal", "abdominal crunch polea", "abdominal dead bug", "abdominal dead bug c/ pelota", "abdominal molino", "abdominal pasar pelota", "abdominal rodilla al pecho", "abdominal tocar pies peso", "abdominal twist", "abdominales oblicuos", "abdominales oblicuos acostado", "abdominales oblicuos máquina", "antebrazos", "antebrazos prono", "antebrazos prono c/ barra", "antebrazos supino", "antebrazos supino c/ barra", "bicicleta", "bíceps", "bíceps alternado", "bíceps banco scott", "bíceps banco scott máquina", "bíceps barra", "bíceps barra z", "bíceps barra z agarre cerrado", "bíceps c/ cuerda polea", "bíceps concentrado", "bíceps inclinado", "bíceps lateral", "bíceps lateral polea", "bíceps martillo", "bíceps martillo alternado", "bíceps martillo inclinado alternado", "bíceps martillo polea", "bíceps polea", "bíceps polea barra", "bíceps polea barra z agarre cerrado", "bíceps polea c/ cuerdas", "bíceps polea cuerdas", "caminata lateral", "crossover desde abajo", "crossover polea", "crossover polea desde abajo", "crossover polea desde arriba", "crunch c/ peso banco declinado", "crunch máquina", "deltoides posterior c/ mancuernas", "deltoides posterior máquina", "deltoides posterior polea", "deltoides posterior polea máquina", "deltoides posterior sentado", "deslizar pelota", "dips", "dips tríceps", "dominada agarre neutro", "dominadas", "dominadas agarre neutro", "dominadas neutras", "dragon flag", "dragonflag", "elevacion frontal c/ cuerdas", "elevación frontal c/ cuerdas", "elevación frontal c/ disco", "elevación frontal c/ mancuernas alternado", "elevación lateral polea", "espalda baja", "espalda baja alemanes", "espalda baja maquina", "espalda baja máquina", "espalda c/ barra", "espalda c/ mancuernas", "estocada estacionaria smith", "estocadas", "estocadas búlgaras", "estocadas caminando", "estocadas smith", "extensión glúteos/espalda baja", "face pull", "facepull", "giro antebrazos c/ barra", "giro hombros", "giros muñeca c/ elástico", "hip thrust", "hip thrust máquina", "hombro arnold", "hombro frontal alternado", "hombro l", "hombro lateral", "hombro lateral frontal", "hombro lateral iso alternado", "hombro v", "isometrico p/ hombros", "isquio camilla", "isquio máquina sentado", "isquio sentado máquina", "isquiotibiales camilla", "isquiotibiales maquina sentado", "isquiotibiales máquina", "isquiotibiales máquina sentado", "isquiotibiales sentado", "jack knife piernas juntas", "jalón", "jalón lateral", "jalón supino", "lateral", "lateral c/ mancuernas", "maquina abducción", "maquina aduccion", "maquina aductores", "marcha", "máquina abducción", "máquina abductores", "máquina aductores", "máquina cuádriceps", "máquina cuádriceps c/", "máquina cuádriceps excentricas", "máquina cuádriceps excéntricas", "máquina inductores", "oblicuos acostado", "oblicuos máquina", "oblicuos máquina polea", "oblicuos polea", "pantorrillas", "pantorrillas puntas adentro", "pantorrillas puntas afuera", "pantorrillas sentado", "pasar pelota", "patada gluteos", "patada máquina", "peso muerto", "peso muerto c/ barra", "peso muerto c/ mancuerna", "peso muerto c/ mancuernas", "peso muerto sumó", "plank", "plank lateral", "plank marcha", "plank sobre pelota", "prensa", "prensa horizontal", "press hombro", "press hombros alternado", "press hombros arnold", "press hombros c/ mancuernas", "press hombros mancuernas", "press hombros maquina", "press hombros máquina", "press hombros máquina agarre neutro", "press hombros smith", "press hombros smith mancuernas", "press inclinado c/ barra", "press inclinado c/ mancuernas", "press inclinado mancuernas", "press militar", "press militar c/ barra sentado", "press militar maquina", "press militar máquina", "press militar smith", "press máquina", "press pectoral máquina", "press plano barra", "press plano c/ barra", "press plano c/ barra agarre cerrado", "press plano c/ mancuernas", "press tríceps barra z", "press tríceps c/ mancuernas", "pull down", "pull down c/ barra", "pull over", "rdl", "rdl b-stance", "remo", "remo alto", "remo barra olímpica", "remo c/ barra", "remo c/ barra agarre invertido", "remo c/ mancuernas", "remo maquina", "remo máquina", "remo máquina agarre prono", "remo máquina prono", "remo polea", "rodilla al pecho", "rodillo", "rotación antebrazos c/ elástico", "rotación oblicuos polea", "rotación polea", "rotador", "rotador externo c/ elástico", "rotador externo c/ mancuerna", "rotador interno c/ elástico", "rotador interno externo", "rotador isométrico", "rotadores interno externo", "sentadilla", "sentadilla bulgara", "sentadilla búlgara", "sentadilla búlgara smith", "sentadilla c/ barra", "sentadilla goblet", "sentadilla hack pendulo", "sentadilla isométrica", "sentadilla libre", "sentadilla libre smith", "sentadilla smith", "serrucho", "superserie antebrazos c/ mancuernas", "tocar pies c/ peso", "tocar talón", "tríceps", "tríceps banca banca", "tríceps barra z", "tríceps c/ mancuernas", "tríceps c/ mancuernas alternado", "tríceps copa", "tríceps patada", "tríceps patada polea", "tríceps polea", "tríceps polea c/ cuerda", "tríceps polea c/ cuerdas", "tríceps polea c/ triángulo", "tríceps polea extensión", "tríceps polea patada", "twist c/ peso", "twist disco", "vela", "vuelo espalda máquina", "vuelo inclinado c/ mancuernas", "vuelo inclinado pectorales mancuernas", "vuelo lateral", "vuelo lateral c/ mancuernas", "vuelo lateral iso alternado", "vuelo lateral máquina", "vuelo lateral polea", "vuelo lateral sentado", "vuelo maquina", "vuelo mariposa", "vuelo máquina", "vuelo pectoral máquina", "vuelo pectorales máquina", "vuelo plano c/ mancuernas", "vuelo polea máquina"];
  const all = E.allExercises(st0), q = n => n.replace(/c\//g, 'con');
  const strip = n => q(n).replace(/\b(con|máquina|maquina|agarre|alternado|sentado|polea|smith|mancuernas|barra|banco)\b/g, ' ');
  const missing = CAYO_PDF.filter(n => !L.searchExercises(all, q(n)).length && !L.searchExercises(all, strip(n)).length);
  assert.deepEqual(missing, [], 'cada ejercicio de las rutinas aparece en el buscador');
  for (const id of ['sentadilla_goblet', 'jalon_supino', 'press_arnold', 'triceps_copa', 'crunch_polea', 'plank', 'dragon_flag', 'hip_thrust_1p'])
    assert.ok(all.some(x => x.id === id), id);
  // El generador sigue con la base de siempre: los agregados son para sumar a mano.
  for (const split of ['push', 'pull', 'legs', 'upper', 'lower', 'full'])
    assert.ok(R.generateWorkout(st0, split, {}).items.every(i => !E.exInfo(st0, i.ex).add), split);
}
console.log('OK: divisiones, tiempo, equipo, prioridades, regenerar, plan semanal, rutinas, ejercicios propios, fichas y respaldo');
