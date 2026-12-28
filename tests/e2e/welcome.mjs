// 1.1.0 · Bienvenida: aparece solo la primera vez, muestra solo proveedores activos y nunca bloquea entrenar.
// Sin red real: se corta cualquier llamada a Supabase. Datos sintéticos.
import assert from 'node:assert/strict';
const { chromium } = await import(process.env.PLAYWRIGHT || 'playwright');
const U = process.env.URL || 'http://127.0.0.1:8801/';
const b = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
const dev = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, serviceWorkers: 'block' };
const errs = [];
const ctx = await b.newContext(dev);
await ctx.route('**/*.supabase.co/**', r => r.abort());
const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message));
await p.goto(U); await p.waitForTimeout(900);

assert.ok(await p.isVisible('.welcome'), 'primera vez: bienvenida');
assert.ok(await p.isVisible('[data-a=welcomeSkip]'), 'se puede seguir sin cuenta');
assert.equal(await p.locator('[data-a=cloudSocial][data-v=apple]').count(), 0, 'Apple oculto mientras no funcione');
await p.click('[data-a=privacy]'); await p.waitForTimeout(250);
assert.match(await p.locator('#sheet').innerText(), /fotos nunca se suben/i, 'privacidad accesible');
await p.click('#sheet [data-a=closeSheet]'); await p.waitForTimeout(200);

await p.click('[data-a=welcomeEmail]'); await p.waitForTimeout(300);
assert.ok(await p.isVisible('[data-c=email]'), 'correo lleva a Mi cuenta');
await p.reload(); await p.waitForTimeout(800);
assert.equal(await p.locator('.welcome').count(), 0, 'no vuelve a aparecer');
await p.click('nav [data-v=hoy]'); await p.waitForTimeout(300);
assert.equal(await p.locator('.welcome').count(), 0, 'Hoy sin bienvenida después de elegir');
assert.ok(await p.isVisible('#cta') || await p.locator('[data-a=prepOpen]').count() > 0, 'se puede entrenar');

// Ajustes → Mi cuenta existe y no muestra datos de nadie
await p.click('nav [data-v=ajustes]'); await p.waitForTimeout(250);
assert.match(await p.locator('#app').innerText(), /Mi cuenta/, 'grupo Mi cuenta en Ajustes');

assert.deepEqual(errs, [], 'sin errores de página');
await b.close();
console.log('OK: bienvenida única, proveedores ocultos, privacidad, correo → Mi cuenta, entrenar sin cuenta');
