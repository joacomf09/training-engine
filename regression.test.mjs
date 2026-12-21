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
  const now = { id: 'U2', templateId: 'T1', gymId: 'g1', start: '2027-01-04T10:00:00Z' };
  assert.equal(prevComparable(now)?.id, 'U1', 'Upper se compara con el Upper anterior, no con el Lower más reciente');
  assert.equal(prevComparable({ id: 'L2', templateId: 'T2', gymId: 'g1', start: '2027-01-04T10:00:00Z' })?.id, 'L1');
  assert.equal(prevComparable({ id: 'F2', gymId: 'g1', start: '2027-01-04T10:00:00Z' }), null, 'una sesión libre no se compara con nada');
  assert.equal(prevComparable({ id: 'U3', templateId: 'T1', gymId: 'g2', start: '2027-01-04T10:00:00Z' }), null, 'otro gimnasio: sin comparación');
  console.log('OK: escrituras simultáneas y entre pestañas, importación sin mezcla, borrador tras corregir o borrar, deshacer completo');
})()`)(...Object.values(data));
