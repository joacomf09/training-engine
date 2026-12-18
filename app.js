// Training Engine — interfaz. La lógica vive en engine.js; acá solo se lee el estado y se emiten eventos.
import * as E from './engine.js';

export const APP_VERSION = '0.1.0';
const DB_NAME = 'training-engine', STORE = 'events';
const ROUTINE_FILE = 'routine-cayo-2026-08.json';

let db, EVENTS = [], ST = E.replay([]);
const UI = { tab: 'hoy', week: null, sheet: null, draft: null, update: null };

// ---------- utilidades ----------
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const today = () => E.ymd(new Date());
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const num = v => { if (v == null || v === '') return null; const n = parseFloat(String(v).replace(',', '.')); return Number.isFinite(n) ? n : null; };
const f = n => (n == null ? '–' : String(Math.round(n * 100) / 100).replace('.', ','));
const UNIT = { kg: 'kg', lb: 'lb/lado', placas: 'placas', pc: 'lastre kg' };
const DOW = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
const fdate = s => { if (!s) return ''; const d = E.parseYmd(s); return `${DOW[d.getDay()]} ${d.getDate()}/${d.getMonth() + 1}`; };
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('on'), 1800); }

// ---------- IndexedDB (log de eventos append-only) ----------
function openDB() {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB_NAME, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE, { keyPath: 'seq' });
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
}
const tx = (mode, fn) => new Promise((res, rej) => { const t = db.transaction(STORE, mode); const s = t.objectStore(STORE); const out = fn(s); t.oncomplete = () => res(out?.result ?? out); t.onerror = () => rej(t.error); });
const loadAll = () => tx('readonly', s => s.getAll());

async function emitMany(list) {
  let seq = EVENTS.length ? EVENTS[EVENTS.length - 1].seq : 0;
  const evs = list.map(([type, payload]) => ({ seq: ++seq, id: uid(), ts: new Date().toISOString(), type, payload, v: 1, subject_id: 'me' }));
  await tx('readwrite', s => evs.forEach(e => s.put(e)));
  EVENTS.push(...evs);
  ST = E.replay(EVENTS);
  render();
  return evs;
}
const emit = (type, payload) => emitMany([[type, payload]]);

async function replaceAll(events) {
  await tx('readwrite', s => { s.clear(); events.forEach(e => s.put(e)); });
  EVENTS = (await loadAll()).sort((a, b) => a.seq - b.seq);
  ST = E.replay(EVENTS);
}

// ---------- arranque ----------
async function boot() {
  try { db = await openDB(); } catch (e) { $('#app').innerHTML = `<div class="card">No se pudo abrir el almacenamiento del teléfono: ${esc(e.message)}</div>`; return; }
  EVENTS = (await loadAll()).sort((a, b) => a.seq - b.seq);
  if (!EVENTS.length) await emit('INIT', { settings: E.DEFAULT_SETTINGS, app_version: APP_VERSION });
  ST = E.replay(EVENTS);
  try { navigator.storage?.persist?.(); } catch {}
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
  render();
  checkUpdate();
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { checkUpdate(); keepAwake(); } });
}

// ---------- actualización ----------
const newer = (a, b) => { const pa = a.split('.').map(Number), pb = b.split('.').map(Number); for (let i = 0; i < 3; i++) { if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) > (pb[i] || 0); } return false; };
async function checkUpdate(manual) {
  try {
    const r = await fetch('version.json?t=' + Date.now(), { cache: 'no-store' });
    const v = (await r.json()).version;
    UI.update = newer(v, APP_VERSION) ? v : null;
    if (manual) toast(UI.update ? `Hay versión ${v}` : 'Estás al día');
    render();
  } catch { if (manual) toast('Sin conexión'); }
}
async function applyUpdate() {
  toast('Descargando…');
  try {
    for (const p of ['app.js', 'engine.js', 'index.html', 'sw.js', 'manifest.webmanifest', ROUTINE_FILE]) await fetch(p, { cache: 'reload' });
    location.replace(location.pathname + '?v=' + UI.update);
  } catch { toast('No se pudo actualizar'); }
}

// ---------- pantalla encendida durante la sesión ----------
let lock = null;
async function keepAwake() {
  try {
    const o = E.openSession(ST);
    if (o && !o.stale && !lock && navigator.wakeLock) { lock = await navigator.wakeLock.request('screen'); lock.addEventListener('release', () => { lock = null; }); }
  } catch {}
}

// ---------- render ----------
const ICONS = {
  hoy: '<path d="M6 9v6M18 9v6M3 11v2M21 11v2M6 12h12" stroke-width="2.4" stroke-linecap="round"/>',
  semana: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2" stroke-width="2" stroke-linecap="round"/>',
  progreso: '<path d="M3 17l6-6 4 4 8-8M15 7h6v6" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
  ajustes: '<circle cx="12" cy="12" r="3" stroke-width="2"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1" stroke-width="2" stroke-linecap="round"/>',
};
function render() {
  const views = { hoy: vHoy, semana: vSemana, progreso: vProgreso, ajustes: vAjustes };
  $('#app').innerHTML = (UI.update ? `<div class="banner"><div class="grow">Versión ${esc(UI.update)} disponible</div><button class="btn small" data-a="update">Actualizar</button></div>` : '') + views[UI.tab]();
  $('#tabs').innerHTML = [['hoy', 'Hoy'], ['semana', 'Semana'], ['progreso', 'Progreso'], ['ajustes', 'Ajustes']]
    .map(([k, l]) => `<button data-a="tab" data-v="${k}" ${UI.tab === k ? 'aria-current="page"' : ''}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor">${ICONS[k]}</svg>${l}</button>`).join('');
  if (UI.sheet) renderSheet();
}

// ---------- Hoy ----------
function lastDoneByDay() {
  const out = {};
  for (const s of Object.values(ST.sessions)) if (s.dayId && (!out[s.dayId] || s.date > out[s.dayId])) out[s.dayId] = s.date;
  return out;
}
function nextDayId(r) {
  const sessions = Object.values(ST.sessions).filter(s => s.dayId && s.routineId === r.id).sort((a, b) => (a.start < b.start ? 1 : -1));
  if (!sessions.length) return r.days[0].id;
  const i = r.days.findIndex(d => d.id === sessions[0].dayId);
  return r.days[(i + 1) % r.days.length].id;
}
function vHoy() {
  const r = E.routine(ST);
  const open = E.openSession(ST);
  if (open && !open.stale) return vSession(open, r);
  let h = `<h1>Hoy</h1>`;
  if (open?.stale) h += `<div class="card"><h3>Quedó una sesión abierta del ${fdate(open.date)}</h3><div class="row"><button class="btn" data-a="endStale">Cerrarla</button><button class="btn ghost" data-a="resume">Seguir en ella</button></div></div>`;
  if (!r) {
    return h + `<div class="card"><h3>Todavía no hay rutina</h3><p class="sub">Cargá la de Cayo de agosto 2026 o importá un archivo de rutina.</p>
      <button class="btn primary block" data-a="loadCayo">Cargar rutina de Cayo (ago 2026)</button>
      <button class="btn block" style="margin-top:8px" data-a="pasteSheet">Pegar rutina o respaldo</button></div>` + swimCard();
  }
  const last = lastDoneByDay(), nx = nextDayId(r);
  h += `<p class="sub">${esc(r.name)} · tocá el día que vas a hacer</p><div class="days">` +
    r.days.map((d, i) => `<button class="day ${d.id === nx ? 'next' : ''}" data-a="start" data-v="${d.id}"><span class="tiny">Día ${i + 1}${d.id === nx ? ' · toca hoy' : ''}</span><b>${esc(d.name)}</b><span class="tiny">${last[d.id] ? 'Último: ' + fdate(last[d.id]) : 'Sin hacer'}</span></button>`).join('') +
    `</div><button class="btn block ghost" style="margin-top:8px" data-a="start" data-v="">Sesión libre</button>`;
  h += swimCard() + backupNudge();
  return h;
}
function swimCard() {
  const w = E.swimWeek(ST, E.weekStart(today()));
  return `<div class="card row"><div class="grow"><h3>Natación</h3><div class="sub">${w.count} esta semana · ${w.minutes} min · carga ${w.load}</div></div><button class="btn" data-a="swimSheet">+ Nado</button></div>`;
}
function backupNudge() {
  if (!ST.sets.length) return '';
  const days = ST.lastBackup ? (Date.now() - new Date(ST.lastBackup)) / 864e5 : Infinity;
  if (days < 7) return '';
  return `<div class="note">${ST.lastBackup ? `Último respaldo hace ${Math.floor(days)} días.` : 'Todavía no hiciste ningún respaldo.'} Si borrás el ícono sin respaldar, se pierde todo. <button class="btn small" data-a="export">Respaldar ahora</button></div>`;
}

function sessionItems(open, r) {
  const day = r?.days.find(d => d.id === open.dayId);
  const items = (day?.items || []).map((it, i) => ({ ...it, slot: 'i' + i }));
  const sets = E.sessionSets(ST, open.id);
  const extra = [...new Set(sets.filter(s => s.slot?.startsWith('x')).map(s => s.slot))].map(slot => ({ ex: sets.find(s => s.slot === slot).exId, slot, free: true }));
  return { day, items: [...items, ...extra], sets };
}
function vSession(open, r) {
  const { day, items, sets } = sessionItems(open, r);
  const mins = Math.round((Date.now() - new Date(open.start)) / 6e4);
  let h = `<div class="row between"><h1>${esc(day ? day.name : 'Sesión libre')}</h1><span class="pill">${mins} min</span></div>`;
  h += `<p class="sub">${fdate(open.date)} · ${sets.filter(s => E.isHard(s, ST.settings)).length} series duras</p><div class="list">`;
  for (const it of items) {
    const done = sets.filter(s => s.slot === it.slot);
    const exId = done.at(-1)?.exId || it.ex;
    const ex = E.exInfo(ST, exId);
    const work = done.filter(s => !s.warmup).length;
    const target = it.sets || 0;
    const sug = it.free ? null : E.suggestion(ST, exId, it, { excludeSession: open.id });
    const presc = it.free ? 'Agregado' : `${it.sets} × ${it.amrap ? 'al fallo' : it.lo === it.hi ? it.lo : `${it.lo}–${it.hi}`}${it.warm ? ' · calentamiento' : ` · RIR ${it.rir}`}${it.drop ? (it.drop === 2 ? ' · doble drop' : ' · drop') : ''}`;
    const sugTxt = sug && sug.load != null && !it.warm ? ` · hoy ${f(sug.load)} × ${sug.reps}` : '';
    const count = it.warm ? done.length : work;
    const cls = it.warm ? 'warm' : count >= target && target ? 'done' : '';
    h += `<button class="item ${cls}" data-a="openEx" data-v="${it.slot}"><div class="grow"><div class="name">${esc(ex.name)}</div><div class="sub">${esc(presc)}${esc(sugTxt)}</div></div><span class="pill ${count >= target && target ? 'ok' : ''}">${count}/${target || '·'}</span></button>`;
  }
  h += `</div><div class="field" style="margin-top:12px"><select data-a="addEx"><option value="">+ Agregar otro ejercicio…</option>${exOptions()}</select></div>
  <button class="btn primary block" style="margin-top:8px" data-a="endSheet">Terminar sesión</button>
  <button class="btn ghost block danger" style="margin-top:6px" data-a="discard">Descartar sesión</button>`;
  return h;
}
function exOptions(sel) {
  return E.allExercises(ST).sort((a, b) => a.name.localeCompare(b.name, 'es')).map(x => `<option value="${x.id}" ${x.id === sel ? 'selected' : ''}>${esc(x.name)}</option>`).join('');
}

// ---------- hoja de registro de series ----------
function findItem(slot) {
  const open = E.openSession(ST); if (!open) return null;
  const { items } = sessionItems(open, E.routine(ST));
  return { open, it: items.find(i => i.slot === slot) || { slot, ex: null, free: true } };
}
function initDraft(slot, exId) {
  const { open, it } = findItem(slot);
  const done = E.sessionSets(ST, open.id).filter(s => s.slot === slot);
  exId = exId || done.at(-1)?.exId || it.ex;
  const lastSet = done.filter(s => s.exId === exId).at(-1);
  const sug = E.suggestion(ST, exId, it, { excludeSession: open.id });
  UI.draft = lastSet
    ? { slot, exId, load: lastSet.load, reps: lastSet.reps, rir: lastSet.rir, warmup: lastSet.warmup, drops: [], pain: null }
    : { slot, exId, load: sug.load ?? 0, reps: sug.reps ?? it.lo ?? 10, rir: sug.rir ?? it.rir ?? 1, warmup: !!it.warm, drops: [], pain: null };
}
function lastExposureText(exId) {
  const x = E.exposures(ST, exId).filter(x => x.sessionId !== E.openSession(ST)?.id).at(-1);
  if (!x) return null;
  return `${fdate(x.date)}: ` + x.sets.map(s => `${f(s.load)}×${s.reps}${s.rir != null ? ' R' + s.rir : ''}${s.drops?.length ? '+' + s.drops.length + 'd' : ''}`).join(' · ');
}
function sheetLog() {
  const d = UI.draft; const { open, it } = findItem(d.slot);
  const ex = E.exInfo(ST, d.exId);
  const done = E.sessionSets(ST, open.id).filter(s => s.slot === d.slot);
  const sug = E.suggestion(ST, d.exId, it, { excludeSession: open.id });
  const lastTxt = lastExposureText(d.exId);
  const presc = it.free ? '' : `${it.sets} × ${it.amrap ? 'al fallo' : it.lo === it.hi ? it.lo : `${it.lo}–${it.hi}`} · RIR objetivo ${it.rir}${it.drop ? (it.drop === 2 ? ' · doble drop' : ' · drop') : ''}`;
  const rirs = [0, 1, 2, 3, 4];
  return `<div class="row between"><select class="exsel grow" data-a="swapEx">${exOptions(d.exId)}</select><button class="btn small ghost" data-a="close">Cerrar</button></div>
  ${presc ? `<div class="sub">${esc(presc)}</div>` : ''}${it.note ? `<div class="tiny">${esc(it.note)}</div>` : ''}
  ${lastTxt ? `<div class="note"><b>Última vez</b> ${esc(lastTxt)}<br>${esc(sug.why)}</div>` : `<div class="note">${esc(sug.why)}</div>`}
  <div class="lbl"><span>Carga (${UNIT[ex.unit] || ex.unit})</span><select data-a="unit" style="border:0;background:none;color:var(--sub);font-size:13px">${Object.entries(UNIT).map(([k, l]) => `<option value="${k}" ${k === ex.unit ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
  <div class="stepper"><button data-a="step" data-f="load" data-v="-1">−</button><input data-f="load" inputmode="decimal" value="${f(d.load)}"><button data-a="step" data-f="load" data-v="1">+</button></div>
  <div class="lbl"><span>Repeticiones</span></div>
  <div class="stepper"><button data-a="step" data-f="reps" data-v="-1">−</button><input data-f="reps" inputmode="numeric" value="${d.reps ?? ''}"><button data-a="step" data-f="reps" data-v="1">+</button></div>
  <div class="lbl"><span>Repeticiones en reserva (RIR)</span><span>0 = fallo</span></div>
  <div class="chips rir">${rirs.map(r => `<button class="chip" data-a="rir" data-v="${r}" aria-pressed="${d.rir === r}">${r === 4 ? '4+' : r}</button>`).join('')}</div>
  <div class="chips" style="margin-top:10px">
    <button class="chip" data-a="toggleWarm" aria-pressed="${!!d.warmup}">Calentamiento</button>
    <button class="chip" data-a="addDrop">+ Drop</button>
    <button class="chip" data-a="pain" data-v="rodilla" aria-pressed="${d.pain === 'rodilla'}">Molestia rodilla</button>
    <button class="chip" data-a="pain" data-v="hombro" aria-pressed="${d.pain === 'hombro'}">Molestia hombro</button>
  </div>
  ${d.drops.map((dr, i) => `<div class="droprow"><span class="sub">Drop ${i + 1}</span><input data-f="drop" data-i="${i}" data-k="load" inputmode="decimal" value="${f(dr.load)}" aria-label="Carga del drop ${i + 1}"><input data-f="drop" data-i="${i}" data-k="reps" inputmode="numeric" value="${dr.reps ?? ''}" placeholder="reps" aria-label="Repeticiones del drop ${i + 1}"></div>`).join('')}
  ${done.length ? `<ul class="sets">${done.map((s, i) => `<li><b>${i + 1}</b> ${esc(E.exInfo(ST, s.exId).name !== ex.name ? E.exInfo(ST, s.exId).name + ': ' : '')}${f(s.load)} × ${s.reps} ${s.rir != null ? `· RIR ${s.rir === 4 ? '4+' : s.rir}` : ''}${s.warmup ? ' · calent.' : ''}${s.drops?.length ? ' · ' + s.drops.map(x => `${f(x.load)}×${x.reps}`).join(' → ') : ''}${s.pain ? ' · ⚠ ' + s.pain : ''}<button class="x" data-a="delSet" data-v="${s.id}" aria-label="Borrar serie">✕</button></li>`).join('')}</ul>` : ''}
  <div class="save"><button class="btn primary block" data-a="saveSet">Guardar serie ${done.length + 1}</button></div>`;
}
function readDraftInputs() {
  const d = UI.draft; if (!d) return;
  document.querySelectorAll('#sheet [data-f]').forEach(el => {
    if (el.tagName !== 'INPUT') return;
    const k = el.dataset.f;
    if (k === 'load') d.load = num(el.value) ?? 0;
    else if (k === 'reps') d.reps = num(el.value);
    else if (k === 'drop') { const dr = d.drops[+el.dataset.i]; if (dr) dr[el.dataset.k] = num(el.value); }
  });
}

// ---------- otras hojas ----------
function sheetSwim() {
  const s = UI.draft;
  return `<div class="row between"><h2 style="margin:0">Natación</h2><button class="btn small ghost" data-a="close">Cerrar</button></div>
  <div class="grid2"><label class="field"><span class="tiny">Fecha</span><input type="date" data-s="date" value="${s.date}"></label><label class="field"><span class="tiny">Minutos</span><input data-s="minutes" inputmode="numeric" value="${s.minutes ?? ''}"></label></div>
  <label class="field"><span class="tiny">Metros (opcional)</span><input data-s="meters" inputmode="numeric" value="${s.meters ?? ''}"></label>
  <div class="lbl"><span>Qué tan dura fue (1 = muy suave, 10 = máximo)</span></div>
  <div class="chips">${[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(n => `<button class="chip" data-a="swimRpe" data-v="${n}" aria-pressed="${s.rpe === n}">${n}</button>`).join('')}</div>
  <div class="save"><button class="btn primary block" data-a="saveSwim">Guardar nado</button></div>`;
}
function sheetBody() {
  const s = UI.draft;
  return `<div class="row between"><h2 style="margin:0">InBody</h2><button class="btn small ghost" data-a="close">Cerrar</button></div>
  <div class="grid2"><label class="field"><span class="tiny">Fecha</span><input type="date" data-s="date" value="${s.date}"></label><label class="field"><span class="tiny">Peso (kg)</span><input data-s="weight" inputmode="decimal"></label>
  <label class="field"><span class="tiny">Músculo esquelético (kg)</span><input data-s="smm" inputmode="decimal"></label><label class="field"><span class="tiny">Grasa (kg)</span><input data-s="fat" inputmode="decimal"></label></div>
  <label class="row" style="min-height:48px"><input type="checkbox" data-s="standard" ${s.standard ? 'checked' : ''} style="width:24px;height:24px"> <span>Condiciones estándar: en ayunas, a la mañana, sin entrenar antes</span></label>
  <p class="tiny">Solo las mediciones estándar se van a usar para el veredicto de volumen (10–12 semanas). La bioimpedancia varía ~0,5 kg de un día a otro.</p>
  <div class="save"><button class="btn primary block" data-a="saveBody">Guardar medición</button></div>`;
}
function sheetEnd() {
  return `<div class="row between"><h2 style="margin:0">Terminar sesión</h2><button class="btn small ghost" data-a="close">Cerrar</button></div>
  <label class="field"><span class="tiny">Nota (opcional): sueño, energía, molestias…</span><textarea data-s="note"></textarea></label>
  <button class="btn primary block" data-a="endSession" data-v="backup">Terminar y respaldar</button>
  <button class="btn block" style="margin-top:8px" data-a="endSession">Terminar sin respaldar</button>`;
}
function sheetHistory() {
  const exId = UI.draft.exId; const ex = E.exInfo(ST, exId);
  const xs = E.exposures(ST, exId).reverse();
  return `<div class="row between"><h2 style="margin:0">${esc(ex.name)}</h2><button class="btn small ghost" data-a="close">Cerrar</button></div>
  <p class="sub">Unidad: ${UNIT[ex.unit] || ex.unit}. e1RM = estimación de Epley con reps + RIR (fiable hasta 12).</p>
  <table><tr><th>Fecha</th><th>Series</th><th>e1RM</th></tr>${xs.map(x => `<tr><td>${fdate(x.date)}</td><td class="num">${x.sets.map(s => `${f(s.load)}×${s.reps}${s.rir != null ? ' R' + s.rir : ''}`).join('<br>')}</td><td class="num">${f(x.score)}</td></tr>`).join('')}</table>`;
}
function sheetConfirmImport() {
  return `<h2 style="margin-top:0">¿Reemplazar todo?</h2><p>El respaldo tiene ${UI.draft.events.length} eventos. Esto reemplaza <b>todos</b> los datos de este teléfono (hoy hay ${EVENTS.length}).</p>
  <button class="btn primary block" data-a="doImport">Reemplazar por el respaldo</button><button class="btn block" style="margin-top:8px" data-a="close">Cancelar</button>`;
}
function renderSheet() {
  const el = $('#sheet');
  if (!UI.sheet) { el.className = ''; el.innerHTML = ''; return; }
  const body = { log: sheetLog, swim: sheetSwim, body: sheetBody, end: sheetEnd, hist: sheetHistory, confirmImport: sheetConfirmImport, paste: sheetPaste }[UI.sheet]();
  const keep = el.querySelector('.panel')?.scrollTop || 0;
  el.className = 'open';
  el.innerHTML = `<div class="scrim" data-a="close"></div><div class="panel" role="dialog" aria-modal="true"><div class="grip"></div>${body}</div>`;
  el.querySelector('.panel').scrollTop = keep;
}
function openSheet(kind, draft) { UI.sheet = kind; if (draft) UI.draft = draft; renderSheet(); }
function closeSheet() { UI.sheet = null; UI.draft = null; renderSheet(); }

// ---------- Semana ----------
function vSemana() {
  const ws = UI.week || E.weekStart(today());
  const w = E.weekSets(ST, ws), sw = E.swimWeek(ST, ws), S = ST.settings;
  const sessions = Object.values(ST.sessions).filter(s => s.date >= ws && s.date < w.we).length;
  const max = Math.max(S.rangeHigh + 4, ...Object.values(w.frac));
  const color = { bajo: 'var(--low)', limite: 'var(--warn)', ok: 'var(--ok)', alto: 'var(--bad)' };
  const label = { bajo: 'bajo', limite: 'límite', ok: 'en rango', alto: 'alto' };
  let h = `<div class="row between"><h1>Semana</h1><div class="row"><button class="btn small" data-a="week" data-v="-7">‹</button><button class="btn small" data-a="week" data-v="7">›</button></div></div>
  <p class="sub">${fdate(ws)} → ${fdate(E.addDays(ws, 6))} · ${sessions} sesiones · ${w.hardTotal} series duras · natación ${sw.count} (${sw.minutes} min, carga ${sw.load})</p>
  <div class="card">`;
  for (const [m, name] of E.MUSCLES) {
    const n = w.frac[m], st = E.volumeStatus(n, S);
    h += `<div class="m-row"><div><div class="name" style="font-size:14px">${name}</div><div class="tiny">${w.direct[m]} directas · ${w.freq[m]}×</div></div>
      <div class="bar"><i style="width:${Math.min(100, (n / max) * 100)}%;background:${color[st]}"></i><span class="mark" style="left:${(S.rangeWork / max) * 100}%"></span><span class="mark" style="left:${(S.rangeHigh / max) * 100}%"></span></div>
      <div class="num" style="text-align:right"><b>${f(n)}</b><div class="tiny">${label[st]}</div></div></div>`;
  }
  h += `</div><p class="tiny">Series duras (RIR ≤ ${S.hardRir}, sin calentamientos), con indirectas a ${f(S.indirect)}. Rango de trabajo ${S.rangeWork}–${S.rangeHigh} por semana (marcas de la barra). Es una guía, no un umbral exacto.</p>`;
  const stl = E.stalls(ST);
  if (stl.length) h += `<h2>Estancados</h2><div class="card">${stl.map(x => `<div class="row between" style="min-height:40px"><span>${esc(E.exInfo(ST, x.exId).name)}</span><span class="pill bad">${x.n} sesiones</span></div>`).join('')}<p class="tiny">Las últimas 3 sesiones no superaron tu mejor marca anterior. Punto para hablar con Cayo.</p></div>`;
  return h;
}

// ---------- Progreso ----------
function spark(points) {
  const p = points.filter(x => x != null); if (p.length < 2) return '';
  const min = Math.min(...p), max = Math.max(...p), W = 84, H = 28, r = max - min || 1;
  const d = p.map((v, i) => `${(i / (p.length - 1)) * (W - 4) + 2},${H - 2 - ((v - min) / r) * (H - 4)}`).join(' ');
  return `<svg class="spark" viewBox="0 0 ${W} ${H}"><polyline points="${d}" fill="none" stroke="var(--accent)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
}
function vProgreso() {
  const list = E.progressSummary(ST);
  let h = `<h1>Progreso</h1>`;
  if (!list.length) return h + `<div class="card sub">Cuando registres series, acá vas a ver cada ejercicio con su evolución.</div>`;
  h += `<p class="sub">Mejor e1RM estimado por sesión. Tocá un ejercicio para ver el detalle.</p><div class="list">`;
  for (const x of list) {
    h += `<button class="item" data-a="hist" data-v="${x.exId}"><div class="grow"><div class="name">${esc(x.name)}</div><div class="sub">${x.n} sesiones · último ${fdate(x.lastDate)} · ${f(x.last)}${x.change != null && x.n > 1 ? ` · ${x.change >= 0 ? '+' : ''}${f(x.change)} %` : ''}</div></div>${spark(x.points)}${x.stalled ? '<span class="pill bad">estancado</span>' : ''}</button>`;
  }
  return h + '</div>';
}

// ---------- Ajustes ----------
function vAjustes() {
  const r = E.routine(ST), S = ST.settings;
  const lastW = ST.weights.at(-1);
  let h = `<h1>Ajustes</h1>`;
  h += `<div class="card"><h3>Rutina</h3>${r ? `<p class="sub">${esc(r.name)} · ${r.author === 'cayo' ? 'de Cayo' : r.author === 'propia' ? 'propia' : esc(r.author || '')} · ${r.days.length} días</p>${r.note ? `<p class="tiny">${esc(r.note)}</p>` : ''}` : '<p class="sub">Sin rutina cargada.</p>'}
    <div class="row wrap">${!ST.routines['cayo-2026-08'] ? '<button class="btn small" data-a="loadCayo">Cargar Cayo ago 2026</button>' : ''}<button class="btn small" data-a="pasteSheet">Pegar rutina o respaldo</button><label class="btn small" style="display:inline-flex;align-items:center">Importar rutina<input type="file" accept="application/json,.json" data-a="importRoutine" hidden></label></div></div>`;
  h += `<div class="card"><h3>Fase y peso</h3><p class="tiny">Hasta conectar con NutriciOS, se cargan a mano.</p>
    <div class="grid2"><label class="field"><span class="tiny">Fase</span><select data-a="phase">${['', 'volumen', 'mantenimiento', 'definición'].map(p => `<option value="${p}" ${S.phase === p || (!S.phase && !p) ? 'selected' : ''}>${p || '—'}</option>`).join('')}</select></label>
    <label class="field"><span class="tiny">Desde</span><input type="date" data-a="phaseFrom" value="${S.phaseFrom || ''}"></label></div>
    <div class="row"><label class="field grow"><span class="tiny">Peso de hoy (kg)${lastW ? ` · último ${f(lastW.kg)} el ${fdate(lastW.date)}` : ''}</span><input id="wkg" inputmode="decimal"></label><button class="btn" data-a="saveWeight" style="margin-top:18px">Guardar</button></div></div>`;
  h += `<div class="card"><div class="row between"><h3>InBody</h3><button class="btn small" data-a="bodySheet">+ Medición</button></div>${ST.bodies.length ? `<table><tr><th>Fecha</th><th>Peso</th><th>Músculo</th><th>Grasa</th><th></th></tr>${ST.bodies.slice().reverse().map(b => `<tr><td>${fdate(b.date)}${b.standard ? '' : ' <span class="tiny">(no estándar)</span>'}</td><td>${f(b.weight)}</td><td>${f(b.smm)}</td><td>${f(b.fat)}</td><td><button class="btn small ghost" data-a="del" data-v="${b.id}">✕</button></td></tr>`).join('')}</table>` : '<p class="sub">Sin mediciones. Conviene una de base en la primera semana, en condiciones estándar.</p>'}</div>`;
  h += `<div class="card"><div class="row between"><h3>Natación</h3><button class="btn small" data-a="swimSheet">+ Nado</button></div>${ST.swims.length ? `<table>${ST.swims.slice(-8).reverse().map(x => `<tr><td>${fdate(x.date)}</td><td>${x.minutes} min</td><td>esfuerzo ${x.rpe}</td><td>${x.meters ? x.meters + ' m' : ''}</td><td><button class="btn small ghost" data-a="del" data-v="${x.id}">✕</button></td></tr>`).join('')}</table>` : '<p class="sub">Sin registros.</p>'}</div>`;
  h += `<div class="card"><h3>Rangos de volumen (series por semana)</h3><div class="grid3">
    <label class="field"><span class="tiny">Bajo por debajo de</span><input data-a="range" data-v="rangeLow" inputmode="numeric" value="${S.rangeLow}"></label>
    <label class="field"><span class="tiny">Trabajo desde</span><input data-a="range" data-v="rangeWork" inputmode="numeric" value="${S.rangeWork}"></label>
    <label class="field"><span class="tiny">Alto por encima de</span><input data-a="range" data-v="rangeHigh" inputmode="numeric" value="${S.rangeHigh}"></label></div></div>`;
  h += `<div class="card"><h3>Respaldo</h3><p class="sub">${ST.lastBackup ? 'Último: ' + new Date(ST.lastBackup).toLocaleString('es-ES') : 'Nunca respaldado.'} Borrar el ícono de la pantalla de inicio borra todos los datos.</p>
    <div class="row wrap"><button class="btn small" data-a="export">Exportar</button><label class="btn small" style="display:inline-flex;align-items:center">Importar<input type="file" accept="application/json,.json" data-a="importBackup" hidden></label><button class="btn small" data-a="copyBackup">Copiar respaldo</button><button class="btn small" data-a="copyAI">Copiar para IA</button></div></div>`;
  h += `<div class="card"><h3>Versión ${APP_VERSION}</h3><p class="tiny">${ST.eventCount} eventos guardados en este teléfono.</p><button class="btn small" data-a="checkUpdate">Buscar actualización</button></div>`;
  return h;
}

// ---------- acciones ----------
async function loadCayo() {
  try {
    const r = await (await fetch(ROUTINE_FILE, { cache: 'no-cache' })).json();
    await emit('ROUTINE_VERSION', { ...r, effectiveFrom: today() });
    toast('Rutina cargada');
  } catch { openSheet('paste', { text: '' }); toast('Esta versión no trae la rutina: pegala'); }
}
function sheetPaste() {
  return `<div class="row between"><h2 style="margin:0">Pegar rutina</h2><button class="btn small ghost" data-a="close">Cerrar</button></div>
  <p class="sub">Copiá el archivo de rutina (JSON) del proyecto en Claude y pegalo acá.</p>
  <label class="field"><textarea data-s="text" style="min-height:220px;font-family:ui-monospace,monospace;font-size:13px" placeholder='{"id": "...", "days": [...]}'></textarea></label>
  <div class="save"><button class="btn primary block" data-a="savePaste">Cargar rutina</button></div>`;
}
async function exportBackup() {
  const text = JSON.stringify(E.makeBackup(EVENTS, APP_VERSION));
  const name = `training-engine-${today()}.json`;
  try {
    const file = new File([text], name, { type: 'application/json' });
    if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], title: name }); }
    else { const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = name; document.body.appendChild(a); a.click(); a.remove(); }
    await emit('BACKUP', { events: EVENTS.length });
    toast('Respaldo listo');
  } catch (e) { if (e.name !== 'AbortError') toast('No se pudo exportar: usá Copiar respaldo'); }
}
const readFile = input => new Promise((res, rej) => { const fl = input.files?.[0]; if (!fl) return rej(new Error('sin archivo')); const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsText(fl); });

const A = {
  tab: el => { UI.tab = el.dataset.v; window.scrollTo(0, 0); render(); },
  update: () => applyUpdate(),
  checkUpdate: () => checkUpdate(true),
  loadCayo,
  start: async el => {
    const r = E.routine(ST);
    await emit('SESSION_START', { id: 'S' + uid(), date: today(), dayId: el.dataset.v || null, routineId: el.dataset.v ? r?.id : null });
    keepAwake(); window.scrollTo(0, 0);
  },
  endStale: () => { const o = E.openSession(ST); if (o) emit('SESSION_END', { id: o.id, note: 'Cerrada después' }); },
  resume: async () => { const o = E.openSession(ST); if (o) { await emit('SESSION_END', { id: o.id }); await emit('SESSION_START', { id: 'S' + uid(), date: o.date, dayId: o.dayId, routineId: o.routineId }); } },
  openEx: el => { initDraft(el.dataset.v); openSheet('log'); },
  addEx: el => { if (!el.value) return; const slot = 'x' + uid(); const exId = el.value; el.value = ''; UI.draft = null; const { open } = findItem(slot); if (!open) return; UI.draft = { slot, exId, load: E.suggestion(ST, exId, {}, { excludeSession: open.id }).load ?? 0, reps: 10, rir: 1, warmup: false, drops: [], pain: null }; openSheet('log'); },
  swapEx: el => { readDraftInputs(); initDraft(UI.draft.slot, el.value); renderSheet(); },
  unit: async el => { readDraftInputs(); await emit('EX_PREF', { exId: UI.draft.exId, unit: el.value }); },
  step: el => {
    readDraftInputs(); const d = UI.draft, k = el.dataset.f, dir = +el.dataset.v;
    if (k === 'load') { const inc = E.exInfo(ST, d.exId).inc || 1; d.load = Math.max(0, E.roundTo((d.load || 0) + dir * inc, inc)); }
    else d.reps = Math.max(0, (d.reps || 0) + dir);
    renderSheet();
  },
  rir: el => { readDraftInputs(); UI.draft.rir = +el.dataset.v; renderSheet(); },
  toggleWarm: () => { readDraftInputs(); UI.draft.warmup = !UI.draft.warmup; renderSheet(); },
  addDrop: () => { readDraftInputs(); const d = UI.draft; const prev = d.drops.at(-1)?.load ?? d.load; d.drops.push({ load: E.roundTo(prev * 0.75, E.exInfo(ST, d.exId).inc || 1), reps: null }); renderSheet(); },
  pain: el => { readDraftInputs(); UI.draft.pain = UI.draft.pain === el.dataset.v ? null : el.dataset.v; renderSheet(); },
  saveSet: async () => {
    readDraftInputs(); const d = UI.draft; const open = E.openSession(ST);
    if (!open) return closeSheet();
    if (!(d.reps > 0)) return toast('Faltan las repeticiones');
    const drops = d.drops.filter(x => x.load != null && x.reps > 0);
    await emit('SET', { id: 'T' + uid(), sessionId: open.id, date: open.date, slot: d.slot, exId: d.exId, load: d.load ?? 0, reps: d.reps, rir: d.rir, warmup: !!d.warmup, drops, pain: d.pain });
    d.drops = []; d.pain = null;
    toast('Serie guardada'); renderSheet();
  },
  delSet: el => emit('DEL', { id: el.dataset.v }),
  del: el => emit('DEL', { id: el.dataset.v }),
  close: () => closeSheet(),
  endSheet: () => openSheet('end', {}),
  endSession: async el => {
    const note = $('#sheet [data-s=note]')?.value || '';
    const o = E.openSession(ST); closeSheet();
    if (o) await emit('SESSION_END', { id: o.id, note });
    if (lock) { lock.release().catch(() => {}); lock = null; }
    if (el.dataset.v === 'backup') exportBackup();
  },
  discard: async el => { if (!armed(el, 'Tocá otra vez para descartar')) return; const o = E.openSession(ST); if (o) await emit('DEL', { id: o.id }); },
  swimSheet: () => openSheet('swim', { date: today(), minutes: null, meters: null, rpe: null }),
  swimRpe: el => { readSheetFields(); UI.draft.rpe = +el.dataset.v; renderSheet(); },
  saveSwim: async () => {
    readSheetFields(); const s = UI.draft;
    if (!(s.minutes > 0) || !s.rpe) return toast('Faltan minutos o esfuerzo');
    closeSheet(); await emit('SWIM', { id: 'W' + uid(), date: s.date, minutes: s.minutes, rpe: s.rpe, meters: s.meters }); toast('Nado guardado');
  },
  bodySheet: () => openSheet('body', { date: today(), standard: true }),
  saveBody: async () => {
    readSheetFields(); const s = UI.draft;
    if (s.smm == null && s.weight == null) return toast('Cargá al menos peso o músculo');
    closeSheet(); await emit('BODY', { id: 'B' + uid(), date: s.date, weight: s.weight, smm: s.smm, fat: s.fat, standard: !!s.standard }); toast('Medición guardada');
  },
  saveWeight: async () => { const kg = num($('#wkg')?.value); if (!(kg > 0)) return toast('Peso inválido'); await emit('WEIGHT', { id: 'P' + uid(), date: today(), kg }); toast('Peso guardado'); },
  phase: el => emit('SETTINGS', { phase: el.value || null, phaseFrom: ST.settings.phaseFrom || today() }),
  phaseFrom: el => emit('SETTINGS', { phaseFrom: el.value || null }),
  range: el => { const n = num(el.value); if (n != null) emit('SETTINGS', { [el.dataset.v]: n }); },
  week: el => { UI.week = E.addDays(UI.week || E.weekStart(today()), +el.dataset.v); render(); },
  hist: el => openSheet('hist', { exId: el.dataset.v }),
  export: () => exportBackup(),
  copyAI: async () => { try { await navigator.clipboard.writeText(E.exportForAI(ST, today())); toast('Copiado: pegalo en Claude'); } catch { toast('No se pudo copiar'); } },
  importBackup: async el => {
    try {
      const events = E.parseBackup(await readFile(el));
      openSheet('confirmImport', { events });
    } catch (e) { toast(e.message || 'Archivo inválido'); } finally { el.value = ''; }
  },
  pasteSheet: () => openSheet('paste', { text: '' }),
  savePaste: async () => {
    const txt = $('#sheet [data-s=text]')?.value || '';
    try {
      const j = JSON.parse(txt);
      if (j.app === 'training-engine') { const events = E.parseBackup(txt); return openSheet('confirmImport', { events }); }
      if (!j.id || !Array.isArray(j.days)) throw new Error('No es una rutina');
      closeSheet(); await emit('ROUTINE_VERSION', { ...j, effectiveFrom: today() }); toast('Rutina cargada');
    } catch (e) { toast(e.message?.startsWith('No ') ? e.message : 'El texto no es JSON válido'); }
  },
  doImport: async () => { const ev = UI.draft?.events; closeSheet(); if (!ev) return; await replaceAll(ev); render(); toast('Respaldo importado'); },
  copyBackup: async () => { try { await navigator.clipboard.writeText(JSON.stringify(E.makeBackup(EVENTS, APP_VERSION))); await emit('BACKUP', { events: EVENTS.length, via: 'portapapeles' }); toast('Respaldo copiado: pegalo en Notas o Archivos'); } catch { toast('No se pudo copiar'); } },
  importRoutine: async el => {
    try {
      const r = JSON.parse(await readFile(el));
      if (!r.id || !Array.isArray(r.days)) throw new Error('No es un archivo de rutina');
      await emit('ROUTINE_VERSION', { ...r, effectiveFrom: today() }); toast('Rutina importada');
    } catch (e) { toast(e.message || 'Archivo inválido'); } finally { el.value = ''; }
  },
};
function armed(el, msg) {
  if (el.dataset.armed) return true;
  const txt = el.textContent; el.dataset.armed = '1'; el.textContent = msg;
  setTimeout(() => { if (el.isConnected) { delete el.dataset.armed; el.textContent = txt; } }, 3000);
  return false;
}
function readSheetFields() {
  const s = UI.draft; if (!s) return;
  document.querySelectorAll('#sheet [data-s]').forEach(el => {
    const k = el.dataset.s;
    if (el.type === 'checkbox') s[k] = el.checked;
    else if (el.type === 'date' || el.tagName === 'TEXTAREA') s[k] = el.value;
    else s[k] = num(el.value);
  });
}

document.addEventListener('click', e => {
  const el = e.target.closest('[data-a]');
  if (!el || el.tagName === 'SELECT' || (el.tagName === 'INPUT')) return;
  const fn = A[el.dataset.a]; if (fn) { e.preventDefault(); fn(el); }
});
document.addEventListener('change', e => {
  const el = e.target.closest('select[data-a], input[data-a]');
  if (!el) return; const fn = A[el.dataset.a]; if (fn) fn(el);
});

boot();
