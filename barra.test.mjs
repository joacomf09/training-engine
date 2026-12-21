import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as E from './engine.js';
import { numeric } from './mobile.js';
const source = readFileSync(new URL('./app.js',import.meta.url),'utf8');
const ST = E.replay([]), UI = {}, total={}, side={}, label={}, hint={};
const $ = selector => selector.includes('data-side') ? side : selector.includes('data-breakdown') ? label : selector.includes('data-hint') ? hint : total;
const f = n => String(n).replace('.',',');
const {barBreakdown,syncBarPanel,barPanel} = new Function('ST','E','UI','$','num','f',
  source.slice(source.indexOf('function barBreakdown'),source.indexOf('function controls('))+
  'return {barBreakdown,syncBarPanel,barPanel}')(ST,E,UI,$,numeric,f);
for (const exId of ['peso_muerto','press_banca','sentadilla_libre']) {
  UI.draft={exId};
  side.value='45';syncBarPanel(side);
  assert.equal(total.value,'110');
  assert.equal(label.textContent,'2 × 45 kg = 90 kg en discos');
  total.value='27,5';syncBarPanel(total);
  assert.equal(side.value,'3,75');
  side.value='3,75';syncBarPanel(side);
  assert.equal(total.value,'27,5');
  total.value='20';syncBarPanel();assert.equal(side.value,'0');
  total.value='10';syncBarPanel();assert.equal(side.value,'');
  assert.match(label.textContent,/incluir/);
}
assert.equal(barPanel(barBreakdown(E.exInfo(ST,'press_banca_manc'),40)),'');
assert.equal(barBreakdown({equip:'barra',unit:'lb'},45),null);
ST.settings.gyms=ST.settings.gyms.map(g=>({...g,bar:15}));
side.value='45';syncBarPanel(side);assert.equal(total.value,'105');
console.log('OK: barra, carga total y discos por lado');
