// Consulta automática a wger con un servidor simulado (sin red). El formato real de wger.de no se verificó desde aquí.
import assert from 'node:assert/strict';
import { createLookup, stripHtml, toSteps, WGER } from './lookup.js';

const calls = [];
const res = (status, body) => ({ ok: status < 300, status, json: async () => body });
const info = {
  101: { license: { short_name: 'CC-BY-SA 4' }, equipment: [{ name: 'Barbell' }], muscles: [{ name_en: 'Lats' }],
    translations: [
      { language: 2, name: 'T-Bar Row', description: '<p>Stand over the bar.</p><p>Pull it to your chest while keeping the back straight.</p>', notes: [], license_author: 'autor en' },
      { language: 7, name: 'Remo en T', description: '<p>Colocate sobre la barra con las rodillas flexionadas.</p><p>Tirá hacia el pecho manteniendo la espalda recta.</p><p>Bajá controlado hasta estirar.</p>', notes: [{ comment: 'No redondear la espalda.' }], license_author: 'autor es' }] },
  102: { translations: [{ language: 2, name: 'Cable Thing', description: 'Pull the cable slowly towards you. Return under control to the start.' }] },
};
const fake = async (url) => {
  calls.push(url); const u = new URL(url);
  if (u.pathname === '/api/v2/exercise/search/') return res(200, { suggestions: [{ value: 'Remo en T', data: { id: 9, base_id: 101, category: 'Espalda' } }, { value: 'Cable Thing', data: { id: 8, base_id: 102, category: 'Arms' } }] });
  const m = u.pathname.match(/^\/api\/v2\/exerciseinfo\/(\d+)\/$/); if (m && info[m[1]]) return res(200, info[m[1]]);
  return res(404, {});
};
const L = createLookup({ fetchFn: fake });

assert.equal(stripHtml('<p>Hola&nbsp;<b>mundo</b></p><p>Dos</p>'), 'Hola mundo\nDos');
assert.deepEqual(toSteps('<p>Primer paso largo del ejercicio.</p><p>Segundo paso también largo.</p>'), ['Primer paso largo del ejercicio.', 'Segundo paso también largo.']);

assert.deepEqual(await L.search('ab'), [], 'término corto: no consulta');
assert.equal(calls.length, 0);
const found = await L.search('Remo en T');
assert.deepEqual(found.map(x => x.id), [101, 102]);
assert.equal(calls[0], `${WGER}/api/v2/exercise/search/?language=es,en&term=Remo%20en%20T`, 'solo viaja el término');

const p = await L.proposal(101);
assert.equal(p.lang, 'es', 'prefiere la traducción en español');
assert.equal(p.desc, 'Colocate sobre la barra con las rodillas flexionadas.');
assert.deepEqual(p.steps, ['Tirá hacia el pecho manteniendo la espalda recta.', 'Bajá controlado hasta estirar.']);
assert.deepEqual(p.tips, ['No redondear la espalda.']);
assert.match(p.attribution, /autor es · CC-BY-SA 4 · wger\.de/);
assert.equal(p.source, `${WGER}/exercise/101/view-base`);
assert.match(p.fetchedAt, /^\d{4}-\d{2}-\d{2}$/);
assert.ok(!/<|>/.test(p.desc + p.steps.join('')), 'sin HTML');

const en = await L.proposal(102);
assert.equal(en.lang, 'en', 'sin español usa inglés y lo marca');
assert.match(en.attribution, /autor no indicado · licencia no indicada/, 'sin licencia informada no se inventa una');
assert.equal(en.licenseUnknown, true); assert.equal(en.license, null);
assert.equal(p.licenseUnknown, false); assert.equal(p.license, 'CC-BY-SA 4');

await assert.rejects(L.proposal(999), /wger respondió 404/);
await assert.rejects(createLookup({ fetchFn: async () => { throw new TypeError('Failed to fetch'); } }).search('prensa'), /Failed to fetch/, 'sin red: error claro');
await assert.rejects(createLookup({ fetchFn: (u, o) => new Promise((_, rej) => o.signal.addEventListener('abort', () => rej(Object.assign(new Error('x'), { name: 'AbortError' })))), timeoutMs: 20 }).search('prensa'), /no respondió a tiempo/);
console.log('OK: consulta a wger (simulada): solo el término, español primero, sin HTML, atribución, fecha, errores y tiempo límite');
