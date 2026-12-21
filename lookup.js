// FORZA · consulta de información para ejercicios nuevos (P-18, punto 3). Opcional y gratuita.
// Fuente: wger (https://wger.de), base de ejercicios abierta. Lectura pública sin clave; su API permite
// llamadas desde el navegador (CORS abierto en /api/). Contenido de ejercicios bajo licencias Creative Commons
// (en general CC-BY-SA 4.0): se guarda autor, licencia, URL y fecha, y la ficha queda como PROPUESTA a revisar.
// Privacidad: solo se envía el término de búsqueda (nombre del ejercicio). Nunca perfil, notas ni historial.
// Sin conexión o si wger no responde: error claro y la ficha se completa a mano.

export const WGER = 'https://wger.de';
const LANG = { es: 7, en: 2 }; // ids de idioma de wger: 2 inglés, 7 español

export function stripHtml(html) {
  return String(html || '').replace(/<\s*(br|\/p|\/li)\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/[ \t]+/g, ' ').replace(/\n\s*\n+/g, '\n').trim();
}
// Convierte una descripción libre en pasos: una oración o línea por paso, sin frases muy cortas.
export function toSteps(text) {
  return stripHtml(text).split(/\n|(?<=[.!?])\s+(?=[A-ZÁÉÍÓÚÑ¿¡])/).map(s => s.trim()).filter(s => s.length > 12).slice(0, 8);
}

export function createLookup({ base = WGER, fetchFn = (...a) => fetch(...a), timeoutMs = 8000 } = {}) {
  const get = async path => {
    const ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const t = ctl ? setTimeout(() => ctl.abort(), timeoutMs) : null;
    try {
      const r = await fetchFn(base + path, { headers: { Accept: 'application/json' }, ...(ctl ? { signal: ctl.signal } : {}) });
      if (!r.ok) throw new Error('wger respondió ' + r.status);
      return await r.json();
    } catch (e) { throw new Error(e.name === 'AbortError' ? 'wger no respondió a tiempo' : (e.message || 'Sin conexión')); }
    finally { if (t) clearTimeout(t); }
  };
  return {
    // Coincidencias por nombre. Devuelve [{ id, name, category }].
    async search(term) {
      const q = String(term || '').trim(); if (q.length < 3) return [];
      const j = await get(`/api/v2/exercise/search/?language=es,en&term=${encodeURIComponent(q)}`);
      const list = j.suggestions || j.results || [];
      return list.slice(0, 8).map(s => ({ id: s.data?.base_id ?? s.data?.id ?? s.id, name: s.value || s.data?.name || s.name, category: s.data?.category || '' })).filter(x => x.id != null && x.name);
    },
    // Ficha propuesta a partir de un ejercicio de wger. Prefiere español; si no hay, inglés (marcado).
    async proposal(id) {
      const j = await get(`/api/v2/exerciseinfo/${encodeURIComponent(id)}/`);
      const tr = j.translations || j.exercises || [];
      const pick = tr.find(t => t.language === LANG.es) || tr.find(t => t.language === LANG.en) || tr[0] || {};
      const lang = pick.language === LANG.es ? 'es' : pick.language === LANG.en ? 'en' : 'otro';
      const desc = stripHtml(pick.description);
      const steps = toSteps(pick.description);
      const notes = (pick.notes || []).map(n => stripHtml(n.comment || n)).filter(Boolean).slice(0, 4);
      // No se inventa una licencia ni un autor: si wger no los informa, queda dicho y hay que verificar.
      const author = pick.license_author || j.license_author || null;
      const license = j.license?.short_name || pick.license?.short_name || null;
      return {
        name: pick.name || '', lang,
        desc: steps.length > 1 ? steps[0] : desc.slice(0, 280),
        steps: steps.length > 1 ? steps.slice(1) : [],
        tips: notes,
        equipment: (j.equipment || []).map(e => e.name).filter(Boolean),
        muscles: (j.muscles || []).map(m => m.name_en || m.name).filter(Boolean),
        source: `${base}/exercise/${id}/view-base`,
        attribution: `${author || 'autor no indicado'} · ${license || 'licencia no indicada: verificá en wger antes de usarla'} · wger.de`,
        license, author, licenseUnknown: !license,
        fetchedAt: new Date().toISOString().slice(0, 10),
      };
    },
  };
}
