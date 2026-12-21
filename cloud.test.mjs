// Pruebas del cliente de nube con un servidor simulado (sin red, sin cuentas reales).
import assert from 'node:assert/strict';
import { createCloud, CLOUD_CONFIG } from './cloud.js';

assert.equal(CLOUD_CONFIG.url, '', 'el repo no trae un proyecto configurado');
assert.equal(createCloud({ storage: mem() }).configured, false, 'sin configuración la nube queda apagada');

function mem() { let v = null; return { get: () => v, set: x => { v = x; } }; }
const calls = [];
let rows = [], expired = false, confirmWrong = false;
const res = (status, body) => ({ ok: status < 300, status, json: async () => body });
const fakeFetch = async (url, init = {}) => {
  calls.push({ url, method: init.method || 'GET', headers: init.headers || {}, body: init.body ? JSON.parse(init.body) : null });
  const u = new URL(url);
  if (u.pathname === '/auth/v1/otp') return res(200, {});
  if (u.pathname === '/auth/v1/verify') return JSON.parse(init.body).token === '123456' ? res(200, { access_token: 'AT1', refresh_token: 'RT1', expires_in: expired ? -100 : 3600, user: { id: 'u1', email: 'prueba@example.com' } }) : res(403, { msg: 'Token has expired or is invalid' });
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

// Vuelta de Google y cierre de sesión.
const c3 = createCloud({ url: 'https://demo.supabase.co', anonKey: 'k', fetchFn: fakeFetch, storage: mem() });
assert.equal(c3.handleRedirect('#error=access_denied'), null);
assert.equal(c3.handleRedirect('#access_token=G1&refresh_token=GR&expires_in=3600&token_type=bearer').access_token, 'G1');
assert.match(c3.googleUrl('https://joacomf09.github.io/training-engine/'), /provider=google&redirect_to=https%3A%2F%2Fjoacomf09/);
await c3.signOut();
assert.equal(c3.session(), null);
await assert.rejects(c3.list(), /Sin sesión/);
console.log('OK: nube opcional, código por email, Google, versiones, confirmación remota, renovación y cierre de sesión');
