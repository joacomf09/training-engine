// FORZA 1.0 · pruebas del rediseño en Chromium móvil SIMULADO (no es un iPhone físico).
// Datos sintéticos en un contexto aislado. Uso: servir la raíz y node tests/e2e/redesign.mjs
const { chromium } = await import(process.env.PLAYWRIGHT || 'playwright');
const U = process.env.U || 'http://127.0.0.1:8801/';
const b = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
// 1.1.0: la bienvenida solo aparece la primera vez; estas pruebas empiezan ya pasadas.
{ const nc = b.newContext.bind(b); b.newContext = async (...a) => { const c = await nc(...a); await c.addInitScript(() => { try { localStorage.setItem('te.welcomed', 'true'); } catch {} }); return c; }; }
const R = {}, errs = [];
const ctxFor = (w, h = 844) => b.newContext({ viewport: { width: w, height: h }, isMobile: w < 700, hasTouch: true, serviceWorkers: 'block' });
const c = await ctxFor(390); const p = await c.newPage();
p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/accounts\.google|net::ERR/.test(m.text())) errs.push(m.text()); });
const w = (ms = 300) => p.waitForTimeout(ms);
const st = () => p.evaluate(async () => { const E = await import('./engine.js'); const evs = await new Promise(res => { const r = indexedDB.open('training-engine', 1); r.onsuccess = () => { const q = r.result.transaction('events').objectStore('events').getAll(); q.onsuccess = () => res(q.result); }; }); return { st: E.replay(evs), n: E.CATALOG.length, ids: E.CATALOG.map(x => x.id) }; });
await p.goto(U); await w(900);
// 01-03 · apertura y navegación entre todas las pantallas
for (const t of ['semana', 'progreso', 'cuerpo', 'ajustes', 'hoy']) { await p.click(`nav [data-v=${t}]`); await w(250); }
R.navegacion = await p.locator('#cta button').isVisible();
R.ctaUnico = (await p.locator('button:has-text("Empezar entrenamiento")').count()) === 1;
// Hoy: una sola lista, sin ejercicios repetidos
const names = await p.locator('.plan .it .name').allInnerTexts();
R.hoySinDuplicados = names.length > 0 && new Set(names).size === names.length;
R.hoySinTextosViejos = !/Preparar entrenamiento|Último entrenamiento por músculo|Natación y actividad complementaria|Objetivos de hoy/.test(await p.locator('#app').innerText());
// 46-47 · catálogo íntegro
const s0 = await st();
const before = JSON.parse(process.env.CATALOG_BEFORE || 'null');
R.catalogo = s0.n; R.catalogoIntegro = !before || (before.length === s0.n && before.every((x, i) => x.id === s0.ids[i]));
// 20-23 · biblioteca: búsqueda en español, inglés, sin tildes, filtros
await p.click('[data-a=libOpen]'); await w();
R.encabezadoLimpio = /\d+ ejercicios/.test(await p.locator('#app').innerText()) && !/pendientes de revisión/.test(await p.locator('#app').innerText());
const search = async q => { await p.fill('[data-a=exQ][data-p=lib]', q); await p.dispatchEvent('[data-a=exQ][data-p=lib]', 'input'); await w(200); return p.locator('#exlist-lib .exrow .name').allInnerTexts(); };
R.buscaEspanol = (await search('press inclinado')).length >= 2;
R.buscaIngles = (await search('lat pulldown')).some(x => /Jalón al pecho/.test(x));
R.buscaSinTildes = (await search('biceps concentrado')).some(x => /Bíceps concentrado/.test(x));
R.sinResultados = /Nada con/.test(await (async () => { await search('zzzqqq'); return p.locator('#exlist-lib').innerText(); })());
R.focoConservado = await p.evaluate(() => document.activeElement?.dataset?.a === 'exQ');
await search('');
await p.click('[data-a=exView][data-p=lib][data-v=muscle]'); await w();
await p.click('.musclegrid [data-v=biceps]'); await w();
const bic = await p.locator('#exlist-lib .exrow .meta').allInnerTexts();
R.filtroMuscular = bic.length > 3 && bic.every(x => /Bíceps/.test(x));
await p.click('[data-a=exFilt][data-p=lib]'); await w();
await p.click('#sheet [data-a=exEq][data-v=polea]'); await w();
await p.click('#sheet button.primary[data-a=closeSheet]'); await w();
const pol = await p.locator('#exlist-lib .exrow .meta').allInnerTexts();
R.filtroEquipo = pol.length > 0 && pol.every(x => /Polea/.test(x) && /Bíceps/.test(x));
R.filtrosActivosVisibles = await p.locator('.active-filters button').count() >= 2;
await p.click('.active-filters button:has-text("Limpiar")'); await w();
R.filtrosLimpios = await p.locator('.active-filters').count() === 0;
// 24 · favoritos (persisten en el registro)
await p.click('[data-a=exView][data-p=lib][data-v=all]'); await w();
const firstName = (await p.locator('#exlist-lib .exrow .name').first().innerText()).split('\n')[0];
await p.click('#exlist-lib [data-a=exFav] >> nth=0'); await w();
await p.click('[data-a=exView][data-p=lib][data-v=fav]'); await w();
R.favoritos = (await p.locator('#exlist-lib .exrow .name').allInnerTexts()).some(x => x.startsWith(firstName));
await p.reload(); await w(900); await p.click('[data-a=libOpen]'); await w(); await p.click('[data-a=exView][data-p=lib][data-v=fav]'); await w();
R.favoritosTrasRecargar = (await p.locator('#exlist-lib .exrow .name').allInnerTexts()).some(x => x.startsWith(firstName));
await p.click('[data-a=libClose]'); await w();
// 04, 06, 07, 19 · entrenamiento, serie sin RIR, agregar ejercicio desde la biblioteca
await p.click('#cta button'); await w(500);
await p.click('.item >> nth=0'); await w();
await p.fill('input[data-f=load]', '40'); await p.fill('input[data-f=reps]', '10');
await p.click('button[data-a=saveSet]:not([data-v=calf])'); await w(600);
let s1 = await st(); R.serieSinRir = s1.st.sets.length === 1 && s1.st.sets[0].rir == null;
R.descansoArranca = await p.evaluate(() => !!JSON.parse(localStorage.getItem('te.timer') || 'null')?.end);
// 12-13 · segundo plano y recuperación del temporizador (reloj real, no acumulativo)
const left0 = await p.evaluate(() => JSON.parse(localStorage.getItem('te.timer')).end - Date.now());
await p.evaluate(() => { Object.defineProperty(document, 'hidden', { value: true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); });
await w(2200);
await p.evaluate(() => { Object.defineProperty(document, 'hidden', { value: false, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); });
await p.reload(); await w(900);
const t1 = await p.evaluate(() => JSON.parse(localStorage.getItem('te.timer') || 'null'));
R.temporizadorRecuperado = !!t1 && Math.abs((t1.end - Date.now()) - (left0 - 3100)) < 1500;
await p.click('[data-a=tSkip] >> nth=0').catch(() => {}); await w();
for (const s of ['button.back', '[data-a=toOverview]']) { const l = p.locator(s).first(); if (await l.isVisible().catch(() => false)) { await l.click(); await w(); } }
await p.click('[data-a=libOpen]').catch(() => {}); await w();
await search('sentadilla goblet');
R.marcaEnSesionDisponible = await p.locator('#exlist-lib [data-a=libAdd]').count() > 0;
await p.click('#exlist-lib [data-a=libAdd] >> nth=0'); await w(500);
R.agregaDesdeBiblioteca = /SENTADILLA GOBLET|Sentadilla goblet/i.test(await p.locator('#app').innerText());
// 49 · sin desbordes horizontales en todos los anchos
const widths = [320, 375, 390, 393, 402, 414, 430, 440, 768, 1024, 1440], over = [];
for (const W of widths) {
  const cc = await ctxFor(W, W > 1000 ? 900 : 844); const q = await cc.newPage(); q.on('pageerror', e => errs.push(`${W}: ${e.message}`));
  await q.goto(U); await q.waitForTimeout(700);
  for (const t of ['hoy', 'semana', 'progreso', 'cuerpo', 'ajustes']) {
    await q.click(`nav [data-v=${t}]`); await q.waitForTimeout(200);
    const o = await q.evaluate(() => { const d = document.documentElement; const wide = [...document.querySelectorAll('#app *')].filter(el => { const r = el.getBoundingClientRect(); return r.width && (r.right > d.clientWidth + 1 || r.left < -1) && !el.closest('.hscroll,.daychips,.toggle'); }).slice(0, 2).map(el => el.className || el.tagName); return { sw: d.scrollWidth > d.clientWidth + 1, wide }; });
    if (o.sw || o.wide.length) over.push(`${W}/${t}: ${o.wide.join(',')}`);
  }
  await q.click('nav [data-v=hoy]'); await q.click('[data-a=libOpen]'); await q.waitForTimeout(250);
  const ol = await q.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1); if (ol) over.push(`${W}/biblioteca`);
  const nav = await q.evaluate(() => { const n = document.querySelector('#tabs').getBoundingClientRect(); return n.bottom <= innerHeight + 1; }); if (!nav) over.push(`${W}/nav`);
  const small = await q.evaluate(() => [...document.querySelectorAll('#app button, nav button')].filter(el => { const r = el.getBoundingClientRect(); return r.width && r.height && (r.height < 40 || r.width < 40) && getComputedStyle(el).display !== 'none'; }).map(el => (el.dataset.a || el.textContent.trim()).slice(0, 20)).slice(0, 5));
  if (small.length && W === 390) R.objetivosChicos = small;
  await cc.close();
}
R.sinDesbordes = !over.length; if (over.length) R.desbordes = over;
// 48 · sin errores de consola
R.errores = errs;
const fails = Object.entries(R).filter(([, v]) => v === false).map(([k]) => k);
R.fallan = fails; R.ok = !fails.length && !errs.length;
console.log(JSON.stringify(R, null, 1)); await b.close(); if (!R.ok) process.exit(1);
