// Regresiones de la auditoría de Codex (21 dic 2026, 09:38) sobre la app real con almacenamiento simulado.
// 1) dos escrituras simultáneas no comparten número de orden; 2) importar no mezcla preferencias;
// 3) corregir o borrar una serie actualiza el borrador heredado y respeta lo escrito a mano;
// 4) deshacer recupera drops y molestia.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as E from './engine.js';
import * as M from './mobile.js';
import * as charts from './charts.js';
import { muscleMap } from './body.js';
import * as R from './routines.js';
import * as L from './library.js';
import { createLookup } from './lookup.js';

// IndexedDB mínima: transacciones serializadas, cursor hacia atrás, add() que falla con clave repetida.
function fakeDB() {
  const rows = new Map(); let chain = Promise.resolve();
  const db = {
    rows,
    transaction() {
      const t = {}; const ops = [];
      const store = {
        openCursor() { const r = {}; ops.push(() => { const keys = [...rows.keys()].sort((a, b) => b - a); r.result = keys.length ? { key: keys[0] } : null; r.onsuccess?.(); }); return r; },
        add(e) { ops.push(() => { if (rows.has(e.seq)) throw Object.assign(new Error('ConstraintError'), { name: 'ConstraintError' }); rows.set(e.seq, structuredClone(e)); }); },
        put(e) { ops.push(() => rows.set(e.seq, structuredClone(e))); },
        clear() { ops.push(() => rows.clear()); },
        getAll() { const r = {}; ops.push(() => { r.result = [...rows.values()].map(x => structuredClone(x)); }); return r; },
      };
      t.objectStore = () => store;
      chain = chain.then(async () => {
        await null; const snapshot = new Map(rows);
        try { while (ops.length) { ops.shift()(); await null; } t.oncomplete?.(); }
        catch (e) { rows.clear(); for (const [k, v] of snapshot) rows.set(k, v); t.error = e; t.onerror?.(); t.onabort?.(); }
      });
      return t;
    },
  };
  return db;
}

const source = readFileSync(new URL('./app.js', import.meta.url), 'utf8').replace(/^import .*$/gm, '').replace('export const APP_VERSION', 'const APP_VERSION').split("document.addEventListener('click'")[0];
const values = new Map();
const localStorage = { getItem: k => values.get(k) ?? null, setItem: (k, v) => values.set(k, String(v)), removeItem: k => values.delete(k) };
const db0 = fakeDB();
const elStub = () => ({ className: '', innerHTML: '', textContent: '', dataset: {}, value: '' });
const data = { ...M, ...charts, muscleMap, R, L, createLookup, createCloud: () => ({ configured: false }), E, localStorage, assert, db0, structuredClone,
  document: { querySelector: () => elStub(), querySelectorAll: () => [], addEventListener() {}, documentElement: { dataset: {} }, body: { classList: { toggle() {} } } },
  window: { addEventListener() {}, scrollTo() {} }, navigator: {}, history: { replaceState() {} }, location: { hash: '', pathname: '/' } };

await new Function(...Object.keys(data), source + `return (async () => {
  const realTick = tick;
  db = db0; render = renderSheet = tick = () => {}; toast = () => {};
  const L = k => JSON.parse(localStorage.getItem('te.' + k) || 'null');
  const open = () => indexedDBRows();
  const indexedDBRows = () => [...db0.rows.values()].sort((a, b) => a.seq - b.seq);
  await emit('INIT', { settings: E.DEFAULT_SETTINGS, app_version: APP_VERSION }, { silent: true });
  const date = today(), dayId = E.nextRefDay(ST), plan = E.planDay(ST, dayId, date).items;
  await emit('SESSION_START', { id: 'demo', dayId, date, plan, gymId: 'g1' }, { silent: true });

  // ---------- 1. escrituras simultáneas ----------
  goLog('i0'); Object.assign(UI.draft, { load: 72.5, rir: 1, reps: 10, warmup: false }); saveDraft();
  await Promise.all([A.exNote({ dataset: { v: UI.draft.exId }, value: 'nota' }), A.saveSet()]);
  const seqs = indexedDBRows().map(e => e.seq);
  assert.equal(new Set(seqs).size, seqs.length, '1: cada evento guardado tiene número de orden propio');
  assert.deepEqual(EVENTS.map(e => e.seq), seqs, '1: memoria igual a lo guardado');
  assert.ok(indexedDBRows().some(e => e.type === 'EX_PREF' && e.payload.note === 'nota') && indexedDBRows().some(e => e.type === 'SET'), '1: se guardaron las dos');
  assert.equal(E.verifyBackup(indexedDBRows()).ok, true, '1: respaldo válido');
  // Otra pestaña escribe sin que esta lo sepa: la próxima escritura toma el número siguiente y reconcilia.
  const other = Math.max(...seqs) + 1;
  db0.rows.set(other, { seq: other, id: 'x', ts: new Date().toISOString(), type: 'WEIGHT', payload: { id: 'P1', date, kg: 80 }, v: 1 });
  await emit('WEIGHT', { id: 'P2', date, kg: 81 }, { silent: true });
  assert.equal(db0.rows.size, new Set(indexedDBRows().map(e => e.seq)).size);
  assert.equal(ST.weights.length, 2, '1: la escritura de la otra pestaña no se pierde ni se pisa');
  assert.deepEqual(EVENTS.map(e => e.seq), indexedDBRows().map(e => e.seq));
  // add() no sobrescribe: un número repetido aborta la transacción entera.
  await assert.rejects(new Promise((res, rej) => { const t = db0.transaction(); t.objectStore().add({ seq: other }); t.oncomplete = res; t.onabort = () => rej(t.error); }), /Constraint/);

  // ---------- 3. corregir y borrar actualiza el borrador heredado ----------
  A.tSkip?.();
  const s1 = ST.sets.find(s => s.load === 72.5);
  assert.equal(UI.draft.load, 72.5, '3: el borrador heredó 72,5');
  UI.sdraft = { ...s1, load: 62.5 }; readSheetFields = () => {}; closeSheet = () => {};
  await A.saveEdit();
  assert.equal(ST.sets.find(s => s.id === s1.id).load, 62.5);
  assert.equal(UI.draft.load, 62.5, '3: tras corregir, la próxima carga sale de la serie corregida');
  goLog('i1'); goLog('i0');
  assert.equal(UI.draft.load, 62.5, '3: también al volver de otro ejercicio');
  UI.draft.reps = 7; saveDraft();
  UI.sdraft = { ...ST.sets.find(s => s.id === s1.id), load: 60 }; await A.saveEdit();
  assert.equal(UI.draft.reps, 7, '3: lo escrito a mano no se toca');
  Object.assign(UI.draft, { load: 57.5, reps: 10, rir: 1 }); saveDraft(); await A.saveSet();
  const s2 = ST.sets.at(-1); assert.equal(UI.draft.load, 57.5);
  armed = () => true; await A.delSet({ dataset: { v: s2.id } });
  assert.equal(UI.draft.load, 60, '3: al borrar la serie de la que heredaba, el borrador vuelve a la serie anterior vigente');
  assert.equal(UI.draft.reps, 10);

  // ---------- 4. deshacer conserva drops y molestia ----------
  goLog('i0'); Object.assign(UI.draft, { load: 50, reps: 8, rir: 0, warmup: false, drops: [{ load: 40, reps: 4 }], pain: 'rodilla' }); saveDraft();
  await A.saveSet();
  const last = ST.sets.at(-1); assert.deepEqual(last.drops, [{ load: 40, reps: 4 }]);
  await A.undoSet({ dataset: { v: last.id } });
  assert.deepEqual(UI.draft.drops, [{ load: 40, reps: 4 }], '4: deshacer recupera los drops');
  assert.equal(UI.draft.pain, 'rodilla', '4: deshacer recupera la molestia');

  // ---------- 2. importar no mezcla preferencias ----------
  localStorage.setItem('te.forza', JSON.stringify({ kg: '91', name: 'A' })); localStorage.setItem('te.theme', JSON.stringify('light'));
  await emit('PREF', { _migratedLS: true, kg: '91', name: 'A', theme: 'light' }, { silent: true });
  const imported = [
    { seq: 1, id: 'i1', ts: '2027-01-01T10:00:00Z', type: 'INIT', payload: { settings: E.DEFAULT_SETTINGS }, v: 1 },
    { seq: 2, id: 'i2', ts: '2027-01-01T10:00:00Z', type: 'PREF', payload: { _migratedLS: true, name: 'B' }, v: 1 },
    { seq: 3, id: 'i3', ts: '2027-01-01T10:00:00Z', type: 'EX_PREF', payload: { exId: 'prensa', rest: 120 }, v: 1 },
  ];
  UI.sdraft = { events: imported, verify: E.verifyBackup(imported) }; await A.doImport();
  assert.equal(prefs().name, 'B'); assert.equal(prefs().kg, undefined, '2: el perfil importado no recibe la meta del anterior');
  assert.deepEqual(L('forza'), { name: 'B' }, '2: el espejo local pasa a ser el importado');
  assert.equal(L('theme'), 'dark', '2: sin tema en el respaldo vuelve al tema por defecto, no al anterior');
  assert.equal(E.exInfo(ST, 'prensa').rest, 120);
  // Reiniciar la app: la migración no vuelve a traer nada del perfil anterior.
  await migratePrefs(); assert.equal(prefs().kg, undefined);
  // Respaldo viejo (sin PREF): reemplaza y no hereda el perfil del teléfono.
  localStorage.setItem('te.forza', JSON.stringify({ kg: '91', name: 'A' }));
  const old = imported.filter(e => e.type !== 'PREF');
  UI.sdraft = { events: old, verify: E.verifyBackup(old) }; await A.doImport();
  assert.equal(prefs().name, undefined); assert.equal(prefs().kg, undefined, '2: un respaldo de 0.6.0 no hereda el perfil previo');
  await migratePrefs(); assert.equal(prefs().kg, undefined, '2: ni al reiniciar');
  // Si la escritura falla, no se toca nada: ni datos ni espejo.
  const before = indexedDBRows().length, mirror = localStorage.getItem('te.forza');
  const bad = [...imported, { ...imported[0] }];
  UI.sdraft = { events: bad, verify: E.verifyBackup(bad) }; await A.doImport();
  assert.equal(indexedDBRows().length, before, '2: importación fallida no cambia el registro');
  assert.equal(localStorage.getItem('te.forza'), mirror, '2: ni el espejo');
  // ---------- auditoría 10:11: comparación solo entre sesiones equivalentes ----------
  const mk = async (id, extra, start) => { await emit('SESSION_START', { id, date, plan: [{ ex: 'jalon', sets: 3, lo: 8, hi: 10, rir: 1 }], gymId: 'g1', ...extra }, { silent: true }); await emit('SESSION_END', { id }, { silent: true }); ST.sessions[id].start = start; };
  await mk('U1', { name: 'Upper', templateId: 'T1', split: 'upper' }, '2027-01-01T10:00:00Z');
  await mk('L1', { name: 'Lower', templateId: 'T2', split: 'lower' }, '2027-01-02T10:00:00Z');
  await mk('F1', {}, '2027-01-03T10:00:00Z');
  const jplan = [{ ex: 'jalon', sets: 3, lo: 8, hi: 10, rir: 1 }];
  const now = { id: 'U2', templateId: 'T1', gymId: 'g1', start: '2027-01-04T10:00:00Z', plan: jplan };
  assert.equal(prevComparable(now)?.id, 'U1', 'Upper se compara con el Upper anterior, no con el Lower más reciente');
  assert.equal(prevComparable({ id: 'L2', templateId: 'T2', gymId: 'g1', start: '2027-01-04T10:00:00Z', plan: jplan })?.id, 'L1');
  assert.equal(prevComparable({ id: 'F2', gymId: 'g1', start: '2027-01-04T10:00:00Z', plan: jplan }), null, 'una sesión libre no se compara con nada');
  assert.equal(prevComparable({ id: 'U3', templateId: 'T1', gymId: 'g2', start: '2027-01-04T10:00:00Z' }), null, 'otro gimnasio: sin comparación');
  // RIR opcional: omitirlo guarda la serie y restaura el valor nulo, sin inventar un 0.
  await replaceAll([]);
  await emit('INIT', { settings: E.DEFAULT_SETTINGS, app_version: APP_VERSION }, { silent: true });
  await emit('SESSION_START', { id: 'sin-rir', dayId, date, plan, gymId: 'g1' }, { silent: true });
  goLog('i0'); Object.assign(UI.draft, { load: 60, reps: 8, rir: null, warmup: false }); saveDraft();
  let n=ST.sets.length;
  await A.saveSet();
  assert.equal(ST.sets.length, n+1, 'RIR no impide guardar');
  assert.equal(ST.sets.at(-1).rir, null);
  assert.equal(UI.draft.rir, null);
  assert.ok(timerOn(), 'inicia descanso normalmente');
  let saved=E.replay(E.parseBackup(JSON.stringify(E.makeBackup(EVENTS,APP_VERSION))));
  assert.equal(saved.sets.at(-1).rir, null, 'el respaldo conserva RIR desconocido');
  A.rir({dataset:{v:'0'}}); assert.equal(UI.draft.rir, 0);
  A.rir({dataset:{v:'0'}}); assert.equal(UI.draft.rir, null, 'repetir toque quita la selección');
  A.rir({dataset:{v:'0'}}); await A.saveSet();
  assert.equal(ST.sets.at(-1).rir, 0, 'fallo real se guarda como 0');
  UI.sdraft = {...ST.sets.at(-1)};
  A.editRir({dataset:{v:'0'}}); await A.saveEdit();
  assert.equal(ST.sets.at(-1).rir, null, 'edición permite dejar RIR vacío');

  // Plan completado: solo cuenta trabajo; el usuario elige avanzar o sumar una serie.
  await replaceAll([]);
  await emit('INIT', { settings: E.DEFAULT_SETTINGS, app_version: APP_VERSION }, { silent: true });
  // Día sin gemelos (desde 0.6.4 los días de pierna emparejan prensa con gemelos y el avance prioriza al compañero).
  const flowDay = 'd2';
  const shortPlan = E.planDay(ST, flowDay, date).items.slice(0,3).map(x => ({...x, sets: 1, warm: false}));
  assert.equal(shortPlan.length, 3);
  await emit('SESSION_START', { id: 'flujo', dayId: flowDay, date, plan: shortPlan, gymId: 'g1' }, { silent: true });
  goLog('i0');
  Object.assign(UI.draft, {load: 60,reps: 8,rir: null,warmup: true}); await A.saveSet();
  assert.ok(!awaitingNext(logCtx()), 'aproximación no completa el objetivo');
  A.tSkip();
  Object.assign(UI.draft, {load: 60,reps: 8,rir: null,warmup: false}); await A.saveSet();
  assert.ok(awaitingNext(logCtx()));
  assert.ok(!timerOn(), 'sin descanso obligatorio al completar');
  let view = vLog();
  assert.match(view, /Siguiente ejercicio/);
  assert.match(view, /Hacer una serie más/);
  assert.doesNotMatch(view, /data-a="saveSet"|class="cur"/);
  let count = ST.sets.length;
  await A.saveSet(); assert.equal(ST.sets.length,count,'sin envío accidental de serie extra');
  A.extraSet(); assert.ok(!awaitingNext(logCtx()));
  assert.match(vLog(), /Guardar serie 2|Guardar solo /, 'serie extra disponible (con gemelos en superserie desde 0.6.4 el botón es Guardar solo …)');
  goLog('i0'); assert.equal(UI.draft.extraSet,true,'la elección de extra sobrevive recuperar el borrador');
  await A.saveSet(); assert.ok(awaitingNext(logCtx())); assert.equal(ST.sets.length,count+1);
  assert.match(vLog(), /Siguiente ejercicio/);
  await A.undoSet({dataset:{v:ST.sets.at(-1).id}});
  assert.equal(UI.draft.extraSet,true,'deshacer extra recupera modo de edición');
  await A.saveSet(); assert.ok(awaitingNext(logCtx()));
  A.nextExercise(); assert.equal(UI.draft.slot,'i1'); assert.equal(UI.screen,'log');
  assert.equal(logCtx().work.length,0);
  Object.assign(UI.draft,{load:60,reps:8,warmup:false}); await A.saveSet();
  A.nextExercise(); assert.equal(UI.draft.slot,'i2');
  Object.assign(UI.draft,{load:60,reps:8,warmup:false}); await A.saveSet();
  assert.match(vLog(), /Terminar sesión/);
  let endOpened=false; A.endSheet=()=>{endOpened=true};
  A.nextExercise(); assert.ok(endOpened); assert.equal(UI.screen,'session');
  assert.ok(E.openSession(ST),'se abre resumen, no cierra sin confirmación');
  // Superseries y ejercicios pendientes anteriores: avanzar sin forzar otra serie.
  await replaceAll([]);
  await emit('INIT', { settings: E.DEFAULT_SETTINGS, app_version: APP_VERSION }, { silent: true });
  await emit('SESSION_START', { id: 'superserie', dayId: flowDay, date, plan: shortPlan, gymId: 'g1' }, { silent: true });
  await emit('SUPERSET',{sessionId:'superserie',a:'i1',b:'i2'},{silent:true});
  goLog('i1'); Object.assign(UI.draft,{load:60,reps:8,warmup:false}); await A.saveSet();
  A.nextExercise(); assert.equal(UI.draft.slot,'i2','prioriza compañero pendiente');
  Object.assign(UI.draft,{load:60,reps:8,warmup:false}); await A.saveSet();
  A.nextExercise(); assert.equal(UI.draft.slot,'i0','vuelve a pendientes anteriores');
  Object.assign(UI.draft,{load:60,reps:8,warmup:false}); await A.saveSet();
  assert.equal(nextPendingItem(E.openSession(ST),'i0'),undefined,'no propone ejercicios completos');
  console.log('OK: flujo de ejercicio completado, serie extra, último ejercicio y superserie');

  // Aviso de descanso: un único disparo al vencer, nunca al saltar manualmente.
  const burst = {hidden:true, offsetWidth:1};
  const query = document.querySelector;
  document.querySelector = s => s === '#rest-burst' ? burst : query(s);
  document.body.classList.remove = () => {};
  UI.screen='log'; UI.slot='i0';
  startRest(60,{slot:'i0',sessionId:E.openSession(ST).id});
  TM.end=Date.now()-2;
  realTick(); assert.equal(TM.done,true); assert.equal(burst.hidden,false,'animación al cero');
  const burstTimer = showRestBurst.t;
  realTick(); assert.equal(showRestBurst.t,burstTimer,'no se repite por tick');
  await new Promise(resolve=>setTimeout(resolve,1550));
  assert.equal(burst.hidden,true,'desaparece a los 1,5 s');
  realTick(); assert.equal(burst.hidden,true,'no reaparece al permanecer en cero');
  startRest(60,{slot:'i0',sessionId:E.openSession(ST).id});
  A.tSkip(); realTick(); assert.equal(burst.hidden,true,'saltar no dispara aviso');
  console.log('OK: aviso visual al vencer descanso, una vez y sin disparar al saltarlo');

  // Descansos medidos: adelantado, vencimiento, ajuste posterior, aislamiento por ejercicio y restauración.
  await replaceAll([]);
  await emit('INIT', { settings: E.DEFAULT_SETTINGS, app_version: APP_VERSION }, { silent: true });
  const restPlan = plan.slice(0, 2).map(x => ({...x, sets: 4, warm: false}));
  await emit('SESSION_START', { id: 'descansos', dayId, date, plan: restPlan, gymId: 'g1' }, { silent: true });
  goLog('i0'); const restEx = UI.draft.exId;
  Object.assign(UI.draft,{load:60,reps:8,warmup:false}); await A.saveSet();
  TM.startedAt = Date.now()-45000; await A.tSkip();
  assert.equal(ST.sets.at(-1).restSeconds,45);
  assert.deepEqual(E.restAverage(ST,restEx),{count:1,seconds:45});
  await A.saveSet();
  TM.end=Date.now()-1; TM.startedAt=TM.end-90000; realTick(); await writeQueue;
  assert.deepEqual(E.restAverage(ST,restEx),{count:2,seconds:68});
  TM.startedAt=Date.now()-105000; await A.tSkip();
  assert.deepEqual(E.restAverage(ST,restEx),{count:2,seconds:75},'actualiza, no duplica el mismo descanso');
  const beforeRest=E.restAverage(ST,restEx);
  goLog('i1'); const otherEx=UI.draft.exId;
  Object.assign(UI.draft,{load:60,reps:8,warmup:true}); await A.saveSet();
  TM.startedAt=Date.now()-20000; await A.tSkip();
  assert.equal(E.restAverage(ST,otherEx).seconds,null,'aproximación no cuenta');
  assert.deepEqual(E.restAverage(ST,restEx),beforeRest);
  await A.undoSet({dataset:{v:ST.sets.find(s=>s.exId===restEx&&s.restSeconds===105).id}});
  assert.deepEqual(E.restAverage(ST,restEx),{count:1,seconds:45},'deshacer quita su descanso');
  const restored=E.replay(E.parseBackup(JSON.stringify(E.makeBackup(EVENTS,APP_VERSION))));
  assert.deepEqual(E.restAverage(restored,restEx),{count:1,seconds:45},'sobrevive respaldo');
  assert.match(E.exportCSV(restored),/descanso_segundos/);
  console.log('OK: promedio de descanso por ejercicio, anticipado, vencido, sin duplicados y respaldo');
  // ---------- auditoría 10:49 · P1/P2 ----------
  await replaceAll([]);
  await emit('INIT', { settings: E.DEFAULT_SETTINGS, app_version: APP_VERSION }, { silent: true });
  const rplan = [{ ex: 'jalon', sets: 3, lo: 8, hi: 10, rir: 1, rest: 120 }, { ex: 'remo_t', sets: 3, lo: 8, hi: 10, rir: 1, rest: 120 }, { ex: 'curl', sets: 2, lo: 10, hi: 12, rir: 1, rest: 90 }];
  await emit('SESSION_START', { id: 'RS1', date, plan: rplan, gymId: 'g1', name: 'Pull A', templateId: 'TPL1', split: 'pull' }, { silent: true });
  await emit('SESSION_LAYOUT', { sessionId: 'RS1', order: ['i1', 'i0', 'i2'], omitted: ['i2'], extras: [] }, { silent: true });
  await emit('SUPERSET', { sessionId: 'RS1', a: 'i0', b: 'i1' }, { silent: true });
  await A.resume();
  const rs = E.openSession(ST);
  assert.notEqual(rs.id, 'RS1');
  assert.deepEqual([rs.name, rs.templateId, rs.split], ['Pull A', 'TPL1', 'pull'], 'retomar conserva nombre, rutina y división');
  assert.deepEqual(rs.layout?.omitted, ['i2'], 'retomar conserva omitidos'); assert.deepEqual(rs.layout?.order, ['i1', 'i0', 'i2'], 'y el orden');
  assert.equal(rs.supersets.length, 1, 'y las superseries');
  // Editar un ejercicio propio con variante no duplica la variante en el nombre.
  await emit('EXERCISE', { id: 'u_var', name: 'Remo (agarre neutro)', baseName: 'Remo', variant: 'agarre neutro', muscles: { espalda: 1 }, unit: 'kg', inc: 2.5, kind: 'comp', equip: 'polea', custom: true, ficha: { desc: 'Uno', steps: ['a'] } }, { silent: true });
  A.exEdit({ dataset: { v: 'u_var' } });
  assert.equal(UI.sdraft.name, 'Remo', 'el campo nombre trae el nombre base');
  await emit('EXERCISE', { id: 'u_old', name: 'Press (inclinado)', variant: 'inclinado', muscles: { pecho: 1 }, unit: 'kg', inc: 2.5, kind: 'comp', equip: 'banco', custom: true }, { silent: true });
  A.exEdit({ dataset: { v: 'u_old' } });
  assert.equal(UI.sdraft.name, 'Press', 'ejercicios viejos sin nombre base: tampoco duplica');
  // Cambiar la ficha revisada vuelve a "pendiente".
  await emit('EX_PREF', { exId: 'u_var', fichaReview: { by: 'Joaquín', date } }, { silent: true });
  const realQS = document.querySelector; let fields = {};
  document.querySelector = sel => { const m = /data-n=([a-z]+)/.exec(sel); return m ? { value: fields[m[1]] ?? '' } : realQS(sel); };
  A.exEdit({ dataset: { v: 'u_var' } }); Object.assign(UI.sdraft, { desc: 'Uno', steps: 'a' });
  await A.exSave({});
  assert.ok(ST.exPrefs.u_var?.fichaReview, 'guardar sin cambios conserva la revisión');
  A.exEdit({ dataset: { v: 'u_var' } }); Object.assign(UI.sdraft, { desc: 'Otra técnica' });
  await A.exSave({});
  assert.ok(!ST.exPrefs.u_var?.fichaReview, 'cambiar la ficha invalida la revisión');
  assert.equal(E.exInfo(ST, 'u_var').name, 'Remo (agarre neutro)', 'sin variante duplicada');
  document.querySelector = realQS;
  // Entradas de rutina fuera de rango se rechazan.
  UI.prep = { items: [{ ex: 'jalon', sets: 3, lo: 8, hi: 10, rir: 1, rest: 120 }] }; UI.sdraft = { i: 0 };
  let toasts = []; const realToast = toast; toast = m => toasts.push(m);
  const tryItem = vals => { document.querySelector = sel => { const m = /data-p=([a-z]+)/.exec(sel); return m ? { value: vals[m[1]] ?? '' } : realQS(sel); }; toasts = []; A.prepItemSave(); document.querySelector = realQS; return toasts.length === 0; };
  assert.equal(tryItem({ sets: '3', lo: '8', hi: '10', rir: '7', rest: '120' }), false, 'RIR 7 rechazado');
  assert.equal(tryItem({ sets: '3', lo: '8', hi: '10', rir: '1', rest: '5000' }), false, 'descanso fuera del temporizador rechazado');
  assert.equal(tryItem({ sets: '40', lo: '8', hi: '10', rir: '1', rest: '120' }), false, '40 series rechazado');
  assert.equal(tryItem({ sets: '3', lo: '12', hi: '8', rir: '1', rest: '120' }), false, 'máximo menor que mínimo rechazado');
  assert.equal(tryItem({ sets: '3', lo: '8', hi: '10', rir: '1.5', rest: '120' }), false, 'decimales rechazados');
  assert.equal(UI.prep.items[0].rir, 1, 'nada inválido llega a la rutina');
  assert.equal(tryItem({ sets: '4', lo: '6', hi: '8', rir: '0', rest: '180' }), true);
  assert.deepEqual([UI.prep.items[0].sets, UI.prep.items[0].rir, UI.prep.items[0].rest], [4, 0, 180]);
  toast = realToast;
  console.log('OK: auditoría 10:49 · retomar conserva identidad, edición sin variante duplicada, revisión invalidada al cambiar, entradas validadas');
  // ---------- P-19 · cierre, decisión de rutina y cargas reales de la última vez ----------
  await replaceAll([]);
  await emit('INIT', { settings: E.DEFAULT_SETTINGS, app_version: APP_VERSION }, { silent: true });
  const tplItems = [{ ex: 'jalon', sets: 3, lo: 6, hi: 10, rir: 1, rest: 120 }, { ex: 'remo_t', sets: 2, lo: 8, hi: 10, rir: 1, rest: 120 }, { ex: 'curl', sets: 2, lo: 10, hi: 12, rir: 1, rest: 90 }];
  await emit('TEMPLATE', { id: 'TA', name: 'Pull A', split: 'pull', items: tplItems, version: 1 }, { silent: true });
  const startTpl = async (id, d) => emit('SESSION_START', { id, date: d, plan: tplItems.map(x => ({ ...x })), gymId: ST.settings.activeGym, name: 'Pull A', templateId: 'TA', split: 'pull' }, { silent: true });
  const d1 = E.addDays(date, -7), d2 = E.addDays(date, -3);
  await startTpl('P1', d1);
  goLog('i0'); assert.equal(UI.draft.load, null, 'sin historial no se inventa carga');
  for (const [load, reps, rir] of [[60, 10, null], [80, 8, 0], [100, 6, 2]]) { Object.assign(UI.draft, { load, reps, rir, warmup: false }); await A.saveSet(); A.tSkip?.(); goLog('i0'); }
  goLog('i1'); Object.assign(UI.draft, { load: 50, reps: 10, rir: 1, warmup: false }); await A.saveSet();
  await emit('SESSION_LAYOUT', { sessionId: 'P1', order: ['i1', 'i0', 'i2'], omitted: ['i2'], extras: [{ slot: 'x1', ex: 'face_pull' }] }, { silent: true });
  await emit('SESSION_END', { id: 'P1' }, { silent: true });
  // 3. Cierre: resumen congruente y dos opciones.
  const card = finishCard('P1');
  assert.match(card, /¡ENTRENAMIENTO COMPLETADO!/);
  assert.match(card, /4<\\/b><span>series de trabajo/, 'cuenta solo series de trabajo');
  assert.match(card, /1 completo · 1 parcial · 1 omitido · 1 sin hacer · 1 agregado/, 'no da por completo lo parcial ni lo no hecho');
  assert.match(card, /Guardar cambios en la rutina/); assert.match(card, /Mantener rutina original/);
  assert.match(card, /Nuevo orden/); assert.match(card, /Quitado \\(lo omitiste\\)/); assert.match(card, /Agregado/);
  assert.match(card, /sigue en la rutina: no se quita solo/, 'lo no hecho por tiempo no se elimina');
  // Mantener: la rutina no cambia y la pregunta no vuelve.
  await A.routineKeep({ dataset: { v: 'P1' } });
  assert.deepEqual(ST.templates.TA.items, tplItems, 'mantener no cambia la rutina');
  assert.equal(ST.sessions.P1.decision.choice, 'keep');
  assert.doesNotMatch(finishCard('P1'), /data-a="routineSave"/);
  // 4. Próxima sesión: carga REAL por serie (60, 80, 100), aunque se haya mantenido la rutina.
  await startTpl('P2', d2);
  goLog('i0'); assert.deepEqual([UI.draft.load, UI.draft.reps], [60, 10], '1.ª serie = 1.ª de la última vez');
  assert.equal(UI.draft.fromPrev.date, d1);
  const sugP2 = E.suggestion(ST, 'jalon', tplItems[0], { excludeSession: 'P2' });
  assert.ok(sugP2.load != null);
  Object.assign(UI.draft, { warmup: false }); await A.saveSet(); goLog('i0');
  assert.deepEqual([UI.draft.load, UI.draft.reps], [80, 8], '2.ª serie = 2.ª de la última vez');
  await A.saveSet(); goLog('i0');
  assert.deepEqual([UI.draft.load, UI.draft.reps], [100, 6], '3.ª serie = 3.ª de la última vez');
  A.applySug();
  assert.deepEqual([UI.draft.load, UI.draft.reps], [sugP2.load, sugP2.reps], 'la sugerencia se aplica solo a pedido');
  await A.saveSet(); goLog('i0');
  assert.deepEqual([UI.draft.load, UI.draft.reps], [sugP2.load, sugP2.reps], 'serie extra: sigue la última de hoy');
  goLog('i2'); assert.equal(UI.draft.fromPrev?.date, undefined, 'curl omitido la vez anterior: no hay serie que copiar');
  // Ejercicio omitido antes pero entrenado más atrás: usa el último historial y lo fecha.
  await emit('SESSION_END', { id: 'P2' }, { silent: true });
  // Otro gimnasio: no se copian cargas de una máquina distinta.
  await emit('SETTINGS', { gyms: [...ST.settings.gyms, { id: 'g9', name: 'Otro gimnasio' }], activeGym: 'g9' }, { silent: true });
  await startTpl('P3', date); goLog('i0');
  if (E.gymBound(ST, 'jalon')) { assert.equal(UI.draft.fromPrev, undefined, 'otro gimnasio: sin cargas copiadas'); assert.equal(UI.draft.load, null); }
  await emit('SESSION_END', { id: 'P3' }, { silent: true });
  await emit('SETTINGS', { activeGym: 'g1' }, { silent: true });
  // 3. Guardar: crea versión nueva de esa rutina sin tocar sesiones cerradas; doble toque = una vez.
  const planP1 = JSON.stringify(ST.sessions.P1.plan);
  await A.routineSave({ dataset: { v: 'P2' }, disabled: false });
  assert.equal(ST.sessions.P2.decision, undefined, 'P2 no tuvo cambios: no hay nada que guardar');
  await startTpl('P4', date);
  await emit('SESSION_LAYOUT', { sessionId: 'P4', order: ['i0', 'i2', 'i1'], omitted: [], extras: [{ slot: 'x1', ex: 'face_pull' }] }, { silent: true });
  await emit('SESSION_END', { id: 'P4' }, { silent: true });
  const btn = { dataset: { v: 'P4' }, disabled: false };
  await Promise.all([A.routineSave(btn), A.routineSave(btn)]);
  assert.equal(ST.templates.TA.version, 2, 'confirmación duplicada: una sola versión nueva');
  assert.deepEqual(ST.templates.TA.items.map(x => x.ex), ['jalon', 'curl', 'remo_t', 'face_pull']);
  assert.equal(EVENTS.filter(e => e.type === 'SESSION_DECISION' && e.payload.sessionId === 'P4').length, 1);
  assert.equal(JSON.stringify(ST.sessions.P1.plan), planP1, 'las sesiones cerradas conservan su plan');
  // Día de Cayo: versión personal vinculada, la original se puede recuperar.
  const cayo = 'd2', cplan = E.planDay(ST, cayo, date).items;
  await emit('SESSION_START', { id: 'C1', date, dayId: cayo, plan: cplan, gymId: 'g1' }, { silent: true });
  await emit('SESSION_LAYOUT', { sessionId: 'C1', order: [], omitted: ['i0'], extras: [] }, { silent: true });
  await emit('SESSION_END', { id: 'C1' }, { silent: true });
  await A.routineSave({ dataset: { v: 'C1' }, disabled: false });
  assert.equal(ST.templates['D-' + cayo].baseDayId, cayo);
  assert.equal(ST.dayVersions[cayo], 'D-' + cayo);
  assert.deepEqual(E.planDayFor(ST, cayo, date).items.map(x => x.ex), cplan.slice(1).map(x => x.ex), 'el día usa tu versión');
  assert.equal(E.planDayFor(ST, cayo, date).personal, 'D-' + cayo);
  await A.dayOriginal({ dataset: { v: cayo } });
  assert.deepEqual(E.planDayFor(ST, cayo, date).items.map(x => x.ex), E.planDay(ST, cayo, date).items.map(x => x.ex), 'restaurar vuelve a la de Cayo');
  assert.ok(ST.templates['D-' + cayo], 'tu versión queda guardada');
  // Sesión libre → rutina nueva con id propio de la sesión.
  await emit('SESSION_START', { id: 'L1', date, plan: [], gymId: 'g1' }, { silent: true });
  await emit('SESSION_LAYOUT', { sessionId: 'L1', order: [], omitted: [], extras: [{ slot: 'x1', ex: 'curl' }] }, { silent: true });
  await emit('SESSION_END', { id: 'L1' }, { silent: true });
  assert.match(finishCard('L1'), /Guardar como rutina nueva/);
  await A.routineSave({ dataset: { v: 'L1' }, disabled: false });
  assert.deepEqual(ST.templates['T-L1'].items.map(x => x.ex), ['curl']);
  // Todo sobrevive respaldo y restauración.
  const back = E.replay(E.parseBackup(JSON.stringify(E.makeBackup(EVENTS, APP_VERSION))));
  assert.deepEqual([back.templates.TA.version, back.dayVersions[cayo], back.sessions.P4.decision.choice], [2, null, 'save']);
  console.log('OK: P-19 · resumen honesto, guardar/mantener, versiones, día de Cayo restaurable, idempotente, cargas reales por serie y sugerencia aparte');
  // ---------- auditoría PR #9 · 2. descarga: la rutina guarda la prescripción base ----------
  await replaceAll([]);
  await emit('INIT', { settings: E.DEFAULT_SETTINGS, app_version: APP_VERSION }, { silent: true });
  await emit('SETTINGS', { meso: { start: '2027-01-11', weeks: 5 } }, { silent: true });
  const normalD2 = E.planDay(ST, 'd2', '2027-01-27'), deloadD2 = E.planDayFor(ST, 'd2', '2027-02-10');
  assert.ok(deloadD2.meso.deload && !normalD2.meso.deload);
  const baseOf = ex => normalD2.items.find(x => x.ex === ex);
  await emit('SESSION_START', { id: 'DL1', dayId: 'd2', date: '2027-02-10', plan: deloadD2.items, deload: true, gymId: 'g1' }, { silent: true });
  await emit('SESSION_LAYOUT', { sessionId: 'DL1', order: deloadD2.items.map((x, i) => 'i' + i).reverse(), omitted: [] }, { silent: true });
  await emit('SESSION_END', { id: 'DL1' }, { silent: true });
  await A.routineSave({ dataset: { v: 'DL1' }, disabled: false });
  const tplD2 = ST.templates['D-d2'];
  for (const it of tplD2.items) { const b = deloadD2.items.find(x => x.ex === it.ex); assert.equal(it.sets, b.baseSets, 'guarda las series base de ' + it.ex); assert.equal(it.rir, b.baseRir, 'y el RIR base'); }
  const weeks = ['2027-02-17', '2027-02-24', '2027-03-03', '2027-03-10', '2027-03-17'].map(d => [d, E.planDayFor(ST, 'd2', d)]);
  for (const [d, pl] of weeks) {
    const j = pl.items.find(x => x.ex === 'jalon'); const t = tplD2.items.find(x => x.ex === 'jalon');
    if (pl.meso.deload) assert.ok(j.sets < t.sets, d + ': la siguiente descarga reduce');
    else { assert.equal(j.sets, t.sets, d + ': semana normal con series base'); assert.equal(j.rir, Math.min(4, t.rir + pl.meso.rirAdj), d + ': RIR base + ajuste de la semana'); }
  }
  assert.ok(weeks.some(([, pl]) => pl.meso.deload) && weeks.some(([, pl]) => !pl.meso.deload), 'se probaron semanas normales y otra descarga');
  assert.deepEqual(tplD2.items.map(x => x.ex), deloadD2.items.map(x => x.ex).reverse(), 'el orden sí se guarda');
  // Sesión de descarga antigua (sin prescripción base): toma la de Cayo, no la reducida.
  const legacy = R.itemsFromSession([{ slot: 'i0', ex: 'jalon', sets: 2, rir: 4, lo: 8, hi: 10 }], { deload: true, refItem: ex => ({ sets: 4, rir: 1 }) });
  assert.deepEqual([legacy[0].sets, legacy[0].rir], [4, 1]);
  // ---------- auditoría PR #9 · 3. gemelos en divisiones de pierna ----------
  for (const split of ['lower', 'legs']) for (const minutes of [30, 45, 60, 0]) {
    const w = R.generateWorkout(ST, split, { minutes });
    assert.equal(w.items.filter(x => x.ex === 'gemelos').length, 1, split + ' ' + minutes + ' min con gemelos, sin duplicar');
    const pi = w.items.findIndex(x => x.ex === 'prensa'), ci = w.items.findIndex(x => x.ex === 'gemelos');
    if (pi >= 0) { const o = { id: 'gw' + split + minutes, dayId: null, split, plan: R.toSessionPlan(w.items, split), supersets: [] }; assert.equal(partnerOf(o, 'i' + pi), 'i' + ci, split + ' ' + minutes + ': prensa con gemelos'); }
  }
  assert.ok(!R.generateWorkout(ST, 'upper', { minutes: 30 }).items.some(x => x.ex === 'gemelos'), 'upper no suma gemelos');
  // Versión propia de un día de pierna sin gemelos: no reaparecen. Sesión antigua de Cayo: sí.
  const legD1 = E.planDay(ST, 'd1', today()).items;
  await emitMany([['TEMPLATE', { id: 'D-d1', name: 'Piernas', baseDayId: 'd1', items: legD1.filter(i => i.ex !== 'gemelos') }], ['DAY_VERSION', { dayId: 'd1', templateId: 'D-d1' }]], { silent: true });
  const mine = E.planDayFor(ST, 'd1', today());
  assert.ok(!sessionItems({ id: 'pd1', dayId: 'd1', templateId: 'D-d1', plan: mine.items }).items.some(i => i.ex === 'gemelos'), 'omitidos y guardados no reaparecen');
  assert.equal(sessionItems({ id: 'old1', dayId: 'd1', plan: legD1.filter(i => i.ex !== 'gemelos') }).items.filter(i => i.ex === 'gemelos').length, 1, 'sesiones antiguas de Cayo conservan el gemelo agregado');
  console.log('OK: auditoría PR #9 · descarga no se guarda como base, semanas sucesivas y legado; gemelos en lower/legs con prensa y sin reaparecer si los quitaste');
  console.log('OK: escrituras simultáneas y entre pestañas, importación sin mezcla, borrador tras corregir o borrar, deshacer completo');
})()`)(...Object.values(data));
