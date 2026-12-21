// FORZA · copia privada en la nube (opcional). Sin dependencias: habla con Supabase por HTTP.
// La app funciona igual sin esto: si no hay proyecto configurado, todo queda desactivado.
// La clave pública ("anon") de Supabase está pensada para el navegador: la seguridad la da
// Row Level Security (supabase/schema.sql), no ocultar la clave. Nunca va acá una clave de servicio.

export const CLOUD_CONFIG = { url: '', anonKey: '' };

const now = () => Math.floor(Date.now() / 1000);

export function createCloud({ url = CLOUD_CONFIG.url, anonKey = CLOUD_CONFIG.anonKey, fetchFn = (...a) => fetch(...a), storage } = {}) {
  const base = String(url || '').replace(/\/+$/, '');
  const configured = !!(base && anonKey);
  const KEY = 'te.cloud';
  const store = storage || { get: () => { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { return null; } }, set: v => { try { v ? localStorage.setItem(KEY, JSON.stringify(v)) : localStorage.removeItem(KEY); } catch {} } };

  const fail = async (r, what) => {
    let msg = ''; try { const j = await r.json(); msg = j.msg || j.message || j.error_description || j.error || ''; } catch {}
    const e = new Error(`${what}: ${msg || 'error ' + r.status}`); e.status = r.status; throw e;
  };
  const keep = (j, email) => {
    if (!j?.access_token || !j?.refresh_token) throw new Error('La nube no devolvió una sesión');
    const s = { access_token: j.access_token, refresh_token: j.refresh_token, expires_at: now() + (Number(j.expires_in) || 3600), user_id: j.user?.id || null, email: j.user?.email || email || null };
    store.set(s); return s;
  };
  const auth = async (path, body, what) => {
    const r = await fetchFn(`${base}/auth/v1/${path}`, { method: 'POST', headers: { apikey: anonKey, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    if (!r.ok) await fail(r, what);
    return r.status === 204 ? null : r.json().catch(() => null);
  };

  async function token() {
    let s = store.get();
    if (!s) throw new Error('Sin sesión');
    if (s.expires_at - 60 < now()) {
      const j = await auth('token?grant_type=refresh_token', { refresh_token: s.refresh_token }, 'Sesión vencida').catch(e => { if (e.status === 400 || e.status === 401) store.set(null); throw e; });
      s = keep(j, s.email);
    }
    return s.access_token;
  }
  async function rest(method, path, body, prefer) {
    const t = await token();
    const r = await fetchFn(`${base}/rest/v1/${path}`, { method, headers: { apikey: anonKey, Authorization: `Bearer ${t}`, 'Content-Type': 'application/json', ...(prefer ? { Prefer: prefer } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) });
    if (!r.ok) await fail(r, 'Nube');
    return r.status === 204 ? null : r.json();
  }

  return {
    configured,
    session: () => store.get(),
    // Email con código de 6 dígitos (en una PWA de iOS un enlace mágico abriría Safari, no la app).
    sendCode: email => auth('otp', { email, create_user: true }, 'No se pudo enviar el código'),
    verifyCode: async (email, code) => keep(await auth('verify', { type: 'email', email, token: String(code).trim() }, 'Código incorrecto o vencido'), email),
    googleUrl: redirectTo => `${base}/auth/v1/authorize?provider=google&redirect_to=${encodeURIComponent(redirectTo)}`,
    // Vuelta del inicio con Google: los tokens llegan en el fragmento (#access_token=…).
    handleRedirect(hash) {
      const h = new URLSearchParams(String(hash || '').replace(/^#/, ''));
      if (!h.get('access_token')) return null;
      return keep({ access_token: h.get('access_token'), refresh_token: h.get('refresh_token'), expires_in: h.get('expires_in'), user: null });
    },
    async signOut() {
      const s = store.get(); store.set(null);
      if (s) try { await fetchFn(`${base}/auth/v1/logout`, { method: 'POST', headers: { apikey: anonKey, Authorization: `Bearer ${s.access_token}` } }); } catch {}
    },
    // Cada subida crea una versión nueva. Solo informa éxito después de releerla del servidor.
    async upload(backup, meta) {
      const row = { app_version: backup.app_version, schema_version: backup.schema_version, device: meta.device || null, events_count: backup.events.length, sets_count: meta.sets, photos: !!meta.photos, payload: backup };
      const [made] = await rest('POST', 'backups?select=id,created_at,events_count', row, 'return=representation');
      const [check] = await rest('GET', `backups?id=eq.${encodeURIComponent(made.id)}&select=id,created_at,events_count`);
      if (!check || check.events_count !== row.events_count) throw new Error('La nube no confirmó la copia');
      return check;
    },
    list: () => rest('GET', 'backups?select=id,created_at,app_version,events_count,sets_count,photos,device&order=created_at.desc&limit=30'),
    async get(id) { const [r] = await rest('GET', `backups?id=eq.${encodeURIComponent(id)}&select=payload`); if (!r) throw new Error('Copia no encontrada'); return r.payload; },
    remove: id => rest('DELETE', `backups?id=eq.${encodeURIComponent(id)}`),
  };
}
