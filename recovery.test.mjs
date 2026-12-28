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
  switchUser(null);
  CLOUD.providers={google:true,apple:false};
  assert.match(cloudCard(),/Continuar con Google/);
  assert.doesNotMatch(cloudCard(),/Continuar con Apple/);
  CLOUD.providers.apple=true;
  assert.match(cloudCard(),/Continuar con Apple/);
  const sent=[],codes=[];
  CLOUD.sendCode=async email=>sent.push(email);
  CLOUD.verifyCode=async (email,code)=>{codes.push([email,code]); throw new Error('test')};
  const field={value:'demo@example.invalid'}, btn={disabled:false};
  const stub=document.querySelector;document.querySelector=()=>field;
  await Promise.all([A.cloudSend(btn),A.cloudSend(btn)]);
  assert.deepEqual(sent,['demo@example.invalid']);
  assert.match(cloudCard(),/Reenviar código/);
  field.value='123';await A.cloudVerify(btn);assert.equal(codes.length,0);
  field.value='01234567';await A.cloudVerify(btn);assert.deepEqual(codes,[['demo@example.invalid','01234567']]);
  await A.cloudSend(btn);assert.equal(sent[1],sent[0]);
  A.changeEmail();assert.ok(!UI.cloud.sent);assert.match(cloudCard(),/demo@example.invalid/);
  document.querySelector=stub;
  const date = today();
  await emit('SESSION_START',{id:'g',dayId:'d2',date,plan:E.planDay(ST,'d2',date).items,gymId:'g1'},{silent:true});
  await emit('SET',{id:'s1',sessionId:'g',slot:'i0',exId:'jalon',load:50,reps:10,unit:'kg',date},{silent:true});
  await emit('SESSION_END',{id:'g'},{silent:true}); await savePref({name:'Invitado'});
  const original=JSON.stringify([...db0.rows.values()]);

  await login('A');
  const real=replaceAll; replaceAll=async()=>{throw new Error('simulated interruption')};
  await A.migrateCopy();replaceAll=real;
  assert.ok(LS.get('migrate'));assert.equal(ST.sets.length,0);
  await leave();await login('A');
  assert.ok(LS.get('migrate'));
  await A.migrateSkip();
  await leave();await login('A');
  assert.ok(pendingArchive('A'));assert.match(cloudCard(),/resumeArchive/);
  let exported=null;download=async txt=>{exported=E.parseBackup(txt)};
  await A.exportArchive();assert.equal(JSON.stringify(exported),original);
  await leave();await login('B');exported=null;await A.exportArchive();assert.equal(exported,null);
  await leave();await emit('WEIGHT',{id:'newGuest',date,kg:65},{silent:true});
  await login('A');assert.equal(pendingArchive('A').from,'training-engine');
  await A.migrateCopy();assert.equal(ST.sets.length,1);assert.equal(ST.weights.length,0);
  assert.equal(pendingArchive('A'),null);
  const result={archived:JSON.stringify([...db0.rows.values()])===original,accountSeries:ST.sets.length,offer:!!LS.get('migrate'),guestSeries:E.replay(await countEvents(profileDbName(null))).sets.length};
  console.log(result);
  assert.ok(result.offer || result.accountSeries===1 || result.guestSeries===1,'recuperación disponible después de posponer migración interrumpida');
})()`)(...Object.values(data));
