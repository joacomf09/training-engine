// Flujo de nube contra un Supabase simulado (sin red ni cuentas reales): dos usuarios, tres teléfonos.
// Uso: servir la raíz y U=http://127.0.0.1:8801/ node tests/e2e/cloud.mjs (PLAYWRIGHT y CHROMIUM opcionales).
const { chromium } = await import(process.env.PLAYWRIGHT || 'playwright');
const U = process.env.U || 'http://127.0.0.1:8801/', SB = 'https://demo-forza.supabase.co';
const b = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
// Servidor simulado: un usuario por email; cada token ve solo sus filas (como RLS).
const users = {}, rows = []; let failUploads = false;
const route = async (ctx) => {
  await ctx.route('**/cloud.js', async r => { const res = await r.fetch(); const t = (await res.text()).replace("export const CLOUD_CONFIG = { url: '', anonKey: '' };", `export const CLOUD_CONFIG = { url: '${SB}', anonKey: 'publica-de-prueba' };`); r.fulfill({ response: res, body: t }); });
  await ctx.route(SB + '/**', async r => {
    const u = new URL(r.request().url()), m = r.request().method(), body = r.request().postDataJSON?.() ?? null;
    const j = (s, o) => r.fulfill({ status: s, contentType: 'application/json', body: JSON.stringify(o), headers: { 'access-control-allow-origin': '*' } });
    if (m === 'OPTIONS') return r.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' } });
    if (u.pathname === '/auth/v1/otp') { users[body.email] ||= 'u' + (Object.keys(users).length + 1); return j(200, {}); }
    if (u.pathname === '/auth/v1/verify') return body.token === '123456' ? j(200, { access_token: 'tok-' + users[body.email], refresh_token: 'r', expires_in: 3600, user: { id: users[body.email], email: body.email } }) : j(403, { msg: 'Código inválido' });
    if (u.pathname === '/auth/v1/logout') return r.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*' } });
    const who = (r.request().headers().authorization || '').replace('Bearer tok-', '');
    if (!who) return j(401, { message: 'sin sesión' });
    if (u.pathname === '/rest/v1/backups') {
      if (m === 'POST') { if (failUploads) return j(500, { message: 'caída simulada' }); const row = { id: 'b' + (rows.length + 1), user_id: who, created_at: new Date().toISOString(), ...body }; rows.push(row); return j(201, [{ id: row.id, created_at: row.created_at, events_count: row.events_count }]); }
      const id = u.searchParams.get('id')?.replace('eq.', '');
      return j(200, rows.filter(x => x.user_id === who && (!id || x.id === id)).map(({ payload, ...x }) => u.searchParams.get('select') === 'payload' ? { payload } : x));
    }
    return j(404, {});
  });
};
const dev = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, serviceWorkers: 'block' };
const R = {}; const errs = [];
const page = async () => { const c = await b.newContext(dev); await route(c); const p = await c.newPage(); p.on('pageerror', e => errs.push(e.message)); await p.goto(U); await p.waitForTimeout(1000); return { c, p }; };
const datos = async p => { await p.click('nav [data-v=ajustes]'); await p.waitForTimeout(250); await p.click('[data-a=ajTab][data-v=datos]'); await p.waitForTimeout(250); };
const login = async (p, email, code = '123456') => { await datos(p); await p.fill('[data-c=email]', email); await p.click('[data-a=cloudSend]'); await p.waitForTimeout(300); await p.fill('[data-c=code]', code); await p.click('[data-a=cloudVerify]'); await p.waitForTimeout(400); };
const toastTxt = p => p.textContent('#toast');
const counts = p => p.evaluate(async () => { const E = await import('./engine.js'); const evs = await new Promise(res => { const r = indexedDB.open('training-engine', 1); r.onsuccess = () => { const q = r.result.transaction('events').objectStore('events').getAll(); q.onsuccess = () => res(q.result); }; }); return E.stateCounts(E.replay(evs)); });

// Teléfono 1, usuario A: entrena sin cuenta, después inicia sesión y sube.
const { p: p1 } = await page();
await p1.click('#cta button'); await p1.waitForTimeout(400); await p1.click('.item >> nth=0'); await p1.waitForTimeout(300);
await p1.fill('input[data-f=load]', '70'); await p1.fill('input[data-f=reps]', '8'); await p1.click('.seg button[data-v="2"]'); await p1.click('button[data-a=saveSet]'); await p1.waitForTimeout(500);
R.sinCuentaEntrena = (await counts(p1)).series === 1;
// Generador + nube: una rutina guardada, un plan semanal y un ejercicio propio viajan en la copia.
for (const s of ['[data-a=tSkip]', 'button.back', '[data-a=toOverview]']) { const l = p1.locator(s).first(); if (await l.isVisible().catch(() => false)) { await l.click(); await p1.waitForTimeout(250); } }
await p1.click('nav [data-v=hoy]'); await p1.waitForTimeout(250); if (await p1.locator('[data-a=toOverview]').isVisible().catch(() => false)) { await p1.click('[data-a=toOverview]'); await p1.waitForTimeout(250); }
await p1.click('[data-a=prepOpen]:not([data-v])'); await p1.waitForTimeout(250); await p1.click('[data-a=prepSplit][data-v=pull]'); await p1.click('[data-a=prepGen]'); await p1.waitForTimeout(250);
await p1.fill('[data-a=prepName]', 'Pull nube'); await p1.dispatchEvent('[data-a=prepName]', 'change'); await p1.click('[data-a=prepSave]'); await p1.waitForTimeout(300);
await p1.click('[data-a=prepMode][data-v=week]'); await p1.waitForTimeout(250); await p1.click('[data-a=weekSave]'); await p1.waitForTimeout(300);
await p1.click('[data-a=libOpen]'); await p1.waitForTimeout(250); await p1.click('button[data-a=exNew] >> nth=0'); await p1.waitForTimeout(250);
await p1.fill('#sheet [data-n=name]', 'Pullover en polea alta'); await p1.fill('#sheet [data-n=steps]', 'Brazos extendidos arriba\nLlevar la barra a los muslos'); await p1.click('#sheet [data-a=exSave]'); await p1.waitForTimeout(300);
if (await p1.locator('#sheet [data-a=exSave]').isVisible().catch(() => false)) { await p1.click('#sheet [data-a=exSave]'); await p1.waitForTimeout(300); }
await p1.click('#sheet button[data-a=closeSheet]').catch(() => {}); await p1.click('[data-a=libClose]'); await p1.waitForTimeout(250); await p1.click('nav [data-v=ajustes]'); await p1.waitForTimeout(200);
for (const s of ['[data-a=tSkip]', 'button.back', '[data-a=toOverview]']) { const l = p1.locator(s).first(); if (await l.isVisible().catch(() => false)) { await l.click(); await p1.waitForTimeout(250); } }
await datos(p1); R.cardSinSesion = await p1.isVisible('[data-a=cloudSend]');
await login(p1, 'a@example.com', '000000'); R.codigoMalo = await toastTxt(p1);
await p1.fill('[data-c=code]', '123456'); await p1.click('[data-a=cloudVerify]'); await p1.waitForTimeout(400);
R.sesionA = await p1.isVisible('[data-a=cloudUpload]');
failUploads = true; await p1.click('[data-a=cloudUpload]'); await p1.waitForTimeout(500); R.subidaFallidaToast = await toastTxt(p1); failUploads = false;
await p1.click('[data-a=cloudUpload]'); await p1.waitForTimeout(600); R.subidaOkToast = await toastTxt(p1);
await p1.click('[data-a=cloudUpload]'); await p1.waitForTimeout(600);
R.versionesA = rows.filter(r => r.user_id === 'u1').length;
R.subidaSinFotosNiUserId = rows.every(r => r.photos === false && r.payload.events.every(e => e.type !== 'PHOTO'));

// Teléfono 2, usuario B: no ve las copias de A.
const { p: p2 } = await page();
await login(p2, 'b@example.com'); await p2.click('[data-a=cloudList]'); await p2.waitForTimeout(400);
R.bNoVeA = await p2.evaluate(() => /Todavía no hay copias/.test(document.body.innerText)) && !(await p2.isVisible('[data-a=cloudRestore]'));

// Teléfono 3, usuario A: recupera en otro dispositivo.
const { p: p3 } = await page();
await login(p3, 'a@example.com'); await p3.click('[data-a=cloudList]'); await p3.waitForTimeout(400);
R.aVeSusCopias = await p3.locator('[data-a=cloudRestore]').count();
await p3.click('[data-a=cloudRestore] >> nth=0'); await p3.waitForTimeout(400);
R.revisaAntesDeReemplazar = await p3.isVisible('#sheet button[data-a=doImport]');
await p3.click('#sheet button[data-a=doImport]'); await p3.waitForTimeout(800);
R.restauradoOtroTelefono = JSON.stringify(await counts(p3)) === JSON.stringify(await counts(p1));
const P = p => p.evaluate(async () => { const E = await import('./engine.js'); const evs = await new Promise(res => { const r = indexedDB.open('training-engine', 1); r.onsuccess = () => { const q = r.result.transaction('events').objectStore('events').getAll(); q.onsuccess = () => res(q.result); }; }); const s = E.replay(evs); return JSON.stringify([s.templates, s.weekPlans, s.customEx]); });
R.rutinasPlanesEjerciciosDesdeNube = (await P(p3)) === (await P(p1)) && /Pull nube/.test(await P(p3));
await p3.click('nav [data-v=hoy]').catch(() => {}); await p3.waitForTimeout(250); if (await p3.locator('[data-a=toOverview]').isVisible().catch(() => false)) { await p3.click('[data-a=toOverview]'); await p3.waitForTimeout(250); }
await p3.click('[data-a=prepOpen]:not([data-v])'); await p3.waitForTimeout(250); await p3.click('[data-a=prepMode][data-v=mine]'); await p3.waitForTimeout(250);
await p3.click('[data-a=tplStart] >> nth=0'); await p3.waitForTimeout(300);
if (await p3.locator('[data-a=tplStart]').first().isVisible().catch(() => false)) { await p3.click('[data-a=tplStart] >> nth=0'); await p3.waitForTimeout(500); } // la copia trae una sesión abierta: segundo toque confirma
R.rutinaRestauradaSeEmpieza = await p3.evaluate(async () => { const E = await import('./engine.js'); const evs = await new Promise(res => { const r = indexedDB.open('training-engine', 1); r.onsuccess = () => { const q = r.result.transaction('events').objectStore('events').getAll(); q.onsuccess = () => res(q.result); }; }); return E.openSession(E.replay(evs))?.name === 'Pull nube'; });
for (const s of ['button.back', '[data-a=toOverview]']) { const l = p3.locator(s).first(); if (await l.isVisible().catch(() => false)) { await l.click(); await p3.waitForTimeout(250); } }
await p3.click('[data-a=goHoy]').catch(() => {});
// Cerrar sesión no borra datos locales; sin red se sigue entrenando.
await datos(p3); await p3.click('[data-a=cloudOut]'); await p3.waitForTimeout(400);
R.cerrarSesionConservaDatos = (await counts(p3)).series === 1 && await p3.evaluate(() => !localStorage.getItem('te.cloud'));
await p3.context().setOffline(true);
await p3.click('nav [data-v=hoy]'); await p3.waitForTimeout(300); await p3.click('#cta button').catch(() => {}); await p3.waitForTimeout(400);
R.offlineSinNube = await p3.isVisible('.item');
// Teléfono compartido: el teléfono 1 ya subió con A; B inicia sesión ahí y debe confirmar.
await datos(p1); await p1.click('[data-a=cloudOut]'); await p1.waitForTimeout(300);
await login(p1, 'b@example.com');
const antesB = rows.filter(r => r.user_id === 'u2').length;
await p1.click('[data-a=cloudUpload]'); await p1.waitForTimeout(400);
R.compartidoPideConfirmar = rows.filter(r => r.user_id === 'u2').length === antesB && /otra vez/.test(await p1.textContent('[data-a=cloudUpload]'));
await p1.click('[data-a=cloudUpload]'); await p1.waitForTimeout(600);
R.compartidoConfirmadoSube = rows.filter(r => r.user_id === 'u2').length === antesB + 1;
R.errores = errs;
console.log(JSON.stringify(R, null, 1)); await b.close();
