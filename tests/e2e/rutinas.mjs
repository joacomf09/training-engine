// P-18 en navegador (390×844, datos sintéticos): Upper de 35 min, máquina ocupada, guardar, empezar, reabrir,
// plantilla intacta, recomendación de Cayo intacta, plan PPL, sesión aislada, ejercicio ambiguo, técnica durante
// el descanso, sin conexión, exportar y restaurar. Uso: U=http://127.0.0.1:8801/ node tests/e2e/rutinas.mjs
import fs from 'fs';
const { chromium } = await import(process.env.PLAYWRIGHT || 'playwright');
const U = process.env.U || 'http://127.0.0.1:8801/';
const TMP = fs.mkdtempSync('/tmp/forza-rutinas-');
const b = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
// 1.1.0: la bienvenida solo aparece la primera vez; estas pruebas empiezan ya pasadas.
{ const nc = b.newContext.bind(b); b.newContext = async (...a) => { const c = await nc(...a); await c.addInitScript(() => { try { localStorage.setItem('te.welcomed', 'true'); } catch {} }); return c; }; }
const dev = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, acceptDownloads: true };
const R = {}, errs = [];
const watch = p => { p.on('pageerror', e => errs.push('PAGE ' + e.message)); p.on('console', m => { if (m.type() === 'error' && !/fonts|ERR_|Failed to load resource/.test(m.text())) errs.push('CONSOLE ' + m.text()); }); };
const w = (p, ms = 300) => p.waitForTimeout(ms);
const st = p => p.evaluate(async () => { const E = await import('./engine.js'); const evs = await new Promise(res => { const r = indexedDB.open('training-engine', 1); r.onsuccess = () => { const q = r.result.transaction('events').objectStore('events').getAll(); q.onsuccess = () => res(q.result); }; }); const s = E.replay(evs); const o = E.openSession(s); return { counts: E.stateCounts(s), templates: s.templates, weekPlans: s.weekPlans, customEx: s.customEx, fichaPrensa: s.exPrefs.prensa?.ficha || null, open: o ? { name: o.name, templateId: o.templateId, plan: o.plan } : null, sets: s.sets.length }; });
const text = p => p.evaluate(() => document.body.innerText.replace(/\s+/g, ' '));
const finish = async p => { if (!(await p.locator('button[data-a=endSheet]').isVisible())) { await p.click('#cta button'); await w(p); } await p.click('button[data-a=endSheet]'); await w(p); await p.click('#sheet button[data-a=endSession]:not([data-v])'); await w(p, 600); await p.click('#sheet button[data-a=closeSheet]').catch(() => {}); await back(p); };
const back = async p => { for (let i = 0; i < 5 && !(await p.locator('nav [data-v=hoy]').isVisible()); i++) for (const s of ['#sheet button[data-a=closeSheet]', '[data-a=tSkip]', 'button.back']) { const l = p.locator(s).first(); if (await l.isVisible().catch(() => false)) { await l.click(); await w(p, 250); break; } } };

const ctx = await b.newContext(dev); const p = await ctx.newPage(); watch(p);
await p.goto(U); await w(p, 1200); await p.reload(); await w(p, 1200); // service worker con todo precargado
R.cayoAntes = (await text(p)).match(/Hoy toca (\S+)/)?.[1];
// 1. Upper de 35 min
await p.click('[data-a=prepOpen]:not([data-v])'); await w(p);
await p.click('[data-a=prepSplit][data-v=upper]'); await p.click('details.more summary'); await p.click('[data-a=prepMin][data-v="35"]');
await p.click('[data-a=prepGen]'); await w(p);
const rev = await text(p); R.upperMin = +rev.match(/~(\d+) min/)?.[1]; R.upperEjercicios = await p.locator('[data-a=prepRegen]').count();
const firstBefore = await p.locator('[data-a=ficha]').nth(1).innerText();
await p.click('[data-a=prepRegen][data-v="1"]'); await w(p);
R.regenerarCambiaSolo1 = (await p.locator('[data-a=ficha]').nth(1).innerText()) !== firstBefore;
await p.fill('[data-a=prepName]', 'Upper 35'); await p.dispatchEvent('[data-a=prepName]', 'change');
await p.click('[data-a=prepSave]'); await w(p);
const tpl = Object.values((await st(p)).templates)[0]; R.guardada = tpl?.name === 'Upper 35';
await p.click('[data-a=prepStart]'); await w(p, 600);
let s1 = await st(p); R.sesionDeRutina = s1.open?.name === 'Upper 35' && s1.open?.templateId === tpl.id;
// 2. Máquina ocupada hoy: sustituir solo en esta sesión
await p.click('.item >> nth=0'); await w(p);
await p.evaluate(() => document.querySelectorAll('details').forEach(d => d.open = true));
await p.click('button[data-a=pickerSwap]'); await w(p); await p.click('#sheet [data-a=pickEx] >> nth=0'); await w(p); await p.click('#sheet [data-a=swapBusy]'); await w(p);
// 3. Serie y técnica durante el descanso
await p.fill('input[data-f=load]', '50'); await p.fill('input[data-f=reps]', '9'); await p.click('.seg button[data-v="1"]'); await p.click('button[data-a=saveSet]'); await w(p, 600);
await p.fill('input[data-f=load]', '52.5');
const t0 = await p.evaluate(() => JSON.parse(localStorage.getItem('te.timer')));
await p.click('button[data-a=ficha]'); await w(p);
R.fichaDuranteDescanso = /Ejecución/i.test(await p.locator('#sheet').innerText());
await p.click('#sheet button[data-a=closeSheet]'); await w(p);
const t1 = await p.evaluate(() => JSON.parse(localStorage.getItem('te.timer')));
R.descansoSigue = !!t1?.end && t1.end === t0.end;
R.valorSeConserva = (await p.inputValue('input[data-f=load]')) === '52,5' || (await p.inputValue('input[data-f=load]')) === '52.5';
s1 = await st(p); R.plantillaIntacta = JSON.stringify(s1.templates[tpl.id].items) === JSON.stringify(tpl.items);
// 4. Cerrar y reabrir
await p.close(); const p2 = await ctx.newPage(); watch(p2); await p2.goto(U); await w(p2, 1000);
R.recuperaTrasReabrir = (await st(p2)).open?.name === 'Upper 35' && (await st(p2)).sets === 1;
await back(p2); await w(p2);
R.sesionMuestraNombre = /upper 35/i.test(await text(p2));
await finish(p2);
R.cayoIntacta = (await text(p2)).match(/Hoy toca (\S+)/)?.[1] === R.cayoAntes;
// 5. Plan semanal PPL
await p2.click('[data-a=prepOpen]:not([data-v])'); await w(p2); await p2.click('[data-a=prepMode][data-v=week]'); await w(p2);
R.ejemploSemana = await p2.locator('.pill').allInnerTexts();
await p2.click('[data-a=weekSave]'); await w(p2);
const planCard = (await text(p2)).match(/Tu plan semanal: (hoy [^.]+|hoy descanso)/)?.[1];
R.planEnHoy = planCard;
// Sesión aislada (recomendación de Cayo) no cambia el plan
await p2.click('#cta button'); await w(p2, 500); R.sesionAisladaEsCayo = !(await st(p2)).open?.templateId; await finish(p2);
R.planIgualTrasSesionAislada = (await text(p2)).match(/Tu plan semanal: (hoy [^.]+|hoy descanso)/)?.[1] === planCard;
// 6. Biblioteca: alias en inglés, ejercicio ambiguo y duplicados
await p2.click('[data-a=libOpen]'); await w(p2);
await p2.fill('[data-a=exQ][data-p=lib]', 'lat pulldown'); await p2.dispatchEvent('[data-a=exQ][data-p=lib]', 'input'); await w(p2);
R.aliasIngles = (await p2.locator('.exlist [data-a=ficha]').allInnerTexts()).map(x => x.split('\n')[0]);
await p2.fill('[data-a=exQ][data-p=lib]', ''); await p2.dispatchEvent('[data-a=exQ][data-p=lib]', 'input');
await p2.click('button[data-a=exNew] >> nth=0'); await w(p2);
await p2.fill('#sheet [data-n=name]', 'Prensa 45'); await p2.click('#sheet [data-a=exSec][data-v=gluteos]'); await w(p2);
R.sugiereDuplicado = /¿Ya existe\?.*Prensa/.test(await p2.locator('#sheet').innerText());
await p2.fill('#sheet [data-n=steps]', 'Paso uno\nPaso dos');
await p2.click('#sheet [data-a=exSave]'); await w(p2);
R.primerToqueNoCrea = Object.keys((await st(p2)).customEx).length === 0;
await p2.click('#sheet [data-a=exSave]'); await w(p2);
const ce = Object.values((await st(p2)).customEx); R.creado = ce.length === 1 && ce[0].ficha?.steps?.length === 2 && ce[0].ficha.status === 'Pendiente de verificar';
// Renombrar conserva id
await p2.click('#sheet [data-a=exEdit]'); await w(p2); await p2.fill('#sheet [data-n=name]', 'Prensa 45 grados'); await p2.click('#sheet [data-a=exSave]'); await w(p2);
R.renombraMismoId = Object.keys((await st(p2)).customEx).join() === ce[0].id && /grados/.test(Object.values((await st(p2)).customEx)[0].name);
await p2.click('#sheet button[data-a=closeSheet]').catch(() => {});
// Notas propias sobre una ficha del catálogo
await p2.fill('[data-a=exQ][data-p=lib]', 'prensa'); await p2.dispatchEvent('[data-a=exQ][data-p=lib]', 'input'); await w(p2);
await p2.click('.exlist [data-a=ficha] >> nth=0'); await w(p2); await p2.click('#sheet [data-a=exEdit]'); await w(p2);
await p2.fill('#sheet [data-n=tips]', 'Asiento en posición 4'); await p2.click('#sheet [data-a=exSave]'); await w(p2);
R.notasCatalogo = /Asiento en posición 4/.test(await p2.locator('#sheet').innerText());
await p2.click('#sheet button[data-a=closeSheet]').catch(() => {});
// 6b. Ficha propuesta automáticamente (wger simulado: solo se comprueba qué se envía y cómo se usa)
const wgerCalls = [];
await ctx.route('https://wger.de/**', r => { const u = new URL(r.request().url()); wgerCalls.push(u.pathname + u.search);
  const body = u.pathname.includes('/search/') ? { suggestions: [{ value: 'Remo en T', data: { id: 9, base_id: 101, category: 'Espalda' } }] }
    : { license: { short_name: 'CC-BY-SA 4' }, translations: [{ language: 7, name: 'Remo en T', description: '<p>Colocate sobre la barra con las rodillas flexionadas.</p><p>Tirá hacia el pecho con la espalda recta.</p>', license_author: 'autor' }] };
  r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body), headers: { 'access-control-allow-origin': '*' } }); });
await p2.click('button[data-a=exNew] >> nth=0'); await w(p2);
await p2.fill('#sheet [data-n=name]', 'Remo en T'); await p2.click('#sheet [data-a=exLookup]'); await w(p2, 500);
await p2.click('#sheet [data-a=exLookupPick]'); await w(p2, 500);
R.propuestaCargada = (await p2.inputValue('#sheet [data-n=desc]')).startsWith('Colocate') && /Propuesta automática/.test(await p2.locator('#sheet').innerText());
R.wgerSoloTermino = wgerCalls.length === 2 && wgerCalls[0] === '/api/v2/exercise/search/?language=es,en&term=Remo%20en%20T';
await p2.click('#sheet [data-a=exSave]'); await w(p2); if (await p2.locator('#sheet [data-a=exSave]').isVisible().catch(() => false)) { await p2.click('#sheet [data-a=exSave]'); await w(p2); }
const auto = Object.values((await st(p2)).customEx).find(x => /Remo en T/.test(x.name));
R.fichaAutomatica = auto?.ficha?.status === 'Propuesta automática: revisar' && /CC-BY-SA/.test(auto.ficha.attribution) && /wger\.de\/exercise\/101/.test(auto.ficha.source);
R.fichaMuestraAtribucion = /autor · CC-BY-SA 4 · wger\.de/.test(await p2.locator('#sheet').innerText());
await p2.click('#sheet [data-a=fichaReview]'); await w(p2);
R.marcarRevisada = /Revisada por Joaquín/.test(await p2.locator('#sheet').innerText());
await p2.click('#sheet button[data-a=closeSheet]').catch(() => {});
R.coberturaVisible = /\d+ ejercicios/.test(await text(p2)) && !/pendientes de revisión/.test(await text(p2)); // 1.0: el conteo de revisión vive en cada ficha y en Ajustes
// Prioridad: Upper de 35 min con tríceps prioritario conserva tríceps
await back(p2); await p2.click('nav [data-v=hoy]'); await w(p2);
await p2.click('[data-a=prepOpen]:not([data-v])'); await w(p2); await p2.click('[data-a=prepMode][data-v=today]'); await w(p2);
if (await p2.locator('[data-a=prepBack]').isVisible().catch(() => false)) { await p2.click('[data-a=prepBack]'); await w(p2); }
await p2.click('[data-a=prepSplit][data-v=upper]'); await p2.click('details.more summary'); await p2.click('[data-a=prepMin][data-v="35"]'); await p2.click('[data-a=prepPri][data-v=triceps]');
await p2.click('[data-a=prepGen]'); await w(p2);
R.prioridadTricepsEnPantalla = /Tríceps/.test((await p2.locator('[data-a=ficha]').allInnerTexts()).join(' ') + (await text(p2)).match(/Se conservó[^.]*\./)?.[0]);
await p2.click('[data-a=prepClose]'); await w(p2);
// 7. Sin conexión
await ctx.setOffline(true); await p2.reload(); await w(p2, 1200);
await back(p2); await p2.click('nav [data-v=hoy]').catch(() => {}); await w(p2); await p2.click('[data-a=libOpen]'); await w(p2); await p2.click('[data-a=exView][data-p=lib][data-v=all]'); await w(p2); await p2.click('.exlist [data-a=ficha] >> nth=3'); await w(p2);
R.fichaSinConexion = /Ejecución/i.test(await p2.locator('#sheet').innerText());
await p2.click('#sheet button[data-a=closeSheet]'); await back(p2); await p2.click('nav [data-v=hoy]'); await w(p2);
await p2.click('[data-a=prepOpen]:not([data-v])'); await w(p2); await p2.click('[data-a=prepSplit][data-v=legs]'); await p2.click('[data-a=prepGen]'); await w(p2);
R.generaSinConexion = (await p2.locator('[data-a=prepRegen]').count()) >= 3;
await ctx.setOffline(false);
// 8. Exportar y restaurar en un teléfono vacío
const orig = await st(p2);
await p2.click('[data-a=prepClose]'); await w(p2); await p2.click('nav [data-v=ajustes]'); await w(p2); await p2.click('[data-a=ajTab][data-v=datos]'); await w(p2); await p2.click('button[data-a=exportSheet]'); await w(p2);
const [dl] = await Promise.all([p2.waitForEvent('download'), p2.click('#sheet button[data-a=export][data-v=full]')]); await dl.saveAs(TMP + '/r.json');
const c2 = await b.newContext(dev); const q = await c2.newPage(); watch(q); await q.goto(U); await w(q, 900);
await q.click('nav [data-v=ajustes]'); await w(q); await q.click('[data-a=ajTab][data-v=datos]'); await w(q); await q.setInputFiles('input[data-a=importBackup]', TMP + '/r.json'); await w(q, 500); await q.click('#sheet button[data-a=doImport]'); await w(q, 900);
const rest = await st(q);
R.restaura = { conteos: JSON.stringify(rest.counts) === JSON.stringify(orig.counts), rutinas: JSON.stringify(rest.templates) === JSON.stringify(orig.templates), planes: JSON.stringify(rest.weekPlans) === JSON.stringify(orig.weekPlans), ejercicios: JSON.stringify(rest.customEx) === JSON.stringify(orig.customEx), notasFicha: JSON.stringify(rest.fichaPrensa) === JSON.stringify(orig.fichaPrensa), counts: rest.counts };
R.errores = errs;
const flags = Object.entries(R).filter(([k, v]) => typeof v === 'boolean'); R.todoOk = flags.every(([, v]) => v) && Object.entries(R.restaura).filter(([k]) => k !== 'counts').every(([, v]) => v) && R.upperMin <= 35 && !errs.length;
console.log(JSON.stringify(R, null, 1)); await b.close(); process.exit(R.todoOk ? 0 : 1);
