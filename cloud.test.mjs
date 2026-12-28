// Pruebas del cliente de nube con un servidor simulado (sin red, sin cuentas reales).
import assert from 'node:assert/strict';
import { createCloud, CLOUD_CONFIG, FORZA_PROJECT } from './cloud.js';

assert.equal(CLOUD_CONFIG.url, '', 'sin configuración de prueba inyectada');
assert.match(FORZA_PROJECT.url, /^https:\/\/[a-z0-9]+\.supabase\.co$/, 'proyecto FORZA por HTTPS');
assert.match(FORZA_PROJECT.anonKey, /^sb_publishable_/, 'solo la clave publicable en el frontend');
assert.doesNotMatch(JSON.stringify(FORZA_PROJECT), /service_role|sb_secret_/, 'ningún secreto en el repo');
assert.equal(createCloud({ url: '', anonKey: '', storage: mem() }).configured, false, 'sin configuración la nube queda apagada');
assert.equal(createCloud({ storage: mem() }).configured, true, 'por defecto usa el proyecto FORZA');

function mem() { let v = null; return { get: () => v, set: x => { v = x; } }; }
const calls = [];
let rows = [], expired = false, confirmWrong = false;
const res = (status, body) => ({ ok: status < 300, status, json: async () => body });
const fakeFetch = async (url, init = {}) => {
  calls.push({ url, method: init.method || 'GET', headers: init.headers || {}, body: init.body ? JSON.parse(init.body) : null });
  const u = new URL(url);
  if (u.pathname === '/auth/v1/otp') return res(200, {});
  if (u.pathname === '/auth/v1/verify') return JSON.parse(init.body).token === '123456' ? res(200, { access_token: 'AT1', refresh_token: 'RT1', expires_in: expired ? -100 : 3600, user: { id: 'u1', email: 'prueba@example.com' } }) : res(403, { msg: 'Token has expired or is invalid' });
  if (u.pathname === '/auth/v1/token' && u.search.includes('pkce')) return res(200, { access_token: 'GA', refresh_token: 'GR', expires_in: 3600, user: { id: 'g1', email: 'google@example.com' } });
  if (u.pathname === '/auth/v1/user') return res(200, { id: 'u1', email: 'prueba@example.com' });
  if (u.pathname === '/auth/v1/token') return res(200, { access_token: 'AT2', refresh_token: 'RT2', expires_in: 3600, user: { id: 'u1' } });
  if (u.pathname === '/auth/v1/logout') return res(204);
  if (u.pathname === '/rest/v1/backups') {
    if (init.method === 'POST') { const r = { id: 'b' + (rows.length + 1), created_at: '2026-12-21T10:00:00Z', ...JSON.parse(init.body) }; rows.push(r); return res(201, [{ id: r.id, created_at: r.created_at, events_count: r.events_count }]); }
    if (init.method === 'DELETE') { rows = rows.filter(r => `id=eq.${r.id}` !== u.search.slice(1)); return res(204); }
    const id = u.searchParams.get('id')?.replace('eq.', '');
    const out = id ? rows.filter(r => r.id === id) : rows;
    return res(200, out.map(r => ({ ...r, events_count: confirmWrong ? 0 : r.events_count })));
  }
  return res(404, {});
};
const c = createCloud({ url: 'https://demo.supabase.co/', anonKey: 'clave-publica-de-prueba', fetchFn: fakeFetch, storage: mem() });
assert.equal(c.configured, true);

await assert.rejects(c.list(), /Sin sesión/, 'sin sesión no se pide nada a la nube');
await c.sendCode('prueba@example.com');
assert.deepEqual(calls.at(-1).body, { email: 'prueba@example.com', create_user: true });
assert.equal(calls.at(-1).headers.apikey, 'clave-publica-de-prueba');
await assert.rejects(c.verifyCode('prueba@example.com', '000000'), /Código incorrecto/);
assert.equal(c.session(), null, 'un código malo no deja sesión');
const s = await c.verifyCode('prueba@example.com', ' 123456 ');
assert.equal(s.email, 'prueba@example.com'); assert.equal(s.user_id, 'u1');

const backup = { app: 'training-engine', schema_version: 1, app_version: '0.7.0', events: [{ seq: 1 }, { seq: 2 }] };
const up = await c.upload(backup, { sets: 1, photos: false, device: 'iPhone de prueba' });
assert.equal(up.events_count, 2);
const post = calls.find(x => x.method === 'POST' && x.url.includes('/rest/v1/backups'));
assert.equal(post.headers.Authorization, 'Bearer AT1');
assert.equal(post.body.user_id, undefined, 'el user_id lo pone el servidor (auth.uid()), no el cliente');
await c.upload(backup, { sets: 1 });
assert.equal((await c.list()).length, 2, 'cada subida es una versión nueva');
assert.deepEqual(await c.get('b1'), backup);

confirmWrong = true;
await assert.rejects(c.upload(backup, { sets: 1 }), /no confirmó/, 'nunca informa éxito sin confirmación remota');
confirmWrong = false;

await c.remove('b1');
assert.equal((await c.list()).length, 2);

// Token vencido: se renueva solo antes de pedir datos.
const c2 = createCloud({ url: 'https://demo.supabase.co', anonKey: 'k', fetchFn: fakeFetch, storage: mem() });
expired = true; await c2.verifyCode('prueba@example.com', '123456'); expired = false;
await c2.list();
assert.equal(calls.at(-1).headers.Authorization, 'Bearer AT2');
assert.equal(c2.session().refresh_token, 'RT2');

// Vuelta de Google (PKCE + estado propio) y cierre de sesión.
const pk = mem();
const c3 = createCloud({ url: 'https://demo.supabase.co', anonKey: 'k', fetchFn: fakeFetch, storage: mem(), pkceStorage: pk });
assert.equal(await c3.handleRedirect('https://joacomf09.github.io/training-engine/'), null, 'sin código no hay nada que hacer');
await assert.rejects(c3.handleRedirect('https://x/#access_token=G1&refresh_token=GR&expires_in=3600'), /PKCE/, 'tokens sueltos en la dirección se rechazan (alguien podría meterte en su cuenta)');
assert.equal(c3.session(), null);
const gurl = new URL(await c3.googleUrl('https://joacomf09.github.io/training-engine/'));
assert.equal(gurl.searchParams.get('provider'), 'google');
assert.equal(gurl.searchParams.get('code_challenge_method'), 's256');
const back = new URL(gurl.searchParams.get('redirect_to'));
assert.equal(back.origin + back.pathname, 'https://joacomf09.github.io/training-engine/');
const fs = back.searchParams.get('fs'); assert.ok(fs && fs === pk.get().state);
const { createHash } = await import('node:crypto');
assert.equal(gurl.searchParams.get('code_challenge'), createHash('sha256').update(pk.get().verifier).digest('base64url'), 'desafío = SHA-256 del verificador');
const saved = pk.get();
await assert.rejects(c3.handleRedirect(`${back.origin}${back.pathname}?code=C1&fs=otro`), /estado/, 'estado distinto: rechazado');
assert.equal(pk.get(), null, 'el verificador se usa una sola vez');
pk.set(saved);
const gs = await c3.handleRedirect(`${back.origin}${back.pathname}?code=C1&fs=${fs}`);
const tok = calls.filter(x => x.url.includes('grant_type=pkce')).at(-1);
assert.deepEqual(tok.body, { auth_code: 'C1', code_verifier: saved.verifier });
assert.equal(gs.user_id, 'g1', 'la sesión de Google guarda la cuenta, no null');
assert.equal(gs.email, 'google@example.com');
await c3.signOut();
assert.equal(c3.session(), null);
await assert.rejects(c3.list(), /Sin sesión/);

// ---------- P0 auditoría 10:49: una renovación en curso no resucita la sesión cerrada ----------
{
  let release; const gate = new Promise(r => { release = r; }); let refreshCalls = 0;
  const slowFetch = async (url, init) => {
    if (new URL(url).pathname === '/auth/v1/token' && url.includes('refresh_token')) { refreshCalls++; await gate; }
    return fakeFetch(url, init);
  };
  const c4 = createCloud({ url: 'https://demo.supabase.co', anonKey: 'k', fetchFn: slowFetch, storage: mem() });
  expired = true; await c4.verifyCode('prueba@example.com', '123456'); expired = false;
  const before = calls.length;
  const pending = [c4.list(), c4.list()];
  await new Promise(r => setTimeout(r, 0));
  assert.equal(refreshCalls, 1, 'dos pedidos simultáneos comparten una sola renovación');
  await c4.signOut();
  release();
  const results = await Promise.allSettled(pending);
  assert.ok(results.every(x => x.status === 'rejected'), 'lo que empezó antes de cerrar sesión no entrega datos');
  assert.equal(c4.session(), null, 'la renovación tardía no restaura la sesión');
  assert.equal(calls.slice(before).filter(x => x.url.includes('/rest/v1/')).length, 0, 'ni consulta datos con el token viejo');
  await assert.rejects(c4.list(), /Sin sesión/);
}
// Cuenta esperada: si la sesión activa no es la dueña de los datos locales, no sube ni lista.
{
  const c5 = createCloud({ url: 'https://demo.supabase.co', anonKey: 'k', fetchFn: fakeFetch, storage: mem() });
  await c5.verifyCode('prueba@example.com', '123456');
  const n = calls.length;
  await assert.rejects(c5.upload(backup, { sets: 1 }, 'otra-cuenta'), /esperada/);
  await assert.rejects(c5.list('otra-cuenta'), /esperada/);
  assert.equal(calls.length, n, 'no se habló con la nube');
  assert.ok(Array.isArray(await c5.list('u1')));
  // Una renovación que devuelve otra cuenta no reemplaza la sesión.
  const st = mem(); st.set({ access_token: 'A', refresh_token: 'R', expires_at: 0, user_id: 'u9', email: null });
  const c6 = createCloud({ url: 'https://demo.supabase.co', anonKey: 'k', fetchFn: fakeFetch, storage: st });
  await assert.rejects(c6.list(), /otra cuenta|cambió/);
  assert.equal(st.get().user_id, 'u9', 'la sesión no pasa a otra cuenta');
  // Sesión guardada sin cuenta (versiones anteriores de Google): se descarta.
  const st2 = mem(); st2.set({ access_token: 'A', refresh_token: 'R', expires_at: now() + 999, user_id: null });
  const c7 = createCloud({ url: 'https://demo.supabase.co', anonKey: 'k', fetchFn: fakeFetch, storage: st2 });
  assert.equal(c7.session(), null);
  await assert.rejects(c7.list(), /Sin sesión/);
}
function now() { return Math.floor(Date.now() / 1000); }
console.log('OK: nube opcional, código por email, Google con PKCE, versiones, confirmación remota, renovación única, cierre de sesión sin carreras y cuenta esperada');

const appleUrl=new URL(await c3.providerUrl('apple','https://joacomf09.github.io/training-engine/'));
assert.equal(appleUrl.searchParams.get('provider'),'apple');
const reply=new URL(appleUrl.searchParams.get('redirect_to'));
assert.equal(reply.searchParams.get('fs'),pk.get().state);
reply.searchParams.set('code','reply-apple');
assert.equal((await c3.handleRedirect(reply.href)).user_id,'g1');
await assert.rejects(c3.handleRedirect(reply.href),/estado/);
await assert.rejects(c3.providerUrl('otro','https://example.com/'),/Proveedor/);
await assert.rejects(c3.handleRedirect('https://example.com/?error=access_denied'),/No se completó/);
assert.equal(c3.providers.apple,false);
assert.equal(c3.providers.google,false);
console.log('OK: proveedor Apple simulado, retorno único, cancelación y proveedores apagados');
