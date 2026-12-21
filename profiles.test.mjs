// Perfiles y copia de datos sin cuenta (hallazgo 1 de la auditoría PR #9). Datos sintéticos, nube simulada.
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
        getAll() { const r = {}; ops.push(() => { r.result = [...rows.values()].map(x => structuredClone(x)); r.onsuccess?.(); }); return r; },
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
let user='A'; const uploads=[]; let signOutDelay=0;
const mock={configured:true,session:()=>user?{user_id:user,email:user+'@example.invalid'}:null,signOut:async()=>{user=null;await new Promise(r=>setTimeout(r,signOutDelay))},list:async()=>[],upload:async payload=>{uploads.push({user,payload});return {created_at:new Date().toISOString()}}};
const data = { fakeDB, setInterval:()=>0, uploads, switchUser:u=>{user=u}, slow:ms=>{signOutDelay=ms}, ...M, ...charts, muscleMap, R, L, createLookup, createCloud: () => mock, E, localStorage, assert, db0, structuredClone,
  document: { querySelector: () => elStub(), querySelectorAll: () => [], addEventListener() {}, documentElement: { dataset: {} }, body: { classList: { toggle() {} } } },
  window: { addEventListener() {}, scrollTo() {} }, navigator: {}, history: { replaceState() {} }, location: { reload(){}, hash: '', pathname: '/' } };

await new Function(...Object.keys(data), source + `return (async () => {
  const stores=new Map([['training-engine',db0]]);
  openDB=async (name=profileDbName(PROFILE))=>{if(!stores.has(name))stores.set(name,fakeDB());const database=stores.get(name);database.close=()=>{};return database};
  checkUpdate=()=>{};openSheet=()=>{};
  const login=async id=>{switchUser(id);await enterAccount(id);await boot();assert.equal(PROFILE,id)};
  const leave=async()=>{await A.cloudOut({dataset:{armed:'1'}});await boot();assert.equal(PROFILE,null)};
  db = db0; render = renderSheet = tick = () => {}; toast = () => {};
  await emit('INIT', { settings: E.DEFAULT_SETTINGS, app_version: APP_VERSION }, { silent: true });
  const date = today();
  await emit('SESSION_START',{id:'g',dayId:'d2',date,plan:E.planDay(ST,'d2',date).items,gymId:'g1'},{silent:true});
  await emit('SET',{id:'s1',sessionId:'g',slot:'i0',exId:'jalon',load:50,reps:10,unit:'kg',date},{silent:true});
  await emit('SESSION_END',{id:'g'},{silent:true}); await savePref({name:'Invitado'});
  const original=JSON.stringify([...db0.rows.values()]);
  // A copia: sin cuenta queda limpio y el original se conserva archivado.
  await login('A'); assert.ok(LS.get('migrate'));
  await A.migrateCopy(); assert.equal(ST.sets.length,1);
  await emit('WEIGHT',{id:'wA',date,kg:70},{silent:true});
  await leave();
  assert.equal(ST.sets.length,0,'sin cuenta limpio tras copiar'); assert.equal(prefs().name,undefined,'ni el perfil del invitado');
  assert.equal(JSON.stringify([...db0.rows.values()]),original,'el original no se borra ni se sobrescribe');
  // B: sin oferta; forzando el aviso, se rechaza.
  await login('B'); assert.equal(LS.get('migrate'),null,'B no recibe oferta de los datos de A');
  LS.set('migrate',{from:'training-engine',events:5}); await A.migrateCopy();
  assert.equal(ST.sets.length,0,'B no puede copiar datos ya asignados a A'); assert.equal(LS.get('migrate'),null);
  await A.cloudUpload({dataset:{}}); assert.ok(!uploads.find(u=>u.user==='B').payload.events.some(e=>e.payload?.id==='s1'));
  // Lo nuevo sin cuenta (después de copiar) es copiable por otra cuenta; lo viejo no.
  await leave(); await emit('SESSION_START',{id:'g2',date,plan:[{ex:'curl',sets:2,lo:8,hi:10,rir:1}],gymId:'g1'},{silent:true});
  await emit('SET',{id:'s2',sessionId:'g2',slot:'i0',exId:'curl',load:12,reps:10,unit:'kg',date},{silent:true});
  await login('C'); assert.ok(LS.get('migrate')); await A.migrateCopy();
  assert.deepEqual(ST.sets.map(s=>s.id),['s2'],'C recibe solo lo nuevo');
  await leave();
  // A recupera todo lo suyo.
  await login('A'); assert.deepEqual(ST.sets.map(s=>s.id),['s1']); assert.equal(ST.weights.length,1);
  await leave();
  // Corte entre asignar y copiar: el aviso sigue y la copia se completa al volver.
  await emit('SESSION_START',{id:'g3',date,plan:[{ex:'curl',sets:2,lo:8,hi:10,rir:1}],gymId:'g1'},{silent:true});
  await emit('SET',{id:'s3',sessionId:'g3',slot:'i0',exId:'curl',load:14,reps:8,unit:'kg',date},{silent:true});
  const src3=profileDbName(null);
  await login('D'); const realReplace=replaceAll; replaceAll=async()=>{throw new Error('corte')};
  await A.migrateCopy(); replaceAll=realReplace;
  assert.equal(readClaims()[src3],'D'); assert.ok(LS.get('migrate'),'el aviso sigue tras el corte');
  await leave(); assert.equal(ST.sets.length,0,'tras el corte sin cuenta ya está limpio');
  await login('D'); await A.migrateCopy(); assert.deepEqual(ST.sets.map(s=>s.id),['s3'],'reintento completa la copia');
  await A.migrateCopy(); assert.deepEqual(ST.sets.map(s=>s.id),['s3'],'repetir no duplica');
  // Red lenta al cerrar: los datos se ocultan antes de la respuesta remota.
  slow(1000); const out=A.cloudOut({dataset:{armed:'1'}}); await null;
  assert.equal(ST.sets.length,0,'oculto antes de que responda la nube'); assert.equal(readProfile(),null);
  await out; slow(0); await boot(); assert.equal(PROFILE,null);
  console.log('OK: perfiles · copia asignada a una sola cuenta, sin cuenta limpio, original intacto, B rechazado, corte recuperable, cierre con red lenta');
})()`)(...Object.values(data));
