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
    assert.ok(p.items.length <= E.REFERENCE.maxExercises && p.total <= E.REFERENCE.maxSets, d.id);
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
  const altered = p1.items.filter(x => !x.anchor).reverse();
  const st2 = E.replay([ev('SESSION_START', { id: 'q', date: '2027-01-12', dayId: 'd2', plan: [...p1.items.filter(x => x.anchor), ...altered] })]);
  const p2 = E.planDay(st2, 'd2', '2027-01-19');
  assert.deepEqual(p2.items.filter(x => !x.anchor).map(x => x.ex), altered.map(x => x.ex).filter(id => p2.items.some(y => y.ex === id)));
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

console.log('\nTodas las pruebas OK');
