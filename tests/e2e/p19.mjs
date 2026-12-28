// P-19 en navegador (Chromium móvil simulado, NO un iPhone real): cerrar sesión, pantalla de completado,
// decisión de rutina y cargas reales por serie en la sesión siguiente.
// Uso: servir la raíz y U=http://127.0.0.1:8801/ node tests/e2e/p19.mjs (PLAYWRIGHT, CHROMIUM y SHOT opcionales).
const { chromium } = await import(process.env.PLAYWRIGHT || 'playwright');
const U = process.env.U || 'http://127.0.0.1:8801/';
const b = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
// 1.1.0: la bienvenida solo aparece la primera vez; estas pruebas empiezan ya pasadas.
{ const nc = b.newContext.bind(b); b.newContext = async (...a) => { const c = await nc(...a); await c.addInitScript(() => { try { localStorage.setItem('te.welcomed', 'true'); } catch {} }); return c; }; }
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, serviceWorkers: 'block' });
const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
const w = (ms = 300) => p.waitForTimeout(ms);
const R = {};
await p.goto(U); await w(1000);
// Rutina guardada con datos sintéticos (por la app, no inyectados).
await p.click('[data-a=prepOpen]:not([data-v])'); await w(); await p.click('[data-a=prepSplit][data-v=pull]'); await p.click('[data-a=prepGen]'); await w();
await p.fill('[data-a=prepName]', 'Pull prueba'); await p.dispatchEvent('[data-a=prepName]', 'change'); await p.click('[data-a=prepSave]'); await w();
await p.click('[data-a=prepStart]'); await w(500);
const items = await p.locator('.item').count(); R.ejercicios = items;
// Primer ejercicio: tres series distintas.
await p.click('.item >> nth=0'); await w();
R.sinHistorialSinCarga = (await p.inputValue('input[data-f=load]')) === '';
for (const [load, reps, rir] of [['60', '10', null], ['80', '8', '0'], ['100', '6', '2']]) {
  await p.fill('input[data-f=load]', load); await p.fill('input[data-f=reps]', reps);
  if (rir != null) await p.click(`.seg button[data-v="${rir}"]`);
  await p.click('button[data-a=saveSet]:not([data-v=calf])'); await w(500);
  await p.click('[data-a=tSkip] >> nth=0').catch(() => {}); await w(200);
}
for (const s of ['[data-a=tSkip]', 'button.back']) { const l = p.locator(s).first(); if (await l.isVisible().catch(() => false)) { await l.click(); await w(200); } }
// Omitir el último ejercicio con la alternativa sin gesto (menú de la sesión).
await p.locator('.session-drag').last().click(); await w(250);
const omitBtn = p.locator('.session-unit-content .btn[data-a=omitExercise]').last();
R.omitirSinGestoDisponible = await omitBtn.count() > 0;
if (R.omitirSinGestoDisponible) { await omitBtn.click(); await w(400); }
// Cerrar.
await p.click('[data-a=endSheet]'); await w(300);
await p.click('#sheet [data-a=endSession] >> nth=0'); await w(700);
const txt = await p.textContent('#sheet');
R.pantallaCompletado = /¡ENTRENAMIENTO COMPLETADO!/.test(txt);
R.cuentaTrabajo = /3\s*series de trabajo/.test(txt);
R.noTodoCompleto = /parcial|sin hacer/.test(txt);
R.decisionVisible = await p.isVisible('#sheet [data-a=routineSave]');
if (process.env.SHOT) await p.screenshot({ path: process.env.SHOT, fullPage: false });
if (R.decisionVisible) { await p.click('#sheet [data-a=routineKeep]'); await w(400); R.mantenerOculta = !(await p.isVisible('#sheet [data-a=routineSave]')); }
await p.click('#sheet button[data-a=closeSheet]').catch(() => {}); await w();
// Próxima sesión de la misma rutina: 60 / 80 / 100 serie por serie.
await p.click('nav [data-v=hoy]').catch(() => {}); await w();
await p.click('[data-a=prepOpen]:not([data-v])'); await w(); await p.click('[data-a=prepMode][data-v=mine]'); await w();
await p.click('[data-a=tplStart] >> nth=0'); await w(500);
await p.click('.item >> nth=0'); await w();
R.ultimaVezVisible = await p.locator('[data-last-actuals]').count() > 0;
const seen = [];
for (let i = 0; i < 3; i++) {
  seen.push(await p.inputValue('input[data-f=load]') + 'x' + await p.inputValue('input[data-f=reps]'));
  await p.click('button[data-a=saveSet]:not([data-v=calf])'); await w(500); await p.click('[data-a=tSkip] >> nth=0').catch(() => {}); await w(200);
}
R.cargasPorSerie = seen.join(' ');
R.errores = errs;
R.ok = R.omitirSinGestoDisponible && R.decisionVisible && R.mantenerOculta && R.ultimaVezVisible && R.pantallaCompletado && R.cuentaTrabajo && R.noTodoCompleto && R.cargasPorSerie === '60x10 80x8 100x6' && R.sinHistorialSinCarga && !errs.length;
console.log(JSON.stringify(R, null, 1)); await b.close(); if (!R.ok) process.exit(1);
