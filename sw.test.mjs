import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const scope = 'https://example.org/training-engine/';
const handlers = {}, saved = new Set(), deleted = [];
let activated = false, fail = true;
const cache = {
  async addAll(requests) {
    if (fail) throw Error('red interrumpida');
    requests.forEach(r => saved.add(r.url));
  },
  async match(url) { return saved.has(url) ? url : undefined; }
};
const src = readFileSync(new URL('./sw.js',import.meta.url),'utf8');
// La caché vigente se lee de sw.js: la prueba no se rompe al subir la versión.
const current = src.match(/const C = '(training-engine-v\d+)'/)[1];
vm.runInNewContext(src, {
  URL,Request,Response,
  self:{registration:{scope},clients:{claim(){}},skipWaiting(){activated=true},
    addEventListener(name,fn){handlers[name]=fn}},
  caches:{open:async()=>cache,keys:async()=>['training-engine-v5','otra-app-v1','training-engine-v9','training-engine-v14',current],
    delete:async k=>deleted.push(k)},
  fetch:async()=>{throw Error('offline')}
});
function dispatch(name,path='') {
  let result;
  handlers[name]({request:new Request(scope+path),waitUntil(p){result=p},respondWith(p){result=p}});
  return result;
}
await assert.rejects(dispatch('install'),/interrumpida/);
assert.equal(activated,false);
fail=false;
await dispatch('install');
assert.equal(activated,true);
await dispatch('activate');
assert.deepEqual(deleted,['training-engine-v5','training-engine-v9','training-engine-v14']);
for (const path of ['app.js','engine.js','body.js','mobile.js','routines.js','library.js','lookup.js','cloud.js','atlas.webp','charts.js','manifest.webmanifest','index.html'])
  assert.equal(await dispatch('fetch',path),scope+path);
assert.equal(await dispatch('fetch','?v=0.5.1'),scope+'index.html');
assert.equal(dispatch('fetch','version.json?t=123'),undefined);
assert.equal(dispatch('fetch','../otra-app/app.js'),undefined);
console.log('OK: instalación interrumpida, precarga, aislamiento y acceso sin red');
