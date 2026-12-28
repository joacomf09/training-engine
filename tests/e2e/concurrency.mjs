// IndexedDB real (Chromium): dos acciones simultáneas en una pestaña y dos pestañas guardando a la vez.
// Uso: servir la raíz y U=http://127.0.0.1:8801/ node tests/e2e/concurrency.mjs (PLAYWRIGHT y CHROMIUM opcionales).
const { chromium } = await import(process.env.PLAYWRIGHT || 'playwright');
const U = process.env.U || 'http://127.0.0.1:8801/';
const b = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
// 1.1.0: la bienvenida solo aparece la primera vez; estas pruebas empiezan ya pasadas.
{ const nc = b.newContext.bind(b); b.newContext = async (...a) => { const c = await nc(...a); await c.addInitScript(() => { try { localStorage.setItem('te.welcomed', 'true'); } catch {} }); return c; }; }
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, serviceWorkers: 'block' });
const errs = []; const R = {};
const tab = async () => { const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message)); await p.goto(U); await p.waitForTimeout(900); return p; };
const read = p => p.evaluate(async () => { const E = await import('./engine.js'); const evs = await new Promise(res => { const r = indexedDB.open('training-engine', 1); r.onsuccess = () => { const q = r.result.transaction('events').objectStore('events').getAll(); q.onsuccess = () => res(q.result); }; }); const st = E.replay(evs); return { n: evs.length, seqs: evs.map(e => e.seq), ok: E.verifyBackup(evs).ok, sets: st.sets.length, loads: st.sets.map(s => s.load + 'x' + s.reps).join(' '), notes: evs.filter(e => e.type === 'EX_PREF' && e.payload.note).length }; });
const fill = async (p, load, reps) => { await p.fill('input[data-f=load]', String(load)); await p.fill('input[data-f=reps]', String(reps)); await p.click('.seg button[data-v="1"]'); };

const t1 = await tab();
await t1.click('#cta button'); await t1.waitForTimeout(400); await t1.click('.item >> nth=0'); await t1.waitForTimeout(300);
// Una pestaña: nota del ejercicio y Guardar en el mismo instante.
await fill(t1, 60, 10);
await t1.evaluate(() => document.querySelectorAll('details').forEach(d => d.open = true));
await t1.evaluate(() => { const n = document.querySelector('[data-a=exNote]'); n.value = 'agarre cerrado'; n.dispatchEvent(new Event('change', { bubbles: true })); document.querySelector('button[data-a=saveSet]:not([data-v=calf])').click(); });
await t1.waitForTimeout(800);
R.unaPestana = await read(t1);
// Dos pestañas abiertas sobre la misma sesión: guardan a la vez.
await t1.click('[data-a=tSkip] >> nth=0').catch(() => {});
const t2 = await tab();
await t2.click('.item >> nth=1').catch(() => {}); await t2.waitForTimeout(300);
await fill(t1, 62.5, 9); await fill(t2, 40, 12);
await Promise.all([t1.click('button[data-a=saveSet]:not([data-v=calf])'), t2.click('button[data-a=saveSet]:not([data-v=calf])')]);
await t1.waitForTimeout(800);
// Una tercera escritura desde la primera pestaña, que no sabía de la segunda.
R.antesTercera = await read(t1); R.t1pantalla = await t1.evaluate(() => document.body.innerText.slice(0, 160).replace(/\n/g, ' · ')); await t1.click('[data-a=tSkip] >> nth=0').catch(() => {}); await fill(t1, 65, 8); await t1.click('button[data-a=saveSet]:not([data-v=calf])'); await t1.waitForTimeout(800);
const mem = await t1.evaluate(() => document.body.innerText.includes('65'));
await t1.reload(); await t1.waitForTimeout(900);
R.dosPestanas = await read(t1);
R.ok = R.unaPestana.sets === 1 && R.unaPestana.notes === 1 && R.unaPestana.ok && R.dosPestanas.sets === 4 && R.dosPestanas.ok && new Set(R.dosPestanas.seqs).size === R.dosPestanas.n && mem;
R.errores = errs;
console.log(JSON.stringify(R, null, 1)); await b.close(); process.exit(R.ok && !errs.length ? 0 : 1);
