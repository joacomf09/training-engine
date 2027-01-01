import assert from 'node:assert/strict';
import * as E from './engine.js';

let seq = 0;
const ev = (type, payload, ts = '2027-01-11T18:00:00Z') => ({ seq: ++seq, id: 'e' + seq, ts, type, payload, v: 1 });
const set = (sessionId, date, exId, load, reps, rir, extra = {}) => ev('SET', { id: 's' + (seq + 1), sessionId, date, exId, load, reps, rir, ...extra });
const ok = (name, fn) => { fn(); console.log('ok', name); };

ok('semana empieza el lunes', () => {
  assert.equal(E.weekStart('2027-01-14'), '2027-01-11');
  assert.equal(E.weekStart('2027-01-17'), '2027-01-11');
  assert.equal(E.weekStart('2027-01-11'), '2027-01-11');
});

ok('conteo fraccional: directas 1, indirectas 0,5; calentamiento y RIR 4 no cuentan', () => {
  seq = 0;
  const st = E.replay([
    ev('SESSION_START', { id: 'x', date: '2027-01-12' }),
    set('x', '2027-01-12', 'press_banca', 80, 8, 2),
    set('x', '2027-01-12', 'press_banca', 80, 8, 1),
    set('x', '2027-01-12', 'press_banca', 60, 10, 4),            // RIR 4: no es dura
    set('x', '2027-01-12', 'press_banca', 40, 10, 5, { warmup: true }),
    set('x', '2027-01-12', 'triceps_polea', 30, 12, 0, { drops: [{ load: 20, reps: 8 }, { load: 10, reps: 8 }] }), // doble drop = 1 serie
  ]);
  const w = E.weekSets(st, '2027-01-11');
  assert.equal(w.direct.pecho, 2);
  assert.equal(w.frac.pecho, 2);
  assert.equal(w.frac.triceps, 2);   // 1 directa + 2 × 0,5
  assert.equal(w.direct.triceps, 1);
  assert.equal(w.frac.delt_ant, 1);
  assert.equal(w.freq.pecho, 1);
  assert.equal(w.hardTotal, 3);
});

ok('series fuera de la semana no cuentan', () => {
  seq = 0;
  const st = E.replay([set('a', '2027-01-10', 'prensa', 100, 10, 1), set('b', '2027-01-18', 'prensa', 100, 10, 1)]);
  assert.equal(E.weekSets(st, '2027-01-11').frac.cuadriceps, 0);
});

ok('DEL borra series y sesiones', () => {
  seq = 0;
  const st = E.replay([
    ev('SESSION_START', { id: 'x', date: '2027-01-12' }),
    set('x', '2027-01-12', 'prensa', 100, 10, 1),
    ev('DEL', { id: 's2' }),
  ]);
  assert.equal(st.sets.length, 0);
  const st2 = E.replay([ev('SESSION_START', { id: 'y', date: '2027-01-12' }), set('y', '2027-01-12', 'prensa', 100, 10, 1), ev('DEL', { id: 'y' })]);
  assert.equal(st2.sets.length, 0);
  assert.equal(Object.keys(st2.sessions).length, 0);
});

const item = { sets: 3, lo: 6, hi: 8, rir: 1 };
ok('progresión: tope en todas con RIR >= objetivo → sube carga', () => {
  seq = 0;
  const st = E.replay([set('a', '2027-01-12', 'press_banca', 80, 8, 1), set('a', '2027-01-12', 'press_banca', 80, 8, 1), set('a', '2027-01-12', 'press_banca', 80, 8, 2)]);
  const s = E.suggestion(st, 'press_banca', item);
  assert.equal(s.kind, 'subir'); assert.equal(s.load, 82.5); assert.equal(s.reps, 6);
});

ok('progresión: tope pero RIR bajo → consolidar', () => {
  seq = 0;
  const st = E.replay([set('a', '2027-01-12', 'press_banca', 80, 8, 0), set('a', '2027-01-12', 'press_banca', 80, 8, 1), set('a', '2027-01-12', 'press_banca', 80, 8, 1)]);
  assert.equal(E.suggestion(st, 'press_banca', item).kind, 'consolidar');
});

ok('progresión: dentro del rango → mismo peso, +1 rep', () => {
  seq = 0;
  const st = E.replay([set('a', '2027-01-12', 'press_banca', 80, 7, 1), set('a', '2027-01-12', 'press_banca', 80, 6, 1), set('a', '2027-01-12', 'press_banca', 80, 6, 0)]);
  const s = E.suggestion(st, 'press_banca', item);
  assert.equal(s.kind, 'mantener'); assert.equal(s.load, 80); assert.equal(s.reps, 8);
});

ok('progresión: faltan series → no sube aunque llegue al tope', () => {
  seq = 0;
  const st = E.replay([set('a', '2027-01-12', 'press_banca', 80, 8, 2)]);
  assert.notEqual(E.suggestion(st, 'press_banca', item).kind, 'subir');
});

ok('progresión: dos sesiones bajo el rango → baja ~8 %', () => {
  seq = 0;
  const st = E.replay([set('a', '2027-01-05', 'press_banca', 90, 5, 0), set('b', '2027-01-12', 'press_banca', 90, 4, 0)]);
  const s = E.suggestion(st, 'press_banca', item);
  assert.equal(s.kind, 'bajar'); assert.equal(s.load, 82.5);
});

ok('progresión: calentamiento no cuenta para la sugerencia', () => {
  seq = 0;
  const st = E.replay([set('a', '2027-01-12', 'press_banca', 40, 12, 5, { warmup: true }), set('a', '2027-01-12', 'press_banca', 80, 7, 1)]);
  assert.equal(E.suggestion(st, 'press_banca', item).load, 80);
});

ok('progresión: primera vez y al fallo', () => {
  seq = 0;
  assert.equal(E.suggestion(E.replay([]), 'prensa', { lo: 10, hi: 12 }).kind, 'nuevo');
  const st = E.replay([set('a', '2027-01-12', 'dominadas', 0, 9, 0), set('a', '2027-01-12', 'dominadas', 0, 7, 0)]);
  const s = E.suggestion(st, 'dominadas', { amrap: true });
  assert.equal(s.kind, 'superar'); assert.equal(s.reps, 10);
});

ok('progresión: la sesión en curso no cuenta como la última vez', () => {
  seq = 0;
  const st = E.replay([set('prev', '2027-01-05', 'press_banca', 75, 8, 1), set('now', '2027-01-12', 'press_banca', 80, 6, 1)]);
  assert.equal(E.suggestion(st, 'press_banca', item, { excludeSession: 'now' }).load, 75);
  assert.equal(E.suggestion(st, 'press_banca', item).load, 80);
});

ok('e1RM de Epley con RIR', () => {
  assert.equal(E.e1rm(100, 8, 2).value, 133.3);
  assert.equal(E.e1rm(100, 12, 3).reliable, false);
  assert.equal(E.e1rm(0, 10, 0), null);
});

ok('estancamiento: 3 exposiciones sin superar el mejor anterior', () => {
  seq = 0;
  const evs = [];
  const days = ['2027-01-05', '2027-01-12', '2027-01-19', '2027-01-26', '2027-02-02'];
  const reps = [6, 8, 8, 7, 8];
  days.forEach((d, i) => evs.push(set('s' + i, d, 'jalon', 60, reps[i], 1)));
  const st = E.replay(evs);
  assert.equal(E.stallInfo(st, 'jalon').stalled, true);
  assert.equal(E.stalls(st).length, 1);
  seq = 0;
  const st2 = E.replay(days.map((d, i) => set('s' + i, d, 'jalon', 60 + i * 2.5, 8, 1)));
  assert.equal(E.stallInfo(st2, 'jalon').stalled, false);
});

ok('natación: carga = minutos × esfuerzo', () => {
  seq = 0;
  const st = E.replay([ev('SWIM', { id: 'w1', date: '2027-01-12', minutes: 45, rpe: 6, meters: 2000 }), ev('SWIM', { id: 'w2', date: '2027-01-14', minutes: 40, rpe: 7 })]);
  const w = E.swimWeek(st, '2027-01-11');
  assert.equal(w.count, 2); assert.equal(w.load, 45 * 6 + 40 * 7); assert.equal(w.meters, 2000);
});

ok('sesión abierta y vieja', () => {
  seq = 0;
  const st = E.replay([ev('SESSION_START', { id: 'x', date: '2027-01-12' }, '2027-01-12T18:00:00Z')]);
  assert.equal(E.openSession(st, new Date('2027-01-12T19:00:00Z')).id, 'x');
  assert.equal(E.openSession(st, new Date('2027-01-13T19:00:00Z')).stale, true);
  const st2 = E.replay([ev('SESSION_START', { id: 'x', date: '2027-01-12' }), ev('SESSION_END', { id: 'x' })]);
  assert.equal(E.openSession(st2), null);
});

ok('preferencias por ejercicio pisan el catálogo', () => {
  seq = 0;
  const st = E.replay([ev('EX_PREF', { exId: 'prensa', unit: 'placas', inc: 1 })]);
  const x = E.exInfo(st, 'prensa');
  assert.equal(x.unit, 'placas'); assert.equal(x.inc, 1); assert.equal(x.muscles.cuadriceps, 1);
});

ok('respaldo: ida y vuelta, y rechaza otros archivos', () => {
  seq = 0;
  const evs = [set('a', '2027-01-12', 'prensa', 100, 10, 1)];
  const back = E.parseBackup(JSON.stringify(E.makeBackup(evs, '0.1.0')));
  assert.deepEqual(E.replay(back), E.replay(evs));
  assert.throws(() => E.parseBackup('{"app":"nutricios","events":[]}'));
});

ok('referencia: todos los ejercicios existen y cada día tiene 2 fijos', () => {
  const ids = new Set(E.CATALOG.map(x => x.id));
  for (const d of E.REFERENCE.days) { assert.equal(d.anchors.length, 2); for (const it of [...d.anchors, ...d.pool]) assert.ok(ids.has(it.ex), d.id + ' → ' + it.ex); }
});

ok('plan del día: fijos primero, respeta topes y apunta al foco', () => {
  const st = E.replay([]);
  for (const d of E.REFERENCE.days) {
    const p = E.planDay(st, d.id, '2027-01-11');
    assert.equal(p.items[0].ex, d.anchors[0].ex);
    const core = p.items.filter(x => !x.abs); // los abdominales propuestos van aparte de los topes
    assert.ok(core.length <= E.REFERENCE.maxExercises && core.reduce((t, x) => t + x.sets, 0) <= E.REFERENCE.maxSets, d.id);
    const got = {};
    for (const it of p.items) for (const [m, w] of Object.entries(E.exInfo(st, it.ex).muscles)) got[m] = (got[m] || 0) + it.sets * (w >= 1 ? 1 : 0.5);
    for (const [m, t] of Object.entries(d.focus)) assert.ok((got[m] || 0) >= t - 2, `${d.id}: ${m} ${got[m] || 0} de ${t}`);
  }
});

ok('plan del día: si un músculo ya pasó el tope semanal, no se agregan accesorios para él', () => {
  seq = 0;
  const evs = [];
  for (let i = 0; i < 21; i++) evs.push(set('a', '2027-01-11', 'biceps_polea', 30, 12, 1));
  const p = E.planDay(E.replay(evs), 'd6', '2027-01-13');
  const bicepsAcc = p.items.filter(it => !it.anchor && E.exInfo(E.replay([]), it.ex).muscles.biceps >= 1);
  assert.equal(bicepsAcc.length, 0);
});

ok('plan del día: repite los accesorios de la última vez', () => {
  seq = 0;
  const st = E.replay([]);
  const p1 = E.planDay(st, 'd2', '2027-01-12');
  const altered = p1.items.filter(x => !x.anchor && !x.abs).reverse();
  const st2 = E.replay([ev('SESSION_START', { id: 'q', date: '2027-01-12', dayId: 'd2', plan: [...p1.items.filter(x => x.anchor), ...altered] })]);
  const p2 = E.planDay(st2, 'd2', '2027-01-19');
  assert.deepEqual(p2.items.filter(x => !x.anchor && !x.abs).map(x => x.ex), altered.map(x => x.ex).filter(id => p2.items.some(y => y.ex === id)));
});

ok('abdominales: 1–2 propuestos si están recuperados; ninguno si se entrenaron ayer; rotan', () => {
  seq = 0;
  const p = E.planDay(E.replay([]), 'd2', '2027-01-12');
  const abs = p.items.filter(x => x.abs);
  assert.ok(abs.length >= 1 && abs.length <= 2, 'propone 1 o 2');
  const ayer = E.replay([set('a', '2027-01-11', 'crunch_polea', 20, 15, 1), set('a', '2027-01-11', 'crunch_polea', 20, 15, 1), set('a', '2027-01-11', 'crunch_polea', 20, 15, 1), set('a', '2027-01-11', 'colgado_piernas', 0, 12, 1), set('a', '2027-01-11', 'colgado_piernas', 0, 12, 1), set('a', '2027-01-11', 'colgado_piernas', 0, 12, 1)]);
  assert.equal(E.planDay(ayer, 'd2', '2027-01-12').items.filter(x => x.abs).length, 0, 'sin recuperar: nada');
  const luego = E.planDay(ayer, 'd2', '2027-01-15').items.filter(x => x.abs).map(x => x.ex);
  assert.ok(luego.length >= 1 && !luego.includes('crunch_polea'), 'recuperados: rota a otros ejercicios');
});

ok('gemelos: equivalencia flexionada/extendida y esfuerzo de la sesión', () => {
  seq = 0;
  const st0 = E.replay([set('a', '2027-01-10', 'gemelos', 100, 10, 0)]);
  assert.equal(E.calfRatio(st0).calibrated, false, 'sin datos de ambas: factor estimado');
  const eq = E.calfEquivalent(st0, 'gemelos_sentado', 70, 10, 0);
  assert.ok(Math.abs(eq.e1rmExt - 133.3) < 0.2, 'flexionada 70 kg ≈ extendida 100 kg con 0,70');
  const st = E.replay([set('a', '2027-01-10', 'gemelos', 100, 10, 0), set('b', '2027-01-12', 'gemelos_sentado', 60, 10, 0)]);
  assert.equal(E.calfRatio(st).calibrated, true); assert.equal(E.calfRatio(st).ratio, 0.6);
  assert.equal(E.calfEffort(st, 'b').pct, 100, 'con factor calibrado, igualar la marca = 100 %');
});

ok('cierre de sesión con hora indicada (cierre automático)', () => {
  seq = 0;
  const st = E.replay([ev('SESSION_START', { id: 'x', date: '2027-01-12', dayId: 'd1' }, '2027-01-12T10:00:00.000Z'), ev('SESSION_END', { id: 'x', at: '2027-01-12T12:00:00.000Z' }, '2027-01-12T15:00:00.000Z')]);
  assert.equal(st.sessions.x.end, '2027-01-12T12:00:00.000Z');
});

ok('hip thrust en todos los días de pierna', () => {
  seq = 0;
  for (const d of ['d1', 'd4']) assert.ok(E.planDay(E.replay([]), d, '2027-01-12').items.some(x => x.ex === 'hip_thrust'), d);
  assert.ok(!E.planDay(E.replay([]), 'd3', '2027-01-12').items.some(x => x.ex === 'hip_thrust'), 'no en pecho');
});

ok('hipertrofia: ningún músculo pasa de ~11 series por sesión y el día usa el volumen de Cayo', () => {
  const st = E.replay([]);
  for (const d of E.REFERENCE.days) {
    const p = E.planDay(st, d.id, '2027-01-12'), got = {};
    for (const it of p.items.filter(x => !x.anchor && !x.abs)) for (const [m, w] of Object.entries(E.exInfo(st, it.ex).muscles)) if (w >= 1) got[m] = (got[m] || 0) + it.sets;
    for (const [m, n] of Object.entries(got)) assert.ok(n <= 11, d.id + ' ' + m + ' ' + n);
    assert.ok(p.items.filter(x => !x.abs).length >= 5, d.id + ' al menos 5 ejercicios');
  }
});

ok('descanso: 1:30 músculos grandes, 1:00 chicos, y gana el guardado por ejercicio', () => {
  const st = E.replay([]);
  assert.equal(E.restDefault(st, 'prensa'), 90); assert.equal(E.restDefault(st, 'vuelo_lateral'), 60);
  seq = 0; const st2 = E.replay([ev('EX_PREF', { exId: 'prensa', rest: 150 })]);
  assert.equal(E.restDefault(st2, 'prensa'), 150);
});

ok('peso muerto y rumano no van el mismo día', () => {
  seq = 0;
  for (const d of ['d1', 'd2', 'd3', 'd4', 'd5', 'd6']) {
    const p = E.planDay(E.replay([]), d, '2027-01-12');
    assert.ok(p.items.filter(x => E.HINGE.has(x.ex)).length <= 1, d);
  }
});

ok('reabrir una sesión cerrada: vuelve a estar abierta y el tiempo cerrado cuenta como pausa', () => {
  seq = 0;
  const evs = [ev('SESSION_START', { id: 'r', date: '2027-01-12', dayId: 'd1' }, '2027-01-12T10:00:00.000Z'), ev('SESSION_END', { id: 'r' }, '2027-01-12T11:00:00.000Z'), ev('SESSION_REOPEN', { id: 'r' }, '2027-01-12T17:00:00.000Z')];
  const st = E.replay(evs);
  assert.equal(st.sessions.r.end, undefined); assert.equal(st.sessions.r.reopenedAt, '2027-01-12T17:00:00.000Z');
  assert.ok(E.openSession(st, new Date('2027-01-12T17:05:00Z')) && !E.openSession(st, new Date('2027-01-12T17:05:00Z')).stale, 'abierta, no vieja');
  const st2 = E.replay([...evs, ev('SESSION_END', { id: 'r' }, '2027-01-12T17:20:00.000Z')]);
  assert.equal(st2.sessions.r.end, '2027-01-12T17:20:00.000Z');
});

ok('rotación: el día siguiente al último hecho', () => {
  seq = 0;
  assert.equal(E.nextRefDay(E.replay([])), 'd1');
  assert.equal(E.nextRefDay(E.replay([ev('SESSION_START', { id: 'a', date: '2027-01-11', dayId: 'd6' })])), 'd1');
  assert.equal(E.nextRefDay(E.replay([ev('SESSION_START', { id: 'a', date: '2027-01-11', dayId: 'd3' })])), 'd4');
});

ok('todos los ejercicios del catálogo tienen músculos válidos', () => {
  for (const x of E.CATALOG) for (const m of Object.keys(x.muscles)) assert.ok(E.MUSCLE_LABEL[m], x.id + ' → ' + m);
});

ok('cargas posibles: mancuernas, barra, polea y otra unidad', () => {
  const st = E.replay([]);
  assert.equal(E.nextLoadUp(st, 'press_inclinado_manc', 22), 24);
  assert.equal(E.nextLoadUp(st, 'press_inclinado_manc', 40), 42.5);
  assert.equal(E.nextLoadUp(st, 'press_banca', 80), 82.5);
  assert.equal(E.stepLoad(st, 'triceps_polea', 30, -1), 27.5);
  assert.equal(E.nearestLoad(st, 'press_banca', 82.8, 90), 82.5);
  seq = 0;
  const st2 = E.replay([ev('EX_PREF', { exId: 'prensa', unit: 'placas', inc: 1 })]);
  assert.equal(E.loadOptions(st2, 'prensa'), null);
  assert.equal(E.nextLoadUp(st2, 'prensa', 6), 7);
  E.parseDumbbells('1-3:1, 5').forEach(x => assert.ok([1, 2, 3, 5].includes(x)));
});

ok('gimnasio propio cambia las cargas', () => {
  seq = 0;
  const g = { ...E.DEFAULT_GYM, id: 'g2', name: 'Hotel', dumbbells: '5-30:5', plates: [20, 10, 5] };
  const st = E.replay([ev('SETTINGS', { gyms: [E.DEFAULT_GYM, g], activeGym: 'g2' })]);
  assert.equal(E.activeGym(st).name, 'Hotel');
  assert.equal(E.nextLoadUp(st, 'press_inclinado_manc', 22), 25);
  assert.equal(E.nextLoadUp(st, 'press_banca', 80), 90);
});

ok('discos por lado y calentamiento', () => {
  const st = E.replay([]);
  const p = E.platesPerSide(st, 'press_banca', 100);
  assert.equal(p.bar, 20); assert.equal(p.plates.reduce((a, b) => a + b, 0), 40); assert.equal(p.rest, 0);
  assert.equal(E.platesPerSide(st, 'biceps_polea', 30), null);
  const w = E.warmupSets(st, 'press_banca', 100);
  assert.deepEqual(w.map(x => x.load), [20, 40, 60, 80]);
  assert.ok(w.every(x => x.load < 100));
  assert.equal(E.warmupSets(st, 'vuelo_lateral', 12).length, 1);
});

ok('récords: peso, e1RM, reps y volumen; la primera vez no es récord', () => {
  seq = 0;
  const st = E.replay([set('a', '2027-01-05', 'press_banca', 80, 8, 1), set('b', '2027-01-12', 'press_banca', 80, 9, 1), set('b', '2027-01-12', 'press_banca', 85, 5, 1)]);
  const [s1, s2, s3] = st.sets;
  assert.deepEqual(E.prsForSet(st, s1), []);
  assert.deepEqual(E.prsForSet(st, s2).map(x => x.type).sort(), ['e1RM', 'reps', 'volumen']);
  assert.ok(E.prsForSet(st, s3).some(x => x.type === 'peso'));
  assert.equal(E.prHistory(st, 'press_banca').length, 2);
});

ok('bloque: semanas, volumen creciente y descarga', () => {
  seq = 0;
  const st = E.replay([ev('SETTINGS', { meso: { start: '2027-01-11', weeks: 5 } })]);
  const w1 = E.mesoInfo(st, '2027-01-12'), w4 = E.mesoInfo(st, '2027-02-03'), w5 = E.mesoInfo(st, '2027-02-10'), w6 = E.mesoInfo(st, '2027-02-15');
  assert.equal(w1.week, 1); assert.equal(w1.mult, 0.85); assert.equal(w1.rirAdj, 1);
  assert.equal(w4.week, 4); assert.equal(w4.mult, 1.15);
  assert.equal(w5.deload, true);
  assert.equal(w6.week, 1); assert.equal(w6.cycle, 2);
  assert.equal(E.mesoInfo(E.replay([]), '2027-01-12').active, false);
  const p1 = E.planDay(st, 'd2', '2027-01-12'), p5 = E.planDay(st, 'd2', '2027-02-10');
  assert.ok(p5.total < p1.total);
  assert.ok(p5.items.every(i => i.deload && i.rir >= 3));
});

ok('descarga: sus series no cuentan para progresión', () => {
  seq = 0;
  const st = E.replay([
    ev('SESSION_START', { id: 'a', date: '2027-01-05' }), set('a', '2027-01-05', 'jalon', 60, 10, 1),
    ev('SESSION_START', { id: 'b', date: '2027-01-12', deload: true }), set('b', '2027-01-12', 'jalon', 40, 6, 4),
  ]);
  assert.equal(E.exposures(st, 'jalon').length, 1);
});

ok('sensaciones: ajustan series de la próxima sesión del músculo', () => {
  assert.equal(E.feedbackDelta({ soreness: 0, pump: 0, workload: 0 }), 2);
  assert.equal(E.feedbackDelta({ soreness: 2, pump: 1, workload: 1 }), 0);
  assert.equal(E.feedbackDelta({ soreness: 3, pump: 2, workload: 1 }), -2);
  seq = 0;
  const base = E.planDay(E.replay([]), 'd5', '2027-01-19');
  const st = E.replay([ev('SESSION_START', { id: 'a', date: '2027-01-12', dayId: 'd2' }), ev('FEEDBACK', { id: 'f1', sessionId: 'a', date: '2027-01-12', muscle: 'espalda', soreness: 0, pump: 0, workload: 0 })]);
  assert.equal(E.volumeAdj(st, 'espalda', '2027-01-19'), 2);
  assert.ok(E.planDay(st, 'd5', '2027-01-19').target.espalda > base.target.espalda);
  assert.equal(E.planDay(st, 'd2', '2027-01-19').target.espalda, 12); // tope por sesión
  const st2 = E.replay([ev('FEEDBACK', { id: 'f', sessionId: 'x', date: '2027-01-12', muscle: 'espalda', soreness: 3, pump: 1, workload: 3 })]);
  assert.ok(E.planDay(st2, 'd2', '2027-01-19').target.espalda < 12);
});

ok('prioridad, tiempo y equipo no disponible', () => {
  seq = 0;
  const base = E.planDay(E.replay([]), 'd6', '2027-01-11');
  const pri = E.planDay(E.replay([ev('SETTINGS', { priorities: ['triceps'] })]), 'd6', '2027-01-11');
  assert.ok(pri.target.triceps === base.target.triceps + 2);
  const short = E.planDay(E.replay([ev('SETTINGS', { sessionMinutes: 30 })]), 'd4', '2027-01-11');
  assert.ok(short.minutes <= 30 + 21, short.minutes); // los fijos siempre entran
  assert.ok(short.items.length < E.planDay(E.replay([]), 'd4', '2027-01-11').items.length);
  const g = { ...E.DEFAULT_GYM, unavailable: ['jalon'] };
  const noJ = E.planDay(E.replay([ev('SETTINGS', { gyms: [g] })]), 'd2', '2027-01-11');
  assert.ok(!noJ.items.some(i => i.ex === 'jalon'));
  assert.equal(noJ.items.filter(i => i.anchor).length, 2);
});

ok('recuperación baja después de entrenar y sube con el tiempo', () => {
  seq = 0;
  const evs = []; for (let i = 0; i < 6; i++) evs.push({ ...set('a', '2027-01-12', 'jalon', 60, 10, 1), ts: '2027-01-12T19:00:00Z' });
  const st = E.replay(evs);
  const r1 = E.recoveryMap(st, new Date('2027-01-12T20:00:00Z')).espalda, r2 = E.recoveryMap(st, new Date('2027-01-14T20:00:00Z')).espalda;
  assert.ok(r1 < 60 && r2 > r1, r1 + ' ' + r2);
  assert.equal(E.recoveryMap(st, new Date('2027-01-12T20:00:00Z')).cuadriceps, 100);
});

ok('índice de fuerza: 100 al inicio y sube con el e1RM', () => {
  seq = 0;
  const st = E.replay([set('a', '2027-01-05', 'press_banca', 80, 8, 1), set('b', '2027-01-12', 'press_banca', 88, 8, 1)]);
  const si = E.strengthIndex(st, 3, '2027-01-14');
  assert.equal(si.at(-1).value, 110); assert.equal(si.at(-2).value, 100);
  assert.equal(E.weekHistory(st, 3, '2027-01-14').length, 3);
});

ok('superseries: se vinculan y se desvinculan', () => {
  seq = 0;
  const st = E.replay([ev('SESSION_START', { id: 'a', date: '2027-01-12' }), ev('SUPERSET', { sessionId: 'a', a: 'i1', b: 'i2' })]);
  assert.deepEqual(st.sessions.a.supersets, [{ a: 'i1', b: 'i2' }]);
  const st2 = E.replay([ev('SESSION_START', { id: 'a', date: '2027-01-12' }), ev('SUPERSET', { sessionId: 'a', a: 'i1', b: 'i2' }), ev('SUPERSET', { sessionId: 'a', a: 'i1', b: 'i2', off: true })]);
  assert.equal(st2.sessions.a.supersets.length, 0);
});

ok('cronómetro de sesión descuenta pausas', () => {
  seq = 0;
  const st = E.replay([ev('SESSION_START', { id: 'a', date: '2027-01-12' }, '2027-01-12T18:00:00Z'), ev('SESSION_PAUSE', { id: 'a' }, '2027-01-12T18:10:00Z'), ev('SESSION_RESUME', { id: 'a' }, '2027-01-12T18:15:00Z')]);
  const e = E.sessionElapsed(st.sessions.a, new Date('2027-01-12T18:20:00Z'));
  assert.equal(e.ms, 15 * 60000); assert.equal(e.paused, false);
  const st2 = E.replay([ev('SESSION_START', { id: 'a', date: '2027-01-12' }, '2027-01-12T18:00:00Z'), ev('SESSION_PAUSE', { id: 'a' }, '2027-01-12T18:10:00Z')]);
  const e2 = E.sessionElapsed(st2.sessions.a, new Date('2027-01-12T18:30:00Z'));
  assert.equal(e2.ms, 10 * 60000); assert.equal(e2.paused, true);
});

// ---------- 0.5.0 ----------
const sess = (id, date, extra = {}) => ev('SESSION_START', { id, date, ...extra }, date + 'T18:00:00Z');

ok('0.5 idempotencia: el mismo SET dos veces crea una sola serie', () => {
  seq = 0;
  const a = ev('SET', { id: 'dup', sessionId: 'x', date: '2027-01-12', exId: 'prensa', load: 120, reps: 10, rir: 1 });
  const b = ev('SET', { id: 'dup', sessionId: 'x', date: '2027-01-12', exId: 'prensa', load: 120, reps: 10, rir: 1 });
  const st = E.replay([sess('x', '2027-01-12'), a, b]);
  assert.equal(st.sets.length, 1);
});

ok('0.5 corrección: SET_EDIT cambia RIR sin perder orden y se puede deshacer con DEL', () => {
  seq = 0;
  const evs = [sess('x', '2027-01-12'), set('x', '2027-01-12', 'prensa', 120, 10, 1), ev('SET_EDIT', { id: 's2', rir: 2 })];
  let st = E.replay(evs);
  assert.equal(st.sets[0].rir, 2); assert.ok(st.sets[0].edited);
  st = E.replay([...evs, ev('DEL', { id: 's2' })]);
  assert.equal(st.sets.length, 0);
});

ok('0.5 compatibilidad: serie antigua sin unidad toma la unidad vigente en ese momento del log', () => {
  seq = 0;
  const st = E.replay([sess('x', '2027-01-12'), set('x', '2027-01-12', 'prensa', 120, 10, 1), ev('EX_PREF', { exId: 'prensa', unit: 'lb' }), set('x', '2027-01-12', 'prensa', 100, 10, 1)]);
  assert.equal(st.sets[0].unit, 'kg'); assert.equal(st.sets[1].unit, 'lb'); assert.ok(st.sets[0].ctxInferred);
});

ok('0.5 kg y lb por lado no se mezclan en sugerencias ni récords', () => {
  seq = 0;
  const st = E.replay([sess('a', '2027-01-05'), set('a', '2027-01-05', 'prensa', 200, 10, 1),
    ev('EX_PREF', { exId: 'prensa', unit: 'lb' }), sess('b', '2027-01-12'), set('b', '2027-01-12', 'prensa', 90, 10, 1)]);
  assert.equal(E.exposures(st, 'prensa').length, 1);             // solo lb (unidad actual)
  assert.equal(E.exposures(st, 'prensa', { key: null }).length, 2);
  assert.equal(E.prsForSet(st, st.sets[1]).length, 0);           // 90 lb no compite con 200 kg
});

ok('0.5 dos gimnasios: la máquina de otro gimnasio no es comparable; la barra sí', () => {
  seq = 0;
  const gyms = [{ id: 'g1', name: 'A' }, { id: 'g2', name: 'B' }];
  const st = E.replay([ev('SETTINGS', { gyms, activeGym: 'g2' }),
    sess('a', '2027-01-05', { gymId: 'g1' }), set('a', '2027-01-05', 'prensa', 200, 10, 1), set('a', '2027-01-05', 'press_banca', 80, 8, 1),
    sess('b', '2027-01-12', { gymId: 'g2' }), set('b', '2027-01-12', 'prensa', 150, 10, 1), set('b', '2027-01-12', 'press_banca', 82.5, 8, 1)]);
  assert.equal(E.exposures(st, 'prensa').length, 1);
  assert.equal(E.exposures(st, 'press_banca').length, 2);
  assert.equal(E.contexts(st, 'prensa').length, 2);
});

ok('0.5 serie sin gimnasio con dos gimnasios: queda fuera de la comparación (no se adivina)', () => {
  seq = 0;
  const st = E.replay([ev('SETTINGS', { gyms: [{ id: 'g1', name: 'A' }, { id: 'g2', name: 'B' }], activeGym: 'g1' }), sess('a', '2027-01-05'), set('a', '2027-01-05', 'prensa', 200, 10, 1)]);
  assert.equal(st.sets[0].gymId, null);
  assert.equal(E.exposures(st, 'prensa').length, 0);
});

ok('0.5 120×10 → 120×11 con igual RIR: +1 rep, 0 kg, dato destacado = reps', () => {
  seq = 0;
  const it = { sets: 1, lo: 10, hi: 12, rir: 1 };
  let st = E.replay([sess('a', '2027-01-05'), set('a', '2027-01-05', 'prensa', 120, 10, 1)]);
  let s = E.suggestion(st, 'prensa', it);
  assert.equal(s.load, 120); assert.equal(s.reps, 11); assert.equal(s.focus, 'reps'); assert.deepEqual([s.prev.load, s.prev.reps], [120, 10]);
  st = E.replay([sess('a', '2027-01-05'), set('a', '2027-01-05', 'prensa', 120, 10, 1), sess('b', '2027-01-08'), set('b', '2027-01-08', 'prensa', 120, 11, 1)]);
  const tl = E.exerciseTimeline(st, 'prensa');
  assert.equal(tl[1].reps - tl[0].reps, 1); assert.equal(tl[1].top - tl[0].top, 0);
});

ok('0.5 subir carga: dato destacado = carga', () => {
  seq = 0;
  const st = E.replay([sess('a', '2027-01-05'), set('a', '2027-01-05', 'prensa', 120, 12, 1), set('a', '2027-01-05', 'prensa', 120, 12, 1)]);
  const s = E.suggestion(st, 'prensa', { sets: 2, lo: 10, hi: 12, rir: 1 });
  assert.equal(s.kind, 'subir'); assert.equal(s.focus, 'load'); assert.ok(s.load > 120);
});

ok('0.5 salto mínimo grande: ofrece mantener', () => {
  seq = 0;
  const st = E.replay([sess('a', '2027-01-05'), set('a', '2027-01-05', 'vuelo_lateral', 8, 15, 1)]);
  const s = E.suggestion(st, 'vuelo_lateral', { sets: 1, lo: 12, hi: 15, rir: 1 });
  assert.equal(s.kind, 'subir'); assert.ok(s.bigJump > 10); assert.equal(s.alt.load, 8);
});

ok('0.5 molestias en 2 de 3 sesiones: no propone subir', () => {
  seq = 0;
  const st = E.replay([sess('a', '2027-01-05'), set('a', '2027-01-05', 'prensa', 120, 12, 1, { pain: 'rodilla' }),
    sess('b', '2027-01-08'), set('b', '2027-01-08', 'prensa', 120, 12, 1, { pain: 'rodilla' })]);
  const s = E.suggestion(st, 'prensa', { sets: 1, lo: 10, hi: 12, rir: 1 });
  assert.equal(s.kind, 'molestia'); assert.equal(s.load, 120);
});

ok('0.5 ajuste entre series: bajo el rango ofrece mantener o bajar, nunca sube', () => {
  seq = 0;
  const st = E.replay([sess('a', '2027-01-05'), set('a', '2027-01-05', 'prensa', 120, 8, 1)]);
  const r = E.intraSuggestion(st, 'prensa', { lo: 10, hi: 12, rir: 1 }, 'a');
  assert.equal(r.kind, 'ajuste'); assert.equal(r.options.length, 2); assert.ok(r.options[1].load < 120);
  const st2 = E.replay([sess('a', '2027-01-05'), set('a', '2027-01-05', 'prensa', 120, 12, 3)]);
  const r2 = E.intraSuggestion(st2, 'prensa', { lo: 10, hi: 12, rir: 1 }, 'a');
  assert.equal(r2.kind, 'seguir'); assert.ok(r2.options.every(o => o.load <= 120));
});

ok('0.5 descarga y 2 sesiones bajo rango siguen igual (regresión)', () => {
  seq = 0;
  const st = E.replay([sess('a', '2027-01-05'), set('a', '2027-01-05', 'prensa', 120, 8, 1), sess('b', '2027-01-08'), set('b', '2027-01-08', 'prensa', 120, 8, 1),
    sess('c', '2027-01-10', { deload: true }), set('c', '2027-01-10', 'prensa', 80, 10, 4)]);
  const s = E.suggestion(st, 'prensa', { sets: 1, lo: 10, hi: 12, rir: 1 });
  assert.equal(s.kind, 'bajar'); assert.ok(s.load < 120);
});

ok('0.5 estancamiento: tres exposiciones sin mejora devuelven las tres fechas', () => {
  seq = 0;
  const evs = [];
  ['2027-01-01', '2027-01-04', '2027-01-07', '2027-01-10'].forEach((d, i) => { evs.push(sess('s' + i, d), set('s' + i, d, 'prensa', 120, i === 0 ? 12 : 10, 1)); });
  const st = E.replay(evs);
  const x = E.stallInfo(st, 'prensa');
  assert.equal(x.stalled, true); assert.deepEqual(x.recent.map(r => r.date), ['2027-01-04', '2027-01-07', '2027-01-10']);
});

ok('0.5 mapa por días: lunes piernas → martes intenso, mié suave, jue casi gris, vie gris; repetir gemelos solo reinicia gemelos', () => {
  seq = 0;
  const evs = [sess('L', '2027-01-11'), set('L', '2027-01-11', 'prensa', 120, 10, 1), set('L', '2027-01-11', 'gemelos', 80, 12, 1)];
  let st = E.replay(evs);
  const col = d => E.muscleRecency(st, d);
  assert.equal(col('2027-01-11').cuadriceps.color, '#C4FF30');
  assert.equal(col('2027-01-12').cuadriceps.color, '#C4FF30');
  assert.equal(col('2027-01-13').cuadriceps.color, '#90AC44');
  assert.equal(col('2027-01-14').cuadriceps.color, '#59633F');
  assert.equal(col('2027-01-15').cuadriceps.color, '#414751');
  assert.equal(col('2027-01-12').gluteos.color, '#C4FF30');     // indirecta también cuenta
  assert.equal(col('2027-01-12').pecho.label, 'Sin datos');
  const extra = [sess('J', '2027-01-14'), set('J', '2027-01-14', 'gemelos', 80, 12, 1)];
  st = E.replay([...evs, ...extra]);
  assert.equal(E.muscleRecency(st, '2027-01-14').gemelos.color, '#C4FF30');
  assert.equal(E.muscleRecency(st, '2027-01-14').cuadriceps.color, '#59633F');
  st = E.replay([...evs, ...extra, ev('DEL', { id: extra[1].payload.id })]);   // deshacer restaura la fecha anterior
  assert.equal(E.muscleRecency(st, '2027-01-14').gemelos.date, '2027-01-11');
});

ok('0.5 mapa ignora calentamientos, RIR 4+ y fechas futuras', () => {
  seq = 0;
  const st = E.replay([sess('a', '2027-01-12'), set('a', '2027-01-12', 'prensa', 60, 10, 5, { warmup: true }), set('a', '2027-01-12', 'curl_sentado', 40, 10, 4), set('a', '2027-01-20', 'press_banca', 80, 8, 1)]);
  const r = E.muscleRecency(st, '2027-01-13');
  assert.equal(r.cuadriceps.date, null); assert.equal(r.isquios.date, null); assert.equal(r.pecho.date, null);
});

ok('0.5 días de calendario: 23:50 y 00:10 son días distintos aunque pasen 20 minutos', () => {
  assert.equal(E.daysBetween('2027-03-27', '2027-03-28'), 1);
  assert.equal(E.daysBetween('2027-03-27', '2027-03-31'), 4);   // cruza el cambio de hora
});

ok('0.5 detalle de músculo y desglose semanal', () => {
  seq = 0;
  const st = E.replay([sess('a', '2027-01-12'), set('a', '2027-01-12', 'press_banca', 80, 8, 1), set('a', '2027-01-12', 'triceps_polea', 30, 12, 1)]);
  const d = E.muscleDetail(st, 'triceps', '2027-01-13');
  assert.equal(d.last.direct, 1); assert.equal(d.last.indirect, 1); assert.equal(d.days, 1); assert.equal(d.week.frac, 1.5);
  const b = E.weekBreakdown(st, '2027-01-11', 'triceps');
  assert.equal(b.length, 2); assert.equal(b[0].direct, 1);
});

ok('0.5 resumen comparable: porcentaje y último punto de la curva coinciden; sin pares no inventa', () => {
  seq = 0;
  let st = E.replay([sess('a', '2027-01-05'), set('a', '2027-01-05', 'prensa', 120, 10, 1)]);
  let p = E.periodSummary(st, '2027-01-20', '12s');
  assert.equal(p.overall, null); assert.equal(p.single.length, 1); assert.equal(p.curve.length, 0);
  st = E.replay([sess('a', '2027-01-05'), set('a', '2027-01-05', 'prensa', 120, 10, 1), sess('b', '2027-01-19'), set('b', '2027-01-19', 'prensa', 120, 11, 1)]);
  p = E.periodSummary(st, '2027-01-20', '12s');
  assert.ok(p.overall > 0); assert.equal(p.curve.at(-1).value, Math.round((100 + p.overall) * 10) / 10);
});

ok('0.5 respaldo: verificación en memoria y CSV sin fotos', () => {
  seq = 0;
  const evs = [sess('a', '2027-01-05'), set('a', '2027-01-05', 'prensa', 120, 10, 1), ev('PHOTO', { id: 'q', date: '2027-01-05', data: 'data:image/jpeg;base64,xx' })];
  const v = E.verifyBackup(evs);
  assert.ok(v.ok); assert.equal(v.counts.series, 1); assert.equal(v.counts.fotos, 1);
  const bad = E.verifyBackup([{ ...evs[0] }, { ...evs[1], seq: evs[0].seq }]);
  assert.equal(bad.ok, false);
  const csv = E.exportCSV(E.replay(evs));
  assert.ok(csv.startsWith('fecha,')); assert.ok(!csv.includes('base64')); assert.equal(csv.trim().split('\n').length, 2);
});

ok('0.5 meta por ejercicio: 135 de 150 con las mismas reps = 90 %', () => {
  seq = 0;
  const st = E.replay([ev('EX_PREF', { exId: 'prensa', goal: { load: 150, reps: 8 } }), sess('a', '2027-01-05'), set('a', '2027-01-05', 'prensa', 135, 8, 1), set('a', '2027-01-05', 'prensa', 140, 5, 0)]);
  const g = E.goalProgress(st, 'prensa');
  assert.equal(g.best, 135); assert.equal(g.pct, 90);
});

ok('0.5.1 molestias repetidas bloquean +1, AMRAP y ajustes intra', () => {
  const st = E.replay(['a','b','c'].flatMap((id,i) => {
    const date = '2027-01-0' + (i+1);
    return [sess(id,date), set(id,date,'prensa',120,10,1,{pain:'rodilla'})];
  }));
  for (const amrap of [true,false]) {
    const s = E.suggestion(st,'prensa',{lo:10,hi:12,sets:4,rir:1,amrap},{excludeSession:'c'});
    assert.equal(s.kind,'molestia');
    assert.equal(s.focus,null);
    assert.equal(s.reps,10);
    assert.ok(s.rir > 0);
  }
  // 0.5.2: el ajuste entre series sigue activo con molestias, nunca sube y ofrece bajar
  const r = E.intraSuggestion(st,'prensa',{lo:12},'c');
  assert.equal(r.kind,'ajuste'); assert.ok(r.options.every(o => o.load <= 120)); assert.ok(r.options.some(o => o.load < 120));
});
ok('0.5.2 con molestias se permite bajar 8 % y consolidar; solo se bloquean aumentos', () => {
  seq = 0;
  const st = E.replay([sess('a','2027-01-05'), set('a','2027-01-05','prensa',120,7,1,{pain:'rodilla'}), sess('b','2027-01-08'), set('b','2027-01-08','prensa',120,7,1,{pain:'rodilla'})]);
  const s = E.suggestion(st,'prensa',{sets:1,lo:10,hi:12,rir:1});
  assert.equal(s.kind,'bajar'); assert.ok(s.load < 120);
  const st2 = E.replay([sess('a','2027-01-05'), set('a','2027-01-05','prensa',120,12,0,{pain:'rodilla'}), sess('b','2027-01-08'), set('b','2027-01-08','prensa',120,12,0,{pain:'rodilla'})]);
  assert.equal(E.suggestion(st2,'prensa',{sets:1,lo:10,hi:12,rir:1}).kind,'consolidar');
});
ok('0.5.2 asignar máquina a series antiguas (SET_EDIT machine) las vuelve comparables', () => {
  seq = 0;
  const evs = [sess('a','2027-01-05'), set('a','2027-01-05','prensa',120,10,1), ev('EX_PREF',{exId:'prensa',machines:{g1:'Prensa 45°'}})];
  let st = E.replay(evs);
  assert.equal(E.exposures(st,'prensa').length, 0);
  assert.deepEqual(E.machinesOf(st,'prensa').map(m => [m.name, m.n]), [['',1],['Prensa 45°',0]]);
  st = E.replay([...evs, ev('SET_EDIT',{id: st.sets[0].id, machine:'Prensa 45°'})]);
  assert.equal(E.exposures(st,'prensa').length, 1);
});
ok('0.5.1 dos prensas del mismo gimnasio y series antiguas quedan separadas', () => {
  const day = '2027-01-05';
  const events = [sess('a',day),set('a',day,'prensa',80,8,2),
    set('a',day,'prensa',110,9,1,{machine:'1'}),set('a',day,'prensa',160,10,1,{machine:'2'})];
  const state = machine => E.replay([...events,ev('EX_PREF',{exId:'prensa',machines:{g1:machine}})]);
  for (const [m,w] of [['',80],['1',110],['2',160]]) {
    const st = state(m);
    assert.equal(E.suggestion(st,'prensa',{lo:8,hi:12}).load,w);
    assert.equal(E.exerciseTimeline(st,'prensa')[0].top,w);
    assert.equal(E.contexts(st,'prensa').length,3);
  }
  assert.equal(E.exposures(state('3'),'prensa').length,0);
  assert.equal(E.intraSuggestion(state('3'),'prensa',{lo:15},'a'),null);
  assert.match(E.exportCSV(state('2')),/maquina/);
});
ok('0.6.1 preferencias en el registro: PREF se reconstruye y entra al respaldo', () => {
  const evs = [ev('INIT',{settings:E.DEFAULT_SETTINGS}), ev('PREF',{name:'Prueba',silent:true}), ev('PREF',{silent:false,theme:'light'})];
  const st = E.replay(evs);
  assert.deepEqual(st.prefs, {name:'Prueba',silent:false,theme:'light'});
  const back = E.parseBackup(JSON.stringify(E.makeBackup(evs,'0.6.1')));
  assert.deepEqual(E.replay(back).prefs, st.prefs);
  assert.equal(E.stateCounts(st).preferencias, 3);
});
ok('0.6.1 migración de te.forza: idempotente, descansos a EX_PREF, respeta un descanso explícito', () => {
  const base = [ev('INIT',{settings:E.DEFAULT_SETTINGS}), ev('EX_PREF',{exId:'jalon',rest:150})];
  const ls = {name:'Prueba',kg:'80',rests:{prensa:180,jalon:60,raro:5}};
  const mig = E.prefsMigration(E.replay(base), ls);
  assert.deepEqual(mig.map(([t,p]) => [t,p.exId||null]), [['PREF',null],['EX_PREF','prensa']]);
  assert.equal(mig[0][1].rests, undefined);
  const after = E.replay([...base, ...mig.map(([t,p]) => ev(t,p))]);
  assert.equal(after.prefs.name, 'Prueba');
  assert.equal(E.exInfo(after,'prensa').rest, 180);
  assert.equal(E.exInfo(after,'jalon').rest, 150);
  assert.deepEqual(E.prefsMigration(after, ls), []);
  assert.equal(E.prefsMigration(E.replay(base), null).length, 1);
  // Una clave nueva en te.forza después de migrar se copia; los descansos no se repiten.
  const later = E.prefsMigration(after, {...ls, simple:true});
  assert.deepEqual(later, [['PREF',{simple:true}]]);
});
ok('0.6.1 restablecer descanso con rest:null vuelve al valor general', () => {
  const st = E.replay([ev('INIT',{settings:E.DEFAULT_SETTINGS}), ev('EX_PREF',{exId:'prensa',rest:200}), ev('EX_PREF',{exId:'prensa',rest:null})]);
  assert.equal(E.exInfo(st,'prensa').rest ?? null, null);
});
ok('0.6.1 respaldo antiguo (0.6.0, sin PREF) sigue siendo válido', () => {
  const old = {app:'training-engine',schema_version:1,app_version:'0.6.0',events:[ev('INIT',{settings:E.DEFAULT_SETTINGS}), set('a','2027-01-12','prensa',100,10,1)]};
  const evs = E.parseBackup(JSON.stringify(old));
  const v = E.verifyBackup(evs);
  assert.equal(v.ok, true); assert.equal(v.counts.series, 1); assert.equal(v.counts.preferencias, 0);
  assert.throws(() => E.parseBackup('{"app":"otra","events":[]}'), /incompatible/);
  assert.throws(() => E.parseBackup('no es json'));
  assert.equal(E.verifyBackup([{seq:1,type:'INIT',ts:'x'},{seq:1,type:'SET',ts:'x'}]).ok, false);
});
console.log('Todas las pruebas OK');

ok('RIR opcional: no se presupone margen para aumentar carga', () => {
  seq=0;
  const st=E.replay([set('r','2027-01-12','press_banca',80,8,null),set('r','2027-01-12','press_banca',80,8,2),set('r','2027-01-12','press_banca',80,8,2)]);
  const sug=E.suggestion(st,'press_banca',item);
  assert.equal(sug.load,80);
  assert.equal(sug.kind,'consolidar');
  assert.match(sug.why,/Sin RIR completo/);
  assert.equal(E.weekSets(st,'2027-01-11').hardTotal,3);
});
