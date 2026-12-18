import assert from 'node:assert/strict';
import {MUSCLES, RECENCY_COLORS} from './engine.js';
import {muscleMap,BASE} from './body.js';
import {readFileSync} from 'node:fs';
assert.equal(readFileSync(new URL('./atlas.webp',import.meta.url)).toString('ascii',8,12),'WEBP');
const ids = new Set(MUSCLES.map(([key])=>key));
assert.equal(ids.size,15);
const neutral=muscleMap();
assert.deepEqual(new Set([...neutral.matchAll(/data-m="([^"]+)"/g)].map(m=>m[1])),ids);
assert.ok(!neutral.includes('<filter'));
for (const key of ids) {
  for (const color of RECENCY_COLORS) {
    const svg=muscleMap({[key]:color},{selected:key});
    assert.ok(svg.includes('data-a="muscleTap" data-v="'+key+'"'));
    assert.equal(svg.includes('<clipPath'),color!==BASE);
    assert.ok(svg.includes('stroke="#fff"'));
  }
}
const mix=muscleMap({cuadriceps:RECENCY_COLORS[0],gluteos:RECENCY_COLORS[2],gemelos:RECENCY_COLORS[3]});
assert.equal(mix.match(/<clipPath/g).length,3);
assert.ok(mix.includes('atlas.webp'));
console.log('OK: 15 grupos, días 0–4, selección y combinación de intensidades');
