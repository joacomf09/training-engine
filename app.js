// Training Engine — interfaz. La lógica vive en engine.js; acá se lee el estado y se emiten eventos.
import * as E from './engine.js';
import { lineChart, barChart, spark } from './charts.js';
import { bodyMap } from './body.js';

export const APP_VERSION = '0.4.0';
const DB_NAME = 'training-engine', STORE = 'events';

let db, EVENTS = [], ST = E.replay([]);
const UI = { tab: 'hoy', week: null, sheet: null, draft: null, update: null, muscle: 'espalda', pick: [], overview: false };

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
const fshort = s => { const d = E.parseYmd(s); return `${d.getDate()}/${d.getMonth() + 1}`; };
const mmss = s => `${Math.floor(Math.abs(s) / 60)}:${String(Math.abs(s) % 60).padStart(2, '0')}`;
const techUrl = name => `https://www.youtube.com/results?search_query=${encodeURIComponent(name + ' técnica gimnasio')}`;
const PR_LABEL = { peso: 'peso', e1RM: 'e1RM', reps: 'repeticiones', volumen: 'volumen de serie' };
function toast(msg, kind = '') { const t = $('#toast'); t.textContent = msg; t.className = 'toast on ' + kind; clearTimeout(toast.t); toast.t = setTimeout(() => { t.className = 'toast ' + kind; }, kind === 'pr' ? 3200 : 1900); }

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
async function emitMany(list, opts = {}) {
  let seq = EVENTS.length ? EVENTS[EVENTS.length - 1].seq : 0;
  const evs = list.map(([type, payload]) => ({ seq: ++seq, id: uid(), ts: new Date().toISOString(), type, payload, v: 1, subject_id: 'me' }));
  await tx('readwrite', s => evs.forEach(e => s.put(e)));
  EVENTS.push(...evs);
  ST = E.replay(EVENTS);
  if (!opts.silent) render();
  return evs;
}
const emit = (type, payload, opts) => emitMany([[type, payload]], opts);
async function replaceAll(events) {
  await tx('readwrite', s => { s.clear(); events.forEach(e => s.put(e)); });
  EVENTS = (await loadAll()).sort((a, b) => a.seq - b.seq);
  ST = E.replay(EVENTS);
}

// ---------- arranque ----------
async function boot() {
  try { db = await openDB(); } catch (e) { $('#app').innerHTML = `<div class="card">No se pudo abrir el almacenamiento del teléfono: ${esc(e.message)}</div>`; return; }
  EVENTS = (await loadAll()).sort((a, b) => a.seq - b.seq);
  if (!EVENTS.length) await emit('INIT', { settings: E.DEFAULT_SETTINGS, app_version: APP_VERSION }, { silent: true });
  ST = E.replay(EVENTS);
  try { navigator.storage?.persist?.(); } catch {}
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
  render(); checkUpdate();
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { checkUpdate(); keepAwake(); tick(); } });
}

// ---------- actualización ----------
const newer = (a, b) => { const pa = a.split('.').map(Number), pb = b.split('.').map(Number); for (let i = 0; i < 3; i++) if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) > (pb[i] || 0); return false; };
async function checkUpdate(manual) {
  try {
    const v = (await (await fetch('version.json?t=' + Date.now(), { cache: 'no-store' })).json()).version;
    const was = UI.update; UI.update = newer(v, APP_VERSION) ? v : null;
    if (manual) toast(UI.update ? `Hay versión ${v}` : 'Estás al día');
    if (was !== UI.update) render();
  } catch { if (manual) toast('Sin conexión'); }
}
async function applyUpdate() {
  toast('Descargando…');
  try { for (const p of ['app.js', 'engine.js', 'charts.js', 'body.js', 'index.html', 'sw.js', 'manifest.webmanifest']) await fetch(p, { cache: 'reload' }); location.replace(location.pathname + '?v=' + UI.update); }
  catch { toast('No se pudo actualizar'); }
}

// ---------- pantalla encendida ----------
let lock = null;
async function keepAwake() {
  try { const o = E.openSession(ST); if (o && !o.stale && !lock && navigator.wakeLock) { lock = await navigator.wakeLock.request('screen'); lock.addEventListener('release', () => { lock = null; }); } } catch {}
}

// ---------- temporizador de descanso ----------
const TM = { end: 0, total: 0, label: '', iv: null, done: false };
let AC;
function ensureAudio() { try { AC = AC || new (window.AudioContext || window.webkitAudioContext)(); if (AC.state === 'suspended') AC.resume(); } catch {} }
function beep() {
  try {
    ensureAudio(); if (!AC) return;
    [0, 0.28, 0.56].forEach(t => { const o = AC.createOscillator(), g = AC.createGain(); o.frequency.value = 880; o.connect(g); g.connect(AC.destination); const n = AC.currentTime + t; g.gain.setValueAtTime(0.0001, n); g.gain.exponentialRampToValueAtTime(0.35, n + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, n + 0.2); o.start(n); o.stop(n + 0.22); });
    navigator.vibrate?.([200, 100, 200]);
  } catch {}
}
function hms(ms) { const t = Math.floor(ms / 1000), h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), s = t % 60; return (h ? h + ':' + String(m).padStart(2, '0') : String(m)) + ':' + String(s).padStart(2, '0'); }
// Cronómetro de la sesión: se actualiza cada segundo en todo elemento .swclock
setInterval(() => {
  const els = document.querySelectorAll('.swclock'); if (!els.length) return;
  const o = E.openSession(ST); if (!o) return;
  const e = E.sessionElapsed(o);
  els.forEach(x => { x.textContent = hms(e.ms); x.classList.toggle('paused', e.paused); });
}, 1000);
const REST_PRESETS = [45, 60, 90, 120, 150, 180, 240];
function restRow(sel) { return `<div class="restrow" aria-label="Temporizador de descanso"><span class="tiny">Descanso</span>${REST_PRESETS.map(x => `<button class="chip s" data-a="restGo" data-v="${x}">${mmss(x)}</button>`).join('')}</div>`; }
function startTimer(sec, label) { TM.total = sec; TM.end = Date.now() + sec * 1000; TM.label = label; TM.done = false; if (!TM.iv) TM.iv = setInterval(tick, 500); tick(); }
function stopTimer() { clearInterval(TM.iv); TM.iv = null; TM.end = 0; const el = $('#timer'); el.className = ''; el.innerHTML = ''; document.body.classList.remove('timing'); document.querySelectorAll('.stimer').forEach(x => { x.textContent = ''; }); }
function tick() {
  if (!TM.end) return;
  const left = Math.round((TM.end - Date.now()) / 1000);
  if (left <= 0 && !TM.done) { TM.done = true; beep(); }
  if (left < -90) return stopTimer();
  const el = $('#timer');
  el.className = 'on' + (TM.done ? ' done' : '');
  document.body.classList.add('timing');
  const pct = Math.max(0, Math.min(100, (left / TM.total) * 100));
  el.innerHTML = `<div class="row between"><div class="grow"><div class="t">${TM.done ? 'A la serie' : mmss(left)}</div><div style="font-size:13px;opacity:.75">${TM.done ? `Pasaron ${mmss(-left)} · ` : 'Descanso · '}${esc(TM.label)}</div></div>
    <div class="row" style="gap:6px"><button data-a="tAdj" data-v="-15" aria-label="Restar 15 segundos">−15</button><button data-a="tAdj" data-v="15" aria-label="Sumar 15 segundos">+15</button><button data-a="tSkip">${TM.done ? 'OK' : 'Saltar'}</button></div></div>
    <div class="tb"><i style="width:${pct}%"></i></div>`;
  document.querySelectorAll('.stimer').forEach(x => { x.textContent = TM.done ? 'Descanso terminado' : `Descanso ${mmss(left)}`; });
}

// ---------- render ----------
const ICONS = {
  hoy: '<path d="M6 9v6M18 9v6M3 11v2M21 11v2M6 12h12" stroke-width="2.4" stroke-linecap="round"/>',
  semana: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2" stroke-width="2" stroke-linecap="round"/>',
  progreso: '<path d="M3 17l6-6 4 4 8-8M15 7h6v6" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
  cuerpo: '<circle cx="12" cy="5" r="2.5" stroke-width="2"/><path d="M5 9h14M12 9v6M12 15l-4 6M12 15l4 6" stroke-width="2" stroke-linecap="round"/>',
  ajustes: '<circle cx="12" cy="12" r="3" stroke-width="2"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1" stroke-width="2" stroke-linecap="round"/>',
};
function render() {
  const views = { hoy: vHoy, semana: vSemana, progreso: vProgreso, cuerpo: vCuerpo, ajustes: vAjustes };
  $('#app').innerHTML = (UI.update ? `<div class="banner"><div class="grow">Versión ${esc(UI.update)} disponible</div><button class="btn small" data-a="update">Actualizar</button></div>` : '') + views[UI.tab]();
  $('#tabs').innerHTML = [['hoy', 'Hoy'], ['semana', 'Semana'], ['progreso', 'Progreso'], ['cuerpo', 'Cuerpo'], ['ajustes', 'Ajustes']]
    .map(([k, l]) => `<button data-a="tab" data-v="${k}" ${UI.tab === k ? 'aria-current="page"' : ''}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor">${ICONS[k]}</svg>${l}</button>`).join('');
  if (UI.sheet) renderSheet();
  tick();
}

// ---------- Hoy ----------
function mesoBadge(mi) {
  if (!mi?.active) return '';
  return mi.deload ? `<span class="pill blue">Descarga · semana ${mi.weeks}</span>` : `<span class="pill acc">Bloque ${mi.cycle} · semana ${mi.week}/${mi.weeks}</span>`;
}
function vHoy() {
  const open = E.openSession(ST);
  if (open && !open.stale && !UI.overview) return vSession(open);
  const t = today();
  let h = '';
  if (open && !open.stale) {
    const e = E.sessionElapsed(open), dn = E.refDay(open.dayId)?.name || 'Sesión libre';
    h += `<button class="resumebar" data-a="backToSession"><div class="grow"><span class="kick">Sesión en curso${e.paused ? ' · en pausa' : ''}</span><b>${esc(dn)}</b></div><span class="swclock disp">${hms(e.ms)}</span><span class="go">Retomar ›</span></button>`;
  }
  if (open?.stale) h += `<div class="card"><h3>Quedó una sesión abierta del ${fdate(open.date)}</h3><div class="row"><button class="btn" data-a="endStale">Cerrarla</button><button class="btn ghost" data-a="resume">Seguir en ella</button></div></div>`;
  const nx = E.nextRefDay(ST), plan = E.planDay(ST, nx, t), gym = E.activeGym(ST);
  const idx = E.REFERENCE.days.findIndex(d => d.id === nx) + 1;
  h += `<section class="hero"><div class="row between"><span class="kick">Hoy toca · Día ${idx}</span>${mesoBadge(plan.meso)}</div>
    <div class="big">${esc(plan.day.name)}</div>
    <div class="sub">~${plan.minutes} min · ${plan.total} series · ${plan.items.length} ejercicios · <button class="btn small ghost" data-a="gymSheet" style="min-height:30px;padding:0 6px">${esc(gym.name)} ▾</button></div>
    <ol>${plan.items.map(i => `<li>${esc(E.exInfo(ST, i.ex).name)} · ${i.sets}×${i.amrap ? 'fallo' : i.lo === i.hi ? i.lo : `${i.lo}–${i.hi}`}${i.anchor ? ' · fijo' : ''}</li>`).join('')}</ol>
    <button class="btn primary block" data-a="start" data-v="${nx}">Empezar ${esc(plan.day.name)}</button></section>`;
  h += `<div class="daychips" aria-label="Otro día">${E.REFERENCE.days.filter(d => d.id !== nx).map(d => `<button data-a="start" data-v="${d.id}">${esc(d.name)}</button>`).join('')}<button data-a="start" data-v="">Sesión libre</button></div>`;
  const ws = E.weekStart(t), sessions = Object.values(ST.sessions);
  h += `<div class="strip">${[0, 1, 2, 3, 4, 5, 6].map(i => {
    const d = E.addDays(ws, i), s = sessions.filter(x => x.date === d), sw = ST.swims.filter(x => x.date === d);
    return `<div class="${d === t ? 'today' : ''}">${DOW[E.parseYmd(d).getDay()]}<b>${E.parseYmd(d).getDate()}</b>${s.map(x => `<i>${esc((E.refDay(x.dayId)?.name || 'Libre').split(' ')[0])}</i>`).join('')}${sw.map(() => '<i class="sw">Nado</i>').join('')}</div>`;
  }).join('')}</div>`;
  const rec = E.recoveryMap(ST);
  const tired = E.MUSCLES.filter(([m]) => rec[m] < 70).map(([, n]) => n);
  h += `<div class="card"><div class="row between"><h3>Recuperación estimada</h3><span class="tiny">últimas 72 h</span></div><div class="bodywrap">${bodyMap(rec)}
    <div class="legend-dots"><span><i style="background:var(--bad)"></i>Recién entrenado</span><span><i style="background:var(--warn)"></i>Recuperándose</span><span><i style="background:var(--ok)"></i>Casi listo</span><span><i style="background:var(--soft2)"></i>Descansado</span>
    ${tired.length ? `<span class="tiny" style="margin-top:6px">Cargados: ${esc(tired.join(', '))}</span>` : ''}</div></div>
    <p class="tiny">Estimación por series duras y horas desde que las hiciste. Orienta, no decide el plan.</p></div>`;
  return h + swimCard() + backupNudge();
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

// ---------- sesión ----------
function sessionItems(open) {
  const day = E.refDay(open.dayId);
  const items = (open.plan || []).map((it, i) => ({ ...it, slot: 'i' + i }));
  const sets = E.sessionSets(ST, open.id);
  const extra = [...new Set(sets.filter(s => s.slot?.startsWith('x')).map(s => s.slot))].map(slot => ({ ex: sets.find(s => s.slot === slot).exId, slot, free: true, sets: 3, lo: 8, hi: 12, rir: 1 }));
  return { day, items: [...items, ...extra], sets };
}
const partnerOf = (open, slot) => { const p = (open.supersets || []).find(x => x.a === slot || x.b === slot); return p ? (p.a === slot ? p.b : p.a) : null; };
function prescription(it) {
  if (it.free) return 'Agregado';
  return `${it.sets} × ${it.amrap ? 'al fallo' : it.lo === it.hi ? it.lo : `${it.lo}–${it.hi}`}${it.warm ? ' · calentamiento' : ` · RIR ${it.rir}`}${it.drop ? (it.drop === 2 ? ' · doble drop' : ' · drop') : ''}`;
}
function itemTile(open, it, sets) {
  const done = sets.filter(s => s.slot === it.slot);
  const exId = done.at(-1)?.exId || it.ex;
  const ex = E.exInfo(ST, exId);
  const work = done.filter(s => !s.warmup).length;
  const target = it.sets || 0;
  const sug = it.free ? null : E.suggestion(ST, exId, it, { excludeSession: open.id });
  const sugTxt = sug && sug.load != null && !it.warm && !open.deload ? ` · hoy ${f(sug.load)} × ${sug.reps}` : '';
  const prs = done.reduce((a, s) => a + (E.prsForSet(ST, s).length ? 1 : 0), 0);
  const ok = target && work >= target;
  return `<button class="item ${ok ? 'done' : ''}" data-a="openEx" data-v="${it.slot}"><div class="grow"><div class="name">${esc(ex.name)}${it.anchor ? ' <span class="pill acc" style="font-size:11px;padding:2px 8px">fijo</span>' : ''}${prs ? ' <span class="pill gold" style="font-size:11px;padding:2px 8px">récord</span>' : ''}</div><div class="sub">${esc(prescription(it))}${esc(sugTxt)}</div></div><span class="pill ${ok ? 'ok' : ''}">${work}/${target || '·'}</span></button>`;
}
function vSession(open) {
  const { day, items, sets } = sessionItems(open);
  const planned = items.reduce((a, i) => a + (i.sets || 0), 0);
  const work = sets.filter(s => !s.warmup).length;
  const el = E.sessionElapsed(open);
  let h = `<button class="backlink" data-a="toOverview">‹ Hoy</button>
    <div class="row between"><h1>${esc(day ? day.name : 'Sesión libre')}</h1></div>
    <div class="clockcard"><div class="grow"><span class="tiny">${el.paused ? 'En pausa' : 'Tiempo de sesión'}</span><div class="swclock disp ${el.paused ? 'paused' : ''}">${hms(el.ms)}</div></div>
      <button class="btn small" data-a="pauseSession">${el.paused ? '▶ Seguir' : '❚❚ Pausar'}</button></div>
    ${restRow()}
    <div class="row wrap">${open.deload ? '<span class="pill blue">Descarga: mitad de series, lejos del fallo</span>' : ''}${open.mesoWeek ? `<span class="pill acc">Semana ${open.mesoWeek}</span>` : ''}<span class="tiny">${work} de ${planned} series · ${sets.filter(s => E.isHard(s, ST.settings)).length} duras</span></div>
    <div class="prog"><i style="width:${planned ? Math.min(100, (work / planned) * 100) : 0}%"></i></div><div class="list">`;
  const seen = new Set();
  for (const it of items) {
    if (seen.has(it.slot)) continue;
    const p = partnerOf(open, it.slot), other = p && items.find(x => x.slot === p);
    if (other) { seen.add(other.slot); h += `<div class="ss"><span class="tiny">Superserie</span>${itemTile(open, it, sets)}${itemTile(open, other, sets)}</div>`; }
    else h += itemTile(open, it, sets);
  }
  h += `</div><div class="field" style="margin-top:12px"><select data-a="addEx" aria-label="Agregar ejercicio"><option value="">+ Agregar otro ejercicio…</option>${exOptions()}</select></div>
  <button class="btn primary block" style="margin-top:8px" data-a="endSheet">Terminar sesión</button>
  <button class="btn ghost block danger" style="margin-top:6px" data-a="discard">Descartar sesión</button>`;
  return h;
}
function exOptions(sel) {
  return E.allExercises(ST).sort((a, b) => a.name.localeCompare(b.name, 'es')).map(x => `<option value="${x.id}" ${x.id === sel ? 'selected' : ''}>${esc(x.name)}</option>`).join('');
}

// ---------- hoja de serie ----------
function findItem(slot) {
  const open = E.openSession(ST); if (!open) return {};
  const { items } = sessionItems(open);
  return { open, items, it: items.find(i => i.slot === slot) || { slot, ex: null, free: true, sets: 3, lo: 8, hi: 12, rir: 1 } };
}
function initDraft(slot, exId) {
  const { open, it } = findItem(slot); if (!open) return;
  const done = E.sessionSets(ST, open.id).filter(s => s.slot === slot);
  exId = exId || done.at(-1)?.exId || it.ex;
  const lastSet = done.filter(s => s.exId === exId && !s.warmup).at(-1);
  const sug = E.suggestion(ST, exId, it, { excludeSession: open.id });
  UI.draft = lastSet
    ? { slot, exId, load: lastSet.load, reps: lastSet.reps, rir: lastSet.rir, warmup: false, drops: [], pain: null }
    : { slot, exId, load: sug.load ?? 0, reps: sug.reps ?? it.lo ?? 10, rir: sug.rir ?? it.rir ?? 1, warmup: !!it.warm, drops: [], pain: null };
}
function lastExposureText(exId) {
  const x = E.exposures(ST, exId).filter(x => x.sessionId !== E.openSession(ST)?.id).at(-1);
  if (!x) return null;
  return `${fdate(x.date)}: ` + x.sets.map(s => `${f(s.load)}×${s.reps}${s.rir != null ? ' R' + s.rir : ''}${s.drops?.length ? '+' + s.drops.length + 'd' : ''}`).join(' · ');
}
function restFor(exId, it) { const x = E.exInfo(ST, exId); return x.rest || it?.rest || (x.kind === 'comp' ? ST.settings.restComp : ST.settings.restIso); }
function sheetLog() {
  const d = UI.draft; const { open, items, it } = findItem(d.slot);
  const ex = E.exInfo(ST, d.exId);
  const done = E.sessionSets(ST, open.id).filter(s => s.slot === d.slot);
  const sug = E.suggestion(ST, d.exId, it, { excludeSession: open.id });
  const lastTxt = lastExposureText(d.exId);
  const work = sug.load ?? d.load;
  const warm = E.warmupSets(ST, d.exId, work);
  const plates = E.platesPerSide(ST, d.exId, d.load);
  const partner = partnerOf(open, d.slot);
  const idx = items.findIndex(x => x.slot === d.slot), nextIt = items[idx + 1];
  const rest = restFor(d.exId, it);
  return `<div class="row between"><button class="btn small ghost" data-a="close" aria-label="Volver a la sesión">‹ Atrás</button><select class="exsel" data-a="swapEx" aria-label="Ejercicio">${exOptions(d.exId)}</select><button class="btn small ghost" data-a="toOverview">Hoy</button></div>
  <div class="row between wrap"><span class="sub">${esc(prescription(it))}</span><span class="stimer disp" style="color:var(--accent2);font-size:20px;font-weight:800"></span></div>
  ${it.note ? `<div class="tiny">${esc(it.note)}</div>` : ''}${it.anchor ? '<div class="tiny">Ejercicio fijo: no lo cambies, es el que mide tu progresión.</div>' : ''}${it.why ? `<div class="tiny">Antes de hoy: ${esc(it.why)}</div>` : ''}
  ${open.deload ? '<div class="note"><b>Semana de descarga.</b> Misma carga o un poco menos, lejos del fallo. Estas series no cuentan para la progresión.</div>' : lastTxt ? `<div class="note"><b>Última vez</b> ${esc(lastTxt)}<br>${esc(sug.why)}</div>` : `<div class="note">${esc(sug.why)}</div>`}
  ${warm.length && !it.warm ? `<div class="lbl"><span>Aproximación (tocá para cargarla)</span></div><div class="hscroll">${warm.map(w => `<button class="chip s" data-a="useWarm" data-l="${w.load}" data-r="${w.reps}">${f(w.load)}×${w.reps}</button>`).join('')}</div>` : ''}
  <div class="lbl"><span>Carga (${UNIT[ex.unit] || ex.unit})${plates ? ` · por lado: ${plates.plates.length ? plates.plates.map(f).join(' + ') : 'sin discos'}${plates.bar ? ` (barra ${f(plates.bar)})` : ''}${plates.rest ? ` · faltan ${f(plates.rest)}` : ''}` : ''}</span>
    <select data-a="unit" aria-label="Unidad" style="border:0;background:none;color:var(--sub);font-size:13px">${Object.entries(UNIT).map(([k, l]) => `<option value="${k}" ${k === ex.unit ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
  <div class="stepper"><button data-a="step" data-f="load" data-v="-1" aria-label="Menos carga">−</button><input data-f="load" inputmode="decimal" value="${f(d.load)}" aria-label="Carga"><button data-a="step" data-f="load" data-v="1" aria-label="Más carga">+</button></div>
  <div class="lbl"><span>Repeticiones</span></div>
  <div class="stepper"><button data-a="step" data-f="reps" data-v="-1" aria-label="Menos repeticiones">−</button><input data-f="reps" inputmode="numeric" value="${d.reps ?? ''}" aria-label="Repeticiones"><button data-a="step" data-f="reps" data-v="1" aria-label="Más repeticiones">+</button></div>
  <div class="lbl"><span>Repeticiones en reserva (RIR)</span><span>0 = fallo</span></div>
  <div class="chips rir">${[0, 1, 2, 3, 4].map(r => `<button class="chip" data-a="rir" data-v="${r}" aria-pressed="${d.rir === r}">${r === 4 ? '4+' : r}</button>`).join('')}</div>
  <div class="chips" style="margin-top:10px">
    <button class="chip s" data-a="toggleWarm" aria-pressed="${!!d.warmup}">Calentamiento</button>
    <button class="chip s" data-a="addDrop">+ Drop</button>
    <button class="chip s" data-a="pain" data-v="rodilla" aria-pressed="${d.pain === 'rodilla'}">Molestia rodilla</button>
    <button class="chip s" data-a="pain" data-v="hombro" aria-pressed="${d.pain === 'hombro'}">Molestia hombro</button>
  </div>
  ${d.drops.map((dr, i) => `<div class="droprow"><span class="sub">Drop ${i + 1}</span><input data-f="drop" data-i="${i}" data-k="load" inputmode="decimal" value="${f(dr.load)}" aria-label="Carga del drop ${i + 1}"><input data-f="drop" data-i="${i}" data-k="reps" inputmode="numeric" value="${dr.reps ?? ''}" placeholder="reps" aria-label="Repeticiones del drop ${i + 1}"></div>`).join('')}
  ${done.length ? `<ul class="sets">${done.map((s, i) => { const pr = E.prsForSet(ST, s); const sx = E.exInfo(ST, s.exId); return `<li><b>${i + 1}</b> ${sx.id !== ex.id ? esc(sx.name) + ': ' : ''}${f(s.load)} × ${s.reps} ${s.rir != null ? `· RIR ${s.rir === 4 ? '4+' : s.rir}` : ''}${s.warmup ? ' · aprox.' : ''}${s.drops?.length ? ' · ' + s.drops.map(x => `${f(x.load)}×${x.reps}`).join(' → ') : ''}${s.pain ? ' · molestia ' + s.pain : ''}${pr.length ? ' <span class="pill gold" style="font-size:11px">récord</span>' : ''}<button class="x" data-a="delSet" data-v="${s.id}" aria-label="Borrar serie">✕</button></li>`; }).join('')}</ul>` : ''}
  <details style="margin-top:8px"><summary>Descanso, superserie, nota y técnica</summary>
    <div class="lbl"><span>Descanso de este ejercicio</span><span>${mmss(rest)}</span></div>
    <div class="chips">${[60, 90, 120, 150, 180, 240].map(s => `<button class="chip s" data-a="restSet" data-v="${s}" aria-pressed="${rest === s}">${mmss(s)}</button>`).join('')}</div>
    <div class="row wrap" style="margin-top:10px">${partner ? `<button class="btn small" data-a="unsuper" data-v="${partner}">Quitar superserie</button>` : nextIt ? `<button class="btn small" data-a="super" data-v="${nextIt.slot}">Superserie con ${esc(E.exInfo(ST, nextIt.ex).name)}</button>` : ''}
    <a class="btn small" style="display:inline-flex;align-items:center;text-decoration:none" href="${techUrl(ex.name)}" target="_blank" rel="noopener">Ver técnica (YouTube)</a></div>
    <label class="field"><span class="tiny">Nota fija del ejercicio (asiento, agarre…)</span><textarea data-a="exNote" data-v="${ex.id}">${esc(ex.note || '')}</textarea></label>
  </details>
  <div class="save"><button class="btn primary block" data-a="saveSet">Guardar serie ${done.length + 1}</button></div>`;
}
function readDraftInputs() {
  const d = UI.draft; if (!d) return;
  document.querySelectorAll('#sheet input[data-f]').forEach(el => {
    const k = el.dataset.f;
    if (k === 'load') d.load = num(el.value) ?? 0;
    else if (k === 'reps') d.reps = num(el.value);
    else if (k === 'drop') { const dr = d.drops[+el.dataset.i]; if (dr) dr[el.dataset.k] = num(el.value); }
  });
}

// ---------- otras hojas ----------
const closeBtn = '<button class="btn small ghost" data-a="close">Cerrar</button>';
function sheetSwim() {
  const s = UI.draft;
  return `<div class="row between"><h2 style="margin:0">Natación</h2>${closeBtn}</div>
  <div class="grid2"><label class="field"><span class="tiny">Fecha</span><input type="date" data-s="date" value="${s.date}"></label><label class="field"><span class="tiny">Minutos</span><input data-s="minutes" inputmode="numeric" value="${s.minutes ?? ''}"></label></div>
  <label class="field"><span class="tiny">Metros (opcional)</span><input data-s="meters" inputmode="numeric" value="${s.meters ?? ''}"></label>
  <div class="lbl"><span>Qué tan dura fue (1 = muy suave, 10 = máximo)</span></div>
  <div class="chips">${[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(n => `<button class="chip" data-a="swimRpe" data-v="${n}" aria-pressed="${s.rpe === n}">${n}</button>`).join('')}</div>
  <div class="save"><button class="btn primary block" data-a="saveSwim">Guardar nado</button></div>`;
}
function sheetBody() {
  const s = UI.draft;
  return `<div class="row between"><h2 style="margin:0">InBody</h2>${closeBtn}</div>
  <div class="grid2"><label class="field"><span class="tiny">Fecha</span><input type="date" data-s="date" value="${s.date}"></label><label class="field"><span class="tiny">Peso (kg)</span><input data-s="weight" inputmode="decimal"></label>
  <label class="field"><span class="tiny">Músculo esquelético (kg)</span><input data-s="smm" inputmode="decimal"></label><label class="field"><span class="tiny">Grasa (kg)</span><input data-s="fat" inputmode="decimal"></label></div>
  <label class="row" style="min-height:48px"><input type="checkbox" data-s="standard" ${s.standard ? 'checked' : ''} style="width:24px;height:24px"> <span>Condiciones estándar: en ayunas, a la mañana, sin entrenar antes</span></label>
  <p class="tiny">Solo las mediciones estándar sirven para el veredicto de volumen (10–12 semanas). La bioimpedancia varía ~0,5 kg de un día a otro.</p>
  <div class="save"><button class="btn primary block" data-a="saveBody">Guardar medición</button></div>`;
}
function sheetMeasure() {
  const s = UI.draft;
  const fld = (k, l) => `<label class="field"><span class="tiny">${l} (cm)</span><input data-s="${k}" inputmode="decimal"></label>`;
  return `<div class="row between"><h2 style="margin:0">Medidas</h2>${closeBtn}</div>
  <label class="field"><span class="tiny">Fecha</span><input type="date" data-s="date" value="${s.date}"></label>
  <div class="grid2">${fld('waist', 'Cintura (ombligo)')}${fld('arm', 'Brazo contraído')}${fld('chest', 'Pecho')}${fld('thigh', 'Muslo')}${fld('hip', 'Cadera')}</div>
  <p class="tiny">Medí siempre igual: a la mañana, misma cinta, mismo punto. La cintura subiendo con el brazo quieto es la señal temprana de grasa.</p>
  <div class="save"><button class="btn primary block" data-a="saveMeasure">Guardar medidas</button></div>`;
}
function sheetWeight() {
  return `<div class="row between"><h2 style="margin:0">Peso</h2>${closeBtn}</div>
  <div class="grid2"><label class="field"><span class="tiny">Fecha</span><input type="date" data-s="date" value="${UI.draft.date}"></label><label class="field"><span class="tiny">Peso (kg)</span><input data-s="kg" inputmode="decimal"></label></div>
  <div class="save"><button class="btn primary block" data-a="saveWeight">Guardar peso</button></div>`;
}
function sheetEnd() {
  const open = E.openSession(ST); const sets = open ? E.sessionSets(ST, open.id) : [];
  const day = E.refDay(open?.dayId);
  const direct = {};
  for (const s of sets) if (E.isHard(s, ST.settings)) for (const [m, w] of Object.entries(E.exInfo(ST, s.exId).muscles)) if (w >= 1) direct[m] = (direct[m] || 0) + 1;
  const muscles = Object.keys(day ? day.focus : direct).filter(m => (direct[m] || 0) >= 2);
  const fb = UI.draft.fb;
  const row = (m, q) => `<div class="hscroll" style="margin:4px 0">${E.FEEDBACK_Q[q].map((l, i) => `<button class="chip s" data-a="fb" data-m="${m}" data-q="${q}" data-v="${i}" aria-pressed="${fb[m]?.[q] === i}">${l}</button>`).join('')}</div>`;
  return `<div class="row between"><h2 style="margin:0">Terminar sesión</h2>${closeBtn}</div>
  ${muscles.length && !open?.deload ? `<p class="sub">Tres preguntas por músculo: ajustan las series de la próxima sesión (método RP). Podés saltearlas.</p>${muscles.map(m => `<div class="card" style="padding:12px"><h3>${E.MUSCLE_LABEL[m]} · ${direct[m]} series</h3><div class="tiny">¿Llegaste recuperado de la vez anterior?</div>${row(m, 'soreness')}<div class="tiny">Bombeo</div>${row(m, 'pump')}<div class="tiny">Cuánto te costó</div>${row(m, 'workload')}</div>`).join('')}` : ''}
  <label class="field"><span class="tiny">Nota (opcional): sueño, energía, molestias…</span><textarea data-s="note">${esc(UI.draft.note || '')}</textarea></label>
  <button class="btn primary block" data-a="endSession" data-v="backup">Terminar y respaldar</button>
  <button class="btn block" style="margin-top:8px" data-a="endSession">Terminar sin respaldar</button>`;
}
function sheetHistory() {
  const exId = UI.draft.exId; const ex = E.exInfo(ST, exId);
  const xs = E.exposures(ST, exId);
  const prs = E.prHistory(ST, exId);
  const prDates = new Set(prs.filter(p => p.prs.some(x => x.type === 'e1RM')).map(p => p.date));
  const chart = xs.length >= 2 ? lineChart({ labels: xs.map(x => fshort(x.date)), series: [
    { name: 'e1RM estimado', color: 'var(--accent)', values: xs.map(x => x.score) },
    { name: 'Carga más alta', color: 'var(--blue)', values: xs.map(x => Math.max(...x.sets.map(s => +s.load || 0)) || null), dashed: true },
  ], markers: xs.map((x, i) => (prDates.has(x.date) ? { i } : null)).filter(Boolean) }) : '<p class="sub">Con 2 sesiones aparece el gráfico.</p>';
  return `<div class="row between"><h2 style="margin:0">${esc(ex.name)}</h2>${closeBtn}</div>
  <p class="tiny">Unidad: ${UNIT[ex.unit] || ex.unit}. Círculos dorados: sesiones con récord de e1RM. e1RM = Epley con reps + RIR (fiable hasta 12).</p>
  <div class="card">${chart}</div>
  ${prs.length ? `<h3>Récords</h3><table>${prs.slice(-8).reverse().map(p => `<tr><td>${fdate(p.date)}</td><td class="num">${f(p.set.load)}×${p.set.reps}</td><td>${p.prs.map(x => PR_LABEL[x.type]).join(', ')}</td></tr>`).join('')}</table>` : ''}
  <h3 style="margin-top:14px">Sesiones</h3><table><tr><th>Fecha</th><th>Series</th><th>e1RM</th></tr>${xs.slice().reverse().map(x => `<tr><td>${fdate(x.date)}</td><td class="num">${x.sets.map(s => `${f(s.load)}×${s.reps}${s.rir != null ? ' R' + s.rir : ''}`).join('<br>')}</td><td class="num">${f(x.score)}</td></tr>`).join('')}</table>
  <p><a href="${techUrl(ex.name)}" target="_blank" rel="noopener">Ver técnica en YouTube</a></p>`;
}
function sheetGymPick() {
  const S = ST.settings;
  return `<div class="row between"><h2 style="margin:0">¿Dónde entrenás hoy?</h2>${closeBtn}</div><div class="list" style="margin-top:10px">${S.gyms.map(g => `<button class="item" data-a="gymActive" data-v="${g.id}"><div class="grow"><div class="name">${esc(g.name)}</div><div class="sub">Barra ${f(g.bar)} kg · mancuernas ${esc(g.dumbbells)}${g.unavailable.length ? ` · sin ${g.unavailable.length} ejercicios` : ''}</div></div>${g.id === S.activeGym ? '<span class="pill ok">activo</span>' : ''}</button>`).join('')}</div>
  <button class="btn block" style="margin-top:10px" data-a="gymEdit" data-v="">+ Nuevo gimnasio</button>`;
}
function sheetGymEdit() {
  const g = UI.draft;
  const byGroup = {};
  for (const x of E.allExercises(ST)) { const m = Object.entries(x.muscles).find(([, w]) => w >= 1)?.[0] || 'otros'; (byGroup[m] = byGroup[m] || []).push(x); }
  return `<div class="row between"><h2 style="margin:0">${g.isNew ? 'Nuevo gimnasio' : 'Gimnasio'}</h2>${closeBtn}</div>
  <label class="field"><span class="tiny">Nombre</span><input data-g="name" value="${esc(g.name)}"></label>
  <div class="grid2"><label class="field"><span class="tiny">Barra olímpica (kg)</span><input data-g="bar" inputmode="decimal" value="${f(g.bar)}"></label><label class="field"><span class="tiny">Barra Smith (kg, 0 = solo discos)</span><input data-g="smithBar" inputmode="decimal" value="${f(g.smithBar)}"></label>
  <label class="field"><span class="tiny">Paso de máquinas (kg)</span><input data-g="machineStep" inputmode="decimal" value="${f(g.machineStep)}"></label><label class="field"><span class="tiny">Paso de poleas (kg)</span><input data-g="cableStep" inputmode="decimal" value="${f(g.cableStep)}"></label></div>
  <label class="field"><span class="tiny">Discos (kg, separados por coma)</span><input data-g="plates" value="${esc(g.plates.join(', '))}"></label>
  <label class="field"><span class="tiny">Mancuernas (desde-hasta:paso, separados por coma)</span><input data-g="dumbbells" value="${esc(g.dumbbells)}"></label>
  <details><summary>Ejercicios que NO hay en este gimnasio (${g.unavailable.length})</summary>
  ${Object.entries(byGroup).map(([m, xs]) => `<div class="tiny" style="margin-top:8px">${E.MUSCLE_LABEL[m] || 'Otros'}</div>${xs.map(x => `<label class="row" style="min-height:40px"><input type="checkbox" data-un="${x.id}" ${g.unavailable.includes(x.id) ? 'checked' : ''} style="width:22px;height:22px"> ${esc(x.name)}</label>`).join('')}`).join('')}
  <p class="tiny">Si falta un ejercicio fijo, el plan lo reemplaza por otro del mismo músculo.</p></details>
  <div class="save"><button class="btn primary block" data-a="gymSave">Guardar gimnasio</button>${!g.isNew && ST.settings.gyms.length > 1 ? '<button class="btn block ghost danger" style="margin-top:6px" data-a="gymDel">Borrar gimnasio</button>' : ''}</div>`;
}
function sheetPhotoCmp() {
  const ps = UI.draft.ids.map(id => ST.photos.find(p => p.id === id)).filter(Boolean);
  return `<div class="row between"><h2 style="margin:0">Comparar</h2>${closeBtn}</div><div class="cmp">${ps.map(p => `<div><img src="${p.data}" alt="Foto del ${fdate(p.date)}"><div class="tiny" style="text-align:center">${fdate(p.date)}</div></div>`).join('')}</div>`;
}
function sheetConfirmImport() {
  return `<h2 style="margin-top:0">¿Reemplazar todo?</h2><p>El respaldo tiene ${UI.draft.events.length} eventos. Esto reemplaza <b>todos</b> los datos de este teléfono (hoy hay ${EVENTS.length}).</p>
  <button class="btn primary block" data-a="doImport">Reemplazar por el respaldo</button><button class="btn block" style="margin-top:8px" data-a="close">Cancelar</button>`;
}
function sheetPaste() {
  return `<div class="row between"><h2 style="margin:0">Pegar respaldo</h2>${closeBtn}</div>
  <p class="sub">Pegá un respaldo de Training Engine (el texto que copia "Copiar respaldo").</p>
  <label class="field"><textarea data-s="text" style="min-height:220px;font-family:ui-monospace,monospace;font-size:13px" placeholder='{"app": "training-engine", ...}'></textarea></label>
  <div class="save"><button class="btn primary block" data-a="savePaste">Revisar respaldo</button></div>`;
}
const SHEETS = { log: sheetLog, swim: sheetSwim, body: sheetBody, measure: sheetMeasure, weight: sheetWeight, end: sheetEnd, hist: sheetHistory, gymPick: sheetGymPick, gymEdit: sheetGymEdit, photoCmp: sheetPhotoCmp, confirmImport: sheetConfirmImport, paste: sheetPaste };
function renderSheet() {
  const el = $('#sheet');
  if (!UI.sheet) { el.className = ''; el.innerHTML = ''; return; }
  const keep = el.querySelector('.panel')?.scrollTop || 0;
  const openDetails = [...el.querySelectorAll('details')].map(d => d.open);
  el.className = 'open';
  el.innerHTML = `<div class="scrim" data-a="close"></div><div class="panel" role="dialog" aria-modal="true"><div class="grip"></div>${SHEETS[UI.sheet]()}</div>`;
  el.querySelector('.panel').scrollTop = keep;
  el.querySelectorAll('details').forEach((d, i) => { if (openDetails[i]) d.open = true; });
  tick();
}
function openSheet(kind, draft) { UI.sheet = kind; if (draft) UI.draft = draft; $('#sheet').innerHTML = ''; renderSheet(); }
function closeSheet() { UI.sheet = null; UI.draft = null; renderSheet(); }

// ---------- Semana ----------
const STATUS_COLOR = { bajo: 'var(--sub)', limite: 'var(--warn)', ok: 'var(--ok)', alto: 'var(--bad)' };
function vSemana() {
  const ws = UI.week || E.weekStart(today());
  const w = E.weekSets(ST, ws), sw = E.swimWeek(ST, ws), S = ST.settings;
  const sessions = Object.values(ST.sessions).filter(s => s.date >= ws && s.date < w.we).length;
  const mi = E.mesoInfo(ST, ws);
  const max = Math.max(S.rangeHigh + 4, ...Object.values(w.frac));
  const label = { bajo: 'bajo', limite: 'límite', ok: 'en rango', alto: 'alto' };
  let h = `<div class="row between"><h1>Semana</h1><div class="row"><button class="btn small" data-a="week" data-v="-7" aria-label="Semana anterior">‹</button><button class="btn small" data-a="week" data-v="7" aria-label="Semana siguiente">›</button></div></div>
  <div class="row wrap"><span class="sub">${fdate(ws)} → ${fdate(E.addDays(ws, 6))}</span>${mesoBadge(mi)}</div>
  <div class="stats"><div class="stat"><b>${sessions}</b><span>sesiones</span></div><div class="stat"><b>${w.hardTotal}</b><span>series duras</span></div><div class="stat"><b>${sw.minutes}</b><span>min de nado</span></div></div>
  <div class="card">`;
  for (const [m, name] of E.MUSCLES) {
    const n = w.frac[m], st = E.volumeStatus(n, S);
    h += `<div class="m-row"><div><div class="name" style="font-size:14px">${name}</div><div class="tiny">${w.direct[m]} directas · ${w.freq[m]}×</div></div>
      <div class="bar"><i style="width:${Math.min(100, (n / max) * 100)}%;background:${STATUS_COLOR[st]}"></i><span class="mark" style="left:${(S.rangeWork / max) * 100}%"></span><span class="mark" style="left:${(S.rangeHigh / max) * 100}%"></span></div>
      <div class="num" style="text-align:right"><b>${f(n)}</b><div class="tiny">${label[st]}</div></div></div>`;
  }
  h += `</div><p class="tiny">Series duras (RIR ≤ ${S.hardRir}, sin aproximación), indirectas a ${f(S.indirect)}. Marcas: ${S.rangeWork} y ${S.rangeHigh} por semana. Es una guía, no un umbral exacto.</p>`;
  const hist = E.weekHistory(ST, 8, ws);
  h += `<h2>Volumen por semana</h2><div class="hscroll">${E.MUSCLES.map(([m, n]) => `<button class="chip s" data-a="muscle" data-v="${m}" aria-pressed="${UI.muscle === m}">${n}</button>`).join('')}</div>
  <div class="card">${barChart({ labels: hist.map(x => fshort(x.ws)), values: hist.map(x => x.frac[UI.muscle]), band: [S.rangeWork, S.rangeHigh], colors: hist.map(x => STATUS_COLOR[E.volumeStatus(x.frac[UI.muscle], S)]) })}<p class="tiny">Franja verde: rango de trabajo. Series fraccionales de ${E.MUSCLE_LABEL[UI.muscle]}.</p></div>
  <h2>Natación</h2><div class="card">${barChart({ labels: hist.map(x => fshort(x.ws)), values: hist.map(x => x.swim.load), colors: hist.map(() => 'var(--blue)'), yFmt: v => String(Math.round(v)) })}<p class="tiny">Carga semanal = minutos × esfuerzo (1–10). Si sube mientras la fuerza se estanca, es una pista de fatiga.</p></div>`;
  const stl = E.stalls(ST);
  if (stl.length) h += `<h2>Estancados</h2><div class="card">${stl.map(x => `<div class="row between" style="min-height:40px"><span>${esc(E.exInfo(ST, x.exId).name)}</span><span class="pill bad">${x.n} sesiones</span></div>`).join('')}<p class="tiny">Las últimas 3 sesiones no superaron tu mejor marca anterior. Punto para hablar con Cayo.</p></div>`;
  return h;
}

// ---------- Progreso ----------
function vProgreso() {
  const t = today();
  const list = E.progressSummary(ST);
  let h = `<h1>Progreso</h1>`;
  if (!list.length) return h + `<div class="card sub">Cuando registres series, acá vas a ver tu índice de fuerza, los récords y la evolución de cada ejercicio.</div>`;
  const si = E.strengthIndex(ST, 12, t);
  const last = [...si].reverse().find(x => x.value != null);
  const monthPRs = ST.sets.filter(s => s.date >= E.addDays(t, -30)).reduce((a, s) => a + (E.prsForSet(ST, s).length ? 1 : 0), 0);
  h += `<div class="stats"><div class="stat"><b>${last ? (last.value >= 100 ? '+' : '') + f(Math.round((last.value - 100) * 10) / 10) + '%' : '–'}</b><span>índice de fuerza</span></div><div class="stat"><b>${monthPRs}</b><span>récords en 30 días</span></div><div class="stat"><b>${E.stalls(ST).length}</b><span>estancados</span></div></div>
  <div class="card"><h3>Índice de fuerza</h3>${si.filter(x => x.value != null).length >= 2 ? lineChart({ labels: si.map(x => fshort(x.ws)), series: [{ name: 'Índice', color: 'var(--accent)', values: si.map(x => x.value) }], yFmt: v => String(Math.round(v)) }) : '<p class="sub">Aparece cuando repitas ejercicios en dos semanas distintas.</p>'}
  <p class="tiny">100 = tu primera sesión de cada ejercicio. Promedio del mejor e1RM hasta cada semana, entre los ejercicios que repetiste.</p></div>
  <h2>Ejercicios</h2><div class="list">`;
  for (const x of list) {
    const prs = E.prHistory(ST, x.exId).length;
    h += `<button class="item" data-a="hist" data-v="${x.exId}"><div class="grow"><div class="name">${esc(x.name)}</div><div class="sub">${x.n} sesiones · ${fdate(x.lastDate)} · ${f(x.last)}${x.change != null && x.n > 1 ? ` · ${x.change >= 0 ? '+' : ''}${f(x.change)} %` : ''}${prs ? ` · ${prs} récords` : ''}</div></div>${spark(x.points)}${x.stalled ? '<span class="pill bad">estancado</span>' : ''}</button>`;
  }
  return h + '</div>';
}

// ---------- Cuerpo ----------
function vCuerpo() {
  let h = `<h1>Cuerpo</h1><div class="grid2"><button class="btn" data-a="weightSheet">+ Peso</button><button class="btn" data-a="measureSheet">+ Medidas</button><button class="btn" data-a="bodySheet">+ InBody</button><label class="btn" style="display:flex;align-items:center;justify-content:center">+ Foto<input type="file" accept="image/*" data-a="photoAdd" hidden></label></div>`;
  const wts = [...ST.weights.map(w => ({ date: w.date, kg: w.kg })), ...ST.bodies.filter(b => b.weight).map(b => ({ date: b.date, kg: b.weight }))].sort((a, b) => (a.date < b.date ? -1 : 1));
  if (wts.length) h += `<div class="card"><div class="row between"><h3>Peso</h3><span class="big-num" style="font-size:30px">${f(wts.at(-1).kg)} kg</span></div>${wts.length >= 2 ? lineChart({ labels: wts.map(x => fshort(x.date)), series: [{ name: 'Peso', color: 'var(--accent)', values: wts.map(x => x.kg) }] }) : ''}${ST.settings.phase ? `<p class="tiny">Fase: ${esc(ST.settings.phase)} desde ${fdate(ST.settings.phaseFrom)}.</p>` : ''}</div>`;
  const ib = ST.bodies;
  if (ib.length) h += `<div class="card"><h3>InBody</h3>${ib.length >= 2 ? lineChart({ labels: ib.map(b => fshort(b.date)), series: [{ name: 'Músculo esquelético', color: 'var(--ok)', values: ib.map(b => b.smm ?? null) }, { name: 'Grasa', color: 'var(--warn)', values: ib.map(b => b.fat ?? null) }] }) : ''}
    <table><tr><th>Fecha</th><th>Peso</th><th>Músculo</th><th>Grasa</th><th></th></tr>${ib.slice().reverse().slice(0, 6).map(b => `<tr><td>${fdate(b.date)}${b.standard ? '' : ' <span class="tiny">(no estándar)</span>'}</td><td>${f(b.weight)}</td><td>${f(b.smm)}</td><td>${f(b.fat)}</td><td><button class="btn small ghost" data-a="del" data-v="${b.id}" aria-label="Borrar">✕</button></td></tr>`).join('')}</table></div>`;
  const ms = ST.measures;
  if (ms.length) h += `<div class="card"><h3>Medidas</h3>${ms.length >= 2 ? lineChart({ labels: ms.map(x => fshort(x.date)), series: [{ name: 'Cintura', color: 'var(--warn)', values: ms.map(x => x.waist ?? null) }, { name: 'Brazo', color: 'var(--accent)', values: ms.map(x => x.arm ?? null) }, { name: 'Muslo', color: 'var(--blue)', values: ms.map(x => x.thigh ?? null) }] }) : ''}
    <table><tr><th>Fecha</th><th>Cintura</th><th>Brazo</th><th>Pecho</th><th>Muslo</th><th></th></tr>${ms.slice().reverse().slice(0, 5).map(x => `<tr><td>${fdate(x.date)}</td><td>${f(x.waist)}</td><td>${f(x.arm)}</td><td>${f(x.chest)}</td><td>${f(x.thigh)}</td><td><button class="btn small ghost" data-a="del" data-v="${x.id}" aria-label="Borrar">✕</button></td></tr>`).join('')}</table></div>`;
  if (ST.photos.length) h += `<div class="card"><div class="row between"><h3>Fotos</h3><span class="tiny">Tocá dos para comparar</span></div><div class="photos">${ST.photos.slice().reverse().map(p => `<button data-a="photoPick" data-v="${p.id}" aria-pressed="${UI.pick.includes(p.id)}" aria-label="Foto del ${fdate(p.date)}"><img src="${p.data}" alt=""></button>`).join('')}</div>
    <div class="row" style="margin-top:8px"><button class="btn small" data-a="photoCmp" ${UI.pick.length === 2 ? '' : 'disabled'}>Comparar</button>${UI.pick.length === 1 ? `<button class="btn small ghost danger" data-a="del" data-v="${UI.pick[0]}">Borrar foto</button>` : ''}</div><p class="tiny">Las fotos van en el respaldo y lo hacen más pesado.</p></div>`;
  if (!wts.length && !ib.length && !ms.length && !ST.photos.length) h += `<div class="card sub">Cargá tu peso, tus medidas, el InBody y fotos. Con dos registros aparecen los gráficos.</div>`;
  return h;
}

// ---------- Ajustes ----------
function vAjustes() {
  const S = ST.settings, gym = E.activeGym(ST);
  let h = `<h1>Ajustes</h1>`;
  const mi = E.mesoInfo(ST, today());
  h += `<div class="card"><h3>Bloque de entrenamiento</h3><p class="sub">Semanas con volumen creciente y la última de descarga (mitad de series, lejos del fallo).</p>
    <div class="grid2"><label class="field"><span class="tiny">Empieza</span><input type="date" data-a="mesoStart" value="${S.meso?.start || ''}"></label>
    <label class="field"><span class="tiny">Semanas</span><select data-a="mesoWeeks">${[['', 'Sin bloque'], [4, '4 (3 + descarga)'], [5, '5 (4 + descarga)'], [6, '6 (5 + descarga)']].map(([v, l]) => `<option value="${v}" ${String(S.meso?.weeks || '') === String(v) ? 'selected' : ''}>${l}</option>`).join('')}</select></label></div>
    ${mi.active ? `<p class="tiny">Hoy: ${mi.deload ? 'semana de descarga' : `semana ${mi.week} de ${mi.weeks}, volumen ×${f(mi.mult)}`}.</p>` : ''}</div>`;
  h += `<div class="card"><h3>Prioridades</h3><p class="sub">Músculos a especializar: +2 series por sesión en sus días.</p><div class="chips">${E.MUSCLES.filter(([m]) => m !== 'abdominales').map(([m, n]) => `<button class="chip s" data-a="priority" data-v="${m}" aria-pressed="${(S.priorities || []).includes(m)}">${n}</button>`).join('')}</div></div>`;
  h += `<div class="card"><h3>Duración de la sesión</h3><div class="chips">${[45, 60, 75, 90, 105].map(m => `<button class="chip s" data-a="minutes" data-v="${m}" aria-pressed="${S.sessionMinutes === m}">${m} min</button>`).join('')}</div>
    <div class="grid2" style="margin-top:8px"><label class="field"><span class="tiny">Descanso compuestos</span><select data-a="restDef" data-v="restComp">${[90, 120, 150, 180, 240].map(s => `<option value="${s}" ${S.restComp === s ? 'selected' : ''}>${mmss(s)}</option>`).join('')}</select></label>
    <label class="field"><span class="tiny">Descanso aislamiento</span><select data-a="restDef" data-v="restIso">${[45, 60, 75, 90, 120].map(s => `<option value="${s}" ${S.restIso === s ? 'selected' : ''}>${mmss(s)}</option>`).join('')}</select></label></div></div>`;
  h += `<div class="card"><div class="row between"><h3>Gimnasios</h3><button class="btn small" data-a="gymEdit" data-v="">+ Nuevo</button></div>${S.gyms.map(g => `<div class="row between" style="min-height:48px;border-bottom:1px solid var(--line)"><button class="btn small ghost" data-a="gymActive" data-v="${g.id}" style="text-align:left">${g.id === gym.id ? '● ' : '○ '}${esc(g.name)}</button><button class="btn small" data-a="gymEdit" data-v="${g.id}">Editar</button></div>`).join('')}
    <p class="tiny">Las sugerencias de carga usan los discos, mancuernas y pasos del gimnasio activo.</p></div>`;
  h += `<div class="card"><h3>Cómo se arma cada sesión</h3><p class="sub">${esc(E.REFERENCE.name)}. Dos ejercicios fijos por día para medir progresión y accesorios de su repertorio según lo que le falta a cada músculo, ajustados por semana del bloque, tus sensaciones y tus prioridades.</p>
    <details><summary>Series objetivo por día</summary><table>${E.REFERENCE.days.map(d => `<tr><td><b>${esc(d.name)}</b></td><td>${Object.entries(d.focus).map(([m, n]) => `${E.MUSCLE_LABEL[m]} ${n}`).join(' · ')}</td></tr>`).join('')}</table><p class="tiny">Propuesta para hablar con Cayo: más espalda, isquios y cuádriceps; menos brazos que la rutina de agosto 2026.</p></details></div>`;
  h += `<div class="card"><h3>Fase</h3><div class="grid2"><label class="field"><span class="tiny">Fase</span><select data-a="phase">${['', 'volumen', 'mantenimiento', 'definición'].map(p => `<option value="${p}" ${S.phase === p || (!S.phase && !p) ? 'selected' : ''}>${p || '—'}</option>`).join('')}</select></label>
    <label class="field"><span class="tiny">Desde</span><input type="date" data-a="phaseFrom" value="${S.phaseFrom || ''}"></label></div><p class="tiny">Hasta conectar con NutriciOS, se carga a mano.</p></div>`;
  h += `<div class="card"><h3>Rangos de volumen (series por semana)</h3><div class="grid3">
    <label class="field"><span class="tiny">Bajo debajo de</span><input data-a="range" data-v="rangeLow" inputmode="numeric" value="${S.rangeLow}"></label>
    <label class="field"><span class="tiny">Trabajo desde</span><input data-a="range" data-v="rangeWork" inputmode="numeric" value="${S.rangeWork}"></label>
    <label class="field"><span class="tiny">Alto arriba de</span><input data-a="range" data-v="rangeHigh" inputmode="numeric" value="${S.rangeHigh}"></label></div></div>`;
  h += `<div class="card"><h3>Respaldo</h3><p class="sub">${ST.lastBackup ? 'Último: ' + new Date(ST.lastBackup).toLocaleString('es-ES') : 'Nunca respaldado.'} Borrar el ícono de la pantalla de inicio borra todos los datos.</p>
    <div class="row wrap"><button class="btn small" data-a="export">Exportar</button><button class="btn small" data-a="copyBackup">Copiar respaldo</button><label class="btn small" style="display:inline-flex;align-items:center">Importar<input type="file" accept="application/json,.json" data-a="importBackup" hidden></label><button class="btn small" data-a="pasteSheet">Pegar respaldo</button><button class="btn small" data-a="copyAI">Copiar para IA</button></div></div>`;
  h += `<div class="card"><h3>Versión ${APP_VERSION}</h3><p class="tiny">${ST.eventCount} eventos en este teléfono.</p><button class="btn small" data-a="checkUpdate">Buscar actualización</button></div>`;
  return h;
}

// ---------- acciones ----------
async function exportBackup() {
  const text = JSON.stringify(E.makeBackup(EVENTS, APP_VERSION));
  const name = `training-engine-${today()}.json`;
  try {
    const file = new File([text], name, { type: 'application/json' });
    if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file], title: name });
    else { const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = name; document.body.appendChild(a); a.click(); a.remove(); }
    await emit('BACKUP', { events: EVENTS.length }); toast('Respaldo listo');
  } catch (e) { if (e.name !== 'AbortError') toast('No se pudo exportar: usá Copiar respaldo'); }
}
const readFile = (input, as = 'text') => new Promise((res, rej) => { const fl = input.files?.[0]; if (!fl) return rej(new Error('sin archivo')); const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; as === 'url' ? r.readAsDataURL(fl) : r.readAsText(fl); });
function compressImage(dataUrl, max = 900) {
  return new Promise((res, rej) => { const img = new Image(); img.onload = () => { const k = Math.min(1, max / Math.max(img.width, img.height)); const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); res(c.toDataURL('image/jpeg', 0.72)); }; img.onerror = rej; img.src = dataUrl; });
}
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
const setSettings = p => emit('SETTINGS', p);
function nextLabelAfter(open, slot, exId) {
  const { items, sets } = sessionItems(open);
  const it = items.find(x => x.slot === slot);
  const done = sets.filter(s => s.slot === slot && !s.warmup).length;
  const name = E.exInfo(ST, exId).name;
  if (it && done < (it.sets || 0)) return `${name} · serie ${done + 1} de ${it.sets}`;
  const nxt = items.find(x => sets.filter(s => s.slot === x.slot && !s.warmup).length < (x.sets || 0));
  return nxt ? `Siguiente: ${E.exInfo(ST, nxt.ex).name}` : 'Último ejercicio hecho';
}

const A = {
  tab: el => { if (el.dataset.v === 'hoy' && UI.tab !== 'hoy') UI.overview = false; UI.tab = el.dataset.v; UI.pick = []; window.scrollTo(0, 0); render(); },
  toOverview: () => { closeSheet(); UI.overview = true; window.scrollTo(0, 0); render(); },
  backToSession: () => { UI.overview = false; window.scrollTo(0, 0); render(); },
  pauseSession: async () => { const o = E.openSession(ST); if (!o) return; await emit(E.sessionElapsed(o).paused ? 'SESSION_RESUME' : 'SESSION_PAUSE', { id: o.id }); },
  restGo: el => { ensureAudio(); startTimer(+el.dataset.v, 'Descanso manual'); },
  update: () => applyUpdate(),
  checkUpdate: () => checkUpdate(true),
  start: async el => {
    ensureAudio();
    const cur = E.openSession(ST);
    if (cur && !cur.stale) { if (!armed(el, 'Tocá otra vez: cierra la sesión en curso')) return; await emit('SESSION_END', { id: cur.id, note: 'Cerrada al empezar otra' }); }
    UI.overview = false;
    const dayId = el.dataset.v || null, t = today();
    const p = dayId ? E.planDay(ST, dayId, t) : null;
    await emit('SESSION_START', { id: 'S' + uid(), date: t, dayId, plan: p ? p.items : [], gymId: ST.settings.activeGym, mesoWeek: p?.meso.week || null, deload: !!p?.meso.deload });
    keepAwake(); window.scrollTo(0, 0);
  },
  endStale: () => { const o = E.openSession(ST); if (o) emit('SESSION_END', { id: o.id, note: 'Cerrada después' }); },
  resume: async () => { const o = E.openSession(ST); if (o) { await emit('SESSION_END', { id: o.id }); await emit('SESSION_START', { id: 'S' + uid(), date: o.date, dayId: o.dayId, plan: o.plan, gymId: o.gymId, mesoWeek: o.mesoWeek, deload: o.deload }); } },
  openEx: el => { ensureAudio(); initDraft(el.dataset.v); openSheet('log'); },
  addEx: el => { if (!el.value) return; const slot = 'x' + uid(), exId = el.value; el.value = ''; const open = E.openSession(ST); if (!open) return; openSheet('log', { slot, exId, load: E.suggestion(ST, exId, {}, { excludeSession: open.id }).load ?? 0, reps: 10, rir: 1, warmup: false, drops: [], pain: null }); },
  swapEx: el => { readDraftInputs(); initDraft(UI.draft.slot, el.value); renderSheet(); },
  unit: async el => { readDraftInputs(); await emit('EX_PREF', { exId: UI.draft.exId, unit: el.value }); },
  step: el => {
    readDraftInputs(); const d = UI.draft, dir = +el.dataset.v;
    if (el.dataset.f === 'load') d.load = E.stepLoad(ST, d.exId, d.load || 0, dir); else d.reps = Math.max(0, (d.reps || 0) + dir);
    renderSheet();
  },
  useWarm: el => { readDraftInputs(); Object.assign(UI.draft, { load: +el.dataset.l, reps: +el.dataset.r, warmup: true, rir: 4 }); renderSheet(); },
  rir: el => { readDraftInputs(); UI.draft.rir = +el.dataset.v; renderSheet(); },
  toggleWarm: () => { readDraftInputs(); UI.draft.warmup = !UI.draft.warmup; renderSheet(); },
  addDrop: () => { readDraftInputs(); const d = UI.draft; const prev = d.drops.at(-1)?.load ?? d.load; d.drops.push({ load: E.nearestLoad(ST, d.exId, prev * 0.75), reps: null }); renderSheet(); },
  pain: el => { readDraftInputs(); UI.draft.pain = UI.draft.pain === el.dataset.v ? null : el.dataset.v; renderSheet(); },
  saveSet: async () => {
    ensureAudio(); readDraftInputs();
    const d = UI.draft; const open = E.openSession(ST);
    if (!open) return closeSheet();
    if (!(d.reps > 0)) return toast('Faltan las repeticiones');
    const drops = d.drops.filter(x => x.load != null && x.reps > 0);
    const id = 'T' + uid();
    await emit('SET', { id, sessionId: open.id, date: open.date, slot: d.slot, exId: d.exId, load: d.load ?? 0, reps: d.reps, rir: d.rir, warmup: !!d.warmup, drops, pain: d.pain }, { silent: true });
    const saved = ST.sets.find(s => s.id === id);
    const prs = saved ? E.prsForSet(ST, saved) : [];
    const wasWarm = d.warmup;
    d.drops = []; d.pain = null;
    if (wasWarm) { d.warmup = false; const sug = E.suggestion(ST, d.exId, findItem(d.slot).it, { excludeSession: open.id }); if (sug.load != null) { d.load = sug.load; d.reps = sug.reps; d.rir = sug.rir; } }
    render();
    if (prs.length) toast('Récord de ' + prs.map(p => PR_LABEL[p.type]).join(', '), 'pr'); else toast('Serie guardada');
    const partner = partnerOf(open, d.slot);
    if (partner && !wasWarm) {
      const sets = E.sessionSets(ST, open.id);
      const mine = sets.filter(s => s.slot === d.slot && !s.warmup).length, theirs = sets.filter(s => s.slot === partner && !s.warmup).length;
      if (theirs < mine) { initDraft(partner); renderSheet(); toast('Superserie: ahora ' + E.exInfo(ST, UI.draft.exId).name); return; }
    }
    const { it } = findItem(d.slot);
    startTimer(wasWarm ? 60 : restFor(d.exId, it), nextLabelAfter(open, d.slot, d.exId));
  },
  tAdj: el => { TM.end += (+el.dataset.v) * 1000; TM.total = Math.max(TM.total + (+el.dataset.v), 1); if (TM.end > Date.now()) TM.done = false; tick(); },
  tSkip: () => stopTimer(),
  restSet: async el => { readDraftInputs(); await emit('EX_PREF', { exId: UI.draft.exId, rest: +el.dataset.v }); },
  super: async el => { readDraftInputs(); const o = E.openSession(ST); await emit('SUPERSET', { sessionId: o.id, a: UI.draft.slot, b: el.dataset.v }); toast('Superserie armada'); },
  unsuper: async el => { readDraftInputs(); const o = E.openSession(ST); await emit('SUPERSET', { sessionId: o.id, a: UI.draft.slot, b: el.dataset.v, off: true }); },
  exNote: el => emit('EX_PREF', { exId: el.dataset.v, note: el.value }, { silent: true }),
  delSet: el => emit('DEL', { id: el.dataset.v }),
  del: el => { UI.pick = UI.pick.filter(x => x !== el.dataset.v); emit('DEL', { id: el.dataset.v }); },
  close: () => closeSheet(),
  endSheet: () => openSheet('end', { fb: {}, note: '' }),
  fb: el => { readSheetFields(); const fb = UI.draft.fb; const m = el.dataset.m; fb[m] = { ...(fb[m] || {}), [el.dataset.q]: +el.dataset.v }; renderSheet(); },
  endSession: async el => {
    readSheetFields();
    const o = E.openSession(ST); const fb = UI.draft.fb || {}; const note = UI.draft.note || '';
    closeSheet(); stopTimer();
    if (o) {
      const evs = Object.entries(fb).filter(([, v]) => v.soreness != null && v.pump != null && v.workload != null).map(([m, v]) => ['FEEDBACK', { id: 'F' + uid(), sessionId: o.id, date: o.date, muscle: m, ...v }]);
      await emitMany([...evs, ['SESSION_END', { id: o.id, note }]]);
      if (evs.length) toast(`Sensaciones guardadas: ajustan ${evs.length} músculo${evs.length > 1 ? 's' : ''}`);
    }
    if (lock) { lock.release().catch(() => {}); lock = null; }
    if (el.dataset.v === 'backup') exportBackup();
  },
  discard: async el => { if (!armed(el, 'Tocá otra vez para descartar')) return; const o = E.openSession(ST); stopTimer(); if (o) await emit('DEL', { id: o.id }); },
  swimSheet: () => openSheet('swim', { date: today(), minutes: null, meters: null, rpe: null }),
  swimRpe: el => { readSheetFields(); UI.draft.rpe = +el.dataset.v; renderSheet(); },
  saveSwim: async () => { readSheetFields(); const s = UI.draft; if (!(s.minutes > 0) || !s.rpe) return toast('Faltan minutos o esfuerzo'); closeSheet(); await emit('SWIM', { id: 'W' + uid(), date: s.date, minutes: s.minutes, rpe: s.rpe, meters: s.meters }); toast('Nado guardado'); },
  bodySheet: () => openSheet('body', { date: today(), standard: true }),
  saveBody: async () => { readSheetFields(); const s = UI.draft; if (s.smm == null && s.weight == null) return toast('Cargá al menos peso o músculo'); closeSheet(); await emit('BODY', { id: 'B' + uid(), date: s.date, weight: s.weight, smm: s.smm, fat: s.fat, standard: !!s.standard }); toast('Medición guardada'); },
  measureSheet: () => openSheet('measure', { date: today() }),
  saveMeasure: async () => { readSheetFields(); const s = UI.draft; const v = ['waist', 'arm', 'chest', 'thigh', 'hip']; if (!v.some(k => s[k] > 0)) return toast('Cargá al menos una medida'); closeSheet(); await emit('MEASURE', { id: 'M' + uid(), date: s.date, ...Object.fromEntries(v.map(k => [k, s[k] ?? null])) }); toast('Medidas guardadas'); },
  weightSheet: () => openSheet('weight', { date: today() }),
  saveWeight: async () => { readSheetFields(); const s = UI.draft; if (!(s.kg > 0)) return toast('Peso inválido'); closeSheet(); await emit('WEIGHT', { id: 'P' + uid(), date: s.date, kg: s.kg }); toast('Peso guardado'); },
  photoAdd: async el => { try { const data = await compressImage(await readFile(el, 'url')); await emit('PHOTO', { id: 'Q' + uid(), date: today(), data }); toast('Foto guardada'); } catch { toast('No se pudo leer la imagen'); } finally { el.value = ''; } },
  photoPick: el => { const id = el.dataset.v; UI.pick = UI.pick.includes(id) ? UI.pick.filter(x => x !== id) : [...UI.pick, id].slice(-2); render(); },
  photoCmp: () => { if (UI.pick.length === 2) openSheet('photoCmp', { ids: UI.pick.slice().sort((a, b) => (ST.photos.find(p => p.id === a)?.date < ST.photos.find(p => p.id === b)?.date ? -1 : 1)) }); },
  phase: el => setSettings({ phase: el.value || null, phaseFrom: ST.settings.phaseFrom || today() }),
  phaseFrom: el => setSettings({ phaseFrom: el.value || null }),
  range: el => { const n = num(el.value); if (n != null) setSettings({ [el.dataset.v]: n }); },
  mesoStart: el => setSettings({ meso: el.value ? { start: el.value, weeks: ST.settings.meso?.weeks || 5 } : null }),
  mesoWeeks: el => setSettings({ meso: el.value ? { start: ST.settings.meso?.start || E.weekStart(today()), weeks: +el.value } : null }),
  priority: el => { const p = new Set(ST.settings.priorities || []); p.has(el.dataset.v) ? p.delete(el.dataset.v) : p.add(el.dataset.v); setSettings({ priorities: [...p] }); },
  minutes: el => setSettings({ sessionMinutes: +el.dataset.v }),
  restDef: el => setSettings({ [el.dataset.v]: +el.value }),
  gymSheet: () => openSheet('gymPick', {}),
  gymActive: async el => { const was = UI.sheet; await setSettings({ activeGym: el.dataset.v }); if (was === 'gymPick') closeSheet(); toast('Gimnasio: ' + E.activeGym(ST).name); },
  gymEdit: el => { const g = ST.settings.gyms.find(x => x.id === el.dataset.v); openSheet('gymEdit', g ? JSON.parse(JSON.stringify(g)) : { ...JSON.parse(JSON.stringify(E.DEFAULT_GYM)), id: 'g' + uid(), name: 'Otro gimnasio', isNew: true }); },
  gymSave: async () => {
    const g = UI.draft; const v = k => $(`#sheet [data-g=${k}]`)?.value;
    const out = { id: g.id, name: (v('name') || '').trim() || 'Gimnasio', bar: num(v('bar')) ?? 20, smithBar: num(v('smithBar')) ?? 0, machineStep: num(v('machineStep')) || 5, cableStep: num(v('cableStep')) || 2.5,
      plates: String(v('plates') || '').split(',').map(num).filter(x => x > 0).sort((a, b) => b - a), dumbbells: v('dumbbells') || '', unavailable: [...document.querySelectorAll('#sheet [data-un]')].filter(x => x.checked).map(x => x.dataset.un) };
    if (!out.plates.length) return toast('Faltan los discos');
    const gyms = ST.settings.gyms.filter(x => x.id !== g.id).concat(out);
    closeSheet(); await setSettings({ gyms, ...(g.isNew ? { activeGym: g.id } : {}) }); toast('Gimnasio guardado');
  },
  gymDel: async el => { if (!armed(el, 'Tocá otra vez para borrar')) return; const id = UI.draft.id; closeSheet(); const gyms = ST.settings.gyms.filter(x => x.id !== id); await setSettings({ gyms, activeGym: gyms[0].id }); },
  week: el => { UI.week = E.addDays(UI.week || E.weekStart(today()), +el.dataset.v); render(); },
  muscle: el => { UI.muscle = el.dataset.v; render(); },
  hist: el => openSheet('hist', { exId: el.dataset.v }),
  export: () => exportBackup(),
  copyAI: async () => { try { await navigator.clipboard.writeText(E.exportForAI(ST, today())); toast('Copiado: pegalo en Claude'); } catch { toast('No se pudo copiar'); } },
  copyBackup: async () => { try { await navigator.clipboard.writeText(JSON.stringify(E.makeBackup(EVENTS, APP_VERSION))); await emit('BACKUP', { events: EVENTS.length, via: 'portapapeles' }); toast('Respaldo copiado: pegalo en Notas o Archivos'); } catch { toast('No se pudo copiar'); } },
  pasteSheet: () => openSheet('paste', {}),
  savePaste: () => { const txt = $('#sheet [data-s=text]')?.value || ''; try { openSheet('confirmImport', { events: E.parseBackup(txt) }); } catch (e) { toast(e instanceof SyntaxError ? 'El texto no es JSON válido' : e.message); } },
  importBackup: async el => { try { openSheet('confirmImport', { events: E.parseBackup(await readFile(el)) }); } catch (e) { toast(e.message || 'Archivo inválido'); } finally { el.value = ''; } },
  doImport: async () => { const ev = UI.draft?.events; closeSheet(); if (!ev) return; await replaceAll(ev); render(); toast('Respaldo importado'); },
};

document.addEventListener('click', e => {
  const el = e.target.closest('[data-a]');
  if (!el || el.tagName === 'SELECT' || el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') return;
  const fn = A[el.dataset.a]; if (fn) { e.preventDefault(); fn(el); }
});
document.addEventListener('change', e => {
  const el = e.target.closest('select[data-a], input[data-a], textarea[data-a]');
  if (!el) return; const fn = A[el.dataset.a]; if (fn) fn(el);
});

boot();
