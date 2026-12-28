// Actualización 0.6.4 → versión integrada con datos ficticios, en el mismo origen (como en GitHub Pages).
// Uso: SITE=<carpeta servida en U> OLD=<carpeta 0.6.4> NEW=<carpeta nueva> node tests/e2e/update.mjs
import { cpSync, rmSync } from 'node:fs';
const { chromium } = await import(process.env.PLAYWRIGHT || 'playwright');
const U = process.env.U || 'http://127.0.0.1:8802/', { SITE, OLD, NEW } = process.env;
const put = dir => { rmSync(SITE, { recursive: true, force: true }); cpSync(dir, SITE, { recursive: true }); };
const b = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
// 1.1.0: la bienvenida solo aparece la primera vez; estas pruebas empiezan ya pasadas.
{ const nc = b.newContext.bind(b); b.newContext = async (...a) => { const c = await nc(...a); await c.addInitScript(() => { try { localStorage.setItem('te.welcomed', 'true'); } catch {} }); return c; }; }
const c = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, serviceWorkers: 'block' });
const p = await c.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
const w = (ms = 300) => p.waitForTimeout(ms);
const dump = () => p.evaluate(async () => { const evs = await new Promise(res => { const r = indexedDB.open('training-engine', 1); r.onsuccess = () => { const q = r.result.transaction('events').objectStore('events').getAll(); q.onsuccess = () => res(q.result); }; }); return { n: evs.length, json: JSON.stringify(evs), ls: Object.keys(localStorage).filter(k => k.startsWith('te.')).sort() }; });
const R = {};
put(OLD); await p.goto(U); await w(1000);
R.versionVieja = await p.evaluate(async () => (await import('./app.js?x')).APP_VERSION).catch(() => null) || await p.evaluate(() => fetch('version.json').then(r => r.json()).then(j => j.version));
await p.click('#cta button'); await w(400); await p.click('.item >> nth=0'); await w(300);
for (const [l, r] of [['70', '10'], ['75', '8']]) { await p.fill('input[data-f=load]', l); await p.fill('input[data-f=reps]', r); await p.click('.seg button[data-v="1"]'); await p.click('button[data-a=saveSet]:not([data-v=calf])'); await w(500); await p.click('[data-a=tSkip] >> nth=0').catch(() => {}); await w(200); }
const before = await dump(); R.eventosAntes = before.n;
R.seriesAntes = await p.evaluate(async () => { const E = await import('./engine.js'); const evs = await new Promise(res => { const r = indexedDB.open('training-engine', 1); r.onsuccess = () => { const q = r.result.transaction('events').objectStore('events').getAll(); q.onsuccess = () => res(q.result); }; }); return E.replay(evs).sets.length; });
put(NEW); await p.reload(); await w(1500);
const after = await dump();
R.versionNueva = await p.evaluate(() => fetch('version.json').then(r => r.json()).then(j => j.version));
R.mismosEventos = after.json.startsWith(before.json.slice(0, -1)) && after.n >= before.n;
R.eventosDespues = after.n;
R.sinPerfilSinCuenta = await p.evaluate(() => localStorage.getItem('te.profile') === null);
R.sesionSigueAbierta = await p.evaluate(async () => { const E = await import('./engine.js'); const evs = await new Promise(res => { const r = indexedDB.open('training-engine', 1); r.onsuccess = () => { const q = r.result.transaction('events').objectStore('events').getAll(); q.onsuccess = () => res(q.result); }; }); const st = E.replay(evs); return { sets: st.sets.length, abierta: !!E.openSession(st), verif: E.verifyBackup(evs).ok }; });
R.pantalla = (await p.evaluate(() => document.body.innerText)).slice(0, 160).replace(/\n/g, ' · ');
R.errores = errs;
R.ok = R.mismosEventos && R.sinPerfilSinCuenta && R.sesionSigueAbierta.sets === R.seriesAntes && R.seriesAntes >= 2 && R.sesionSigueAbierta.abierta && R.sesionSigueAbierta.verif && !errs.length;
console.log(JSON.stringify(R, null, 1)); await b.close(); if (!R.ok) process.exit(1);
