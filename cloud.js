// FORZA · copia privada en la nube (opcional). Sin dependencias: habla con Supabase por HTTP.
// La app funciona igual sin esto: si no hay proyecto configurado, todo queda desactivado.
// La clave pública ("anon") de Supabase está pensada para el navegador: la seguridad la da
// Row Level Security (supabase/schema.sql), no ocultar la clave. Nunca va acá una clave de servicio.
//
// Reglas de sesión (auditoría 21 dic):
// · Cada cierre de sesión abre una "generación" nueva. Nada que haya empezado antes (renovar el
//   token, subir, listar, restaurar) puede volver a escribir la sesión ni entregar resultados después.
// · La renovación del token es única: dos pedidos simultáneos comparten la misma renovación.
// · Toda operación comprueba que la cuenta no cambió entre el inicio y el final.
// · Google entra con PKCE y un valor de estado propio; tokens sueltos en la dirección se rechazan.

export const CLOUD_CONFIG = { url: '', anonKey: '' };
// Proyecto FORZA (UE). Solo la URL pública y la clave PUBLICABLE: puede estar en el frontend por diseño.
// Los permisos los decide Row Level Security en el servidor. Nunca poner aquí service_role ni secretos.
export const FORZA_PROJECT = { url: 'https://clszxaexkbvugomindvs.supabase.co', anonKey: 'sb_publishable_54VfLY5UXNXvucr8DSTN6w_ts4RWdDo' };

export const SOCIAL_LOGIN = { google: false, apple: false };
const now = () => Math.floor(Date.now() / 1000);
const b64url = bytes => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const randomString = (n = 32) => b64url(globalThis.crypto.getRandomValues(new Uint8Array(n)));
const lsStore = key => ({ get: () => { try { return JSON.parse(localStorage.getItem(key) || 'null'); } catch { return null; } }, set: v => { try { v ? localStorage.setItem(key, JSON.stringify(v)) : localStorage.removeItem(key); } catch {} } });

export class CloudSessionChanged extends Error { constructor(msg = 'La sesión cambió; la operación se canceló') { super(msg); this.name = 'CloudSessionChanged'; } }

export function createCloud({ url = CLOUD_CONFIG.url || FORZA_PROJECT.url, anonKey = CLOUD_CONFIG.url ? CLOUD_CONFIG.anonKey : FORZA_PROJECT.anonKey, fetchFn = (...a) => fetch(...a), storage, pkceStorage } = {}) {
  const base = String(url || '').replace(/\/+$/, '');
  const configured = !!(base && anonKey);
  const store = storage || lsStore('te.cloud');
  const pkce = pkceStorage || lsStore('te.cloud.pkce');
  let gen = 0, refreshing = null;
  const listeners = new Set();
  const notify = () => { for (const f of listeners) try { f(store.get()); } catch {} };

  const fail = async (r, what) => {
    let msg = ''; try { const j = await r.json(); msg = j.msg || j.message || j.error_description || j.error || ''; } catch {}
    const e = new Error(`${what}: ${msg || 'error ' + r.status}`); e.status = r.status; throw e;
  };
  const auth = async (path, body, what) => {
    const r = await fetchFn(`${base}/auth/v1/${path}`, { method: 'POST', headers: { apikey: anonKey, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    if (!r.ok) await fail(r, what);
    return r.status === 204 ? null : r.json().catch(() => null);
  };
  const fetchUser = async accessToken => {
    const r = await fetchFn(`${base}/auth/v1/user`, { method: 'GET', headers: { apikey: anonKey, Authorization: `Bearer ${accessToken}` } });
    if (!r.ok) await fail(r, 'No se pudo confirmar la cuenta');
    const u = await r.json(); if (!u?.id) throw new Error('No se pudo confirmar la cuenta'); return u;
  };
  // Guarda una sesión solo si tiene identidad confirmada y nadie cerró sesión mientras tanto.
  const keep = async (j, g, { email, expectUser } = {}) => {
    if (!j?.access_token || !j?.refresh_token) throw new Error('La nube no devolvió una sesión');
    const user = j.user?.id ? j.user : await fetchUser(j.access_token);
    if (g !== gen) throw new CloudSessionChanged();
    if (expectUser && user.id !== expectUser) throw new CloudSessionChanged('La nube devolvió otra cuenta');
    const s = { access_token: j.access_token, refresh_token: j.refresh_token, expires_at: now() + (Number(j.expires_in) || 3600), user_id: user.id, email: user.email || email || null };
    store.set(s); notify(); return s;
  };

  function refresh(s, g) {
    if (refreshing && refreshing.g === g && refreshing.rt === s.refresh_token) return refreshing.p;
    const p = (async () => {
      try {
        const j = await auth('token?grant_type=refresh_token', { refresh_token: s.refresh_token }, 'Sesión vencida');
        const cur = store.get();
        if (g !== gen || !cur || cur.user_id !== s.user_id) throw new CloudSessionChanged();
        return await keep(j, g, { email: s.email, expectUser: s.user_id });
      } catch (e) {
        if (g === gen && (e.status === 400 || e.status === 401)) { store.set(null); notify(); }
        throw e;
      } finally { if (refreshing?.p === p) refreshing = null; }
    })();
    refreshing = { g, rt: s.refresh_token, p };
    return p;
  }
  // Devuelve un token válido para la cuenta que estaba activa al empezar (o falla).
  async function fresh(expectUser) {
    const g = gen, s0 = store.get();
    if (!s0) throw new Error('Sin sesión');
    if (!s0.user_id) { store.set(null); notify(); throw new Error('Sin sesión'); }
    if (expectUser && s0.user_id !== expectUser) throw new CloudSessionChanged('La cuenta activa no es la esperada');
    const s = s0.expires_at - 60 < now() ? await refresh(s0, g) : s0;
    if (g !== gen || store.get()?.user_id !== s0.user_id) throw new CloudSessionChanged();
    return { g, s };
  }
  async function rest(method, path, body, prefer, expectUser) {
    const { g, s } = await fresh(expectUser);
    const r = await fetchFn(`${base}/rest/v1/${path}`, { method, headers: { apikey: anonKey, Authorization: `Bearer ${s.access_token}`, 'Content-Type': 'application/json', ...(prefer ? { Prefer: prefer } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) });
    if (!r.ok) await fail(r, 'Nube');
    const out = r.status === 204 ? null : await r.json();
    if (g !== gen || store.get()?.user_id !== s.user_id) throw new CloudSessionChanged();
    return out;
  }

  return {
    configured,
    providers: SOCIAL_LOGIN,
    session: () => { const s = store.get(); return s?.user_id ? s : null; },
    userId: () => store.get()?.user_id || null,
    onChange: f => { listeners.add(f); return () => listeners.delete(f); },
    // Email con código (en una PWA de iOS un enlace mágico abriría Safari, no la app).
    sendCode: email => auth('otp', { email, create_user: true }, 'No se pudo enviar el código'),
    verifyCode: async (email, code) => { const g = gen; return keep(await auth('verify', { type: 'email', email, token: String(code).trim() }, 'Código incorrecto o vencido'), g, { email }); },
    // Google con PKCE: el verificador y el estado quedan en este dispositivo hasta la vuelta.
    googleUrl(redirectTo) { return this.providerUrl('google',redirectTo); },
    async providerUrl(provider,redirectTo) {
      if (!['google','apple'].includes(provider) || !configured) throw new Error('Proveedor no disponible');
      const target = new URL(redirectTo);
      if (target.protocol !== 'https:' && !['localhost','127.0.0.1'].includes(target.hostname)) throw new Error('El acceso requiere HTTPS');
      const verifier = randomString(48), state = randomString(16);
      const challenge = b64url(await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));
      pkce.set({ verifier, state, at: now() });
      if (pkce.get()?.state !== state) throw new Error('Permití el almacenamiento en este navegador o usá tu correo');
      const back = `${redirectTo}${redirectTo.includes('?') ? '&' : '?'}fs=${state}`;
      return `${base}/auth/v1/authorize?provider=${provider}&redirect_to=${encodeURIComponent(back)}&code_challenge=${challenge}&code_challenge_method=s256`;
    },
    // Vuelta de Google. Devuelve la sesión, null si no hay nada que procesar, o falla si no es válida.
    async handleRedirect(href) {
      const u = new URL(String(href || ''), 'https://x.invalid/');
      const h = new URLSearchParams(u.hash.replace(/^#/, ''));
      if (h.get('access_token')) throw new Error('Inicio de sesión rechazado: falta la verificación PKCE');
      const code = u.searchParams.get('code');
      if (u.searchParams.has('error') || h.has('error')) {
        pkce.set(null); throw new Error('No se completó el acceso. Podés volver a intentarlo o usar tu correo.');
      }
      if (!code) return null;
      const p = pkce.get(); pkce.set(null);
      if (!p || !u.searchParams.get('fs') || u.searchParams.get('fs') !== p.state || now() - p.at > 900) throw new Error('Inicio de sesión rechazado: estado inválido o vencido');
      const g = gen;
      return keep(await auth('token?grant_type=pkce', { auth_code: code, code_verifier: p.verifier }, 'No se pudo completar el inicio con Google'), g);
    },
    async signOut() {
      gen++; refreshing = null;
      const s = store.get(); store.set(null); pkce.set(null); notify();
      if (s) try { await fetchFn(`${base}/auth/v1/logout`, { method: 'POST', headers: { apikey: anonKey, Authorization: `Bearer ${s.access_token}` } }); } catch {}
    },
    // Cada subida crea una versión nueva. Solo informa éxito después de releerla del servidor.
    // expectUser: la cuenta a la que pertenecen los datos locales; si la sesión no es esa, no sube.
    async upload(backup, meta, expectUser) {
      const row = { app_version: backup.app_version, schema_version: backup.schema_version, device: meta.device || null, events_count: backup.events.length, sets_count: meta.sets, photos: !!meta.photos, payload: backup };
      const [made] = await rest('POST', 'backups?select=id,created_at,events_count', row, 'return=representation', expectUser);
      const [check] = await rest('GET', `backups?id=eq.${encodeURIComponent(made.id)}&select=id,created_at,events_count`, null, null, expectUser);
      if (!check || check.events_count !== row.events_count) throw new Error('La nube no confirmó la copia');
      return check;
    },
    list: expectUser => rest('GET', 'backups?select=id,created_at,app_version,events_count,sets_count,photos,device&order=created_at.desc&limit=30', null, null, expectUser),
    async get(id, expectUser) { const [r] = await rest('GET', `backups?id=eq.${encodeURIComponent(id)}&select=payload`, null, null, expectUser); if (!r) throw new Error('Copia no encontrada'); return r.payload; },
    remove: (id, expectUser) => rest('DELETE', `backups?id=eq.${encodeURIComponent(id)}`, null, null, expectUser),
  };
}
