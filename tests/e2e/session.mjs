// Simulación completa de una sesión de FORZA en un iPhone (Chromium, 390×844). Datos sintéticos.
// Uso: servir la raíz del repo (python3 -m http.server 8801 --bind 127.0.0.1) y correr
//   U=http://127.0.0.1:8801/ node tests/e2e/session.mjs
// Requiere Playwright (PLAYWRIGHT=ruta del módulo si no está instalado localmente) y Chromium (CHROMIUM=ruta opcional).
// No corre en la CI: es la prueba de aceptación manual de la Biblia, paso 6. Solo datos sintéticos.
import fs from 'fs';
const { chromium } = await import(process.env.PLAYWRIGHT || 'playwright');
const TMP = fs.mkdtempSync('/tmp/forza-e2e-');
// Foto sintética: JPEG liso de 60×80 px.
const FOTO = TMP + '/foto.jpg'; fs.writeFileSync(FOTO, Buffer.from('/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCABQADwDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwCaiiivkDmCiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigD//Z', 'base64'));
const U = process.env.U || 'http://127.0.0.1:8801/';
const R = {}; const errs = [];
const b = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
// 1.1.0: la bienvenida solo aparece la primera vez; estas pruebas empiezan ya pasadas.
{ const nc = b.newContext.bind(b); b.newContext = async (...a) => { const c = await nc(...a); await c.addInitScript(() => { try { localStorage.setItem('te.welcomed', 'true'); } catch {} }); return c; }; }
const dev = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, acceptDownloads: true };
const watch = p => { p.on('pageerror', e => errs.push('PAGE ' + e.message)); p.on('console', m => { if (m.type() === 'error' && !/fonts|ERR_|Failed to load resource/.test(m.text())) errs.push('CONSOLE ' + m.text()); }); };
const idb = p => p.evaluate(async () => new Promise(res => { const r = indexedDB.open('training-engine', 1); r.onsuccess = () => { const q = r.result.transaction('events').objectStore('events').getAll(); q.onsuccess = () => res(q.result); }; }));
const state = p => p.evaluate(async () => { const E = await import('./engine.js'); const evs = await new Promise(res => { const r = indexedDB.open('training-engine', 1); r.onsuccess = () => { const q = r.result.transaction('events').objectStore('events').getAll(); q.onsuccess = () => res(q.result); }; }); const st = E.replay(evs); return { counts: E.stateCounts(st), prefs: st.prefs, rests: Object.fromEntries(Object.entries(st.exPrefs).filter(([, v]) => v.rest != null).map(([k, v]) => [k, v.rest])), sets: st.sets.map(s => [s.exId, s.load, s.reps, s.rir]).sort().join('|'), open: !!E.openSession(st), gyms: st.settings.gyms.map(g => g.name) }; });
const w = (p, ms = 350) => p.waitForTimeout(ms);
const nav = async (p, tab) => {
  for (let i = 0; i < 5 && !(await p.locator('nav [data-v=' + tab + ']').isVisible()); i++) {
    for (const sel of ['[data-a=tSkip]', 'button.back', '[data-a=toOverview]']) { const l = p.locator(sel).first(); if (await l.isVisible().catch(() => false)) { await l.click(); await p.waitForTimeout(250); break; } }
  }
  await p.click('nav [data-v=' + tab + ']'); await p.waitForTimeout(350);
};
const openAll = p => p.evaluate(() => document.querySelectorAll('details').forEach(d => d.open = true));

// ---------- teléfono A ----------
const A = await b.newContext(dev); const p = await A.newPage(); watch(p);
await p.goto(U); await w(p, 1200);
// Simula un usuario de 0.6.0: preferencias y un descanso por ejercicio solo en localStorage.
await p.evaluate(() => localStorage.setItem('te.forza', JSON.stringify({ name: 'Usuario Prueba', silent: true, guideSeen: true, rests: { prensa: 200 } })));
await p.reload(); await w(p, 1500); // service worker activo y migración
R.migracion = await state(p);
R.lsDespues = await p.evaluate(() => ({ forza: JSON.parse(localStorage.getItem('te.forza')), bak: !!localStorage.getItem('te.forza.bak061') }));
// Gimnasio
await p.click('button[data-a=gymSheet]'); await w(p); await p.click('#sheet [data-a=gymActive] >> nth=0'); await w(p);
// Empezar
await p.click('#cta button'); await w(p, 600);
R.itemsPlan = await p.locator('.item').count();
// Ejercicio 1, serie 1
await p.click('.item >> nth=0'); await w(p);
R.ex1 = await p.evaluate(() => document.querySelector('h1,h2')?.textContent);
await p.fill('input[data-f=load]', '60'); await p.fill('input[data-f=reps]', '10');
await p.click('.seg button[data-v="2"]'); await p.click('button[data-a=saveSet]:not([data-v=calf])'); await w(p, 600);
R.timerTras1 = await p.evaluate(() => JSON.parse(localStorage.getItem('te.timer')));
// ±15 dos veces: solo el descanso actual
const restAntes = (await state(p)).rests;
await p.click('[data-a=tAdj][data-v="15"] >> nth=0'); await p.click('[data-a=tAdj][data-v="15"] >> nth=0'); await w(p);
R.timerTotalTrasMas30 = (await p.evaluate(() => JSON.parse(localStorage.getItem('te.timer')))).total;
R.restsTrasMas15 = (await state(p)).rests; R.mas15NoPersiste = JSON.stringify(restAntes) === JSON.stringify(R.restsTrasMas15);
// Cambio explícito del descanso por defecto: sí persiste
await p.click('[data-a=tSkip] >> nth=0'); await w(p); await openAll(p); await p.click('button[data-a=restSet][data-v="150"]'); await w(p);
R.restsTrasExplicito = (await state(p)).rests;
// Serie 2 con el botón + de carga
await p.click('[data-hold][data-f=load][data-v="1"]'); await w(p, 200);
await p.fill('input[data-f=reps]', '9'); await p.click('.seg button[data-v="1"]'); await p.click('button[data-a=saveSet]:not([data-v=calf])'); await w(p, 600);
await p.click('[data-a=tSkip] >> nth=0').catch(() => {});
// Cambiar de ejercicio
await p.click('button.back'); await w(p); await p.click('.item >> nth=1'); await w(p);
await p.fill('input[data-f=load]', '40'); await p.fill('input[data-f=reps]', '12'); await p.click('.seg button[data-v="2"]'); await p.click('button[data-a=saveSet]:not([data-v=calf])'); await w(p, 600);
// Interrumpir: volver a Hoy, cerrar y reabrir
await p.click('[data-a=tSkip] >> nth=0').catch(() => {}); await p.click('button.back').catch(() => {}); await p.click('button[data-a=toOverview]').catch(() => {}); await w(p);
await p.close(); const p2 = await A.newPage(); watch(p2); await p2.goto(U); await w(p2, 1200);
R.trasReabrir = await state(p2);
R.pantallaTrasReabrir = await p2.evaluate(() => document.body.innerText.slice(0,300).replace(/\n/g,' · '));
// Sin conexión
await A.setOffline(true); await p2.reload(); await w(p2, 1200);
R.offlineCarga = await p2.evaluate(() => document.title); R.pantallaOffline = await p2.evaluate(() => document.body.innerText.slice(0,300).replace(/\n/g,' · ')); fs.writeFileSync(TMP + '/R.json', JSON.stringify(R,null,1));
await p2.fill('input[data-f=load]', '42.5'); await p2.fill('input[data-f=reps]', '10'); await p2.click('.seg button[data-v="1"]'); await p2.click('button[data-a=saveSet]:not([data-v=calf])'); await w(p2, 600);
R.offlineSeries = (await state(p2)).counts.series;
// Foto y medición (para el respaldo)
await p2.click('[data-a=tSkip] >> nth=0').catch(() => {});
await nav(p2,'cuerpo'); await w(p2);
await p2.setInputFiles('input[data-a=photoAdd]', FOTO); await w(p2, 800);
await A.setOffline(false);
// Terminar
await nav(p2,'hoy'); await w(p2); if (!(await p2.locator('button[data-a=endSheet]').isVisible())) { await p2.click('#cta button').catch(() => {}); await w(p2); } R.pantallaAntesTerminar = await p2.evaluate(() => document.body.innerText.slice(0,200).replace(/\n/g,' · '));
await p2.click('button[data-a=endSheet]'); await w(p2); await p2.click('#sheet button[data-a=endSession]:not([data-v])'); await w(p2, 800);
R.finalizada = !(await state(p2)).open;
await p2.click('#sheet button[data-a=closeSheet]').catch(() => {});
// Estadísticas e historial
await nav(p2,'progreso'); await w(p2); R.progreso = await p2.evaluate(() => document.body.innerText.slice(0, 120).replace(/\n/g, ' · '));
await nav(p2,'semana'); await w(p2); await p2.click('[data-a=viewDay] >> nth=0').catch(() => {}); await w(p2);
R.historial = await p2.evaluate(() => document.querySelector('#sheet')?.innerText.slice(0, 120).replace(/\n/g, ' · '));
await p2.click('#sheet button[data-a=closeSheet]').catch(() => {});
// Cambiar una preferencia y el tema, para comprobar que viajan en el respaldo
await nav(p2,'ajustes'); await w(p2); await p2.click('[data-a=ajTab][data-v=prefs]'); await w(p2);
await p2.click('input[data-a=switchPref][data-v=simple]'); await p2.click('[data-a=theme][data-v=light]'); await w(p2);
const original = await state(p2);
// Exportar
await p2.click('[data-a=ajTab][data-v=""]'); await w(p2); await p2.click('[data-a=ajTab][data-v=datos]'); await w(p2); await p2.click('button[data-a=exportSheet]'); await w(p2);
const [dl] = await Promise.all([p2.waitForEvent('download'), p2.click('#sheet button[data-a=export][data-v=full]')]);
await dl.saveAs(TMP + '/respaldo.json'); R.respaldoKB = Math.round(fs.statSync(TMP + '/respaldo.json').size / 1024);

// ---------- teléfono B, vacío: restaurar ----------
const B = await b.newContext(dev); const q = await B.newPage(); watch(q);
await q.goto(U); await w(q, 1000);
const importar = async file => { await nav(q,'ajustes'); await w(q); await q.click('[data-a=ajTab][data-v=datos]'); await w(q); await q.setInputFiles('input[data-a=importBackup]', file); await w(q, 500); };
await importar(TMP + '/respaldo.json'); await q.click('#sheet button[data-a=doImport]'); await w(q, 900);
const rest = await state(q);
R.restaurado = { igualConteos: JSON.stringify(rest.counts) === JSON.stringify(original.counts), igualSeries: rest.sets === original.sets, igualPrefs: JSON.stringify(rest.prefs) === JSON.stringify(original.prefs), igualDescansos: JSON.stringify(rest.rests) === JSON.stringify(original.rests), tema: await q.evaluate(() => document.documentElement.dataset.theme), counts: rest.counts };
// Repetir la importación: mismo resultado
await importar(TMP + '/respaldo.json'); await q.click('#sheet button[data-a=doImport]'); await w(q, 900);
R.reimportIgual = JSON.stringify((await state(q)).counts) === JSON.stringify(original.counts);
// Archivo inválido: no toca nada
fs.writeFileSync(TMP + '/malo.json', '{"app":"training-engine","events":[{"seq":1},{"seq":1}]');
const antes = (await idb(q)).length; await importar(TMP + '/malo.json'); await q.click('#sheet button[data-a=closeSheet]').catch(() => {});
R.invalidoNoToca = (await idb(q)).length === antes;
// Respaldo viejo de 0.6.0 (sin preferencias): se acepta y avisa que tiene menos series
const viejo = JSON.parse(fs.readFileSync(TMP + '/respaldo.json', 'utf8')); viejo.app_version = '0.6.0'; viejo.events = viejo.events.filter(e => !['PREF', 'SET', 'PHOTO'].includes(e.type) || (e.type === 'SET' && e.seq < 0));
fs.writeFileSync(TMP + '/viejo.json', JSON.stringify(viejo));
await importar(TMP + '/viejo.json');
R.viejoAviso = await q.evaluate(() => /menos series/.test(document.querySelector('#sheet')?.innerText || ''));
await q.click('#sheet button[data-a=closeSheet]').catch(() => {});
R.errores = errs;
fs.writeFileSync(TMP + '/resultado.json', JSON.stringify(R, null, 1)); console.log(JSON.stringify(R, null, 1));
await b.close();
