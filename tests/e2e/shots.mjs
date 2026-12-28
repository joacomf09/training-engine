// Capturas de pantalla con datos SINTÉTICOS (Chromium móvil simulado, no un iPhone).
// Uso: servir la raíz y OUT=carpeta W=390 U=http://127.0.0.1:8801/ node tests/e2e/shots.mjs
import { mkdirSync } from 'node:fs';
const { chromium } = await import(process.env.PLAYWRIGHT || 'playwright');
const U = process.env.U || 'http://127.0.0.1:8801/', OUT = process.env.OUT || '/tmp/shots', W = +(process.env.W || 390);
mkdirSync(OUT, { recursive: true });
const b = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
// 1.1.0: la bienvenida solo aparece la primera vez; estas pruebas empiezan ya pasadas.
{ const nc = b.newContext.bind(b); b.newContext = async (...a) => { const c = await nc(...a); await c.addInitScript(() => { try { localStorage.setItem('te.welcomed', 'true'); } catch {} }); return c; }; }
const errs = [];
async function phone(seed) {
  const c = await b.newContext({ viewport: { width: W, height: 844 }, deviceScaleFactor: 2, isMobile: W < 700, hasTouch: true, serviceWorkers: 'block' });
  const p = await c.newPage(); p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
  await p.goto(U); await p.waitForTimeout(800);
  if (seed) {
    await p.evaluate(async () => {
      const E = await import('./engine.js');
      const today = new Date(); const iso = d => new Date(today.getTime() - d * 864e5).toISOString().slice(0, 10);
      const evs = []; let seq = 0; const ev = (type, payload, ts) => evs.push({ seq: ++seq, id: 'e' + seq, ts: ts || new Date().toISOString(), type, payload, v: 1, subject_id: 'me' });
      ev('INIT', { settings: E.DEFAULT_SETTINGS, app_version: 'seed' });
      let st = E.replay(evs);
      const days = [['d2', 12], ['d1', 10], ['d3', 8], ['d2', 5], ['d1', 3]];
      for (const [dayId, ago] of days) {
        const date = iso(ago), sid = 'S' + dayId + ago, plan = E.planDay(st, dayId, date).items;
        ev('SESSION_START', { id: sid, date, dayId, plan, gymId: 'g1' }, date + 'T10:00:00.000Z');
        plan.slice(0, 4).forEach((it, i) => {
          const base = { prensa: 120, jalon: 55, sentadilla_smith: 60, press_banca: 60 }[it.ex] || 30;
          const bump = ago < 6 ? 2.5 : 0;
          for (let k = 0; k < Math.min(3, it.sets); k++) ev('SET', { id: `${sid}-${i}-${k}`, sessionId: sid, slot: 'i' + i, exId: it.ex, load: base + bump, reps: (it.lo || 8) + (k === 0 ? 2 : 0), rir: k === 2 ? 1 : null, unit: 'kg', date, warmup: false, restSeconds: 95 + k * 10 }, `${date}T10:${10 + i * 6 + k}:00.000Z`);
        });
        ev('SESSION_END', { id: sid }, date + 'T11:05:00.000Z');
        st = E.replay(evs);
      }
      ev('WEIGHT', { id: 'w1', date: iso(9), kg: 78.4 }); ev('WEIGHT', { id: 'w2', date: iso(2), kg: 77.9 });
      ev('SWIM', { id: 'sw1', date: iso(4), meters: 1500, minutes: 35 });
      ev('PREF', { name: 'Atleta de prueba' });
      await new Promise((res, rej) => { const r = indexedDB.open('training-engine', 1); r.onupgradeneeded = () => r.result.createObjectStore('events', { keyPath: 'seq' }); r.onsuccess = () => { const tx = r.result.transaction('events', 'readwrite'); const s = tx.objectStore('events'); s.clear(); evs.forEach(e => s.add(e)); tx.oncomplete = res; tx.onerror = rej; }; });
    });
    await p.reload(); await p.waitForTimeout(900);
  }
  return p;
}
const shot = async (p, name) => { await p.waitForTimeout(350); await p.screenshot({ path: `${OUT}/${name}.png`, fullPage: true }); };
const click = async (p, sel) => { const l = p.locator(sel).first(); if (await l.isVisible().catch(() => false)) { const ok = await l.click({ timeout: 3000 }).then(() => true, () => l.click({ timeout: 2000, force: true }).then(() => true, () => false)); await p.waitForTimeout(350); return ok; } return false; };
const tab = async (p, t) => { for (let i = 0; i < 3 && await p.locator('#sheet.open').isVisible().catch(() => false); i++) await click(p, '#sheet [data-a=closeSheet]'); return click(p, `nav [data-v=${t}], #tabs [data-v=${t}]`); };
const closeSheet = p => click(p, '#sheet [data-a=closeSheet]');

// Usuario nuevo: estados vacíos.
{ const p = await phone(false);
  await shot(p, '00-vacio-hoy'); await tab(p, 'semana'); await shot(p, '00-vacio-semana'); await tab(p, 'progreso'); await shot(p, '00-vacio-progreso');
  await p.context().close(); }
// Con historial sintético.
const p = await phone(true);
await shot(p, '01-hoy');
await click(p, '[data-a=libOpen]'); await shot(p, '02-biblioteca');
await click(p, '[data-a=exFilt]'); await shot(p, '02b-biblioteca-filtros'); if (!(await click(p, '#sheet button.primary[data-a=closeSheet]'))) await closeSheet(p);
if (await click(p, '[data-a=ficha]')) { await shot(p, '03-ficha'); await closeSheet(p); }
await click(p, '[data-a=libClose]'); await click(p, 'button.back');
await tab(p, 'hoy');
if (await click(p, '[data-a=prepOpen]:not([data-v])')) { await shot(p, '04-preparar'); await click(p, 'button.back'); }
await tab(p, 'hoy');
await click(p, '#cta button'); await p.waitForTimeout(500); await shot(p, '05-sesion');
await click(p, '.item'); await shot(p, '06-registro');
await click(p, 'button[data-a=saveSet]:not([data-v=calf])'); await p.waitForTimeout(600); await shot(p, '07-temporizador');
await click(p, '[data-a=tSkip]'); await click(p, 'button.back');
await click(p, '[data-a=endSheet]'); await shot(p, '08-terminar');
await click(p, '#sheet [data-a=endSession]'); await p.waitForTimeout(600); await shot(p, '09-completado'); await closeSheet(p);
// Superserie de pantorrillas: día de pierna.
await tab(p, 'hoy');
for (let i = 0; i < 4 && !(await p.locator('text=/Piernas|PIERNAS|Cuádriceps/').first().isVisible().catch(() => false)); i++) await click(p, '[data-a=hoyNext], [data-a=dayNext]');
await tab(p, 'semana'); await shot(p, '10-semana');
await tab(p, 'progreso'); await shot(p, '11-progreso');
await tab(p, 'cuerpo'); await shot(p, '12-cuerpo');
await tab(p, 'ajustes'); await shot(p, '13-ajustes');
await tab(p, 'progreso'); await click(p, '[data-a=progSub][data-v=ejercicios]'); await shot(p, '14-progreso-ejercicios');
await tab(p, 'hoy'); await click(p, '#cta button'); await p.waitForTimeout(400); await shot(p, '15-sesion-dia');
console.log(JSON.stringify({ out: OUT, width: W, errs }));
await b.close();
