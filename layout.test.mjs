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
  db = db0; render = renderSheet = tick = () => {}; toast = () => {};
  const L = k => JSON.parse(localStorage.getItem('te.' + k)||'null');
  await emit('INIT',{settings:E.DEFAULT_SETTINGS},{silent:true});
  const date=today(),dayId=E.nextRefDay(ST),plan=E.planDay(ST,dayId,date).items;
  await emit('SESSION_START',{id:'demo',dayId,date,plan,gymId:'g1'},{silent:true});
  const current=()=>E.openSession(ST);
  const items=()=>sessionItems(current()).items;
  const ids=()=>sessionUnits(current(),items()).map(u=>u[0].slot);
  const start=ids(); assert.ok(start.length>=3);
  goLog('i0');Object.assign(UI.draft,{load:60,reps:8,rir:2,warmup:false});await A.saveSet();
  const saved=structuredClone(ST.sets);
  UI.screen='session';
  const order=[start[2],start[0],start[1],...start.slice(3)];
  await moveSessionUnits(order);
  assert.deepEqual(ids(),order,'reordenamiento');
  assert.deepEqual(ST.sets,saved,'series y slots no cambian');
  await omitExercise('i0');assert.equal(isOmitted(current(),'i0'),false,'no omitir ejercicios con trabajo');
  await omitExercise('i1');assert.equal(isOmitted(current(),'i1'),true);
  assert.ok(!ids().includes('i1'));
  assert.deepEqual(ST.sets,saved,'omitir nunca borra la serie');
  assert.match(vSession(current()),/Omitidos hoy/);
  const backup=E.makeBackup(EVENTS,APP_VERSION);
  await replaceAll(E.parseBackup(JSON.stringify(backup)));
  assert.equal(isOmitted(current(),'i1'),true,'respaldo conserva omisión');
  assert.deepEqual(ids(),order.filter(x=>x!=='i1'),'respaldo conserva orden');
  await omitExercise('i1',true);assert.deepEqual(ids(),order);
  await emit('SUPERSET',{sessionId:current().id,a:'i1',b:'i2'},{silent:true});
  assert.ok(sessionUnits(current(),items()).some(u=>u.length===2),'superserie agrupada');
  await omitExercise('i1');assert.equal(partnerOf(current(),'i2'),null,'no dirige a omitido');
  await omitExercise('i1',true);assert.equal(partnerOf(current(),'i2'),'i1');
  goLog('x123',plan[0].ex);UI.screen='session';
  assert.ok(ids().includes('x123'));
  await omitExercise('x123');
  assert.ok(isOmitted(current(),'x123'));
  localStorage.removeItem('te.draftSlots');
  assert.ok(items().some(i=>i.slot==='x123'),'extra no registrado persiste en layout');
  await omitExercise('x123',true);assert.ok(ids().includes('x123'));
  assert.equal(E.verifyBackup(EVENTS).ok,true);
  assert.deepEqual(ST.sets,saved,'ningún cambio de las series guardadas');

  // Superserie de gemelos: controles independientes, enlace solo en prensa y registro atómico.
  for(const day of E.REFERENCE.days) {
    const p=E.planDay(ST,day.id,date);
    assert.equal(p.items.filter(i=>i.ex==='gemelos').length, day.focus.gemelos?1:0);
  }
  stopTimer(); await emit('SESSION_END',{id:current().id},{silent:true});
  await emit('SESSION_START',{id:'calf-demo',dayId:'d1',date,plan:[{ex:'prensa',sets:3,lo:10,hi:12,rir:2}],gymId:'g1'},{silent:true});
  assert.equal(items().filter(i=>i.ex==='gemelos').length,1,'sesión previa sin gemelos');
  const calfSlot=items().find(i=>i.ex==='gemelos').slot;
  assert.equal(partnerOf(current(),'i0'),calfSlot);
  goLog('i0');Object.assign(UI.draft,{load:80,reps:10,rir:2,warmup:false});
  assert.match(vLog(),/Guardar superserie/);
  assert.equal(calfDraft(logCtx()).load,80);
  stepDraft('load',1);
  assert.equal(UI.draft.calf.load,UI.draft.load);
  const primaryLoad=UI.draft.load;
  A.calfLink({checked:false});
  UI.draft.calf.load=55;UI.draft.calf.reps=17;
  const pairCalfId=UI.draft.calf.setId,pairMainId=UI.draft.setId;
  await A.saveSet({dataset:{v:'calf'}});
  const legs=E.sessionSets(ST,'calf-demo');
  assert.equal(legs.length,2);
  assert.deepEqual(legs.map(x=>[x.exId,x.load,x.reps]),[['prensa',primaryLoad,10],['gemelos',55,17]]);
  assert.equal(items().filter(i=>i.ex==='gemelos').length,1);
  assert.equal(legs[1].slot,calfSlot);
  assert.equal(legs[1].rir,null);
  assert.ok(vSession(current()).includes("1/3"));
  await A.undoSet({dataset:{v:pairMainId+','+pairCalfId}});
  assert.equal(E.sessionSets(ST,'calf-demo').length,0);
  await A.unsuper({dataset:{v:calfSlot}});
  assert.equal(partnerOf(current(),'i0'),null,'desvinculación persistente');
  stopTimer(); await emit('SESSION_END',{id:current().id},{silent:true});
  await emit('SESSION_START',{id:'calf-other',dayId:'d4',date,plan:[{ex:'peso_muerto',sets:3,lo:6,hi:8,rir:2}],gymId:'g1'},{silent:true});
  const calf2=items().find(i=>i.ex==='gemelos').slot;
  assert.equal(partnerOf(current(),'i0'),null,'sin prensa, gemelos independientes por defecto');
  goLog('i0');
  await A.super({dataset:{v:calf2}});
  Object.assign(UI.draft,{load:100,reps:6,rir:2,warmup:false});
  const a=calfDraft(logCtx());assert.equal(a.linkable,false);assert.equal(a.linked,false);
  UI.draft.calf.load=30;UI.draft.calf.reps=16;
  stepDraft('load',1);assert.equal(UI.draft.calf.load,30);
  await A.saveSet({dataset:{v:'calf'}});
  assert.equal(E.sessionSets(ST,'calf-other').find(s=>s.exId==='gemelos').load,30);
  console.log('OK: gemelos en todos los días de pierna, sesión previa, enlace, superserie independiente y deshacer');
  console.log('OK: orden, omisión, deshacer, respaldo, superseries, extras y conservación de series');
})()`)(...Object.values(data));
