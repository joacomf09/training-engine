// Flujo de nube contra un Supabase simulado (sin red ni cuentas reales): dos usuarios, tres teléfonos.
// Uso: servir la raíz y U=http://127.0.0.1:8801/ node tests/e2e/cloud.mjs (PLAYWRIGHT y CHROMIUM opcionales).
const { chromium } = await import(process.env.PLAYWRIGHT || 'playwright');
const U = process.env.U || 'http://127.0.0.1:8801/', SB = 'https://demo-forza.supabase.co';
const b = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
// 1.1.0: la bienvenida solo aparece la primera vez; estas pruebas empiezan ya pasadas.
{ const nc = b.newContext.bind(b); b.newContext = async (...a) => { const c = await nc(...a); await c.addInitScript(() => { try { localStorage.setItem('te.welcomed', 'true'); } catch {} }); return c; }; }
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
    if (u.pathname === '/auth/v1/user') { const id = (r.request().headers().authorization || '').replace('Bearer tok-', ''); return id ? j(200, { id, email: Object.keys(users).find(k => users[k] === id) }) : j(401, {}); }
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
const datos = async p => { for (const sel of ['#sheet button[data-a=closeSheet]', '[data-a=tSkip]', 'button.back', '[data-a=toOverview]']) { const l = p.locator(sel).first(); if (await l.isVisible().catch(() => false)) { await l.click().catch(() => {}); await p.waitForTimeout(200); } } await p.click('nav [data-v=ajustes]'); await p.waitForTimeout(250); await p.click('[data-a=ajTab][data-v=cuenta]'); await p.waitForTimeout(250); };
const login = async (p, email, code = '123456') => { await datos(p); await p.fill('[data-c=email]', email); await p.click('[data-a=cloudSend]'); await p.waitForTimeout(300); await p.fill('[data-c=code]', code); await p.click('[data-a=cloudVerify]'); await p.waitForTimeout(400); if (code === '123456') await settle(p); };
const toastTxt = p => p.textContent('#toast');
// Lee una base concreta: null = la activa (según te.profile), 'guest' = sin cuenta, o un id de cuenta.
const dbOf = (p, who = null) => p.evaluate(async who => { const E = await import('./engine.js'); const prof = who === 'guest' ? null : who || JSON.parse(localStorage.getItem('te.profile') || 'null'); const g = JSON.parse(localStorage.getItem('te.guestGen') || '0'); const name = prof ? 'training-engine.u.' + prof : who === 'guest' ? 'training-engine' : g ? 'training-engine.g' + g : 'training-engine'; const evs = await new Promise(res => { const r = indexedDB.open(name, 1); r.onupgradeneeded = () => r.result.createObjectStore('events', { keyPath: 'seq' }); r.onsuccess = () => { const q = r.result.transaction('events').objectStore('events').getAll(); q.onsuccess = () => res(q.result); }; }); const st = E.replay(evs); return { counts: E.stateCounts(st), plans: JSON.stringify([st.templates, st.weekPlans, st.customEx]), name }; }, who);
const counts = async (p, who) => (await dbOf(p, who)).counts;
const settle = p => p.waitForLoadState('load').then(() => p.waitForTimeout(900));

const visibleSeries = p => p.evaluate(() => document.body.innerText);
const logout = async p => { await datos(p); await p.click('[data-a=cloudOut]'); await p.waitForTimeout(150); await p.click('[data-a=cloudOut]'); await settle(p); };

// ---------- Teléfono 1: entrena sin cuenta (rutina, plan, ejercicio propio) ----------
const { p: p1, c: c1 } = await page();
await p1.click('#cta button'); await p1.waitForTimeout(400); await p1.click('.item >> nth=0'); await p1.waitForTimeout(300);
await p1.fill('input[data-f=load]', '70'); await p1.fill('input[data-f=reps]', '8'); await p1.click('.seg button[data-v="2"]'); await p1.click('button[data-a=saveSet]:not([data-v=calf])'); await p1.waitForTimeout(500);
R.sinCuentaEntrena = (await counts(p1)).series === 1;
for (const s of ['[data-a=tSkip]', 'button.back', '[data-a=toOverview]']) { const l = p1.locator(s).first(); if (await l.isVisible().catch(() => false)) { await l.click(); await p1.waitForTimeout(250); } }
await p1.click('nav [data-v=hoy]'); await p1.waitForTimeout(250); if (await p1.locator('[data-a=toOverview]').isVisible().catch(() => false)) { await p1.click('[data-a=toOverview]'); await p1.waitForTimeout(250); }
await p1.click('[data-a=prepOpen]:not([data-v])'); await p1.waitForTimeout(250); await p1.click('[data-a=prepSplit][data-v=pull]'); await p1.click('[data-a=prepGen]'); await p1.waitForTimeout(250);
await p1.fill('[data-a=prepName]', 'Pull nube'); await p1.dispatchEvent('[data-a=prepName]', 'change'); await p1.click('[data-a=prepSave]'); await p1.waitForTimeout(300);
await p1.click('[data-a=prepMode][data-v=week]'); await p1.waitForTimeout(250); await p1.click('[data-a=weekSave]'); await p1.waitForTimeout(300);
await p1.click('[data-a=libOpen]'); await p1.waitForTimeout(250); await p1.click('button[data-a=exNew] >> nth=0'); await p1.waitForTimeout(250);
await p1.fill('#sheet [data-n=name]', 'Pullover en polea alta'); await p1.fill('#sheet [data-n=steps]', 'Brazos extendidos arriba\nLlevar la barra a los muslos'); await p1.click('#sheet [data-a=exSave]'); await p1.waitForTimeout(300);
if (await p1.locator('#sheet [data-a=exSave]').isVisible().catch(() => false)) { await p1.click('#sheet [data-a=exSave]'); await p1.waitForTimeout(300); }
await p1.click('#sheet button[data-a=closeSheet]').catch(() => {}); await p1.click('[data-a=libClose]'); await p1.waitForTimeout(250);
const guestBefore = await dbOf(p1, 'guest');
// Segunda pestaña abierta sin cuenta en el mismo teléfono.
const p1b = await c1.newPage(); p1b.on('pageerror', e => errs.push(e.message)); await p1b.goto(U); await settle(p1b);

// ---------- Entra con la cuenta A: se ofrece copiar, el original queda ----------
await datos(p1); R.cardSinSesion = await p1.isVisible('[data-a=cloudSend]');
await login(p1, 'a@example.com', '000000'); R.codigoMalo = await toastTxt(p1);
await p1.fill('[data-c=code]', '123456'); await p1.click('[data-a=cloudVerify]'); await settle(p1);
R.perfilA = await p1.evaluate(() => JSON.parse(localStorage.getItem('te.profile')));
R.migracionOfrecida = await p1.waitForSelector('#sheet [data-a=migrateCopy]', { timeout: 4000 }).then(() => true, () => false); if (process.env.DBG) { console.log(JSON.stringify({ R, errs, ls: await p1.evaluate(() => ({ ...localStorage })), txt: (await p1.evaluate(() => document.body.innerText)).slice(0, 400) })); process.exit(2); }
R.cuentaVaciaAntesDeCopiar = (await counts(p1)).series === 0;
await p1.click('#sheet [data-a=migrateCopy]'); await p1.waitForTimeout(600);
const aAfter = await dbOf(p1);
R.copiaCompleta = aAfter.counts.series === 1 && aAfter.plans === guestBefore.plans;
R.originalSinCuentaIntacto = JSON.stringify(await dbOf(p1, 'guest')) === JSON.stringify(guestBefore);
await settle(p1b); R.otraPestanaSigueAlPerfil = await p1b.evaluate(() => JSON.parse(localStorage.getItem('te.profile'))) === 'u1' && await p1b.evaluate(() => !!document.querySelector('nav'));
await p1b.close();
await datos(p1); R.sesionA = await p1.isVisible('[data-a=cloudUpload]');
failUploads = true; await p1.click('[data-a=cloudUpload]'); await p1.waitForTimeout(500); R.subidaFallidaToast = await toastTxt(p1); failUploads = false;
await p1.click('[data-a=cloudUpload]'); await p1.waitForTimeout(600); R.subidaOkToast = await toastTxt(p1);
await p1.click('[data-a=cloudUpload]'); await p1.waitForTimeout(600);
R.versionesA = rows.filter(r => r.user_id === 'u1').length;
R.subidaSinFotosNiUserId = rows.every(r => r.photos === false && r.payload.events.every(e => e.type !== 'PHOTO'));

// ---------- Cierra sesión: los datos de A dejan de verse enseguida; vuelve "sin cuenta" ----------
await logout(p1);
R.cerrarVuelveSinCuenta = await p1.evaluate(() => localStorage.getItem('te.profile') === null && !localStorage.getItem('te.cloud'));
R.cerrarConservaDatosDeA = (await counts(p1, 'u1')).series === 1;
R.sinCuentaLimpioTrasCopiar = (await counts(p1)).series === 0 && !/Pull nube/.test((await dbOf(p1)).plans);
R.originalArchivadoIntacto = JSON.stringify(await dbOf(p1, 'guest')) === JSON.stringify(guestBefore);

// ---------- Mismo teléfono, cuenta B: empieza vacía y no ve nada de A ----------
await login(p1, 'b@example.com');
R.bNoRecibeOfertaDeDatosDeA = !(await p1.isVisible('#sheet [data-a=migrateCopy]'));
// Aunque se fuerce el aviso, copiar datos que ya son de A se rechaza.
await p1.evaluate(() => localStorage.setItem('te.u.u2.migrate', JSON.stringify({ from: 'training-engine', events: 9 })));
await p1.reload(); await settle(p1);
if (await p1.isVisible('#sheet [data-a=migrateCopy]')) { await p1.click('#sheet [data-a=migrateCopy]'); await p1.waitForTimeout(500); }
R.bForzadoRechazado = (await counts(p1)).series === 0;
const bState = await dbOf(p1);
R.bEmpiezaVacia = bState.counts.series === 0 && !/Pull nube/.test(bState.plans) && bState.name === 'training-engine.u.u2';
R.bNoVeRutinaDeA = !/Pull nube/.test(await visibleSeries(p1));
await datos(p1); await p1.click('[data-a=cloudList]'); await p1.waitForTimeout(400);
R.bNoVeCopiasDeA = !(await p1.isVisible('[data-a=cloudRestore]'));
await p1.click('[data-a=cloudUpload]'); await p1.waitForTimeout(600);
R.bSubeSoloLoSuyo = rows.filter(r => r.user_id === 'u2').length === 1 && rows.filter(r => r.user_id === 'u2').every(r => r.sets_count === 0);
R.aIntactaTrasB = (await counts(p1, 'u1')).series === 1;
// Sesión cambiada por fuera (otra pestaña cierra sesión): la subida no va a otra cuenta.
await p1.evaluate(() => { const s = JSON.parse(localStorage.getItem('te.cloud')); s.user_id = 'u1'; localStorage.setItem('te.cloud', JSON.stringify(s)); });
const before = rows.length; await p1.click('[data-a=cloudUpload]'); await p1.waitForTimeout(500);
R.noSubeConCuentaCambiada = rows.length === before;
await p1.evaluate(() => { const s = JSON.parse(localStorage.getItem('te.cloud')); s.user_id = 'u2'; localStorage.setItem('te.cloud', JSON.stringify(s)); });

// ---------- Teléfono 2, cuenta B desde cero: sin oferta de copia, solo sus copias ----------
const { p: p2 } = await page();
await login(p2, 'b@example.com');
R.telefonoNuevoSinOferta = !(await p2.isVisible('#sheet [data-a=migrateCopy]'));
await datos(p2); await p2.click('[data-a=cloudList]'); await p2.waitForTimeout(400);
R.bVeSoloSusCopias = await p2.locator('[data-a=cloudRestore]').count() === 1;

// ---------- Teléfono 3, cuenta A: recupera todo ----------
const { p: p3 } = await page();
await login(p3, 'a@example.com'); await datos(p3); await p3.click('[data-a=cloudList]'); await p3.waitForTimeout(400);
R.aVeSusCopias = await p3.locator('[data-a=cloudRestore]').count();
await p3.click('[data-a=cloudRestore] >> nth=0'); await p3.waitForTimeout(400);
R.revisaAntesDeReemplazar = await p3.isVisible('#sheet button[data-a=doImport]');
await p3.click('#sheet button[data-a=doImport]'); await p3.waitForTimeout(800);
const a3 = await dbOf(p3);
R.restauradoOtroTelefono = JSON.stringify(a3.counts) === JSON.stringify((await dbOf(p1, 'u1')).counts);
R.rutinasPlanesEjerciciosDesdeNube = a3.plans === guestBefore.plans && /Pull nube/.test(a3.plans);
await p3.click('nav [data-v=hoy]').catch(() => {}); await p3.waitForTimeout(250); if (await p3.locator('[data-a=toOverview]').isVisible().catch(() => false)) { await p3.click('[data-a=toOverview]'); await p3.waitForTimeout(250); }
await p3.click('[data-a=prepOpen]:not([data-v])'); await p3.waitForTimeout(250); await p3.click('[data-a=prepMode][data-v=mine]'); await p3.waitForTimeout(250);
await p3.click('[data-a=tplStart] >> nth=0'); await p3.waitForTimeout(300);
if (await p3.locator('[data-a=tplStart]').first().isVisible().catch(() => false)) { await p3.click('[data-a=tplStart] >> nth=0'); await p3.waitForTimeout(500); }
R.rutinaRestauradaSeEmpieza = await p3.evaluate(async () => { const E = await import('./engine.js'); const evs = await new Promise(res => { const r = indexedDB.open('training-engine.u.u1', 1); r.onsuccess = () => { const q = r.result.transaction('events').objectStore('events').getAll(); q.onsuccess = () => res(q.result); }; }); return E.openSession(E.replay(evs))?.name === 'Pull nube'; });
for (const s of ['button.back', '[data-a=toOverview]']) { const l = p3.locator(s).first(); if (await l.isVisible().catch(() => false)) { await l.click(); await p3.waitForTimeout(250); } }
// Cerrar sesión oculta A; sin red se entrena sin cuenta.
await logout(p3);
R.trasCerrarNoSeVeA = (await counts(p3)).series === 0 && !/Pull nube/.test(await visibleSeries(p3));
await p3.context().setOffline(true);
await p3.click('nav [data-v=hoy]'); await p3.waitForTimeout(300); await p3.click('#cta button').catch(() => {}); await p3.waitForTimeout(400);
R.offlineSinCuenta = await p3.isVisible('.item');
R.errores = errs;
const fails = Object.entries(R).filter(([k, v]) => v === false).map(([k]) => k);
R.ok = !fails.length && !errs.length; R.fallan = fails;
console.log(JSON.stringify(R, null, 1)); await b.close(); if (!R.ok) process.exit(1);
