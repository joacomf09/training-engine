// FORZA — interfaz. La lógica vive en engine.js; acá se lee el estado y se emiten eventos.
import { numeric, invalidSet, draftKey, totals, monthGrid, comparePeriod } from './mobile.js';
import * as E from './engine.js';
import { lineChart, barChart, areaChart, sparkArea } from './charts.js';
import { muscleMap } from './body.js';
import { createCloud } from './cloud.js';
import * as R from './routines.js';
import * as L from './library.js';
import { createLookup } from './lookup.js';
const LOOKUP = createLookup();

export const APP_VERSION = '0.9.0';
const DB_NAME = 'training-engine', STORE = 'events';

let db, EVENTS = [], ST = E.replay([]);
const UI = {
  tab: 'hoy', screen: null, slot: null, week: null, sheet: null, draft: null, sdraft: null, update: null, pick: [], pose: 'frente', posef: null,
  prog: { sub: 'resumen', range: '12s', ex: null, metric: 'load', mweek: null, mm: null },
  saving: false, mapList: false, ajustes: 'plan',
};

// ---------- utilidades ----------
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const today = () => E.ymd(new Date());
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const num = numeric;
const f = n => (n == null || Number.isNaN(n) ? '–' : String(Math.round(n * 100) / 100).replace('.', ','));
const UNIT = { kg: 'kg', lb: 'lb/lado', placas: 'placas', pc: 'kg lastre' };
const UNIT_LONG = { kg: 'kg', lb: 'libras por lado', placas: 'placas', pc: 'kg de lastre' };
const DOW = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
const MON = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const fdate = s => { if (!s) return ''; const d = E.parseYmd(s); return `${DOW[d.getDay()]} ${d.getDate()} ${MON[d.getMonth()]}`; };
const fshort = s => { const d = E.parseYmd(s); return `${d.getDate()} ${MON[d.getMonth()]}`; };
const mmss = s => { s = Math.max(0, Math.round(s)); return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; };
const msShort = s => `${Math.floor(Math.abs(s) / 60)}:${String(Math.abs(s) % 60).padStart(2, '0')}`;
const plural = (n, a, b) => `${f(n)} ${n === 1 ? a : b}`;
const norm = s => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const techUrl = name => `https://www.youtube.com/results?search_query=${encodeURIComponent(name + ' técnica gimnasio')}`;
const PR_LABEL = { peso: 'peso', e1RM: 'fuerza estimada', reps: 'repeticiones', volumen: 'volumen de serie' };
const EQUIP_LABEL = { barra: 'Barra', mancuerna: 'Mancuernas', maquina: 'Máquina', polea: 'Polea', disco: 'Máquina de discos', smith: 'Smith', pc: 'Peso corporal' };
const PAIN = [['rodilla', 'Rodilla'], ['hombro', 'Hombro'], ['codo', 'Codo'], ['lumbar', 'Zona lumbar'], ['otra', 'Otra']];
const ICON = {
  back: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>',
};
const LS = {
  get(k) { try { return JSON.parse(localStorage.getItem('te.' + k) || 'null'); } catch { return null; } },
  set(k, v) { try { v == null ? localStorage.removeItem('te.' + k) : localStorage.setItem('te.' + k, JSON.stringify(v)); } catch {} },
};
function toast(msg, kind = '', action = null) {
  const t = $('#toast');
  t.innerHTML = `<span>${esc(msg)}</span>${action ? `<button data-a="${action.a}" data-v="${esc(action.v || '')}">${esc(action.label)}</button>` : ''}`;
  t.className = 'toast on ' + kind; clearTimeout(toast.t);
  toast.t = setTimeout(() => { t.className = 'toast ' + kind; }, action ? 6000 : kind === 'pr' ? 3200 : 2000);
}
const announce = msg => { const a = $('#announce'); a.textContent = ''; setTimeout(() => { a.textContent = msg; }, 50); };

// ---------- IndexedDB (log de eventos append-only) ----------
function openDB() {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB_NAME, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE, { keyPath: 'seq' });
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
}
const tx = (mode, fn) => new Promise((res, rej) => { const t = db.transaction(STORE, mode); const s = t.objectStore(STORE); const out = fn(s); t.oncomplete = () => res(out?.result ?? out); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error || new Error('abortada')); });
const loadAll = () => tx('readonly', s => s.getAll());
// La serie no figura como guardada hasta que la escritura local se confirma (oncomplete).
// 0.6.1: las escrituras pasan por una cola y el número de orden se reserva DENTRO de la transacción,
// leyendo la última clave guardada (también la de otra pestaña). add() nunca sobrescribe un evento.
let writeQueue = Promise.resolve();
const queued = fn => { const run = writeQueue.then(fn, fn); writeQueue = run.catch(() => {}); return run; };
function appendTx(list) {
  return new Promise((res, rej) => {
    const t = db.transaction(STORE, 'readwrite'), s = t.objectStore(STORE);
    let evs = [], last = 0;
    const cur = s.openCursor(null, 'prev');
    cur.onsuccess = () => {
      last = cur.result ? cur.result.key : 0;
      let seq = last;
      evs = list.map(([type, payload]) => ({ seq: ++seq, id: uid(), ts: new Date().toISOString(), type, payload, v: 1, subject_id: 'me' }));
      evs.forEach(e => s.add(e));
    };
    t.oncomplete = () => res({ evs, last }); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error || new Error('abortada'));
  });
}
function emitMany(list, opts = {}) {
  return queued(async () => {
    const { evs, last } = await appendTx(list);
    // Si otra pestaña escribió mientras tanto, la memoria se reconcilia con lo guardado.
    if (last !== (EVENTS.length ? EVENTS[EVENTS.length - 1].seq : 0)) EVENTS = (await loadAll()).sort((a, b) => a.seq - b.seq);
    else EVENTS.push(...evs);
    ST = E.replay(EVENTS);
    if (!opts.silent) render();
    return evs;
  });
}
const emit = (type, payload, opts) => emitMany([[type, payload]], opts);
function replaceAll(events) {
  return queued(async () => {
    await tx('readwrite', s => { s.clear(); events.forEach(e => s.add(e)); });
    EVENTS = (await loadAll()).sort((a, b) => a.seq - b.seq);
    ST = E.replay(EVENTS);
  });
}

// ---------- arranque ----------
async function boot() {
  try { db = await openDB(); } catch (e) { $('#app').innerHTML = `<div class="card">No se pudo abrir el almacenamiento del teléfono: ${esc(e.message)}</div>`; return; }
  EVENTS = (await loadAll()).sort((a, b) => a.seq - b.seq);
  if (!EVENTS.length) await emit('INIT', { settings: E.DEFAULT_SETTINGS, app_version: APP_VERSION }, { silent: true });
  ST = E.replay(EVENTS);
  await migratePrefs();
  if (ST.prefs.theme && ST.prefs.theme !== LS.get('theme')) { LS.set('theme', ST.prefs.theme); document.documentElement.dataset.theme = ST.prefs.theme; }
  try { navigator.storage?.persist?.(); } catch {}
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
  // Recuperar sesión, temporizador y borrador al reabrir.
  const open = E.openSession(ST);
  restoreTimer();
  if (open && !open.stale) {
    UI.screen = 'session';
    const d = LS.get('draft');
    if (d && d.sessionId === open.id) { if (ST.sets.some(s=>s.id===d.setId) || (d.context && d.context !== E.currentKey(ST,d.exId))) initDraft(d.slot,d.exId);
      else { UI.draft={ ...d, setId: 'T' + uid() }; saveDraft(); } UI.slot = d.slot; UI.screen = 'log'; }
  }
  if (location.hash.includes('access_token=')) { try { CLOUD.handleRedirect(location.hash); toast('Sesión iniciada con Google'); UI.tab = 'ajustes'; UI.ajustes = 'datos'; } catch {} history.replaceState(null, '', location.pathname); }
  render(); checkUpdate();
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { checkUpdate(); keepAwake(); tick(); if (UI.tab === 'hoy' && !UI.screen) render(); } });
  setInterval(tick, 250);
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
  try { for (const p of ['app.js', 'engine.js', 'charts.js', 'body.js', 'mobile.js', 'routines.js', 'library.js', 'lookup.js', 'cloud.js', 'atlas.webp', 'index.html', 'sw.js', 'manifest.webmanifest']) await fetch(p, { cache: 'reload' }); location.replace(location.pathname + '?v=' + UI.update); }
  catch { toast('No se pudo actualizar'); }
}

// ---------- pantalla encendida ----------
let lock = null;
async function keepAwake() {
  if(prefs().sleep) return;
  try { const o = E.openSession(ST); if (o && !o.stale && !lock && navigator.wakeLock) { lock = await navigator.wakeLock.request('screen'); lock.addEventListener('release', () => { lock = null; }); } } catch {}
}

// ---------- temporizador de descanso (B con anillo A; flotante C) ----------
// Vencimiento absoluto (end) guardado en localStorage: sobrevive a navegar, bloquear la pantalla y recargar.
const TM = { end: 0, total: 0, label: '', slot: null, exId: null, sessionId: null, mode: 'panel', done: false };
let AC;
function ensureAudio() { try { AC = AC || new (window.AudioContext || window.webkitAudioContext)(); if (AC.state === 'suspended') AC.resume(); } catch {} }
function beep() {
  if (!prefs().silent) try {
    ensureAudio(); if (!AC) throw new Error('Audio no disponible');
    [0, 0.28, 0.56].forEach(t => { const o = AC.createOscillator(), g = AC.createGain(); o.frequency.value = 880; o.connect(g); g.connect(AC.destination); const n = AC.currentTime + t; g.gain.setValueAtTime(0.0001, n); g.gain.exponentialRampToValueAtTime(0.35, n + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, n + 0.2); o.start(n); o.stop(n + 0.22); });
  } catch {}
  try { if (!prefs().noVibration && navigator.userActivation?.hasBeenActive !== false) navigator.vibrate?.([200, 100, 200]); } catch {}
}
const persistTimer = () => LS.set('timer', TM.end ? { ...TM } : null);
function restoreTimer() {
  const t = LS.get('timer'); if (!t?.end) return;
  const open = E.openSession(ST);
  if (!open || open.id !== t.sessionId || Date.now() - t.end > 180e3) return LS.set('timer', null);
  Object.assign(TM, t, { mode: t.mode === 'full' ? 'panel' : t.mode });
  if (Date.now() >= TM.end) TM.done = true;
}
function startRest(sec, ctx) {
  Object.assign(TM, { total: sec, end: Date.now() + sec * 1000, done: false, mode: 'panel', ...ctx });
  persistTimer();
}
function stopTimer() { TM.end = 0; TM.done = false; persistTimer(); }
const timerOn = () => TM.end > 0;
const left = () => Math.round((TM.end - Date.now()) / 1000);
function ringSVG(frac) {
  const r = 54, c = 2 * Math.PI * r;
  return `<svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="${r}" fill="none" stroke="var(--soft2)" stroke-width="8"/><circle class="arc" cx="60" cy="60" r="${r}" fill="none" stroke="var(--accent)" stroke-width="8" stroke-linecap="round" stroke-dasharray="${c.toFixed(1)}" stroke-dashoffset="${(c * (1 - frac)).toFixed(1)}"/></svg>`;
}
const timerFrac = () => Math.max(0, Math.min(1, left() / Math.max(1, TM.total)));
const timerText = () => (TM.done ? mmss(0) : mmss(left()));
function tick() {
  // cronómetro de sesión
  const o = E.openSession(ST);
  if (o && !o.stale) { const e = E.sessionElapsed(o); document.querySelectorAll('.swclock').forEach(x => { x.textContent = hms(e.ms); x.classList.toggle('paused', e.paused); }); }
  if (!timerOn()) { document.body.classList.remove('countdown'); $('#float').className = ''; $('#full').className = ''; document.body.classList.remove('floating'); return; }
  const l = left();
  document.body.classList.toggle("countdown", l>0 && l<=5);
  if (l <= 0 && !TM.done) { TM.done = true; beep(); announce('Descanso terminado'); persistTimer(); render(); return; }
  if (l < -180) { stopTimer(); render(); return; }
  const c = 2 * Math.PI * 54, frac = timerFrac();
  document.querySelectorAll('.ring .arc').forEach(a => a.setAttribute('stroke-dashoffset', (c * (1 - frac)).toFixed(1)));
  document.querySelectorAll('.ring .t').forEach(t => { t.textContent = timerText(); });
  document.querySelectorAll('.ring .l').forEach(t => { t.textContent = TM.done ? `Terminado · hace ${msShort(-l)}` : 'Descanso'; });
  document.querySelectorAll('.rest').forEach(r => r.classList.toggle('done', TM.done));
  // flotante: visible cuando el panel no está a la vista
  const panelVisible = UI.screen === 'log' && UI.slot === TM.slot && TM.mode === 'panel' && !UI.sheet;
  const fl = $('#float');
  if (TM.mode === 'full') { renderFull(); fl.className = ''; document.body.classList.remove('floating'); return; }
  $('#full').className = '';
  if (panelVisible) { fl.className = ''; document.body.classList.remove('floating'); return; }
  if (!fl.dataset.built || fl.dataset.built !== String(TM.end)) {
    fl.dataset.built = String(TM.end);
    fl.innerHTML = `<button class="grow" data-a="tOpen" style="background:none;min-width:0;text-align:left;padding:0;display:flex;align-items:center;gap:10px" aria-label="Abrir descanso"><span class="t"></span><span class="l"></span></button><button data-a="tAdj" data-v="-15" aria-label="Restar 15 segundos">−15</button><button data-a="tAdj" data-v="15" aria-label="Sumar 15 segundos">+15</button><button data-a="tSkip" aria-label="Terminar descanso">✓</button>`;
  }
  fl.className = 'on' + (TM.done ? ' done' : '');
  document.body.classList.add('floating');
  fl.querySelector('.t').textContent = TM.done ? 'Listo' : mmss(l);
  fl.querySelector('.l').textContent = TM.done ? `Descanso terminado · ${TM.label}` : TM.label;
}
function renderFull() {
  const el = $('#full');
  if (el.className !== 'on') {
    el.innerHTML = `<div class="kicker">${esc(TM.label)}</div><button class="ring" data-a="tMin" aria-label="Volver al tamaño normal">${ringSVG(timerFrac())}<span class="c"><span class="t">${timerText()}</span><span class="l">Descanso</span></span></button>
      <div class="row"><button data-a="tAdj" data-v="-15">−15 s</button><button data-a="tAdj" data-v="15">+15 s</button></div>
      <div class="row"><button class="btn" data-a="tMin">Reducir</button><button class="btn" data-a="tFloat">Minimizar</button><button class="btn primary" data-a="tSkip">Terminar</button></div>`;
    el.className = 'on';
  }
}

// ---------- render ----------
const TAB_ICONS = {
  hoy: '<path d="M6 9v6M18 9v6M3 11v2M21 11v2M6 12h12" stroke-width="2.4" stroke-linecap="round"/>',
  semana: '<rect x="3.5" y="5" width="17" height="15" rx="2.5" stroke-width="2"/><path d="M3.5 10h17M8 3v4M16 3v4" stroke-width="2" stroke-linecap="round"/>',
  progreso: '<path d="M5 20v-6M12 20V9M19 20V4" stroke-width="2.6" stroke-linecap="round"/>',
  cuerpo: '<circle cx="12" cy="5" r="2.5" stroke-width="2"/><path d="M5 9h14M12 9v6M12 15l-4 6M12 15l4 6" stroke-width="2" stroke-linecap="round"/>',
  ajustes: '<circle cx="12" cy="12" r="3" stroke-width="2"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1" stroke-width="2" stroke-linecap="round"/>',
};
function render() {
  const inLog = UI.tab==='hoy' && UI.screen === 'log' && UI.draft;
  document.body.classList.toggle('logging',!!inLog);
  document.body.classList.toggle('still',!!prefs().still);
  const views = { hoy: vHoy, semana: vSemana, progreso: vProgreso, cuerpo: vCuerpo, ajustes: vAjustes };
  const banner = UI.update ? `<div class="banner"><div class="grow">Versión ${esc(UI.update)} disponible</div><button class="btn small" data-a="update">Actualizar</button></div>` : '';
  let body;
  if (UI.tab === 'hoy' && UI.screen === 'log' && UI.draft) body = vLog();
  else if (UI.tab === 'hoy' && UI.screen === 'prep' && UI.prep) body = vPrep();
  else if (UI.tab === 'hoy' && UI.screen === 'library') body = vLibrary();
  else if (UI.tab === 'hoy' && UI.screen === 'session') { const o = E.openSession(ST); body = o && !o.stale ? vSession(o) : (UI.screen = null, vHoy()); }
  else body = views[UI.tab]();
  $('#app').innerHTML = banner + body;
  $('#tabs').hidden = !!inLog;
  $('#tabs').innerHTML = [['hoy', 'Hoy'], ['semana', 'Semana'], ['progreso', 'Progreso'], ['cuerpo', 'Cuerpo'], ['ajustes', 'Ajustes']]
    .map(([k, l]) => `<button data-a="tab" data-v="${k}" ${UI.tab === k ? 'aria-current="page"' : ''}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" aria-hidden="true">${TAB_ICONS[k]}</svg>${l}</button>`).join('');
  renderCTA();
  if (UI.sheet) renderSheet();
  const fl = $('#float'); fl.dataset.built = '';
  if (TM.mode === 'full' && timerOn()) $('#full').className = ''; // reconstruir
  tick();
}
function renderCTA() {
  const el = $('#cta');
  const open = E.openSession(ST);
  if (UI.tab !== 'hoy' || UI.screen) { el.hidden = true; return; }
  el.hidden = false;
  if (open && !open.stale) el.innerHTML = `<button class="btn primary block" data-a="backToSession">Continuar sesión · <span class="swclock">${hms(E.sessionElapsed(open).ms)}</span></button>`;
  else { const nx = UI.hoyDay || E.nextRefDay(ST); el.innerHTML = `<button class="btn primary block" data-a="start" data-v="${nx}">Empezar ${esc(E.refDay(nx)?.name || 'sesión')}</button>`; }
}
function hms(ms) { const t = Math.floor(ms / 1000), h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), s = t % 60; return (h ? h + ':' + String(m).padStart(2, '0') : String(m)) + ':' + String(s).padStart(2, '0'); }

// ---------- piezas compartidas ----------
function mesoBadge(mi) {
  if (!mi?.active) return '';
  return mi.deload ? `<span class="pill blue">Descarga · semana ${mi.weeks}</span>` : `<span class="pill line">Bloque ${mi.cycle} · semana ${mi.week}/${mi.weeks}</span>`;
}
const rx = it => (it.amrap ? `${it.sets}×fallo` : `${it.sets}×${it.lo === it.hi ? it.lo : `${it.lo}–${it.hi}`}`);
function prescription(it) {
  if (it.free) return 'Agregado';
  return `${rx(it)}${it.warm ? ' · calentamiento' : ` · RIR ${it.rir}`}${it.drop ? (it.drop === 2 ? ' · doble drop' : ' · drop') : ''}`;
}
// "120 kg × 11" con el dato a mejorar en lima.
function liftHTML(load, reps, unit, focus, cls = 'v') {
  const L = `<span${focus === 'load' ? ' class="hi"' : ''}>${f(load)} ${esc(UNIT[unit] || unit)}</span>`;
  const R = `<span${focus === 'reps' ? ' class="hi"' : ''}>${reps ?? '–'}</span>`;
  return `<div class="${cls}">${L}<span class="x">×</span>${R}</div>`;
}
function focusMsg(sug) {
  if (!sug || !sug.prev) return '';
  if (sug.kind === 'molestia') return 'Sin aumentos por molestias';
  if (sug.focus === 'reps') { const d = sug.reps - sug.prev.reps; return `Sumá ${d} ${d === 1 ? 'repetición' : 'repeticiones'}`; }
  if (sug.focus === 'load') { const d = Math.round((sug.load - sug.prev.load) * 100) / 100; return d > 0 ? `Subí ${f(d)} ${UNIT[E.exInfo(ST, sug.exId)?.unit] || 'kg'}` : `Bajá a ${f(sug.load)}`; }
  return sug.kind === 'consolidar' ? 'Consolidá la marca' : 'Repetí la marca';
}
function emptyCTA(text) {
  const open = E.openSession(ST);
  return `<div class="card empty"><p>${esc(text)}</p>${open && !open.stale ? '<button class="btn primary" data-a="goSession">Continuar sesión</button>' : '<button class="btn primary" data-a="goHoy">Registrar primera serie</button>'}</div>`;
}

// ---------- Hoy ----------
function vHoy() {
  const open = E.openSession(ST);
  const t = today();
  let h = `<div class="top"><div class="brand"><img src="forza-180.png" alt="" width="40" height="40">FORZA</div><button class="gymchip" data-a="gymSheet" aria-label="Cambiar gimnasio">${esc(E.activeGym(ST).name)} ▾</button></div>`;
  if (open?.stale) h += `<div class="card"><h3>Quedó una sesión abierta del ${fdate(open.date)}</h3><div class="row"><button class="btn" data-a="endStale">Cerrarla</button><button class="btn ghost" data-a="resume">Seguir en ella</button></div></div>`;
  if (open && !open.stale && !open.dayId && !open.plan?.length) return h + '<h1>Sesión libre</h1>'+mapCard()+weekCard(t);
  if(prefs().name||prefs().objective)h+=`<p class="tiny">${[prefs().name,prefs().objective].filter(Boolean).map(esc).join(' · ')}</p>`;
  const live = open && !open.stale && (open.dayId || open.plan?.length) ? open : null;
  const nx = live?.dayId || UI.hoyDay || E.nextRefDay(ST), plan = E.planDay(ST, nx, t);
  if (live && !live.dayId) plan.day = { name: live.name || 'Entrenamiento' };
  if(live?.plan?.length) {
    plan.items=live.plan;
    plan.total=live.plan.reduce((n,x)=>n+(x.sets||0),0);
  }
  h += `<div class="dayhead" ><div class="row between"><span class="kicker">${live ? 'En curso' : 'Hoy toca'}</span>${mesoBadge(plan.meso)}</div><h1>${esc(plan.day.name)}</h1>
    <div class="sub">${plural(plan.items.length, 'ejercicio', 'ejercicios')} · ${plan.total} series · ~${plan.minutes} min</div></div>`;
  if (!live) {
    const wp = R.planForDate(ST, t);
    if (wp?.split) h += `<div class="card tight"><div class="kicker">Tu plan · ${esc(wp.plan.name)}</div><div class="row between"><b>Hoy toca ${esc(R.SPLITS[wp.split].name)}</b><button class="btn small primary" data-a="prepOpen" data-v="${wp.split}">Preparar</button></div></div>`;
    else if (wp?.rest) h += `<div class="card tight"><div class="kicker">Tu plan · ${esc(wp.plan.name)}</div><span class="sub">Hoy es descanso. Próximo: ${R.DOW[wp.next.dow]} · ${esc(R.SPLITS[wp.next.split].name)}</span></div>`;
  }
  // Accesos siempre visibles: la biblioteca también se consulta con una sesión en curso.
  h += `<div class="row" style="gap:8px;margin:8px 0"><button class="btn grow" data-a="prepOpen">Preparar entrenamiento</button><button class="btn grow" data-a="libOpen">Ejercicios</button></div>`;
  // 1-2. mapa muscular (días desde el último entrenamiento) + recuperación estimada
  h += mapCard();
  if (!ST.sets.length && !prefs().guideSeen) h+=`<section class="card"><h3>Tu primera serie</h3><p>Elegí un ejercicio, anotá el peso y las repeticiones. En RIR marcá cuántas repeticiones más podrías haber hecho. Al guardar empieza el descanso.</p><button class="btn small" data-a="guideSeen">Entendido</button></section>`;
  if (ST.sets.length && !prefs().hideRecovery) h += '<details class="more"><summary>Recuperación estimada</summary>'+recoveryCard()+'</details>';
  // 3. objetivos de progresión (los dos fijos)
  const anchors = plan.items.filter(i => i.anchor);
  if(anchors.length) h += `<h2>Objetivos de hoy</h2><div class="goals">${anchors.map(it => goalCard(it)).join('')}</div>`;
  // 4. ejercicios recomendados
  if(!live) h += `<h2>Ejercicios recomendados</h2><div class="plan">${plan.items.map((it, i) => `<button class="it" data-a="planWhy" data-v="${i}"><span class="n">${String(i + 1).padStart(2, '0')}</span><span class="sep"></span><span class="grow"><b>${esc(E.exInfo(ST, it.ex).name)}</b>${it.anchor ? ' <span class="pill line" style="font-size:.6875rem;padding:0 7px">fijo</span>' : ''}</span><span class="rx">${rx(it)}</span></button>`).join('')}</div>
    <div class="lbl"><span>Cambiar día</span></div><div class="daychips">${E.REFERENCE.days.map(d => `<button data-a="pickDay" data-v="${d.id}" ${d.id === nx ? 'aria-pressed="true" style="border-color:var(--hi);color:var(--hi)"' : ''}>${esc(d.name)}</button>`).join('')}<button data-a="start" data-v="">Sesión libre</button></div>`;
  // 5. resumen semanal
  if (!prefs().hideWeek) h += weekCard(t);
  // 6. récords
  if (!prefs().hideRecords) h += recordsCard();
  // 7. natación
  h += (prefs().hideSwim ? '' : swimCard()) + backupNudge();
  return h;
}
function mapCard() {
  const t = today(), rec = E.muscleRecency(ST, t);
  const colors = Object.fromEntries(Object.entries(rec).map(([m, r]) => [m, r.color]));
  const groups = [[0, 'Hoy'], [1, 'Ayer'], [2, 'Hace 2 días'], [3, 'Hace 3 días']];
  const any = Object.values(rec).some(r => r.date);
  const sore = E.MUSCLES.filter(([m]) => E.muscleDetail(ST, m, t).sore);
  return `<div class="card mapcard ${any ? '' : 'newmap'}"><div class="row between"><h3 style="margin:0">Último entrenamiento por músculo</h3><button class="link" data-a="mapList" aria-pressed="${UI.mapList}">${UI.mapList ? 'Ver mapa' : 'Ver lista'}</button></div>
    ${UI.mapList ? `<div class="rows">${E.MUSCLES.map(([m, n]) => `<button class="rowbtn" data-a="muscleTap" data-v="${m}"><span class="row between" style="min-height:44px;padding:0 4px"><span class="row"><i style="width:12px;height:12px;border-radius:4px;background:${rec[m].color};display:inline-block"></i>${n}</span><span class="sub">${rec[m].label}${rec[m].date ? ' · ' + fshort(rec[m].date) : ''}</span></span></button>`).join('')}</div>`
      : muscleMap(colors, { label: 'Mapa muscular: tiempo desde el último entrenamiento de cada músculo. Tocá un músculo para ver el detalle.' })}
    <div class="legend"><span><i style="background:#C4FF30"></i>Hoy o ayer</span><span><i style="background:#90AC44"></i>Hace 2 días</span><span><i style="background:#59633F"></i>Hace 3 días</span><span><i style="background:#414751;outline:1px solid var(--soft2)"></i>4 días o más · sin datos</span></div>
    ${sore.length ? `<p style="margin-top:8px"><span class="pill sore">Sore</span> <span class="sub">Molestias declaradas: ${esc(sore.map(x => x[1]).join(', '))}</span></p>` : ''}
    ${any ? '' : '<p class="tiny">Sin datos todavía: el mapa se pinta con tu primera serie dura.</p>'}
    <span class="srlist">${groups.map(([d, l]) => { const ms = E.MUSCLES.filter(([m]) => rec[m].days === d).map(x => x[1]); return ms.length ? `${l}: ${ms.join(', ')}. ` : ''; }).join('')}</span></div>`;
}
function recoveryCard() {
  const rec = E.recoveryMap(ST);
  const loaded = E.MUSCLES.filter(([m]) => rec[m] < 70);
  return `<div class="card tight"><div class="row between"><h3 style="margin:0">Recuperación estimada</h3><span class="tiny">modelo · 72 h</span></div>
    ${loaded.length ? `<div class="rows">${loaded.map(([m, n]) => `<div><span>${n}</span><span class="row" style="gap:8px"><span class="bar" style="width:90px"><i style="width:${rec[m]}%;background:${rec[m] < 40 ? 'var(--bad)' : 'var(--warn)'}"></i></span><span class="num sub" style="width:40px;text-align:right">${rec[m]} %</span></span></div>`).join('')}</div>`
      : '<p class="sub">Ningún músculo por debajo del 70 % según el modelo.</p>'}
    <p class="tiny">Estimación por series duras y horas transcurridas. Es distinta del mapa (días de calendario) y de las molestias que declares. Orienta, no decide el plan.</p></div>`;
}
function goalCard(it) {
  const ex = E.exInfo(ST, it.ex), sug = { ...E.suggestion(ST, it.ex, it,{excludeSession:E.openSession(ST)?.id}), exId: it.ex };
  const tl = E.exerciseTimeline(ST, it.ex).slice(-6);
  if (sug.kind === 'nuevo' || sug.load == null) return `<button class="goal" data-a="progEx" data-v="${it.ex}"><div class="ex">${esc(ex.name)}</div><div class="v">Primera vez</div><div class="msg">${esc(rx(it))} · RIR ${it.rir}</div><div class="why">Elegí una carga con la que llegues a ${it.lo ?? '?'} reps dejando ~${it.rir} en reserva.</div></button>`;
  return `<button class="goal" data-a="progEx" data-v="${it.ex}"><div class="ex">${esc(ex.name)}</div>${liftHTML(sug.load, sug.reps, ex.unit, sug.focus)}<div class="msg">${esc(focusMsg(sug))}</div><div class="why">Anterior ${f(sug.prev.load)} × ${sug.prev.reps}${sug.prev.rir != null ? ` · RIR ${sug.prev.rir}` : ''}</div>
    ${tl.length >= 2 ? `<div style="margin-top:6px">${areaChart({ points: tl.map(x => ({ label: fshort(x.date), y: x.top })), h: 70, label: `Carga máxima de ${ex.name}`, yFmt: v => f(Math.round(v)) })}</div>` : ''}</button>`;
}
function weekCard(t) {
  const ws = E.weekStart(t), w = E.weekSets(ST, ws), S = ST.settings;
  const ss = Object.values(ST.sessions).filter(s => s.date >= ws && s.date < w.we);
  const done = ss.filter(s => s.end).length, live = ss.filter(s => !s.end).length;
  const top = E.MUSCLES.map(([m, n]) => ({ m, n, v: w.frac[m] })).filter(x => x.v > 0).sort((a, b) => b.v - a.v).slice(0, 4);
  const sw = E.swimWeek(ST, ws);
  const strip = [0, 1, 2, 3, 4, 5, 6].map(i => {
    const d = E.addDays(ws, i), s = ss.filter(x => x.date === d), swd = ST.swims.filter(x => x.date === d);
    return `<div class="${d === t ? 'today' : ''}">${DOW[E.parseYmd(d).getDay()]}<b>${E.parseYmd(d).getDate()}</b>${s.map(x => `<i class="${x.end ? '' : 'open'}">${esc((E.sessionName(x)).split(' ')[0])}</i>`).join('')}${swd.map(() => '<i class="sw">Nado</i>').join('')}</div>`;
  }).join('');
  return `<h2>Esta semana</h2><div class="card"><div class="stats"><div class="stat"><b>${done}</b><span>${done === 1 ? 'completada' : 'completadas'}${live ? ` · ${live} en curso` : ''}</span></div><div class="stat"><b>${w.hardTotal}</b><span>series duras</span></div><div class="stat"><b>${sw.count}</b><span>${sw.count === 1 ? 'nado' : 'nados'}</span></div></div>
    <div class="strip">${strip}</div>
    ${top.length ? `<div style="margin-top:10px">${top.map(x => vbarRow(x.n, x.v, S, `data-a="tab" data-v="semana"`)).join('')}</div>` : '<p class="sub" style="margin-top:10px">Sin actividad esta semana.</p>'}</div>`;
}
function vbarRow(name, v, S, attrs = '', right = null) {
  const max = Math.max(S.rangeHigh + 2, v);
  const st = E.volumeStatus(v, S);
  return `<button class="vrow" ${attrs}><span>${esc(name)}</span><span class="num"><b>${f(v)}</b> <span class="tiny">${right ?? `/ ${S.rangeWork}–${S.rangeHigh}`}</span></span><span class="vbar"><i style="width:${Math.min(100, (v / max) * 100)}%;background:${STATUS_COLOR[st]}"></i><span class="mk" style="left:${(S.rangeWork / max) * 100}%"></span><span class="mk" style="left:${(S.rangeHigh / max) * 100}%"></span></span></button>`;
}
function recordsCard() {
  const prs = [];
  for (const s of [...ST.sets].sort((a, b) => b.seq - a.seq)) { if (prs.length >= 5) break; const p = E.prsForSet(ST, s); if (p.length) prs.push({ s, p }); }
  if (!prs.length) return `<h2>Récords personales</h2><div class="card sub">Tus récords aparecen cuando superes una marca anterior comparable (mismo ejercicio, unidad y equipo).</div>`;
  return `<h2>Récords personales</h2><div class="card tight rows">${prs.map(({ s, p }) => `<div><span><b>${esc(E.exInfo(ST, s.exId).name)}</b><br><span class="tiny">${fdate(s.date)} · ${esc(p.map(x => PR_LABEL[x.type]).join(', '))}</span></span><span class="num disp" style="font-size:1.125rem">${f(s.load)} × ${s.reps}</span></div>`).join('')}</div>`;
}
function swimCard() {
  const w = E.swimWeek(ST, E.weekStart(today()));
  return `<h2>Natación y actividad complementaria</h2><div class="card row"><div class="grow"><div class="sub">${plural(w.count, 'nado', 'nados')} esta semana · ${w.minutes} min${w.meters ? ` · ${w.meters} m` : ''}</div><div class="tiny">Carga ${w.load} (minutos × esfuerzo). No suma series de fuerza.</div></div><button class="btn" data-a="swimSheet">+ Nado</button></div>`;
}
function backupNudge() {
  if (!ST.sets.length) return '';
  const days = ST.lastBackup ? (Date.now() - new Date(ST.lastBackup)) / 864e5 : Infinity;
  if (days < 7) return '';
  return `<div class="note">${ST.lastBackup ? `Último respaldo hace ${Math.floor(days)} días (${new Date(ST.lastBackup).toLocaleDateString('es-ES')}).` : 'Todavía no hiciste ningún respaldo.'} Si borrás el ícono sin respaldar, se pierde todo. <button class="btn small" data-a="exportSheet">Respaldar ahora</button></div>`;
}

// ---------- sesión ----------
function sessionItems(open) {
  const day = E.refDay(open.dayId);
  const items = (open.plan || []).map((it, i) => ({ ...it, slot: 'i' + i }));
  const sets = E.sessionSets(ST, open.id);
  for (const [k,ex] of Object.entries(LS.get('draftSlots')||{})){
    if(!k.startsWith(open.id+'/x'))continue;
    const slot=k.slice(open.id.length+1);
    if(!sets.some(x=>x.slot===slot)&&!items.some(x=>x.slot===slot))items.push({slot,ex,free:true,sets:3,lo:8,hi:12,rir:1});
  }
  const extra = [...new Set(sets.filter(s => s.slot?.startsWith('x')).map(s => s.slot))].map(slot => ({ ex: sets.find(s => s.slot === slot).exId, slot, free: true, sets: 3, lo: 8, hi: 12, rir: 1 }));
  return { day, items: [...items, ...extra], sets };
}
const partnerOf = (open, slot) => { const p = (open.supersets || []).find(x => x.a === slot || x.b === slot); return p ? (p.a === slot ? p.b : p.a) : null; };
function ssTags(open, items) {
  const tags = {}; let g = 0;
  for (const it of items) { if (tags[it.slot]) continue; const p = partnerOf(open, it.slot); if (p) { const L = String.fromCharCode(65 + g++); tags[it.slot] = L + '1'; tags[p] = L + '2'; } }
  return tags;
}
function itemTile(open, it, sets, n, tag) {
  const done = sets.filter(s => s.slot === it.slot);
  const exId = done.at(-1)?.exId || (UI.draft?.slot === it.slot ? UI.draft.exId : it.ex);
  const ex = E.exInfo(ST, exId);
  const work = done.filter(s => !s.warmup).length;
  const target = it.sets || 0;
  const sug = it.free ? null : E.suggestion(ST, exId, it, { excludeSession: open.id });
  const sugTxt = sug && sug.load != null && !it.warm && !open.deload ? ` · hoy ${f(sug.load)} × ${sug.reps}` : '';
  const prs = done.reduce((a, s) => a + (E.prsForSet(ST, s).length ? 1 : 0), 0);
  const ok = target && work >= target;
  return `<button class="item ${ok ? 'done' : ''}" data-a="openEx" data-v="${it.slot}">${tag ? `<span class="tag">${tag}</span>` : `<span class="tag">${String(n).padStart(2, '0')}</span>`}<div class="grow"><div class="name">${esc(ex.name)}${it.anchor ? ' <span class="pill line" style="font-size:.6875rem;padding:0 7px">fijo</span>' : ''}${it.free ? ' <span class="pill" style="font-size:.6875rem;padding:0 7px">extra</span>' : ''}${prs ? ' <span class="pill gold" style="font-size:.6875rem;padding:0 7px">récord</span>' : ''}</div><div class="sub">${esc(prescription(it))}${esc(sugTxt)}</div></div><span class="cnt">${work}/${target || '·'}</span></button>`;
}
function vSession(open) {
  const { day, items, sets } = sessionItems(open);
  const planned = items.reduce((a, i) => a + (i.sets || 0), 0);
  const work = sets.filter(s => !s.warmup).length;
  const el = E.sessionElapsed(open);
  const tags = ssTags(open, items);
  let h = `<div class="top"><button class="back" data-a="toOverview">${ICON.back}Hoy</button><div class="clockline"><span class="swclock ${el.paused ? 'paused' : ''}">${hms(el.ms)}</span><button class="btn small" data-a="pauseSession" aria-label="${el.paused ? 'Seguir' : 'Pausar'} el cronómetro">${el.paused ? '▶' : '❚❚'}</button></div></div>
    <h1>${esc(day ? day.name : (open.name || 'Sesión libre'))}</h1>
    <div class="row wrap">${open.deload ? '<span class="pill blue">Descarga: mitad de series, lejos del fallo</span>' : ''}${open.mesoWeek ? `<span class="pill line">Semana ${open.mesoWeek}</span>` : ''}<span class="sub">${work} de ${planned} series · ${sets.filter(s => E.isHard(s, ST.settings)).length} duras${el.paused ? ' · en pausa' : ''}</span></div>
    <div class="prog"><i style="width:${planned ? Math.min(100, (work / planned) * 100) : 0}%"></i></div><div class="list">`;
  const seen = new Set();
  let n = 0;
  for (const it of items) {
    if (seen.has(it.slot)) continue;
    n++;
    const p = partnerOf(open, it.slot), other = p && items.find(x => x.slot === p);
    if (other) { seen.add(other.slot); h += `<div class="ss"><span class="tiny">Superserie ${tags[it.slot][0]}</span>${itemTile(open, it, sets, n, tags[it.slot])}${itemTile(open, other, sets, n, tags[other.slot])}</div>`; }
    else h += itemTile(open, it, sets, n);
  }
  h += `</div><button class="btn block" style="margin-top:12px" data-a="pickerAdd">+ Agregar ejercicio</button>
  <button class="btn primary block" style="margin-top:8px;min-height:56px" data-a="endSheet">Terminar sesión</button>
  <button class="btn ghost block danger" style="margin-top:6px" data-a="discard">Descartar sesión</button>`;
  return h;
}

// ---------- registro de serie ----------
function findItem(slot) {
  const open = E.openSession(ST); if (!open) return {};
  const { items } = sessionItems(open);
  return { open, items, it: items.find(i => i.slot === slot) || { slot, ex: null, free: true, sets: 3, lo: 8, hi: 12, rir: 1 } };
}
// Máquina del ejercicio en el gimnasio activo (solo máquinas, poleas, máquinas de discos y Smith).
function machineRow(exId, readOnly = false) {
  if (!E.gymBound(ST, exId)) return '';
  const cur = E.machineFor(ST, exId);
  const label = `Máquina: <b>${cur ? esc(cur) : 'sin identificar'}</b> · ${esc(E.activeGym(ST).name)}`;
  return readOnly ? `<p class="tiny">${label}. Se cambia desde el registro de la serie.</p>`
    : `<button class="btn small block" style="margin:8px 0;text-align:left" data-a="machineSheet" data-v="${esc(exId)}">${label} ▾</button>`;
}
function initDraft(slot, exId) {
  const { open, it } = findItem(slot); if (!open) return;
  const done = E.sessionSets(ST, open.id).filter(s => s.slot === slot);
  const remembered=LS.get('draftSlots')||{};
  exId = exId || remembered[open.id+'/'+slot] || done.at(-1)?.exId || it.ex;
  const context = E.currentKey(ST,exId);
  const cached = LS.get('drafts')?.[draftKey({sessionId:open.id,slot,exId,context})];
  // El borrador recuperado recibe un id nuevo: otra pestaña puede tener la misma copia guardada.
  if (cached && !ST.sets.some(s=>s.id===cached.setId)) {
    UI.draft={ ...cached, setId: 'T' + uid() }; saveDraft(); return;
  }
  const lastSet = done.filter(s => s.exId === exId && !s.warmup && E.setKey(ST, s) === E.currentKey(ST, exId)).at(-1);
  const sug = E.suggestion(ST, exId, it, { excludeSession: open.id });
  UI.draft = lastSet
    ? { load: +lastSet.load || 0, reps: lastSet.reps, rir: null }
    : { load: sug.load ?? null, reps: sug.reps ?? it.lo ?? 10, rir: null };
  Object.assign(UI.draft, { setId: 'T' + uid(), sessionId: open.id, slot, exId, context: E.currentKey(ST, exId), warmup: !!it.warm && !lastSet, drops: [], pain: null, ignoreAdj: false });
  saveDraft();
}
// Tras corregir o borrar una serie: los borradores que habían heredado sus valores (sin tocarlos)
// pasan a heredar de la última serie vigente. Lo que el usuario escribió a mano no se toca.
function syncDrafts(old) {
  if (!old) return;
  const inherited = d => d && d.sessionId === old.sessionId && d.slot === old.slot && d.exId === old.exId && d.context === E.setKey(ST, old) && +d.load === +old.load && d.reps === old.reps;
  const src = E.sessionSets(ST, old.sessionId).filter(s => s.slot === old.slot && s.exId === old.exId && !s.warmup && E.setKey(ST, s) === E.setKey(ST, old)).at(-1);
  const fix = d => { if (!inherited(d)) return false; if (src) { d.load = +src.load || 0; d.reps = src.reps; } else { const sug = E.suggestion(ST, d.exId, findItem(d.slot).it, { excludeSession: d.sessionId }); if (sug.load != null) { d.load = sug.load; d.reps = sug.reps; } } return true; };
  const bank = LS.get('drafts') || {}; let changed = false;
  for (const k of Object.keys(bank)) if (fix(bank[k])) changed = true;
  if (changed) LS.set('drafts', bank);
  if (UI.draft && fix(UI.draft)) saveDraft();
}
function saveDraft() {
  const d=UI.draft;
  if (!d) return;
  const bank=LS.get('drafts')||{};
  bank[draftKey(d)]=d;
  LS.set('drafts',bank);
  LS.set('draftSlots',{...LS.get('draftSlots'),[d.sessionId+'/'+d.slot]:d.exId});
  LS.set('draft',d);
}
function restFor(exId, it) { const x = E.exInfo(ST, exId); return x.rest || it?.rest || (x.kind === 'comp' ? ST.settings.restComp : ST.settings.restIso); }
function logCtx() {
  const d = UI.draft; const { open, items, it } = findItem(d.slot);
  const ex = E.exInfo(ST, d.exId);
  const done = E.sessionSets(ST, open.id).filter(s => s.slot === d.slot);
  const work = done.filter(s => !s.warmup);
  const sug = { ...E.suggestion(ST, d.exId, it, { excludeSession: open.id }), exId: d.exId };
  const intra = open.deload ? null : E.intraSuggestion(ST, d.exId, it, open.id);
  return { d, open, items, it, ex, done, work, sug, intra };
}
// Qué tarjeta va en lima: con ajuste entre series activo, ninguna; si no, el dato que cambia respecto de la sesión anterior.
function focusField(c) {
  if (c.d.warmup || c.open.deload) return null;
  if (c.intra && !c.d.ignoreAdj && c.intra.kind === 'ajuste') return null;
  if (c.work.length) return null;
  return c.sug.focus;
}
function vLog() {
  const c = logCtx(); const { d, open, items, it, ex, done, work, sug, intra } = c;
  const tags = ssTags(open, items), partner = partnerOf(open, d.slot);
  const nSet = work.length + 1, total = it.sets || 0;
  const tl = E.exerciseTimeline(ST, d.exId).filter(x => x.sessionId !== open.id).slice(-8);
  const restPanelOn = timerOn() && TM.slot === d.slot && TM.mode === 'panel';
  const ctxs = E.contexts(ST, d.exId).filter(x => !x.current);
  const day = E.refDay(open.dayId);
  let h = `<div class="top"><button class="back" data-a="close" aria-label="Volver a la sesión">${ICON.back}${esc(day?.name || open.name || 'Sesión')}</button><span class="swclock sub" style="font-family:var(--disp);font-weight:700"></span></div>
    <div class="exhead"><div class="row between"><h1>${esc(ex.name)}</h1><button class="btn small" data-a="ficha" data-v="${esc(d.exId)}" aria-label="Ver técnica de ${esc(ex.name)}">Técnica</button></div><div class="row between wrap"><span class="sub">${d.warmup ? 'Aproximación' : `Serie ${nSet}${total ? ` de ${total}` : ''}`} · ${esc(prescription(it))}</span>${tags[d.slot] ? `<span class="pill line">Superserie ${tags[d.slot]}</span>` : ''}${sug.painHold ? '<span class="pill sore">Sin aumentos: molestias</span>' : ''}</div></div>`;
  if (restPanelOn) return h + restPanel(c) + setsTable(c) + `<div style="height:20px"></div>`;
  h += machineRow(d.exId);
  // gráfico contextual con degradado (cada punto = una sesión comparable)
  if (!prefs().simple && tl.length>=2) h += `<div class="chartcard"><div class="cap"><span>Carga máxima · ${plural(tl.length, 'sesión', 'sesiones')}</span><span>${esc(UNIT[ex.unit])}</span></div>${areaChart({ points: tl.map(x => ({ label: fshort(x.date), y: x.top, id: x.sessionId })), h: 96, tap: 'ptSession', label: `Carga máxima de ${ex.name} en las últimas sesiones comparables`, yFmt: v => f(Math.round(v * 10) / 10) })}</div>`;
  else if (!tl.length && ctxs.length) h += `<div class="note">Hay ${plural(ctxs.reduce((a, x) => a + x.n, 0), 'serie', 'series')} de este ejercicio en otra máquina, unidad o gimnasio: no se comparan con esta.</div>`;
  // comparación y objetivo
  if (open.deload) h += `<div class="note"><b>Semana de descarga.</b> Misma carga o un poco menos, lejos del fallo. No cuenta para la progresión.</div>`;
  else if (work.some(x=>x.exId===d.exId && E.setKey(ST,x)===E.currentKey(ST,d.exId))) {
    const last=work.filter(x=>x.exId===d.exId && E.setKey(ST,x)===E.currentKey(ST,d.exId)).at(-1);
    h+=`<div class="prevline">Última serie · ${f(last.load)} ${esc(UNIT[ex.unit])} × ${last.reps} · RIR ${last.rir??'–'}</div>`;
  }
  else if (sug.prev) h += `<div class="prevline"><span class="sub">Sesión anterior · <b class="num" style="color:var(--ink)">${f(sug.prev.load)} × ${sug.prev.reps}</b>${sug.prev.rir != null ? ` · RIR ${sug.prev.rir}` : ''}</span><span class="msg">${esc(focusMsg(sug))}</span><span class="tiny">${esc(sug.why)}</span></div>`;
  else h += `<div class="prevline"><span class="msg">Primera vez</span><span class="tiny">${esc(sug.why)}</span></div>`;
  if (sug.alt && !work.length) h += `<div class="note"><b>Opción:</b> ${esc(sug.alt.why)} <button class="btn small" data-a="useAlt">Mantener ${f(sug.alt.load)}</button></div>`;
  if (sug.painHold) h += `<div class="note adj"><b>Molestias repetidas.</b> ${E.exposures(ST, d.exId).slice(-3).map(x => `${fshort(x.date)}: ${x.sets.filter(s => s.pain).map(s => s.pain).join(', ') || 'sin molestias'}`).join(' · ')}</div>`;
  if (intra && intra.kind === 'ajuste' && !d.ignoreAdj) h += `<div class="note adj"><b>Ajuste entre series.</b> ${esc(intra.why)}<div class="row wrap" style="margin-top:8px">${intra.options.map(o => `<button class="btn small" data-a="useAdj" data-l="${o.load}" data-r="${o.reps}">${esc(o.label)} × ${o.reps}</button>`).join('')}<button class="btn small ghost" data-a="ignoreAdj">Ignorar</button></div></div>`;
  // controles independientes (opción B)
  h += controls(c, focusField(c));

  // RIR objetivo vs real
  h += `<div class="lbl"><span>RIR real <span class="tiny">(0 = fallo)</span></span><span>Objetivo <b>RIR ${d.warmup ? '—' : it.rir ?? 1}</b></span></div>
    <div class="seg ${d.rir == null && UI.needRir ? 'need' : ''}" role="group" aria-label="Repeticiones en reserva">${[0, 1, 2, 3, 4].map(r => `<button data-a="rir" data-v="${r}" aria-pressed="${d.rir === r}" aria-label="RIR ${r === 4 ? '4 o más' : r}">${r === 4 ? '4+' : r}</button>`).join('')}</div>
    ${d.rir == null && UI.needRir ? '<p class="err">Marcá el RIR real de esta serie.</p>' : ''}`;
  if (done.length) h += `<details class="more" ${prefs().simple?'':'open'}><summary>Series registradas · ${done.length}</summary>${setsTable(c)}</details>`;
  // Más: opciones ocasionales con indicador si están activas
  const active = d.warmup || d.drops.length || d.pain;
  const warm = E.warmupSets(ST, d.exId, sug.load ?? d.load);
  h += `<details class="more" ${UI.moreOpen ? 'open' : ''} data-a="moreToggle"><summary>Más opciones${active ? '<span class="dot" aria-label="hay opciones activas"></span>' : ''}<span class="tiny">${[d.warmup && 'calentamiento', d.drops.length && `${d.drops.length} drop`, d.pain && 'molestia'].filter(Boolean).join(' · ')}</span></summary>
    ${warm.length && !it.warm ? `<div class="lbl"><span>Aproximación (tocá para cargarla)</span></div><div class="hscroll">${warm.map(w => `<button class="chip s" data-a="useWarm" data-l="${w.load}" data-r="${w.reps}">${f(w.load)} × ${w.reps}</button>`).join('')}</div>` : ''}
    <div class="chips" style="margin-top:10px"><button class="chip s" data-a="toggleWarm" aria-pressed="${!!d.warmup}">Es calentamiento</button><button class="chip s" data-a="addDrop">+ Drop</button></div>
    ${d.drops.map((dr, i) => `<div class="droprow"><span class="sub">Drop ${i + 1}</span><input data-f="drop" data-i="${i}" data-k="load" inputmode="decimal" value="${f(dr.load)}" aria-label="Carga del drop ${i + 1}"><input data-f="drop" data-i="${i}" data-k="reps" inputmode="numeric" value="${dr.reps ?? ''}" placeholder="reps" aria-label="Repeticiones del drop ${i + 1}"></div>`).join('')}
    <div class="lbl"><span>Molestia en esta serie</span></div><div class="chips">${PAIN.map(([k, l]) => `<button class="chip s" data-a="pain" data-v="${k}" aria-pressed="${d.pain === k}">${l}</button>`).join('')}</div>
    <div class="lbl"><span>Ejercicio</span></div><div class="row wrap"><button class="btn small" data-a="pickerSwap">Sustituir ejercicio</button>${partner ? `<button class="btn small" data-a="unsuper" data-v="${partner}">Quitar superserie</button>` : (() => { const nx = items[items.findIndex(x => x.slot === d.slot) + 1]; return nx ? `<button class="btn small" data-a="super" data-v="${nx.slot}">Superserie con ${esc(E.exInfo(ST, nx.ex).name)}</button>` : ''; })()}<a class="btn small" style="display:inline-flex;align-items:center;text-decoration:none" href="${techUrl(ex.name)}" target="_blank" rel="noopener">Técnica ↗</a></div>
    <div class="lbl"><span>Descanso de este ejercicio</span><b>${msShort(restFor(d.exId, it))}</b></div><div class="hscroll">${[60, 75, 90, 120, 150, 180, 240].map(s => `<button class="chip s" data-a="restSet" data-v="${s}" aria-pressed="${restFor(d.exId, it) === s}">${msShort(s)}</button>`).join('')}</div>
    <div class="grid2" style="margin-top:6px"><label class="field"><span class="tiny">Unidad (cambiarla separa el historial)</span><select data-a="unit">${Object.entries(UNIT_LONG).map(([k, l]) => `<option value="${k}" ${k === ex.unit ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
    <label class="field"><span class="tiny">Meta (carga × reps)</span><input data-a="goal" data-v="${ex.id}" value="${ex.goal ? `${f(ex.goal.load)} x ${ex.goal.reps}` : ''}" placeholder="p. ej. 150 x 8" inputmode="text"></label></div>
    <label class="field"><span class="tiny">Nota fija del ejercicio (asiento, agarre…)</span><textarea data-a="exNote" data-v="${ex.id}">${esc(ex.note || '')}</textarea></label>
  </details>
  <div class="dock"><button class="btn primary block" data-a="saveSet" ${UI.saving ? 'disabled' : ''}>${UI.saving ? 'Guardando…' : d.warmup ? 'Guardar aproximación' : `Guardar serie ${nSet}`}</button></div>`;
  return h;
}
function controls(c, focus) {
  const { d, ex } = c;
  const plates = d.load==null ? null : E.platesPerSide(ST, d.exId, d.load);
  const perSide = ex.unit === 'lb' ? 'por lado' : plates ? (plates.plates.length ? `por lado: ${plates.plates.map(f).join(' + ')}${plates.rest ? ` (faltan ${f(plates.rest)})` : ''}` : (ex.equip === 'disco' ? 'Sin discos añadidos' : 'Barra sola')) : '';
  const stepL = Math.abs(E.stepLoad(ST, d.exId, d.load || 0, 1) - (d.load || 0));
  return `<div class="ctl">
    <div class="vcard ${focus === 'load' ? 'focus' : ''}"><label><input data-f="load" inputmode="decimal" enterkeyhint="done" value="${d.load == null ? '' : f(d.load)}" placeholder="—" aria-label="Carga en ${UNIT_LONG[ex.unit]}"><span class="u">${esc(UNIT[ex.unit])}</span></label>
      <div class="pm"><button data-hold="step" data-f="load" data-v="-1" aria-label="Bajar carga">−</button><button data-hold="step" data-f="load" data-v="1" aria-label="Subir carga ${f(stepL)} ${UNIT_LONG[ex.unit]}">+</button></div><div class="hint" data-hint="load">${esc(perSide)}</div></div>
    <div class="vcard ${focus === 'reps' ? 'focus' : ''}"><label><input data-f="reps" inputmode="numeric" enterkeyhint="done" value="${d.reps ?? ''}" aria-label="Repeticiones"><span class="u">reps</span></label>
      <div class="pm"><button data-hold="step" data-f="reps" data-v="-1" aria-label="Una repetición menos">−</button><button data-hold="step" data-f="reps" data-v="1" aria-label="Una repetición más">+</button></div><div class="hint"></div></div></div>`;
}
function setsTable(c) {
  const { done, d, ex } = c;
  const rows = done.map((s, i) => { const pr = E.prsForSet(ST, s).length; const sx = s.exId !== d.exId ? E.exInfo(ST, s.exId).name + ' · ' : ''; return `<tr class="saved"><td><button data-a="editSet" data-v="${s.id}" aria-label="Corregir serie ${i + 1}">${s.warmup ? 'A' : done.filter(x => !x.warmup && x.seq <= s.seq).length}</button></td><td><button data-a="editSet" data-v="${s.id}">${esc(sx)}${s.machine ? esc("M" + s.machine + " · ") : ""}${f(s.load)}${s.unit !== ex.unit ? " " + esc(UNIT[s.unit]) : ""}${s.drops?.length ? `<span class="tiny"> +${s.drops.length}d</span>` : ''}</button></td><td><button data-a="editSet" data-v="${s.id}">${s.reps}</button></td><td><button data-a="editSet" data-v="${s.id}">${s.rir == null ? '–' : s.rir === 4 ? '4+' : s.rir}</button></td><td class="ok">${pr ? '★' : '✓'}${s.pain ? '<span style="color:var(--sore)"> !</span>' : ''}</td></tr>`; }).join('');
  const cur = `<tr class="cur"><td>${d.warmup ? 'A' : c.work.length + 1}</td><td data-cur="load">${f(d.load)}</td><td data-cur="reps">${d.reps ?? '–'}</td><td>${d.rir == null ? '–' : d.rir === 4 ? '4+' : d.rir}</td><td></td></tr>`;
  return `<table class="sets" aria-label="Series de esta sesión"><thead><tr><th>Serie</th><th>${esc(UNIT[ex.unit])}</th><th>Reps</th><th>RIR</th><th></th></tr></thead><tbody>${rows}${timerOn() && TM.slot === d.slot && TM.mode === 'panel' ? '' : cur}</tbody></table>${done.length ? '<p class="tiny" style="text-align:center">Tocá una fila guardada para corregirla.</p>' : ''}`;
}
function restPanel(c) {
  const { d, work, ex } = c;
  const last = work.at(-1) || c.done.at(-1);
  return `<section class="rest ${TM.done ? 'done' : ''}" aria-label="Descanso"><div class="head"><span class="kicker">Descanso</span><span class="sub">${work.length} de ${c.it.sets || '·'} guardadas</span></div>
    <div class="ringrow"><button class="ring" data-a="tFull" aria-label="Ampliar el reloj a pantalla completa">${ringSVG(timerFrac())}<span class="c"><span class="t">${timerText()}</span><span class="l">Descanso</span></span></button>
      <div class="adj"><button data-a="tAdj" data-v="-15" aria-label="Restar 15 segundos">−15 s</button><button data-a="tAdj" data-v="15" aria-label="Sumar 15 segundos">+15 s</button><button data-a="tFloat" style="min-height:44px;font-size:.875rem;font-family:Inter">Minimizar</button></div></div>
    <h3>Prepará la ${d.warmup ? 'aproximación' : `serie ${work.length + 1}`}</h3>
    ${controls(c, null)}
    ${last ? `<p class="sub">Última serie <span class="num" style="color:var(--ink);margin:0 8px">${f(last.load)} ${esc(UNIT[ex.unit])} × ${last.reps}</span>${last.rir != null ? `RIR ${last.rir === 4 ? '4+' : last.rir}` : ''}</p>` : ''}
    <button class="btn primary block" style="min-height:56px" data-a="tSkip">${TM.done ? `Registrar ${d.warmup ? 'aproximación' : `serie ${work.length + 1}`}` : 'Terminar descanso'}</button></section>`;
}
function readDraftInputs() {
  const d = UI.draft; if (!d) return;
  document.querySelectorAll('#app input[data-f]').forEach(el => {
    const k = el.dataset.f;
    if (k === 'load') d.load = num(el.value);
    else if (k === 'reps') d.reps = num(el.value);
    else if (k === 'drop') { const dr = d.drops[+el.dataset.i]; if (dr) dr[el.dataset.k] = num(el.value); }
  });
  saveDraft();
}
// Actualiza los valores sin reconstruir la pantalla (para mantener pulsado − / +).
function refreshDraftView() {
  const d = UI.draft; if (!d) return;
  document.querySelectorAll('#app input[data-f=load]').forEach(i => { i.value = d.load == null ? '' : f(d.load); });
  document.querySelectorAll('#app input[data-f=reps]').forEach(i => { i.value = d.reps ?? ''; });
  document.querySelectorAll('[data-cur=load]').forEach(i => { i.textContent = f(d.load); });
  document.querySelectorAll('[data-cur=reps]').forEach(i => { i.textContent = d.reps ?? '–'; });
  const ex = E.exInfo(ST, d.exId), plates = d.load==null ? null : E.platesPerSide(ST, d.exId, d.load);
  document.querySelectorAll('[data-hint=load]').forEach(i => { i.textContent = ex.unit === 'lb' ? 'por lado' : plates ? (plates.plates.length ? `por lado: ${plates.plates.map(f).join(' + ')}${plates.rest ? ` (faltan ${f(plates.rest)})` : ''}` : (ex.equip === 'disco' ? 'Sin discos añadidos' : 'Barra sola')) : ''; });
  saveDraft();
}
function stepDraft(field, dir) {
  const d = UI.draft; if (!d) return;
  if (field === 'load') d.load = E.stepLoad(ST, d.exId, d.load || 0, dir); else d.reps = Math.max(0, (d.reps || 0) + dir);
  refreshDraftView();
}

// ---------- hojas ----------
const closeBtn = '<button class="btn small ghost" data-a="closeSheet">Cerrar</button>';
const sheetHead = t => `<div class="row between"><h2 style="margin:0">${t}</h2>${closeBtn}</div>`;
function sheetMuscle() {
  const m = UI.sdraft.m, t = today(), dd = E.muscleDetail(ST, m, t), S = ST.settings;
  return `${sheetHead(esc(dd.name))}
    <div class="card tight"><div class="kicker">Tiempo desde el último entrenamiento</div><div class="row" style="margin-top:6px"><i style="width:22px;height:22px;border-radius:6px;background:${dd.color};display:inline-block;outline:1px solid var(--soft2)"></i><span class="disp" style="font-size:1.5rem">${dd.label}</span>${dd.date ? `<span class="sub">${fdate(dd.date)}</span>` : ''}</div>
      ${dd.last ? `<p class="sub">${dd.last.direct} ${dd.last.direct === 1 ? 'serie directa' : 'series directas'} · ${dd.last.indirect} ${dd.last.indirect === 1 ? 'indirecta' : 'indirectas'}</p><div class="rows">${dd.last.exercises.map(x => `<div><span>${esc(x.name)}</span><span class="sub">${plural(x.n, 'serie', 'series')}</span></div>`).join('')}</div>` : '<p class="sub">Sin datos: todavía no hay series duras que trabajen este músculo.</p>'}</div>
    <div class="grid2"><div class="card tight"><div class="kicker">Recuperación estimada</div><div class="disp" style="font-size:1.5rem">${dd.recovery} %</div><div class="tiny">Modelo de series y horas.</div></div>
      <div class="card tight"><div class="kicker">Molestias declaradas</div>${dd.sore ? `<span class="pill sore">Sore</span><div class="tiny">Marcaste “todavía me duele” el ${fdate(dd.sore.date)}.</div>` : '<div class="disp" style="font-size:1.5rem">Ninguna</div><div class="tiny">Según tus respuestas al terminar.</div>'}</div></div>
    <div class="card tight"><div class="kicker">Volumen esta semana</div>${vbarRow(`${dd.week.direct} directas · ${dd.week.freq}× en la semana`, dd.week.frac, S)}</div>
    ${dd.history.length ? `<h3>Historial</h3><table class="t"><tr><th>Fecha</th><th>Ejercicios</th><th>Dir.</th><th>Ind.</th></tr>${dd.history.map(x => `<tr><td>${fshort(x.date)}</td><td>${esc(x.exercises.map(e => e.name).join(', '))}</td><td class="num">${x.direct}</td><td class="num">${x.indirect}</td></tr>`).join('')}</table>` : ''}`;
}
function sheetSwim() {
  const s = UI.sdraft;
  return `${sheetHead('Natación')}
  <div class="grid2"><label class="field"><span class="tiny">Fecha</span><input type="date" data-s="date" value="${s.date}"></label><label class="field"><span class="tiny">Minutos</span><input data-s="minutes" inputmode="numeric" value="${s.minutes ?? ''}"></label></div>
  <label class="field"><span class="tiny">Metros (opcional)</span><input data-s="meters" inputmode="numeric" value="${s.meters ?? ''}"></label>
  <div class="lbl"><span>Qué tan dura fue (1 = muy suave, 10 = máximo)</span></div>
  <div class="chips">${[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(n => `<button class="chip" data-a="swimRpe" data-v="${n}" aria-pressed="${s.rpe === n}">${n}</button>`).join('')}</div>
  <div class="dock"><button class="btn primary block" data-a="saveSwim">Guardar nado</button></div>`;
}
function sheetBody() {
  const s = UI.sdraft;
  return `${sheetHead('InBody')}
  <div class="grid2"><label class="field"><span class="tiny">Fecha</span><input type="date" data-s="date" value="${s.date}"></label><label class="field"><span class="tiny">Peso (kg)</span><input data-s="weight" inputmode="decimal"></label>
  <label class="field"><span class="tiny">Músculo esquelético (kg)</span><input data-s="smm" inputmode="decimal"></label><label class="field"><span class="tiny">Grasa (kg)</span><input data-s="fat" inputmode="decimal"></label></div>
  <label class="row" style="min-height:48px"><input type="checkbox" data-s="standard" ${s.standard ? 'checked' : ''} style="width:24px;height:24px"> <span>Condiciones estándar: en ayunas, a la mañana, sin entrenar antes</span></label>
  <p class="tiny">Solo las mediciones estándar sirven para el veredicto de volumen (10–12 semanas). La bioimpedancia varía ~0,5 kg de un día a otro.</p>
  <div class="dock"><button class="btn primary block" data-a="saveBody">Guardar medición</button></div>`;
}
function sheetMeasure() {
  const s = UI.sdraft;
  const fld = (k, l) => `<label class="field"><span class="tiny">${l} (cm)</span><input data-s="${k}" inputmode="decimal"></label>`;
  return `${sheetHead('Medidas')}
  <label class="field"><span class="tiny">Fecha</span><input type="date" data-s="date" value="${s.date}"></label>
  <div class="grid2">${fld('waist', 'Cintura (ombligo)')}${fld('arm', 'Brazo contraído')}${fld('chest', 'Pecho')}${fld('thigh', 'Muslo')}${fld('hip', 'Cadera')}</div>
  <p class="tiny">Medí siempre igual: a la mañana, misma cinta, mismo punto.</p>
  <div class="dock"><button class="btn primary block" data-a="saveMeasure">Guardar medidas</button></div>`;
}
function sheetWeight() {
  return `${sheetHead('Peso')}
  <div class="grid2"><label class="field"><span class="tiny">Fecha</span><input type="date" data-s="date" value="${UI.sdraft.date}"></label><label class="field"><span class="tiny">Peso (kg)</span><input data-s="kg" inputmode="decimal"></label></div>
  <div class="dock"><button class="btn primary block" data-a="saveWeight">Guardar peso</button></div>`;
}
function sheetEnd() {
  const open = E.openSession(ST); if (!open) return sheetHead('Sesión');
  const { items, sets, day } = sessionItems(open);
  const work = sets.filter(s => !s.warmup), hard = sets.filter(s => E.isHard(s, ST.settings));
  const planned = items.reduce((a, i) => a + (i.sets || 0), 0);
  const missing = items.reduce((n,it)=>n+Math.max(0,(it.sets||0)-work.filter(x=>x.slot===it.slot).length),0);
  const omitted = items.filter(it => !work.some(s => s.slot === it.slot));
  const completed = items.filter(it => work.some(s => s.slot === it.slot));
  const prs = sets.filter(s => E.prsForSet(ST, s).length);
  const prevSame = prevComparable(open);
  const prevHard = prevSame ? E.sessionSets(ST, prevSame.id).filter(s => E.isHard(s, ST.settings)).length : null;
  const vol = xs => totals(xs).map(([u,n])=>f(n)+' '+esc(UNIT[u]||u)+' × reps').join(' · ') || '—';
  const direct = {};
  for (const s of hard) for (const [m, w] of Object.entries(E.exInfo(ST, s.exId).muscles)) if (w >= 1) direct[m] = (direct[m] || 0) + 1;
  const muscles = Object.keys(day ? day.focus : direct).filter(m => (direct[m] || 0) >= 2);
  const fb = UI.sdraft.fb;
  const row = (m, q) => `<div class="hscroll" style="margin:4px 0">${E.FEEDBACK_Q[q].map((l, i) => `<button class="chip s" data-a="fb" data-m="${m}" data-q="${q}" data-v="${i}" aria-pressed="${fb[m]?.[q] === i}">${l}</button>`).join('')}</div>`;
  return `${sheetHead('Terminar sesión')}
  ${missing ? `<div class="note adj"><b>Faltan ${plural(missing, 'serie', 'series')} del plan.</b> Podés volver o terminar igualmente.</div><button class="btn block" data-a="closeSheet">Volver a la sesión</button>` : ''}
  <div class="stats" style="margin-top:10px"><div class="stat"><b class="num">${hms(E.sessionElapsed(open).ms)}</b><span>tiempo activo</span></div><div class="stat"><b>${hard.length}</b><span>${hard.length === 1 ? 'serie dura' : 'series duras'}${prevHard != null ? ` (antes ${prevHard})` : ''}</span></div><div class="stat"><b>${prs.length}</b><span>${prs.length === 1 ? 'récord' : 'récords'}</span></div></div>
  <div class="card"><h3>Volumen · ${work.length} series</h3><b>${vol(sets)}</b>
  ${prevSame ? `<p class="sub">Sesión del ${fdate(prevSame.date)} · ${vol(E.sessionSets(ST,prevSame.id))}</p>` : ''}
  <details><summary>Revisar series</summary>${work.map(x=>`<p>${esc(E.exInfo(ST,x.exId).name)} · ${f(x.load)} ${esc(UNIT[x.unit])} × ${x.reps} · RIR ${x.rir??'–'}</p>`).join('')}</details></div>
  ${prs.length ? `<div class="rows">${prs.map(s => `<div><span>${esc(E.exInfo(ST, s.exId).name)}</span><span class="num">${f(s.load)} × ${s.reps}</span></div><div class="tiny" style="min-height:0;border:0;margin-top:-6px;color:var(--gold)">Récord de ${esc(E.prsForSet(ST, s).map(p => PR_LABEL[p.type]).join(', '))}</div>`).join('')}</div>` : ''}
  <p class="sub"><b style="color:var(--ink)">Completados:</b> ${completed.length ? esc(completed.map(it => E.exInfo(ST, sets.find(s => s.slot === it.slot)?.exId || it.ex).name).join(', ')) : 'ninguno'}${omitted.length ? `<br><b style="color:var(--ink)">Omitidos:</b> ${esc(omitted.map(it => E.exInfo(ST, it.ex).name).join(', '))}` : ''}</p>
  ${muscles.length && !open.deload ? `<h3 style="margin-top:14px">Sensaciones (ajustan la próxima sesión)</h3>${muscles.map(m => `<div class="card tight"><h3>${E.MUSCLE_LABEL[m]} · ${direct[m]} series</h3><div class="tiny">¿Llegaste recuperado de la vez anterior?</div>${row(m, 'soreness')}<div class="tiny">Bombeo</div>${row(m, 'pump')}<div class="tiny">Cuánto te costó</div>${row(m, 'workload')}</div>`).join('')}` : ''}
  <label class="field"><span class="tiny">Nota (opcional): sueño, energía, molestias…</span><textarea data-s="note">${esc(UI.sdraft.note || '')}</textarea></label>
  <button class="btn primary block" style="min-height:56px" data-a="endSession" data-v="backup">${missing ? 'Terminar igualmente y respaldar' : 'Terminar y respaldar'}</button>
  <button class="btn block" style="margin-top:8px" data-a="endSession">${missing ? 'Terminar igualmente' : 'Terminar sin respaldar'}</button>`;
}
function sheetSession() {
  const s = ST.sessions[UI.sdraft.id]; if (!s) return sheetHead('Sesión');
  const exId = UI.sdraft.exId;
  const sets = E.sessionSets(ST, s.id).filter(x => !exId || x.exId === exId);
  return `${sheetHead(esc(exId ? E.exInfo(ST, exId).name : E.sessionName(s)))}<p class="sub">${fdate(s.date)}${s.gymId ? ' · ' + esc(ST.settings.gyms.find(g => g.id === s.gymId)?.name || '') : ''}</p>
    <table class="t"><tr><th>#</th><th>Carga</th><th>Reps</th><th>RIR</th><th></th></tr>${sets.map((x, i) => `<tr><td>${x.warmup ? 'A' : i + 1}</td><td class="num">${f(x.load)} ${esc(UNIT[x.unit] || '')}</td><td class="num">${x.reps}</td><td>${x.rir ?? '–'}</td><td>${E.prsForSet(ST, x).length ? '<span class="pill gold">récord</span>' : ''}${x.pain ? ` <span class="pill sore">${esc(x.pain)}</span>` : ''}${x.edited ? ' <span class="tiny">corregida</span>' : ''}</td></tr>`).join('')}</table>`;
}
function sheetEditSet() {
  const s = UI.sdraft;
  return `${sheetHead('Corregir serie')}<p class="sub">${esc(E.exInfo(ST, s.exId).name)} · ${fdate(s.date)}. El descanso en curso no se modifica.</p>
    <div class="grid2"><label class="field"><span class="tiny">Carga (${esc(UNIT[s.unit] || 'kg')})</span><input data-s="load" inputmode="decimal" value="${f(s.load)}"></label><label class="field"><span class="tiny">Repeticiones</span><input data-s="reps" inputmode="numeric" value="${s.reps ?? ''}"></label></div>
    <div class="lbl"><span>RIR real</span></div><div class="seg">${[0, 1, 2, 3, 4].map(r => `<button data-a="editRir" data-v="${r}" aria-pressed="${s.rir === r}">${r === 4 ? '4+' : r}</button>`).join('')}</div>
    <div class="chips" style="margin-top:10px"><button class="chip s" data-a="editWarm" aria-pressed="${!!s.warmup}">Es calentamiento</button>${PAIN.map(([k, l]) => `<button class="chip s" data-a="editPain" data-v="${k}" aria-pressed="${s.pain === k}">${l}</button>`).join('')}</div>
    <div class="dock"><button class="btn primary block" data-a="saveEdit">Guardar corrección</button><button class="btn block ghost danger" style="margin-top:6px" data-a="delSet" data-v="${s.id}">Borrar serie</button></div>`;
}
function sheetPicker() {
  const p = UI.sdraft, q = norm(p.q || '');
  const recent = [...new Set([...ST.sets].sort((a, b) => b.seq - a.seq).map(s => s.exId))].slice(0, 6);
  let list = E.allExercises(ST).filter(x => !x.archived);
  if (p.m) list = list.filter(x => (x.muscles[p.m] || 0) >= 1);
  if (p.eq) list = list.filter(x => x.equip === p.eq);
  if (q) list = L.searchExercises(list, p.q);
  const unavailable = new Set(E.activeGym(ST).unavailable || []);
  if (p.mode === 'swap' && !q && !p.m) { const prim = Object.entries(E.exInfo(ST, p.from).muscles).filter(([, w]) => w >= 1).map(([m]) => m); list.sort((a, b) => (prim.some(m => (b.muscles[m] || 0) >= 1) ? 1 : 0) - (prim.some(m => (a.muscles[m] || 0) >= 1) ? 1 : 0) || a.name.localeCompare(b.name, 'es')); }
  else list.sort((a, b) => a.name.localeCompare(b.name, 'es'));
  const btn = x => `<button class="item" style="min-height:52px" data-a="pickEx" data-v="${x.id}"><div class="grow"><div class="name">${esc(x.name)}</div><div class="tiny">${esc(EQUIP_LABEL[x.equip] || '')} · ${esc(Object.entries(x.muscles).filter(([, w]) => w >= 1).map(([m]) => E.MUSCLE_LABEL[m]).join(', '))}${unavailable.has(x.id) ? ' · no disponible en este gimnasio' : ''}</div></div></button>`;
  if (p.chosen) return `${sheetHead('Sustituir ejercicio')}<p>Cambiar <b>${esc(E.exInfo(ST, p.from).name)}</b> por <b>${esc(E.exInfo(ST, p.chosen).name)}</b>.</p>
    <button class="btn primary block" data-a="swapBusy">Ocupado hoy · solo esta sesión</button><p class="tiny">No cambia nada para las próximas sesiones.</p>
    <button class="btn block" data-a="swapUnavail">No disponible acá · ${esc(E.activeGym(ST).name)}</button><p class="tiny">Lo marca como no disponible en este gimnasio: el plan lo reemplaza a partir de ahora. Se puede revertir en Ajustes › Equipo.</p>`;
  return `${sheetHead(p.mode === 'swap' ? 'Sustituir ejercicio' : 'Agregar ejercicio')}${p.mode === 'prep' ? '<button class="btn small" data-a="exNew">+ Nuevo ejercicio</button>' : ''}
    <label class="field"><input type="search" data-a="pickQ" value="${esc(p.q || '')}" placeholder="Buscar (sin tildes también)" aria-label="Buscar ejercicio" autocomplete="off"></label>
    <div class="hscroll"><button class="chip s" data-a="pickM" data-v="" aria-pressed="${!p.m}">Todos</button>${E.MUSCLES.map(([m, n]) => `<button class="chip s" data-a="pickM" data-v="${m}" aria-pressed="${p.m === m}">${n}</button>`).join('')}</div>
    <div class="hscroll" style="margin-top:4px"><button class="chip s" data-a="pickEq" data-v="" aria-pressed="${!p.eq}">Todo equipo</button>${Object.entries(EQUIP_LABEL).map(([k, l]) => `<button class="chip s" data-a="pickEq" data-v="${k}" aria-pressed="${p.eq === k}">${l}</button>`).join('')}</div>
    ${!q && !p.m && !p.eq && recent.length ? `<div class="lbl"><span>Recientes</span></div><div class="list">${recent.map(id => btn(E.exInfo(ST, id))).join('')}</div><div class="lbl"><span>Todos</span></div>` : ''}
    <div class="list" style="margin-top:6px">${list.map(btn).join('') || '<p class="sub">Sin resultados.</p>'}</div>`;
}
function sheetGymPick() {
  const S = ST.settings;
  return `${sheetHead('¿Dónde entrenás hoy?')}<div class="list" style="margin-top:10px">${S.gyms.map(g => `<button class="item" data-a="gymActive" data-v="${g.id}"><div class="grow"><div class="name">${esc(g.name)}</div><div class="sub">Barra ${f(g.bar)} kg · mancuernas ${esc(g.dumbbells)}${g.unavailable.length ? ` · sin ${g.unavailable.length} ejercicios` : ''}</div></div>${g.id === S.activeGym ? '<span class="pill acc">activo</span>' : ''}</button>`).join('')}</div>
  <p class="tiny">Las máquinas y poleas de otro gimnasio no se comparan con las de este.</p>
  <button class="btn block" style="margin-top:10px" data-a="gymEdit" data-v="">+ Nuevo gimnasio</button>`;
}
function sheetGymEdit() {
  const g = UI.sdraft;
  const byGroup = {};
  for (const x of E.allExercises(ST)) { const m = Object.entries(x.muscles).find(([, w]) => w >= 1)?.[0] || 'otros'; (byGroup[m] = byGroup[m] || []).push(x); }
  return `${sheetHead(g.isNew ? 'Nuevo gimnasio' : 'Gimnasio')}
  <label class="field"><span class="tiny">Nombre</span><input data-g="name" value="${esc(g.name)}"></label>
  <div class="grid2"><label class="field"><span class="tiny">Barra olímpica (kg)</span><input data-g="bar" inputmode="decimal" value="${f(g.bar)}"></label><label class="field"><span class="tiny">Barra Smith (kg, 0 = solo discos)</span><input data-g="smithBar" inputmode="decimal" value="${f(g.smithBar)}"></label>
  <label class="field"><span class="tiny">Paso de máquinas (kg)</span><input data-g="machineStep" inputmode="decimal" value="${f(g.machineStep)}"></label><label class="field"><span class="tiny">Paso de poleas (kg)</span><input data-g="cableStep" inputmode="decimal" value="${f(g.cableStep)}"></label></div>
  <label class="field"><span class="tiny">Discos (kg, separados por coma)</span><input data-g="plates" value="${esc(g.plates.join(', '))}"></label>
  <label class="field"><span class="tiny">Mancuernas (desde-hasta:paso, separados por coma)</span><input data-g="dumbbells" value="${esc(g.dumbbells)}"></label>
  <details><summary>Ejercicios que NO hay en este gimnasio (${g.unavailable.length})</summary>
  ${Object.entries(byGroup).map(([m, xs]) => `<div class="tiny" style="margin-top:8px">${E.MUSCLE_LABEL[m] || 'Otros'}</div>${xs.map(x => `<label class="row" style="min-height:44px"><input type="checkbox" data-un="${x.id}" ${g.unavailable.includes(x.id) ? 'checked' : ''} style="width:22px;height:22px"> ${esc(x.name)}</label>`).join('')}`).join('')}
  <p class="tiny">Si falta un ejercicio fijo, el plan lo reemplaza por otro del mismo músculo.</p></details>
  <div class="dock"><button class="btn primary block" data-a="gymSave">Guardar gimnasio</button>${!g.isNew && ST.settings.gyms.length > 1 ? '<button class="btn block ghost danger" style="margin-top:6px" data-a="gymDel">Borrar gimnasio</button>' : ''}</div>`;
}
function sheetPhotoCmp() {
  const ps = UI.sdraft.ids.map(id => ST.photos.find(p => p.id === id)).filter(Boolean);
  ps.sort((a,b)=>a.date.localeCompare(b.date));
  const warn = ps.length === 2 && (ps[0].pose || 'frente') !== (ps[1].pose || 'frente');
  if(ps.length===2 && !warn) return `${sheetHead('Comparar')}<div class="row between"><b>${esc(ps[0].date)}</b><b>${esc(ps[1].date)}</b></div><div class="compare"><img src="${esc(ps[0].data)}" alt="Anterior"><img src="${esc(ps[1].data)}" alt="Actual"></div><input type="range" min="0" max="100" value="50" aria-label="Deslizar para comparar" id="reveal" style="width:100%;height:48px">`;
  return `${sheetHead('Comparar')}${warn ? '<p class="note">Son poses distintas: la comparación engaña.</p>' : ''}<div class="cmp">${ps.map(p => `<div><img src="${p.data}" alt="Foto del ${fdate(p.date)}, ${esc(p.pose || 'frente')}"><div class="tiny" style="text-align:center">${fdate(p.date)} · ${esc(p.pose || 'frente')}</div></div>`).join('')}</div>`;
}
function sheetExport() {
  const n = ST.photos.length;
  return `${sheetHead('Respaldo')}<p class="sub">Tus datos viven solo en este teléfono. ${ST.lastBackup ? `Último respaldo: ${new Date(ST.lastBackup).toLocaleString('es-ES')}.` : 'Todavía no hiciste ninguno.'}</p>
    <button class="btn primary block" data-a="export" data-v="full">Respaldo completo${n ? ` · incluye ${plural(n, 'foto', 'fotos')}` : ''}</button>
    <p class="tiny">${n ? 'Las fotos son personales: incluilas solo si el archivo queda en un lugar privado (Archivos, iCloud). ' : ''}Es el que sirve para restaurar todo.</p>
    ${n ? `<button class="btn block" data-a="export" data-v="nophotos">Respaldo sin fotos</button><p class="tiny">Restaurarlo no recupera las fotos.</p>` : ''}
    <button class="btn block" data-a="copyBackup" data-v="nophotos">Copiar respaldo sin fotos (texto)</button>
    <button class="btn block" style="margin-top:8px" data-a="exportCSV">Series en CSV (sin fotos ni medidas)</button>`;
}
// ---------- nube (opcional) ----------
// Copia privada y versionada. Nunca reemplaza nada sola: restaurar pasa por la misma revisión que un archivo.
const CLOUD = createCloud();
function cloudCard() {
  if (!CLOUD.configured) return `<div class="card"><h3>Copia en la nube</h3><p class="sub">Todavía no está activada. FORZA funciona igual sin cuenta y sin internet; tus datos siguen en este teléfono.</p></div>`;
  const s = CLOUD.session(), c = UI.cloud || {};
  if (!s) return `<div class="card"><h3>Copia en la nube</h3><p class="sub">Opcional. Guardá copias privadas para recuperar tus datos en otro teléfono. Entrenar no requiere cuenta.</p>
    <label class="field">Email<input data-c="email" type="email" inputmode="email" autocomplete="email" value="${esc(c.email || '')}"></label>
    ${c.sent ? `<label class="field">Código de 6 dígitos<input data-c="code" inputmode="numeric" autocomplete="one-time-code" maxlength="6"></label><button class="btn primary block" data-a="cloudVerify">Entrar</button>` : `<button class="btn block" data-a="cloudSend">Enviarme un código</button>`}
    <button class="btn block ghost" style="margin-top:8px" data-a="cloudGoogle">Entrar con Google</button></div>`;
  const list = c.list ? (c.list.length ? c.list.map(b => `<div class="row between" style="min-height:48px;border-bottom:1px solid var(--line)"><div><div>${new Date(b.created_at).toLocaleString('es-ES')}</div><div class="tiny">${b.sets_count} series · ${b.events_count} eventos${b.photos ? ' · con fotos' : ''}${b.device ? ' · ' + esc(b.device) : ''}</div></div><button class="btn small" data-a="cloudRestore" data-v="${esc(b.id)}">Restaurar…</button></div>`).join('') : '<p class="sub">Todavía no hay copias.</p>') : '';
  return `<div class="card"><h3>Copia en la nube</h3><p class="sub">Sesión: ${esc(s.email || 'cuenta conectada')}.</p>
    <div class="row wrap"><button class="btn small primary" data-a="cloudUpload">Subir copia ahora</button><button class="btn small" data-a="cloudList">Ver copias</button><button class="btn small ghost" data-a="cloudOut">Cerrar sesión</button></div>
    <p class="tiny">Cada copia es una versión nueva; ninguna se sobrescribe. Incluye series, rutinas, planes semanales, ejercicios propios, fichas y preferencias. Sin fotos: quedan solo en el teléfono.</p>${list}</div>`;
}
const cloudErr = e => toast(navigator.onLine === false ? 'Sin conexión: tus datos siguen en el teléfono' : (e.message || 'Error de la nube'));
function sheetConfirmImport() {
  const v = UI.sdraft.verify, cur = E.stateCounts(ST);
  const fewer = v.counts && cur.series > (v.counts.series || 0);
  const rows = Object.keys(cur).map(k => `<tr><td>${k}</td><td class="num">${cur[k]}</td><td class="num"><b>${v.counts?.[k] ?? '–'}</b></td></tr>`).join('');
  return `${sheetHead('Revisar respaldo')}${v.ok ? `<p>El respaldo se reconstruyó bien en una base temporal (${v.events} eventos). Si lo restaurás, <b>reemplaza todo</b> lo de este teléfono.</p>` : `<p class="err">${esc(v.errors.join('. '))}</p>`}
    ${fewer ? `<p class="err">El respaldo tiene menos series (${v.counts.series}) que este teléfono (${cur.series}). Guardá lo actual antes de reemplazar.</p>` : ''}
    <table class="t"><tr><th></th><th>Ahora</th><th>Respaldo</th></tr>${rows}</table>
    ${v.ok ? `<button class="btn block" style="margin-top:10px" data-a="export" data-v="full">Primero guardar lo actual</button><button class="btn primary block" style="margin-top:8px" data-a="doImport">Reemplazar por el respaldo</button>` : ''}<button class="btn block ghost" style="margin-top:8px" data-a="closeSheet">Cancelar</button>`;
}
function sheetPaste() {
  return `${sheetHead('Pegar respaldo')}
  <p class="sub">Pegá un respaldo de FORZA (el texto que copia “Copiar respaldo”).</p>
  <label class="field"><textarea data-s="text" style="min-height:220px;font-family:ui-monospace,monospace;font-size:13px" placeholder='{"app": "training-engine", ...}'></textarea></label>
  <div class="dock"><button class="btn primary block" data-a="savePaste">Revisar respaldo</button></div>`;
}
function sheetAI() {
  const txt = E.exportForAI(ST, today());
  return `${sheetHead('Copiar para IA')}<p class="sub">Esto es lo que se copia: series, natación e InBody. No incluye fotos ni medidas. ${txt.length.toLocaleString('es-ES')} caracteres.</p>
    <pre style="white-space:pre-wrap;font-size:12px;background:var(--card);border:1px solid var(--line);border-radius:12px;padding:10px;max-height:40vh;overflow:auto">${esc(txt.slice(0, 4000))}${txt.length > 4000 ? '\n…' : ''}</pre>
    <div class="dock"><button class="btn primary block" data-a="copyAI">Copiar</button></div>`;
}
function sheetPlanWhy() {
  const it = UI.sdraft.it, ex = E.exInfo(ST, it.ex), sug = E.suggestion(ST, it.ex, it);
  return `${sheetHead(esc(ex.name))}<p class="sub">${esc(prescription(it))}${it.anchor ? ' · ejercicio fijo: mide tu progresión' : ''}</p>${it.why ? `<p class="tiny">Volumen antes de hoy: ${esc(it.why)}</p>` : ''}<div class="note">${esc(sug.why)}</div>${it.note ? `<p class="tiny">${esc(it.note)}</p>` : ''}<button class="btn block" data-a="progEx" data-v="${it.ex}">Ver progreso</button>`;
}
function sheetMachine() {
  const exId = UI.sdraft.exId, ex = E.exInfo(ST, exId), list = E.machinesOf(ST, exId), cur = E.machineFor(ST, exId);
  const loose = list.find(m => m.name === '')?.n || 0;
  return `${sheetHead('Máquina')}<p class="sub">${esc(ex.name)} en ${esc(E.activeGym(ST).name)}. Cada máquina tiene su propio historial: dos prensas distintas no se comparan entre sí.</p>
    <div class="list">${list.map(m => `<button class="item" style="min-height:52px" data-a="machinePick" data-v="${esc(m.name)}"><div class="grow"><div class="name">${m.name ? esc(m.name) : 'Sin identificar'}</div><div class="tiny">${plural(m.n, 'serie', 'series')} con historial</div></div>${m.current ? '<span class="pill acc">en uso</span>' : ''}</button>`).join('')}</div>
    <label class="field" style="margin-top:12px"><span class="tiny">Nueva máquina (un nombre que reconozcas: ubicación, marca, ángulo)</span><input data-s="mname" maxlength="40" placeholder="p. ej. Prensa 45° del fondo" autocomplete="off"></label>
    <button class="btn block" data-a="machineNew">Usar esta máquina nueva</button>
    ${loose && !cur ? `<p class="note"><b>Ojo:</b> si elegís una máquina con nombre, tus ${plural(loose, 'serie anterior', 'series anteriores')} sin identificar dejan de compararse con las nuevas, salvo que las asignes a esa máquina.</p>` : ''}
    ${loose && cur ? `<div class="note adj"><b>${plural(loose, 'serie', 'series')} sin máquina</b> quedan fuera de la comparación con «${esc(cur)}». Si las hiciste en esta misma máquina, asignalas: vuelven a contar para progresión y récords.<div style="margin-top:8px"><button class="btn small" data-a="machineAssign">Asignar a «${esc(cur)}»</button></div></div>` : ''}`;
}
const SHEETS = { prepItem: sheetPrepItem, ficha: sheetFicha, exNew: sheetExNew, finished:()=>finishCard(UI.sdraft.id), machine: sheetMachine,  muscle: sheetMuscle, swim: sheetSwim, body: sheetBody, measure: sheetMeasure, weight: sheetWeight, end: sheetEnd, session: sheetSession, editSet: sheetEditSet, picker: sheetPicker, gymPick: sheetGymPick, gymEdit: sheetGymEdit, photoCmp: sheetPhotoCmp, exportS: sheetExport, confirmImport: sheetConfirmImport, paste: sheetPaste, ai: sheetAI, planWhy: sheetPlanWhy };
function renderSheet() {
  const el = $('#sheet');
  if (!UI.sheet) { el.className = ''; el.innerHTML = ''; return; }
  const keep = el.querySelector('.panel')?.scrollTop || 0;
  const focusId = document.activeElement?.dataset?.a === 'pickQ';
  el.className = 'open';
  el.innerHTML = `<div class="scrim" data-a="closeSheet"></div><div class="panel" role="dialog" aria-modal="true"><div class="grip"></div>${SHEETS[UI.sheet]()}</div>`;
  el.querySelector('.panel').scrollTop = keep;
  if (focusId) { const i = el.querySelector('[data-a=pickQ]'); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }
}
function openSheet(kind, draft) { UI.sheet = kind; UI.sdraft = draft || {}; $('#sheet').innerHTML = ''; renderSheet(); tick(); }
function closeSheet() { UI.sheet = null; UI.sdraft = null; renderSheet(); tick(); }

// ---------- P-18 · preparar entrenamiento ----------
// Inspirado en el asistente de SwimOS: elegir → generar → revisar y editar → guardar o empezar.
// Empezar crea una COPIA en la sesión: editar hoy no cambia la rutina guardada ni la recomendación de Cayo.
const ALL_EQUIP = Object.keys(R.EQUIP_LABEL);
function prepDefaults(extra = {}) {
  return { mode: 'today', step: 'choose', split: null, minutes: ST.settings.sessionMinutes || 60, goal: 'hipertrofia', priorities: [...(ST.settings.priorities || [])], equip: [], items: [], warnings: [], name: '', templateId: null, weekSplit: 'ppl', days: [...R.WEEK_SPLITS.ppl.suggest], ...extra };
}
const prepOpts = P => ({ minutes: P.minutes, goal: P.goal, priorities: P.priorities, equip: P.equip });
function prepItemRow(it, i, n) {
  const x = E.exInfo(ST, it.ex);
  return `<div class="card tight"><div class="row between"><button class="grow" style="text-align:left;background:none;border:0;color:inherit;padding:0" data-a="ficha" data-v="${esc(it.ex)}"><b>${String(i + 1).padStart(2, '0')} · ${esc(x.name)}</b><div class="tiny">${it.sets} × ${it.lo}–${it.hi} · RIR ${it.rir} · descanso ${msShort(it.rest || 90)}${it.why ? ' · ' + esc(it.why) : ''}</div></button></div>
  <div class="row wrap" style="margin-top:6px;gap:6px"><button class="btn small" data-a="prepSets" data-v="${i}" data-d="-1" aria-label="Una serie menos">− serie</button><button class="btn small" data-a="prepSets" data-v="${i}" data-d="1" aria-label="Una serie más">+ serie</button>
  <button class="btn small" data-a="prepItem" data-v="${i}">Ajustar</button><button class="btn small" data-a="prepRegen" data-v="${i}" aria-label="Cambiar este ejercicio">↻ Otro</button>
  ${i > 0 ? `<button class="btn small ghost" data-a="prepMove" data-v="${i}" data-d="-1" aria-label="Subir">▲</button>` : ''}${i < n - 1 ? `<button class="btn small ghost" data-a="prepMove" data-v="${i}" data-d="1" aria-label="Bajar">▼</button>` : ''}
  <button class="btn small ghost" data-a="prepDel" data-v="${i}" aria-label="Quitar">✕</button></div></div>`;
}
function personalize(P) {
  return `<details class="more" ${P.open ? 'open' : ''}><summary>Personalizar (opcional)</summary>
  <div class="lbl"><span>Tiempo disponible</span></div><div class="chips">${[30, 35, 45, 60, 75, 90].map(m => `<button class="chip s" data-a="prepMin" data-v="${m}" aria-pressed="${P.minutes === m}">${m} min</button>`).join('')}</div>
  <div class="lbl"><span>Objetivo</span></div><div class="chips">${Object.entries(R.GOALS).map(([k, g]) => `<button class="chip s" data-a="prepGoal" data-v="${k}" aria-pressed="${P.goal === k}">${esc(g.name)}</button>`).join('')}</div>
  <div class="lbl"><span>Músculos prioritarios (+1 serie)</span></div><div class="hscroll">${E.MUSCLES.map(([m, n]) => `<button class="chip s" data-a="prepPri" data-v="${m}" aria-pressed="${P.priorities.includes(m)}">${n}</button>`).join('')}</div>
  <div class="lbl"><span>Material disponible · ${esc(E.activeGym(ST).name)}</span></div><div class="hscroll">${ALL_EQUIP.map(k => `<button class="chip s" data-a="prepEq" data-v="${k}" aria-pressed="${!P.equip.length || P.equip.includes(k)}">${esc(R.EQUIP_LABEL[k])}</button>`).join('')}</div>
  <p class="tiny">Usa tus prioridades y el gimnasio activo. Podés saltarlo. Las cargas salen de tu historial en esa máquina; si es nueva, no se inventan.</p></details>`;
}
function vPrep() {
  const P = UI.prep;
  let h = `<div class="top"><button class="back" data-a="prepClose">${ICON.back}Hoy</button></div><h1>Preparar entrenamiento</h1>
  <div class="chips" role="tablist">${[['today', 'Para hoy'], ['week', 'Para la semana'], ['mine', 'Mis rutinas']].map(([k, l]) => `<button class="chip" data-a="prepMode" data-v="${k}" aria-pressed="${P.mode === k}">${l}</button>`).join('')}</div>`;
  if (P.mode === 'mine') {
    const ts = Object.values(ST.templates).filter(t => !t.archived).sort((a, b) => (b.updated || '').localeCompare(a.updated || ''));
    if (!ts.length) return h + `<div class="card empty">Todavía no guardaste rutinas. Prepará una en "Para hoy" y tocá "Guardar en Mis rutinas".</div>`;
    return h + ts.map(t => `<div class="card"><div class="row between"><div><b>${esc(t.name)}</b><div class="tiny">${esc(R.SPLITS[t.split]?.name || 'Propia')} · ${plural(t.items.length, 'ejercicio', 'ejercicios')} · ~${R.estimateMinutes(t.items, ST)} min</div></div></div>
      <div class="row wrap" style="margin-top:8px"><button class="btn small primary" data-a="tplStart" data-v="${esc(t.id)}">Empezar</button><button class="btn small" data-a="tplEdit" data-v="${esc(t.id)}">Editar</button><button class="btn small" data-a="tplDup" data-v="${esc(t.id)}">Duplicar</button><button class="btn small ghost" data-a="tplArchive" data-v="${esc(t.id)}">Archivar</button></div></div>`).join('');
  }
  if (P.mode === 'week') {
    const W = R.WEEK_SPLITS[P.weekSplit]; const act = Object.values(ST.weekPlans).find(w => w.active);
    h += act ? `<div class="card"><div class="kicker">Plan activo</div><b>${esc(act.name)}</b><div class="tiny">${act.days.map(d => R.DOW[d]).join(' · ')}</div><button class="btn small ghost" style="margin-top:8px" data-a="weekOff" data-v="${esc(act.id)}">Desactivar plan</button></div>` : '';
    h += `<h2>Cómo repartir la semana</h2>${Object.entries(R.WEEK_SPLITS).map(([k, w]) => `<button class="item" data-a="weekSplit" data-v="${k}" aria-pressed="${P.weekSplit === k}" style="${P.weekSplit === k ? 'border-color:var(--hi)' : ''}"><div class="grow"><div class="name">${esc(w.name)}</div><div class="tiny">${esc(w.how)}</div></div></button>`).join('')}
    <div class="lbl"><span>Días que podés entrenar</span></div><div class="chips">${[1, 2, 3, 4, 5, 6, 7].map(d => `<button class="chip s" data-a="weekDay" data-v="${d}" aria-pressed="${P.days.includes(d)}">${R.DOW[d]}</button>`).join('')}</div>
    <div class="card tight"><div class="kicker">Ejemplo de semana</div><div class="row wrap" style="gap:6px;margin-top:6px">${R.weekPreview(P.weekSplit, P.days).map(d => `<span class="pill ${d.split ? '' : 'line'}">${d.label} · ${d.split ? esc(R.SPLITS[d.split].name.split(' ')[0]) : 'descanso'}</span>`).join('')}</div>
    <p class="tiny">${P.days.length ? `Cada día de entrenamiento, Hoy te propone la sesión que toca y la preparás en un toque. Una sesión aislada o la recomendación de Cayo no cambian el plan.` : 'Elegí al menos un día.'}</p></div>
    <button class="btn primary block" data-a="weekSave" ${P.days.length ? '' : 'disabled'}>Guardar y activar ${esc(W.name)}</button>`;
    return h;
  }
  if (P.step === 'choose') {
    h += `<h2>¿Qué querés entrenar hoy?</h2>${Object.entries(R.SPLITS).map(([k, s]) => `<button class="item" data-a="prepSplit" data-v="${k}" style="${P.split === k ? 'border-color:var(--hi)' : ''}" aria-pressed="${P.split === k}"><div class="grow"><div class="name">${esc(s.name)}</div><div class="tiny">${esc(s.zones)}</div></div></button>`).join('')}
    <button class="item" data-a="prepSplit" data-v="custom" style="${P.split === 'custom' ? 'border-color:var(--hi)' : ''}"><div class="grow"><div class="name">Desde cero</div><div class="tiny">Elegís vos cada ejercicio.</div></div></button>
    ${personalize(P)}<button class="btn primary block" style="margin-top:10px" data-a="prepGen" ${P.split ? '' : 'disabled'}>${P.split === 'custom' ? 'Armar desde cero' : 'Generar entrenamiento'}</button>
    <p class="tiny">La recomendación de Cayo sigue en Hoy, como siempre.</p>`;
    return h;
  }
  const m = R.estimateMinutes(P.items, ST), sets = P.items.reduce((n, i) => n + i.sets, 0);
  h += `<label class="field">Nombre<input data-a="prepName" maxlength="60" value="${esc(P.name)}"></label>
  <div class="stats"><div class="stat"><b>~${m}</b><span>min</span></div><div class="stat"><b>${P.items.length}</b><span>ejercicios</span></div><div class="stat"><b>${sets}</b><span>series</span></div></div>
  <div class="row" style="gap:8px;margin:8px 0"><button class="btn grow" data-a="prepSave" ${P.items.length ? '' : 'disabled'}>${P.templateId ? 'Guardar cambios' : 'Guardar en Mis rutinas'}</button><button class="btn ghost" data-a="prepBack">Volver</button></div>
  ${P.warnings.length ? `<div class="note">${P.warnings.map(esc).join('<br>')}</div>` : ''}${R.priorityGaps(ST, P.items, P.priorities).map(g => `<div class="note">${esc(E.MUSCLE_LABEL[g])} es prioridad y no tiene ejercicio directo: agregá uno.</div>`).join('')}${P.minutes && m > P.minutes ? `<div class="note">Dura más que los ${P.minutes} min elegidos: quitá un ejercicio o una serie.</div>` : ''}
  ${P.items.map((it, i) => prepItemRow(it, i, P.items.length)).join('') || '<div class="card empty">Agregá ejercicios.</div>'}
  <button class="btn block" data-a="prepAdd">+ Agregar ejercicio</button>
  <div class="dock"><button class="btn primary block" data-a="prepStart" ${P.items.length ? '' : 'disabled'}>Empezar ahora</button></div>`;
  return h;
}
function sheetPrepItem() {
  const it = UI.prep.items[UI.sdraft.i]; const x = E.exInfo(ST, it.ex);
  const f = (k, l) => `<label class="field"><span class="tiny">${l}</span><input data-p="${k}" inputmode="numeric" value="${it[k] ?? ''}"></label>`;
  return `${sheetHead(esc(x.name))}<div class="grid2">${f('sets', 'Series')}${f('rir', 'RIR objetivo')}${f('lo', 'Reps mínimas')}${f('hi', 'Reps máximas')}${f('rest', 'Descanso (s)')}</div>
  <label class="field"><span class="tiny">Nota</span><input data-p="note" value="${esc(it.note || '')}"></label>
  <button class="btn primary block" data-a="prepItemSave">Listo</button>`;
}

// ---------- P-18 · biblioteca de ejercicios ----------
function vLibrary() {
  const B = UI.lib || (UI.lib = { q: '', m: '', eq: '', arch: false });
  let list = E.allExercises(ST).filter(x => B.arch ? x.archived : !x.archived);
  if (B.m) list = list.filter(x => (x.muscles[B.m] || 0) >= 1);
  if (B.eq) list = list.filter(x => x.equip === B.eq);
  list = L.searchExercises(list, B.q).sort((a, b) => a.name.localeCompare(b.name, 'es'));
  const archived = E.allExercises(ST).filter(x => x.archived).length;
  const cov = L.fichaCoverage(ST, E.allExercises(ST).filter(x => !x.archived));
  return `<div class="top"><button class="back" data-a="libClose">${ICON.back}${UI.libFrom === 'prep' ? 'Preparar' : 'Hoy'}</button><button class="btn small" data-a="exNew">+ Nuevo</button></div><h1>Ejercicios</h1>
  <p class="tiny">Fichas: ${cov.conFicha} de ${cov.total} · revisadas ${cov.revisadas} · pendientes de revisión ${cov.pendientes}${cov.sinFicha ? ` · sin ficha ${cov.sinFicha}` : ''}.</p>
  <label class="field"><input type="search" data-a="libQ" value="${esc(B.q)}" placeholder="Buscar en español o inglés" aria-label="Buscar ejercicio" autocomplete="off"></label>
  <div class="hscroll"><button class="chip s" data-a="libM" data-v="" aria-pressed="${!B.m}">Todos</button>${E.MUSCLES.map(([m, n]) => `<button class="chip s" data-a="libM" data-v="${m}" aria-pressed="${B.m === m}">${n}</button>`).join('')}</div>
  <div class="hscroll" style="margin-top:4px"><button class="chip s" data-a="libEq" data-v="" aria-pressed="${!B.eq}">Todo equipo</button>${ALL_EQUIP.map(k => `<button class="chip s" data-a="libEq" data-v="${k}" aria-pressed="${B.eq === k}">${esc(R.EQUIP_LABEL[k])}</button>`).join('')}</div>
  <div class="list" style="margin-top:8px">${list.map(x => `<button class="item" data-a="ficha" data-v="${esc(x.id)}"><div class="grow"><div class="name">${esc(x.name)}${x.custom ? ' <span class="pill line">propio</span>' : ''}</div><div class="tiny">${esc(R.EQUIP_LABEL[x.equip] || '')} · ${esc(Object.entries(x.muscles).filter(([, w]) => w >= 1).map(([m]) => E.MUSCLE_LABEL[m]).join(', '))}</div></div><span class="tiny">${L.fichaOf(ST, x) ? 'Ficha' : 'Sin ficha'}</span></button>`).join('')
    || `<div class="card empty">No está${B.q ? ` "${esc(B.q)}"` : ''}.<button class="btn block" style="margin-top:8px" data-a="exNew">+ Crear ${B.q ? `"${esc(B.q)}"` : 'ejercicio'}</button></div>`}</div>
  ${archived ? `<button class="btn small ghost" style="margin-top:8px" data-a="libArch">${B.arch ? 'Ver activos' : `Ver archivados (${archived})`}</button>` : ''}`;
}
function sheetFicha() {
  const x = E.exInfo(ST, UI.sdraft.id); const fi = L.fichaOf(ST, x);
  const mus = (min, max) => Object.entries(x.muscles).filter(([, w]) => w >= min && w < max).map(([m]) => E.MUSCLE_LABEL[m]).join(', ');
  let h = `${sheetHead(esc(x.name))}<p class="sub">${esc(R.EQUIP_LABEL[x.equip] || '')} · principal: ${esc(mus(1, 9) || '—')}${mus(0.01, 1) ? ' · ayudan: ' + esc(mus(0.01, 1)) : ''}</p>`;
  if (!fi) h += `<p class="sub">Todavía no tiene ficha.</p>`;
  else {
    if (fi.desc) h += `<p>${esc(fi.desc)}</p>`;
    if (fi.setup) h += `<div class="lbl"><span>Preparación</span></div><p>${esc(fi.setup)}</p>`;
    if (fi.steps?.length) h += `<div class="lbl"><span>Ejecución</span></div><ol style="margin:0;padding-left:20px">${fi.steps.map(s => `<li>${esc(s)}</li>`).join('')}</ol>`;
    if (fi.errors?.length) h += `<div class="lbl"><span>Errores comunes</span></div>${fi.errors.map(([e, c]) => `<p><b>${esc(e)}.</b> ${esc(c || '')}</p>`).join('')}`;
    if (fi.tips?.length) h += `<div class="lbl"><span>Consejos</span></div><ul style="margin:0;padding-left:20px">${fi.tips.map(s => `<li>${esc(s)}</li>`).join('')}</ul>`;
    if (fi.alt?.length) h += `<div class="lbl"><span>Alternativas</span></div><div class="chips">${fi.alt.map(a => `<button class="chip s" data-a="ficha" data-v="${esc(a)}">${esc(E.exInfo(ST, a).name)}</button>`).join('')}</div>`;
    h += `<p class="tiny" style="margin-top:10px">${esc(fi.status)} · ${/^https?:/.test(fi.source || '') ? `<a href="${esc(fi.source)}" target="_blank" rel="noopener">fuente</a>` : esc(fi.source)}${fi.attribution ? ' · ' + esc(fi.attribution) : ''}${fi.fetchedAt ? ' · consultada ' + esc(fi.fetchedAt) : ''}</p>`;
    if (!fi.reviewed) h += `<button class="btn small" data-a="fichaReview" data-v="${esc(x.id)}">Marcar revisada</button>`;
  }
  const link = x.link || fi?.link;
  h += `<div class="row wrap" style="margin-top:8px"><a class="btn small" style="text-decoration:none" href="${esc(link || L.videoSearchUrl(x.name, x.variant || '', R.EQUIP_LABEL[x.equip] || ''))}" target="_blank" rel="noopener">${link ? 'Ver demostración' : 'Buscar vídeos'}</a>
    <button class="btn small" data-a="exEdit" data-v="${esc(x.id)}">${x.custom ? 'Editar' : 'Mis notas de técnica'}</button>
    ${x.custom ? `<button class="btn small ghost" data-a="exArchive" data-v="${esc(x.id)}">${x.archived ? 'Restaurar' : 'Archivar'}</button>` : ''}</div>`;
  return h;
}
const linesOf = v => String(v || '').split('\n').map(s => s.trim()).filter(Boolean);
function sheetExNew() {
  const D = UI.sdraft; const edit = !!D.id; const catalog = edit && !E.exInfo(ST, D.id).custom;
  const v = k => esc(D[k] ?? '');
  return `${sheetHead(edit ? (catalog ? 'Mis notas de técnica' : 'Editar ejercicio') : 'Nuevo ejercicio')}
  ${catalog ? '' : `<label class="field">Nombre<input data-n="name" value="${v('name')}" maxlength="60" placeholder="p. ej. Remo en T"></label>
  <label class="field">Variante (opcional)<input data-n="variant" value="${v('variant')}" maxlength="40" placeholder="agarre, ángulo, máquina…"></label>
  <div id="dupbox">${dupBox(D)}</div>
  <div class="grid2"><label class="field"><span class="tiny">Equipo</span><select data-n="equip">${ALL_EQUIP.map(k => `<option value="${k}" ${D.equip === k ? 'selected' : ''}>${esc(R.EQUIP_LABEL[k])}</option>`).join('')}</select></label>
  <label class="field"><span class="tiny">Músculo principal</span><select data-n="prim">${E.MUSCLES.map(([m, n]) => `<option value="${m}" ${D.prim === m ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
  <label class="field"><span class="tiny">Tipo</span><select data-n="kind"><option value="comp" ${D.kind === 'comp' ? 'selected' : ''}>Multiarticular</option><option value="iso" ${D.kind !== 'comp' ? 'selected' : ''}>Aislamiento</option></select></label>
  <label class="field"><span class="tiny">Unidad</span><select data-n="unit">${[['kg', 'kg'], ['lb', 'lb por lado'], ['placas', 'placas'], ['pc', 'peso corporal']].map(([k, l]) => `<option value="${k}" ${D.unit === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label></div>
  <div class="lbl"><span>También trabaja (0,5)</span></div><div class="hscroll">${E.MUSCLES.map(([m, n]) => `<button class="chip s" data-a="exSec" data-v="${m}" aria-pressed="${(D.sec || []).includes(m)}">${n}</button>`).join('')}</div>
  <label class="field">Enlace de demostración (opcional)<input data-n="link" value="${v('link')}" inputmode="url" placeholder="https://"></label>
  <div class="row wrap"><a class="btn small" style="text-decoration:none" href="${esc(L.videoSearchUrl(D.name || '', D.variant || '', R.EQUIP_LABEL[D.equip] || ''))}" target="_blank" rel="noopener">Buscar vídeos</a><a class="btn small" style="text-decoration:none" href="${esc(L.webSearchUrl(D.name || '', D.variant || '', R.EQUIP_LABEL[D.equip] || ''))}" target="_blank" rel="noopener">Buscar cómo se hace</a></div>
  <p class="tiny">Buscar vídeos o "cómo se hace" abre YouTube o Google: lo leés vos.</p>
  <button class="btn block" data-a="exLookup">Proponer ficha automática (wger, gratis)</button>
  ${D.lookup ? (D.lookup.length ? `<div class="list">${D.lookup.map(r => `<button class="item" data-a="exLookupPick" data-v="${esc(String(r.id))}"><div class="grow"><div class="name">${esc(r.name)}</div><div class="tiny">${esc(r.category || '')}</div></div></button>`).join('')}</div><p class="tiny">Elegí el que corresponde para cargar una propuesta.</p>` : '<p class="sub">wger no encontró coincidencias: completala a mano.</p>') : ''}
  ${D.attribution ? `<div class="note">Propuesta automática para revisar · ${esc(D.attribution)} · consultada ${esc(D.fetchedAt || '')}${D.lang === 'en' ? ' · en inglés: traducila al revisar' : ''}</div>` : ''}
  <p class="tiny">La consulta automática envía a wger.de solo el nombre del ejercicio. Trae texto con licencia libre y su atribución; no se guarda como verificado.</p>`}
  <label class="field">Descripción<textarea data-n="desc" rows="2">${v('desc')}</textarea></label>
  <label class="field">Preparación<textarea data-n="setup" rows="2">${v('setup')}</textarea></label>
  <label class="field">Ejecución (un paso por línea)<textarea data-n="steps" rows="4">${v('steps')}</textarea></label>
  <label class="field">Errores comunes (uno por línea: error — corrección)<textarea data-n="errors" rows="3">${v('errors')}</textarea></label>
  <label class="field">Consejos (uno por línea)<textarea data-n="tips" rows="2">${v('tips')}</textarea></label>
  <label class="field">Fuente consultada (URL o "propia")<input data-n="source" value="${v('source')}"></label>
  <button class="btn primary block" data-a="exSave">${edit ? 'Guardar' : 'Crear ejercicio'}</button>`;
}
function dupBox(D) {
  if (D.id || !D.name) return '';
  const sims = L.similarExercises(E.allExercises(ST).filter(x => !x.archived), D.name + ' ' + (D.variant || ''));
  return sims.length ? `<div class="note">¿Ya existe? ${sims.map(x => `<button class="chip s" data-a="ficha" data-v="${esc(x.id)}">${esc(x.name)}</button>`).join(' ')}</div>` : '';
}
function readExFields() { for (const el of document.querySelectorAll('#sheet [data-n]')) UI.sdraft[el.dataset.n] = el.value; }
function fichaFromDraft(D) {
  const src = D.source?.trim() || '';
  const f = { desc: D.desc?.trim() || '', setup: D.setup?.trim() || '', steps: linesOf(D.steps), errors: linesOf(D.errors).map(l => l.split(/\s+[—-]\s+/)).map(([e, c]) => [e, c || '']), tips: linesOf(D.tips), source: src || 'Ficha propia', status: D.attribution ? 'Propuesta automática: revisar' : 'Pendiente de verificar', ...(D.attribution ? { attribution: D.attribution } : {}), ...(src || D.fetchedAt ? { fetchedAt: D.fetchedAt || today() } : {}) };
  return Object.values(f).some(v => (Array.isArray(v) ? v.length : v && v !== 'Ficha propia' && v !== 'Pendiente de verificar')) ? f : null;
}
function draftFromFicha(fi = {}) { return { desc: fi.desc || '', setup: fi.setup || '', steps: (fi.steps || []).join('\n'), errors: (fi.errors || []).map(([e, c]) => c ? `${e} — ${c}` : e).join('\n'), tips: (fi.tips || []).join('\n'), source: fi.source && fi.source !== L.FICHA_SOURCE && fi.source !== 'Ficha propia' ? fi.source : '', attribution: fi.attribution || '', fetchedAt: fi.fetchedAt || '' }; }

// ---------- Semana ----------
const STATUS_COLOR = { bajo: 'var(--soft2)', limite: 'var(--warn)', ok: 'var(--accent)', alto: 'var(--bad)' };
function vSemana() {
  const t = today(), ws = UI.week || E.weekStart(t);
  const w = E.weekSets(ST, ws), sw = E.swimWeek(ST, ws), S = ST.settings;
  const ss = Object.values(ST.sessions).filter(s => s.date >= ws && s.date < w.we);
  const done = ss.filter(s => s.end).length, live = ss.filter(s => !s.end).length;
  const mi = E.mesoInfo(ST, ws);
  let h = `<div class="top"><h1 style="margin:0">Semana</h1><div class="row"><button class="btn small" data-a="week" data-v="-7" aria-label="Semana anterior">‹</button><button class="btn small" data-a="week" data-v="7" aria-label="Semana siguiente">›</button></div></div>
  <div class="row wrap"><span class="sub">${fdate(ws)} → ${fdate(E.addDays(ws, 6))}</span>${mesoBadge(mi)}</div>
  <div class="stats" style="margin-top:10px"><div class="stat"><b>${done}</b><span>${done === 1 ? 'completada' : 'completadas'}</span></div><div class="stat"><b>${live}</b><span>en curso</span></div><div class="stat"><b>${w.hardTotal}</b><span>series duras</span></div></div>`;
  h+=weeklyReport(ss,w,ws)+calendar();
  if (!w.hardTotal) h += `<div class="card empty">Sin actividad de fuerza esta semana.</div>`;
  else {
    h += `<div class="card">${E.MUSCLES.filter(([m]) => w.frac[m] > 0).sort((a, b) => w.frac[b[0]] - w.frac[a[0]]).map(([m, n]) => vbarRow(n, w.frac[m], S, `data-a="weekMuscle" data-v="${m}"`)).join('')}
      ${E.MUSCLES.some(([m]) => !w.frac[m]) ? `<p class="tiny" style="margin-top:8px">Sin series: ${esc(E.MUSCLES.filter(([m]) => !w.frac[m]).map(x => x[1]).join(', '))}.</p>` : ''}</div>
    <p class="tiny">Series duras (RIR ≤ ${S.hardRir}, sin aproximación); una indirecta vale ${f(S.indirect)}; un drop set cuenta una vez. Marcas en ${S.rangeWork} y ${S.rangeHigh}: entre ${S.rangeLow} y ${S.rangeWork} es zona límite (gris → ámbar), de ${S.rangeWork} a ${S.rangeHigh} el rango de trabajo (lima), más de ${S.rangeHigh} alto (rojo). Tocá un músculo para ver qué ejercicios sumaron.</p>`;
  }
  const hist = E.weekHistory(ST, 8, ws);
  h += `<h2>Natación</h2><div class="card"><div class="stats"><div class="stat"><b>${sw.count}</b><span>${sw.count === 1 ? 'nado' : 'nados'}</span></div><div class="stat"><b>${sw.minutes}</b><span>minutos</span></div><div class="stat"><b>${sw.meters || '–'}</b><span>metros</span></div></div>
    ${hist.some(x => x.swim.load) ? barChart({ labels: hist.map(x => fshort(x.ws)), values: hist.map(x => x.swim.load), colors: hist.map(() => 'var(--blue)'), yFmt: v => String(Math.round(v)) }) : ''}<p class="tiny">Carga semanal = minutos × esfuerzo (1–10). Separada de las series de fuerza.</p></div>`;
  const stl = E.stalls(ST);
  if (stl.length) h += `<h2>Estancados</h2><div class="card rows">${stl.map(x => `<button class="rowbtn" data-a="progEx" data-v="${x.exId}"><span class="row between" style="min-height:48px"><span>${esc(E.exInfo(ST, x.exId).name)}</span><span class="pill bad">sin avance · 3 sesiones</span></span></button>`).join('')}</div>`;
  return h;
}

// ---------- Progreso ----------
function vProgreso() {
  const P = UI.prog;
  let h = `<h1>Progreso</h1><div class="subtabs" role="tablist">${[['resumen', 'Resumen'], ['ejercicios', 'Ejercicios'], ['musculos', 'Músculos']].map(([k, l]) => `<button role="tab" data-a="progSub" data-v="${k}" aria-pressed="${P.sub === k}">${l}</button>`).join('')}</div>
    <div class="ranges">${E.RANGES.map(([k, l]) => `<button data-a="progRange" data-v="${k}" aria-pressed="${P.range === k}">${l}</button>`).join('')}</div>`;
  if (!ST.sets.some(s => !s.warmup)) return h + emptyCTA('Cuando registres series, acá vas a ver tu fuerza estimada, récords y la evolución de cada ejercicio y músculo.');
  if (P.sub === 'resumen') return h + progResumen();
  if (P.sub === 'ejercicios') return h + progEjercicios();
  return h + progMusculos();
}
function progResumen() {
  const t = today(), p = E.periodSummary(ST, t, UI.prog.range);
  let h = '';
  if (p.overall == null) {
    h += `<div class="card"><div class="kicker">Fuerza estimada</div><div class="bignum" style="color:var(--sub)">Falta historial</div><p class="sub">Hace falta repetir al menos un ejercicio en este período (misma unidad y equipo) para medir un cambio.</p>
      ${p.single.length ? `<div class="rows">${p.single.slice(0, 6).map(x => `<button class="rowbtn" data-a="progEx" data-v="${x.exId}"><span class="row between" style="min-height:44px"><span>${esc(x.name)}</span><span class="sub num">Base ${f(x.tl[0].top)} × ${x.tl[0].reps} · ${fshort(x.tl[0].date)}</span></span></button>`).join('')}</div>` : ''}</div>`;
  } else {
    h += `<div class="card"><div class="row between"><span class="kicker">Fuerza estimada</span><span class="tiny">${fshort(p.per.map(x => x.first.date).sort()[0])} → ${fshort(p.per.map(x => x.last.date).sort().at(-1))}</span></div>
      <div class="bignum">${p.overall >= 0 ? '+' : ''}${f(p.overall)} %</div>
      ${areaChart({ points: p.curve.map(x => ({ label: fshort(x.ws), y: x.value })), h: 150, unit: '%', yFmt: v => f(Math.round(v)), ref: 100, label: `Fuerza estimada relativa: ${f(p.overall)} % en el período` })}
      <p class="tiny">100 % = primera sesión del período de cada ejercicio. Promedio de ${plural(p.coverage.compared, 'ejercicio comparable', 'ejercicios comparables')} de ${p.coverage.total} entrenados (≥ 2 sesiones con la misma unidad y equipo). El último punto es el mismo cálculo que el porcentaje.</p></div>
      <h3>Por ejercicio</h3><div class="card tight">${p.per.map(x => `<button class="rowbtn" data-a="progEx" data-v="${x.exId}"><span class="row between" style="min-height:52px;gap:10px"><span class="grow">${esc(x.name)}<br><span class="tiny">${f(x.first.top)}×${x.first.reps} → ${f(x.last.top)}×${x.last.reps}</span></span><b class="num ${x.pct > 0 ? 'hi' : ''}">${x.pct >= 0 ? '+' : ''}${f(x.pct)} %</b>${sparkArea(x.tl.map(y => y.e1rm))}</span></button>`).join('')}</div>`;
  }
  if (p.stalls.length) h += `<h3>Sin avance</h3>${p.stalls.map(x => `<button class="card tight row" style="width:100%;text-align:left" data-a="progEx" data-v="${x.exId}"><span class="grow"><span class="tiny">Sin avance · 3 sesiones (${x.recent.map(r => fshort(r.date)).join(', ')})</span><br><b>${esc(E.exInfo(ST, x.exId).name)}</b></span><span class="hi" style="font-size:1.5rem">→</span></button>`).join('')}`;
  const si = E.strengthIndex(ST, 12, t), lastSI = [...si].reverse().find(x => x.value != null);
  if (si.filter(x => x.value != null).length >= 2) h += `<details class="card tight"><summary>Índice de fuerza histórico (otra base)</summary><p class="tiny">Base = primera sesión de cada ejercicio desde siempre (cálculo original, sin cambios). Último: ${f(lastSI.value)}.</p>${lineChart({ labels: si.map(x => fshort(x.ws)), series: [{ name: 'Índice', color: 'var(--hi)', values: si.map(x => x.value) }], yFmt: v => String(Math.round(v)) })}</details>`;
  return h;
}
function progEjercicios() {
  const P = UI.prog, t = today(), from = E.rangeFrom(t, P.range);
  const trained = [...new Set(ST.sets.filter(s => !s.warmup).map(s => s.exId))].map(id => E.exInfo(ST, id)).sort((a, b) => a.name.localeCompare(b.name, 'es'));
  if (!P.ex || !trained.some(x => x.id === P.ex)) P.ex = (E.progressSummary(ST)[0] || {}).exId || trained[0]?.id;
  const ex = E.exInfo(ST, P.ex);
  const all = E.exerciseTimeline(ST, P.ex), tl = all.filter(x => x.date >= from);
  let h = `<label class="field"><select class="big" data-a="progExSel" aria-label="Ejercicio">${trained.map(x => `<option value="${x.id}" ${x.id === P.ex ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></label>`;
  h += machineRow(P.ex, true);
  const ctxs = E.contexts(ST, P.ex).filter(x => !x.current);
  if (ctxs.length) h += `<p class="tiny">Se muestran solo las series en ${esc(UNIT_LONG[ex.unit])}${E.gymBound(ST, P.ex) ? ` en ${esc(E.activeGym(ST).name)}` : ''}. Hay ${plural(ctxs.reduce((a, x) => a + x.n, 0), 'serie', 'series')} en otro contexto que no se comparan.</p>`;
  if (!tl.length) return h + `<div class="card empty">Sin sesiones de ${esc(ex.name)} en este período.</div>`;
  const last = tl.at(-1), prev = tl.at(-2);
  let badge = '';
  if (prev) { const dl = Math.round((last.top - prev.top) * 100) / 100, dr = last.reps - prev.reps; badge = dl ? `${dl > 0 ? '+' : ''}${f(dl)} ${UNIT[ex.unit]}` : dr ? `${dr > 0 ? '+' : ''}${dr} rep` : 'igual'; }
  const focus = prev ? (last.top !== prev.top ? 'load' : last.reps !== prev.reps ? 'reps' : null) : null;
  h += `<div class="row between" style="margin-top:6px">${liftHTML(last.top, last.reps, ex.unit, focus, 'lift')}${badge ? `<span class="pill line">${badge}</span>` : ''}</div>
    <p class="sub">${prev ? `Anterior · ${f(prev.top)} × ${prev.reps}${prev.rir != null || last.rir != null ? ` (RIR ${prev.rir ?? '–'} → ${last.rir ?? '–'})` : ''}` : `Base · ${fdate(last.date)} · una sola sesión: sin tendencia`}</p>`;

  const M = { rir:['RIR',x=>x.rir,'RIR'], load: ['Carga máxima', x => x.top, UNIT[ex.unit]], reps: ['Reps a igual peso', null, 'reps'], e1rm: ['Fuerza estimada', x => x.e1rm, UNIT[ex.unit]], volume: ['Volumen', x => x.volume, UNIT[ex.unit] + '×reps'] };
  h += `<div class="toggle">${Object.entries(M).map(([k, [l]]) => `<button data-a="progMetric" data-v="${k}" aria-pressed="${P.metric === k}">${l}</button>`).join('')}</div>`;
  let pts;
  if (P.metric === 'reps') { const ref = last.top; pts = tl.map(x => ({ label: fshort(x.date), y: x.top === ref ? x.reps : null, id: x.sessionId })); }
  else pts = tl.map(x => ({ label: fshort(x.date), y: M[P.metric][1](x), id: x.sessionId }));
  const n = pts.filter(p => p.y != null).length;
  h += `<div class="card"><div class="row between"><h3 style="margin:0">${M[P.metric][0]}${P.metric === 'reps' ? ` con ${f(last.top)} ${UNIT[ex.unit]}` : ''}</h3><span class="tiny">${plural(n, 'sesión', 'sesiones')}</span></div>
    ${n ? areaChart({ points: pts, h: 170, unit: M[P.metric][2], tap: 'ptSession', label: `${M[P.metric][0]} de ${ex.name}`, yFmt: v => f(Math.round(v * 10) / 10) }) : '<p class="sub">Sin datos para esta métrica en el período.</p>'}
    ${P.metric === 'e1rm' ? `<p class="tiny">Epley con reps + RIR. ${tl.some(x => !x.reliable) ? 'Hay sesiones con más de 12 reps efectivas: estimación menos fiable.' : ''}</p>` : ''}
    ${P.metric === 'load' && tl.length > 1 && tl.every(x => x.top === tl[0].top) ? '<p class="tiny">La carga no cambió: mirá “Reps a igual peso”, puede haber más repeticiones.</p>' : ''}
    <details><summary class="tiny">Ver como tabla</summary><table class="t"><tr><th>Fecha</th><th>Valor</th></tr>${pts.filter(p => p.y != null).map(p => `<tr><td>${p.label}</td><td class="num">${f(Math.round(p.y * 10) / 10)}</td></tr>`).join('')}</table></details></div>`;
  h+=`<p class="tiny">${tl.length} sesiones · ${new Set(tl.map(x=>E.weekStart(x.date))).size} semanas activas</p>`;
  h+=comparison(all,ex.unit);
  // próximo hito y meta
  const it = E.refItem(P.ex), sug = { ...E.suggestion(ST, P.ex, it), exId: P.ex }, goal = E.goalProgress(ST, P.ex), st = E.stallInfo(ST, P.ex);
  h += `<div class="grid2"><div class="card tight"><div class="kicker">Próximo hito</div>${sug.load != null ? liftHTML(sug.load, sug.reps, ex.unit, sug.focus, 'lift s') : '<div class="sub">Definí una carga inicial</div>'}<div class="tiny">${esc(focusMsg(sug))} · ${esc(rx(it))}</div></div>
    <div class="card tight"><div class="kicker">Meta</div>${goal ? `<div class="lift s">${goal.pct ?? 0} %</div><div class="tiny">${f(goal.best ?? 0)} de ${f(goal.load)} ${UNIT[ex.unit]} con ≥ ${goal.reps} reps, mismo equipo</div>` : '<div class="sub">Definí una meta abajo.</div>'}</div></div>`;
  h+=`<details class="card"><summary>Editar objetivo de fuerza</summary><label class="field">Carga en ${esc(UNIT[ex.unit])} × repeticiones<input data-a="goal" data-v="${esc(P.ex)}" value="${ex.goal ? f(ex.goal.load)+' × '+ex.goal.reps : ''}" placeholder="150 × 8"></label></details>`;
  if (st.stalled) h += `<div class="note adj"><b>Sin avance en 3 sesiones.</b> ${st.recent.map(r => `${fshort(r.date)}: ${r.sets.map(s => `${f(s.load)}×${s.reps}${s.rir != null ? ' R' + s.rir : ''}`).join(', ')}`).join(' · ')}. Revisá equipo, técnica o meta con Cayo.</div>`;
  const prs = E.prHistory(ST, P.ex).filter(p => p.date >= from);
  if (prs.length) h += `<h3>Récords</h3><div class="card tight rows">${prs.slice(-6).reverse().map(p => `<div><span>${fdate(p.date)}</span><span class="num">${f(p.set.load)} × ${p.set.reps} <span class="tiny">${esc(p.prs.map(x => PR_LABEL[x.type]).join(', '))}</span></span></div>`).join('')}</div>`;
  h += `<h3>Últimas sesiones</h3><div class="card tight rows">${tl.slice().reverse().slice(0, 8).map(x => `<button class="rowbtn" data-a="ptSession" data-v="${x.sessionId}"><span class="row between" style="min-height:44px"><span>${fdate(x.date)}</span><span class="num disp">${f(x.top)} × ${x.reps}</span></span></button>`).join('')}</div>`;
  return h;
}
function progMusculos() {
  const P = UI.prog, t = today(), S = ST.settings, from = E.rangeFrom(t, P.range);
  const ws0 = E.weekStart(t), min = E.weekStart(from < '2000-01-01' ? (ST.sets.map(s => s.date).sort()[0] || t) : from);
  if (!P.mweek || P.mweek > ws0 || P.mweek < min) P.mweek = ws0;
  const w = E.weekSets(ST, P.mweek);
  const max = S.rangeHigh;
  const shade = v => (v <= 0 ? '#414751' : v >= S.rangeWork ? '#C4FF30' : v >= S.rangeLow ? '#90AC44' : '#59633F');
  const colors = Object.fromEntries(E.MUSCLES.map(([m]) => [m, shade(w.frac[m])]));
  let h = `<div class="card"><div class="row between"><button class="btn small" data-a="mweek" data-v="-7" ${P.mweek <= min ? 'disabled' : ''} aria-label="Semana anterior">‹</button><div style="text-align:center"><div class="kicker">Series por músculo</div><b>${P.mweek === ws0 ? 'Esta semana' : `Semana del ${fshort(P.mweek)}`}</b></div><button class="btn small" data-a="mweek" data-v="7" ${P.mweek >= ws0 ? 'disabled' : ''} aria-label="Semana siguiente">›</button></div>
    ${muscleMap(colors, { selected: P.mm, label: 'Mapa de volumen semanal por músculo. Tocá un músculo para ver qué ejercicios aportaron.' }).replace(/data-a="muscleTap"/g, 'data-a="mmTap"')}
    <div class="legend"><span><i style="background:#C4FF30"></i>≥ ${S.rangeWork}</span><span><i style="background:#90AC44"></i>${S.rangeLow}–${S.rangeWork}</span><span><i style="background:#59633F"></i>&lt; ${S.rangeLow}</span><span><i style="background:#414751"></i>0</span></div>
    <p class="tiny">Volumen semanal: distinto del mapa de Hoy, que mide días desde el último entrenamiento.</p></div>`;
  if (P.mm) {
    const b = E.weekBreakdown(ST, P.mweek, P.mm);
    h += `<div class="card"><div class="row between"><h3 style="margin:0">${E.MUSCLE_LABEL[P.mm]}</h3><b class="num">${f(w.frac[P.mm])} series</b></div>${b.length ? `<table class="t"><tr><th>Ejercicio</th><th>Directas</th><th>Indirectas</th></tr>${b.map(x => `<tr><td>${esc(x.name)}</td><td class="num">${x.direct}</td><td class="num">${x.indirect}</td></tr>`).join('')}</table>` : '<p class="sub">Sin series esta semana.</p>'}</div>`;
  }
  const list = E.MUSCLES.filter(([m]) => w.frac[m] > 0).sort((a, b) => w.frac[b[0]] - w.frac[a[0]]);
  h += list.length ? `<div class="card">${list.map(([m, n]) => vbarRow(n, w.frac[m], S, `data-a="mmTap" data-v="${m}"`, `/ ${S.rangeWork}–${max}`)).join('')}</div>` : '<div class="card empty">Sin series esta semana.</div>';
  return h;
}

// ---------- Cuerpo ----------
function vCuerpo() {
  let h = `<h1>Cuerpo</h1><div class="grid2"><button class="btn" data-a="weightSheet">+ Peso</button><button class="btn" data-a="measureSheet">+ Medidas</button><button class="btn" data-a="bodySheet">+ InBody</button><label class="btn" style="display:flex;align-items:center;justify-content:center">+ Foto (${esc(UI.pose)})<input type="file" accept="image/*" data-a="photoAdd" hidden></label></div>
    <div class="hscroll" style="margin-top:6px"><span class="tiny" style="align-self:center">Pose de la próxima foto:</span>${['frente', 'perfil', 'espalda'].map(p => `<button class="chip s" data-a="pose" data-v="${p}" aria-pressed="${UI.pose === p}">${p}</button>`).join('')}</div>`;
  const wts = [...ST.weights.map(w => ({ date: w.date, kg: w.kg })), ...ST.bodies.filter(b => b.weight).map(b => ({ date: b.date, kg: b.weight }))].sort((a, b) => (a.date < b.date ? -1 : 1));
  if (wts.length) h += `<div class="card"><div class="row between"><h3>Peso</h3><span class="disp" style="font-size:1.75rem">${f(wts.at(-1).kg)} kg</span></div>${wts.length >= 2 ? areaChart({ points: wts.map(x => ({ label: fshort(x.date), y: x.kg })), h: 150, unit: 'kg', label: 'Peso corporal' }) : `<p class="sub">Primer registro: ${fdate(wts[0].date)}. Con el segundo aparece el gráfico.</p>`}${ST.settings.phase ? `<p class="tiny">Fase: ${esc(ST.settings.phase)} desde ${fdate(ST.settings.phaseFrom)}.</p>` : ''}</div>`;
  const targets=[['kg','Peso',wts.at(-1)?.kg,'kg'],['smm','Músculo',ST.bodies.filter(x=>x.smm).at(-1)?.smm,'kg'],['fat','Grasa',ST.bodies.filter(x=>x.fat!=null).at(-1)?.fat,'%']];
  if(targets.some(([k])=>prefs()[k])) h+='<div class="card"><h3>Objetivos personales</h3>'+targets.filter(([k])=>prefs()[k]).map(([k,l,v,u])=>`<p>${l} · ${f(v)} → ${esc(prefs()[k])} ${u}</p>`).join('')+'</div>';
  if(wts.length>=2){
    const from=wts[0],to=wts.at(-1);
    const lifts=[...new Set(ST.sets.map(x=>x.exId))].map(id=>[id,E.exerciseTimeline(ST,id,from.date,to.date)]).filter(([,xs])=>xs.length>1);
    if(lifts.length)h+=`<details class="card"><summary>Peso y fuerza estimada</summary><p>${fshort(from.date)} – ${fshort(to.date)} · ${f(from.kg)} → ${f(to.kg)} kg</p>${lifts.map(([id,xs])=>`<p>${esc(E.exInfo(ST,id).name)} · ${f(xs[0].e1rm)} → ${f(xs.at(-1).e1rm)} ${esc(UNIT[E.exInfo(ST,id).unit])}</p>`).join('')}</details>`;
  }
  const ib = ST.bodies;
  if (ib.length) h += `<div class="card"><h3>InBody</h3>${ib.length >= 2 ? lineChart({ labels: ib.map(b => fshort(b.date)), series: [{ name: 'Músculo esquelético', color: 'var(--hi)', values: ib.map(b => b.smm ?? null) }, { name: 'Grasa', color: 'var(--warn)', values: ib.map(b => b.fat ?? null) }] }) : `<p class="sub">Primer registro: ${fdate(ib[0].date)} · músculo ${f(ib[0].smm)} kg · grasa ${f(ib[0].fat)} kg.</p>`}
    <table class="t"><tr><th>Fecha</th><th>Peso</th><th>Músculo</th><th>Grasa</th><th></th></tr>${ib.slice().reverse().slice(0, 6).map(b => `<tr><td>${fshort(b.date)}${b.standard ? '' : ' <span class="tiny">(no estándar)</span>'}</td><td>${f(b.weight)}</td><td>${f(b.smm)}</td><td>${f(b.fat)}</td><td><button class="btn small ghost" data-a="del" data-v="${b.id}" aria-label="Borrar medición">✕</button></td></tr>`).join('')}</table></div>`;
  const ms = ST.measures;
  if (ms.length) h += `<div class="card"><h3>Medidas</h3>${ms.length >= 2 ? lineChart({ labels: ms.map(x => fshort(x.date)), series: [{ name: 'Cintura', color: 'var(--warn)', values: ms.map(x => x.waist ?? null) }, { name: 'Brazo', color: 'var(--hi)', values: ms.map(x => x.arm ?? null) }, { name: 'Muslo', color: 'var(--blue)', values: ms.map(x => x.thigh ?? null) }] }) : `<p class="sub">Primer registro: ${fdate(ms[0].date)}.</p>`}
    <table class="t"><tr><th>Fecha</th><th>Cintura</th><th>Brazo</th><th>Pecho</th><th>Muslo</th><th></th></tr>${ms.slice().reverse().slice(0, 5).map(x => `<tr><td>${fshort(x.date)}</td><td>${f(x.waist)}</td><td>${f(x.arm)}</td><td>${f(x.chest)}</td><td>${f(x.thigh)}</td><td><button class="btn small ghost" data-a="del" data-v="${x.id}" aria-label="Borrar medidas">✕</button></td></tr>`).join('')}</table></div>`;
  if (ST.photos.length) {
    const ph = ST.photos.filter(p => !UI.posef || (p.pose || 'frente') === UI.posef);
    h += `<div class="card"><div class="row between"><h3>Fotos</h3><span class="tiny">Tocá dos para comparar</span></div>
    <div class="hscroll" style="margin-bottom:6px"><button class="chip s" data-a="posef" data-v="" aria-pressed="${!UI.posef}">Todas</button>${['frente', 'perfil', 'espalda'].map(p => `<button class="chip s" data-a="posef" data-v="${p}" aria-pressed="${UI.posef === p}">${p}</button>`).join('')}</div>
    <div class="photos">${ph.slice().reverse().map(p => `<button data-a="photoPick" data-v="${p.id}" aria-pressed="${UI.pick.includes(p.id)}" aria-label="Foto del ${fdate(p.date)}, ${esc(p.pose || 'frente')}"><img src="${p.data}" alt=""><span>${fshort(p.date)} · ${esc(p.pose || 'frente')}</span></button>`).join('')}</div>
    <div class="row" style="margin-top:8px"><button class="btn small" data-a="photoCmp" ${UI.pick.length === 2 ? '' : 'disabled'}>Comparar</button>${UI.pick.length === 1 ? `<button class="btn small ghost danger" data-a="del" data-v="${UI.pick[0]}">Borrar foto</button>` : ''}</div><p class="tiny">Las fotos quedan en este teléfono. Para incluirlas en un respaldo te lo pregunta antes.</p></div>`;
  }
  if (!wts.length && !ib.length && !ms.length && !ST.photos.length) h += `<div class="card empty">Cargá tu peso, tus medidas, el InBody y fotos. Después del primer registro vas a ver la fecha y el valor; con dos, el gráfico.</div>`;
  return h;
}

// ---------- Ajustes (Plan · Equipo · Datos) ----------
function vAjustes() {
  const S = ST.settings, gym = E.activeGym(ST), g = UI.ajustes;
  let h = `<h1>Ajustes</h1><div class="subtabs">${[['plan', 'Plan'], ['equipo', 'Equipo'], ['datos', 'Datos'],['prefs','Experiencia'],['profile','Perfil']].map(([k, l]) => `<button data-a="ajTab" data-v="${k}" aria-pressed="${g === k}">${l}</button>`).join('')}</div>`;
  if (g==='profile' || g==='prefs') return h + optionsView(g==='profile') + (g==='prefs' ? `<div class="card"><h3>Apariencia</h3><div class="chips">${[['dark', 'Oscuro'], ['light', 'Claro'], ['auto', 'Según el teléfono']].map(([k, l]) => `<button class="chip s" data-a="theme" data-v="${k}" aria-pressed="${(LS.get('theme') || 'dark') === k}">${l}</button>`).join('')}</div></div>` : '');
  if (g === 'plan') {
    const mi = E.mesoInfo(ST, today());
    const bad = !(S.rangeLow < S.rangeWork && S.rangeWork < S.rangeHigh);
    h += `<div class="card"><h3>Bloque de entrenamiento</h3><p class="sub">Semanas con volumen creciente y la última de descarga (mitad de series, lejos del fallo).</p>
      <div class="grid2"><label class="field"><span class="tiny">Empieza</span><input type="date" data-a="mesoStart" value="${S.meso?.start || ''}"></label>
      <label class="field"><span class="tiny">Semanas</span><select data-a="mesoWeeks">${[['', 'Sin bloque'], [4, '4 (3 + descarga)'], [5, '5 (4 + descarga)'], [6, '6 (5 + descarga)']].map(([v, l]) => `<option value="${v}" ${String(S.meso?.weeks || '') === String(v) ? 'selected' : ''}>${l}</option>`).join('')}</select></label></div>
      ${mi.active ? `<p class="tiny">Hoy: ${mi.deload ? 'semana de descarga' : `semana ${mi.week} de ${mi.weeks}, volumen ×${f(mi.mult)}`}.</p>` : ''}</div>
    <div class="card"><h3>Prioridades</h3><p class="sub">Músculos a especializar: +2 series por sesión en sus días.</p><div class="chips">${E.MUSCLES.filter(([m]) => m !== 'abdominales').map(([m, n]) => `<button class="chip s" data-a="priority" data-v="${m}" aria-pressed="${(S.priorities || []).includes(m)}">${n}</button>`).join('')}</div></div>
    <div class="card"><h3>Duración y descansos</h3><div class="chips">${[45, 60, 75, 90, 105].map(m => `<button class="chip s" data-a="minutes" data-v="${m}" aria-pressed="${S.sessionMinutes === m}">${m} min</button>`).join('')}</div>
      <div class="grid2" style="margin-top:8px"><label class="field"><span class="tiny">Descanso compuestos</span><select data-a="restDef" data-v="restComp">${[90, 120, 150, 180, 240].map(s => `<option value="${s}" ${S.restComp === s ? 'selected' : ''}>${msShort(s)}</option>`).join('')}</select></label>
      <label class="field"><span class="tiny">Descanso aislamiento</span><select data-a="restDef" data-v="restIso">${[45, 60, 75, 90, 120].map(s => `<option value="${s}" ${S.restIso === s ? 'selected' : ''}>${msShort(s)}</option>`).join('')}</select></label></div></div>
    <div class="card"><h3>Rangos de volumen (series por semana)</h3><div class="grid3">
      <label class="field"><span class="tiny">Bajo debajo de</span><input data-a="range" data-v="rangeLow" inputmode="numeric" value="${S.rangeLow}"></label>
      <label class="field"><span class="tiny">Trabajo desde</span><input data-a="range" data-v="rangeWork" inputmode="numeric" value="${S.rangeWork}"></label>
      <label class="field"><span class="tiny">Alto arriba de</span><input data-a="range" data-v="rangeHigh" inputmode="numeric" value="${S.rangeHigh}"></label></div>
      ${bad ? '<p class="err">Los umbrales tienen que ir en orden: bajo &lt; trabajo &lt; alto.</p>' : ''}
      <p class="tiny">Debajo de ${S.rangeLow}: bajo. Entre ${S.rangeLow} y ${S.rangeWork}: zona límite, mantiene pero rinde poco para crecer. De ${S.rangeWork} a ${S.rangeHigh}: rango de trabajo. Más de ${S.rangeHigh}: alto, vigilá la recuperación.</p></div>
    <div class="card"><h3>Cómo se arma cada sesión</h3><p class="sub">${esc(E.REFERENCE.name)}. Dos ejercicios fijos por día para medir progresión y accesorios de su repertorio según lo que le falta a cada músculo, ajustados por semana del bloque, tus sensaciones y tus prioridades.</p>
      <details><summary>Series objetivo por día</summary><table class="t">${E.REFERENCE.days.map(d => `<tr><td><b>${esc(d.name)}</b></td><td>${Object.entries(d.focus).map(([m, n]) => `${E.MUSCLE_LABEL[m]} ${n}`).join(' · ')}</td></tr>`).join('')}</table></details></div>
    <div class="card"><h3>Fase</h3><div class="grid2"><label class="field"><span class="tiny">Fase</span><select data-a="phase">${['', 'volumen', 'mantenimiento', 'definición'].map(p => `<option value="${p}" ${S.phase === p || (!S.phase && !p) ? 'selected' : ''}>${p || '—'}</option>`).join('')}</select></label>
      <label class="field"><span class="tiny">Desde</span><input type="date" data-a="phaseFrom" value="${S.phaseFrom || ''}"></label></div></div>`;
  } else if (g === 'equipo') {
    h += `<div class="card"><div class="row between"><h3>Gimnasios</h3><button class="btn small" data-a="gymEdit" data-v="">+ Nuevo</button></div>${S.gyms.map(x => `<div class="row between" style="min-height:52px;border-bottom:1px solid var(--line)"><button class="btn small ghost" data-a="gymActive" data-v="${x.id}" style="text-align:left">${x.id === gym.id ? '● ' : '○ '}${esc(x.name)}</button><button class="btn small" data-a="gymEdit" data-v="${x.id}">Editar</button></div>`).join('')}
      <p class="tiny">Las cargas sugeridas usan los discos, mancuernas y pasos del gimnasio activo. Máquinas, poleas, máquinas de discos y Smith solo se comparan dentro del mismo gimnasio; barra libre y mancuernas, entre gimnasios.</p></div>`;
  } else {
    h += `<div class="card"><h3>Respaldo</h3><p class="sub">${ST.lastBackup ? 'Último archivo generado: ' + new Date(ST.lastBackup).toLocaleString('es-ES') : 'Nunca respaldado.'} Borrar el ícono de la pantalla de inicio borra todos los datos.</p>
      <div class="row wrap"><button class="btn small" data-a="exportSheet">Exportar…</button><label class="btn small" style="display:inline-flex;align-items:center">Importar<input type="file" accept="application/json,.json" data-a="importBackup" hidden></label><button class="btn small" data-a="pasteSheet">Pegar respaldo</button></div>
      <p class="tiny">Antes de reemplazar, la app reconstruye el respaldo en memoria y te muestra los recuentos.</p></div>
    ${cloudCard()}
    <div class="card"><h3>Análisis</h3><div class="row wrap"><button class="btn small" data-a="aiSheet">Copiar para IA…</button><button class="btn small" data-a="exportCSV">Series en CSV</button></div></div>

    <div class="card"><h3>Versión ${APP_VERSION}</h3><p class="tiny">${ST.eventCount} eventos en este teléfono.</p><button class="btn small" data-a="checkUpdate">Buscar actualización</button></div>`;
  }
  return h;
}

// ---------- acciones ----------
function download(text, name, type) {
  const file = new File([text], name, { type });
  if (navigator.canShare?.({ files: [file] })) return navigator.share({ files: [file], title: name });
  const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = name; document.body.appendChild(a); a.click(); a.remove();
}
async function exportBackup(mode = 'full') {
  const evs = mode === 'nophotos' ? EVENTS.filter(e => e.type !== 'PHOTO') : EVENTS;
  const text = JSON.stringify(E.makeBackup(evs, APP_VERSION));
  try { await download(text, `forza-${today()}${mode === 'nophotos' ? '-sin-fotos' : ''}.json`, 'application/json'); await emit('BACKUP', { events: evs.length, photos: mode !== 'nophotos' }); toast('Respaldo listo'); }
  catch (e) { if (e.name !== 'AbortError') toast('No se pudo exportar: usá Copiar respaldo'); }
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
  const s = UI.sdraft; if (!s) return;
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
function goLog(slot, exId) { UI.tab="hoy"; initDraft(slot, exId); UI.slot = slot; UI.screen = 'log'; UI.needRir = false; UI.moreOpen = false; window.scrollTo(0, 0); render(); }

// 0.6.1: las preferencias viven en el registro de eventos (PREF) y entran al respaldo.
// te.forza queda como copia espejo para arrancar y para volver a 0.6.0 sin perder ajustes.
// Una vez migrado, el registro es la única fuente: no se mezclan ausencias con el espejo local.
const prefs=()=>{ if (ST?.prefs?._migratedLS) return ST.prefs; const { rests, ...ls } = LS.get('forza') || {}; return { ...ls, ...(ST?.prefs || {}) }; };
const mirrorPrefs=()=>{ LS.set('forza', Object.fromEntries(Object.entries(ST.prefs).filter(([k]) => !k.startsWith('_')))); const t = ST.prefs.theme || 'dark'; LS.set('theme', t); document.documentElement.dataset.theme = t; };
const savePref=patch=>{ LS.set('forza',{...(LS.get('forza')||{}),...patch}); return emit('PREF',patch,{silent:true}); };
async function migratePrefs(){
  const ls=LS.get('forza'); const evs=E.prefsMigration(ST, ls); if(!evs.length) return;
  try { await emitMany(evs,{silent:true}); } catch { return; }
  // Copia intacta del original antes de quitarle los descansos ya migrados.
  if(ls && !LS.get('forza.bak061')) LS.set('forza.bak061', ls);
  if(ls?.rests && ST.prefs._migratedLS){ const { rests, ...keep } = ls; LS.set('forza', keep); }
}
function optionsView(profile){
  const p=prefs();
  if(profile) return `<section class="card"><h2>Perfil local</h2>
  ${[['name','Nombre'],['objective','Objetivo personal'],['experience','Experiencia'],['kg','Meta de peso (kg)'],['smm','Meta muscular (kg)'],['fat','Meta de grasa (%)']].map(([key,title])=>
    `<label class="field">${title}<input maxlength="80" data-a="profileField" data-v="${key}" value="${esc(p[key])}" ${['kg','smm','fat'].includes(key)?'inputmode="decimal"':''}></label>`).join('')}
  <p class="tiny">Solo en este dispositivo. Las metas personales no cambian las cargas sugeridas.</p>
  <button class="btn" data-a="ajTab" data-v="plan">Duración y prioridades</button>
  <button class="btn" data-a="ajTab" data-v="equipo">Mi gimnasio</button></section>`;
  const switches = items=>items.map(([key,title])=>`<label class="pref">${title}<input type="checkbox" data-a="switchPref" data-v="${key}" ${p[key]?'checked':''}></label>`).join('');
  return `<section class="card"><h3>Entrenamiento</h3>${switches([['simple','Registro compacto'],['silent','Silenciar el descanso'],['noVibration','Desactivar vibración'],['sleep','Permitir bloqueo de pantalla'],['still','Reducir animaciones']])}
  <p class="tiny">El sonido, la vibración y la pantalla activa dependen del dispositivo. ±15 s cambia solo el descanso en curso; el descanso por defecto de cada ejercicio se elige en el registro, en Más opciones.</p>
  <button class="btn" data-a="resetTimes">Restablecer descansos por ejercicio</button></section>
  <section class="card"><h3>Personalizar Hoy</h3>${switches([['hideWeek','Ocultar resumen semanal'],['hideSwim','Ocultar natación'],['hideRecovery','Ocultar recuperación'],['hideRecords','Ocultar récords']])}</section>`;
}
function calendar(){
  const date=UI.month||today(), title=date.slice(0,7);
  const sessions=Object.values(ST.sessions);
  const cells=monthGrid(date).map(day=>{
    if(!day.startsWith(title)) return '<span></span>';
    const list=sessions.filter(x=>x.date===day);
    const label=day+' · '+list.map(x=>(E.sessionName(x))+(x.end?' completada':' en curso')).join(', ');
    return `<button data-a="calendarDay" data-v="${day}" class="${list.some(x=>x.end)?'trained':''} ${day===today()?'current':''}" aria-label="${esc(label)}" ${list.length?'':'disabled'}>${+day.slice(-2)}${list.some(x=>!x.end)?'•':''}</button>`;
  }).join('');
  return `<div class="card"><div class="row between"><button class="btn small" data-a="monthStep" data-v="-1" aria-label="Mes anterior">‹</button><b>${MON[+title.slice(-2)-1].toUpperCase()} ${title.slice(0,4)}</b><button class="btn small" data-a="monthStep" data-v="1" aria-label="Mes siguiente">›</button></div>
  <div class="month">${[...'LMXJVSD'].map(x=>'<small>'+x+'</small>').join('')}${cells}</div>
  <div class="tiny">Lima · completada　 • en curso　 Borde · hoy</div>
  ${sessions.filter(x=>x.date===UI.calendarDate && x.date.startsWith(title)).map(x=>`<button class="btn block" data-a="viewDay" data-v="${esc(x.id)}">${fshort(x.date)} · ${esc(E.sessionName(x))} ›</button>`).join('')}</div>`;
}
function weeklyReport(ss,w,ws){
  const done=ss.filter(x=>x.end);
  const mins=Math.round(done.reduce((sum,x)=>sum+E.sessionElapsed(x).ms,0)/60000);
  const last=E.weekSets(ST,E.addDays(ws,-7)).hardTotal;
  let planned=0,actual=0;
  for(const session of done) {
    const sets=E.sessionSets(ST,session.id).filter(s=>!s.warmup);
    (session.plan||[]).forEach((item,i)=>{
      const count=item.sets||0;
      planned+=count;
      actual+=Math.min(count,sets.filter(x=>x.slot===(item.slot||'i'+i)).length);
    });
  }
  return `<section class="card"><h3>Informe semanal</h3><div class="row between"><strong>${mins} min activos</strong><strong>${planned?Math.round(100*actual/planned)+' % del plan':'Sin plan cerrado'}</strong></div>
  <p class="tiny">Sesiones cerradas · ${actual} de ${planned} series previstas. Las series extra se cuentan aparte.</p>
  ${last?`<p>Series duras · ${w.hardTotal} esta semana frente a ${last} la anterior.</p>`:''}
  ${ss.map(x=>`<button class="rowbtn" data-a="viewDay" data-v="${esc(x.id)}"><span>${fdate(x.date)} · ${esc(E.sessionName(x))}</span><span>${x.end?'✓':'En curso'}</span></button>`).join('')}</section>`;
}
function comparison(all,unit){
  const mode=UI.compare||'four';
  const [a,b]=comparePeriod(all,today(),mode);
  return `<div class="card"><h3>Comparar fuerza estimada</h3>
  <select class="btn block" aria-label="Períodos" data-a="compareMode">${[['four','28 días vs. 28 anteriores'],['month','Este mes vs. mes anterior'],['first','Primera sesión vs. última']].map(([v,n])=>`<option value="${v}" ${mode===v?'selected':''}>${n}</option>`).join('')}</select>
  <p>${a?.e1rm && b?.e1rm ? `${f(a.e1rm)} → ${f(b.e1rm)} ${esc(UNIT[unit])} · ${f((b.e1rm/a.e1rm-1)*100)} %`:'Falta historial comparable.'}</p>
  <div class="tiny">${mode==='first'?'Primera y última marca':'Mejor marca de cada período'} · mismo equipo y unidad. Comparación independiente del filtro superior.</div></div>`;
}
// Sesión anterior equivalente (mismo gimnasio, terminada, sin descarga, misma rutina o día). Si no hay, no se compara.
function prevComparable(se) {
  return Object.values(ST.sessions).filter(x => x.end && x.gymId === se.gymId && x.start < se.start && !x.deload && R.comparable(se, x)).sort((a, b) => b.start.localeCompare(a.start))[0] || null;
}
function finishCard(id){
  const session=ST.sessions[id]; if(!session)return '';
  const work=E.sessionSets(ST,id).filter(s=>!s.warmup);
  const previous=prevComparable(session);
  const improvements=[];
  if(previous){
    const past=E.sessionSets(ST,previous.id).filter(s=>!s.warmup);
    for(const id of new Set(work.map(x=>x.exId))){
      const xs=work.filter(x=>x.exId===id);
      for(const x of xs){
        const matched=past.filter(y=>y.exId===id && E.setKey(ST,y)===E.setKey(ST,x) && y.reps===x.reps && y.rir===x.rir);
        if(!matched.length)continue;
        const before=Math.max(...matched.map(y=>y.load));
        if(x.load>before && before>0)improvements.push({id,diff:x.load-before,ratio:x.load/before,unit:x.unit,reps:x.reps});
      }
    }
  }
  const best=improvements.sort((a,b)=>b.ratio-a.ratio)[0];
  const records=work.filter(s=>E.prsForSet(ST,s).length);
  return `${sheetHead('Sesión completada')}<div class="card"><span class="kicker">FORZA · ${fdate(session.date)}</span>
  <h2>${esc(E.sessionName(session))}</h2>
  <strong>${hms(E.sessionElapsed(session).ms)} · ${work.length} series</strong>
  <p>${totals(work).map(([u,n])=>f(n)+' '+esc(UNIT[u])+' × reps').join(' · ')}</p>
  ${previous?`<p class="tiny">Frente al ${fdate(previous.date)} · ${work.length} series vs. ${E.sessionSets(ST,previous.id).filter(s=>!s.warmup).length}</p>`:''}
  ${best?`<p class="pill">↑ ${esc(E.exInfo(ST,best.id).name)} +${f(best.diff)} ${esc(UNIT[best.unit])} × ${best.reps}</p>`:''}
  ${records.length?`<h3>★ Series con récord · ${records.length}</h3>${records.map(s=>`<p>${esc(E.exInfo(ST,s.exId).name)} · ${f(s.load)} ${esc(UNIT[s.unit])} × ${s.reps}</p>`).join('')}`:''}</div>
  <button class="btn block primary" data-a="viewDay" data-v="${esc(id)}">Ver series y corregir</button>`;
}

const A = {
  guideSeen:async()=>{await savePref({guideSeen:true});render();},
  calendarDay: el=>{UI.calendarDate=el.dataset.v;render();},
  monthStep: el=>{const first=(UI.month||today()).slice(0,7)+'-01';UI.month=E.addDays(first,+el.dataset.v>0?32:-1);UI.calendarDate=null;render();},
  viewDay: el=>openSheet('session',{id:el.dataset.v}),
  compareMode: el=>{UI.compare=el.value;render();},
  resetTimes: async()=>{ const ids=Object.keys(ST.exPrefs).filter(id=>ST.exPrefs[id].rest!=null); if(ids.length) await emitMany(ids.map(exId=>['EX_PREF',{exId,rest:null}]),{silent:true}); toast('Descansos restablecidos');},
  switchPref: async el=>{
    await savePref({[el.dataset.v]:el.checked});
    if(el.dataset.v==='sleep'){if(el.checked)lock?.release().catch(()=>{});else keepAwake();}
    render();
  },
  profileField: el=>{
    const key=el.dataset.v, value=el.value.trim();
    if(['kg','smm','fat'].includes(key)&&value&&(!(num(value)>0)||(key==='fat'&&num(value)>100))){
      el.value=prefs()[key]||'';return toast('Revisá el valor de la meta');
    }
    savePref({[key]:value});
  },
  tab: el => { UI.tab = el.dataset.v; UI.pick = []; if (UI.tab === 'hoy') { const o = E.openSession(ST); UI.screen = o && !o.stale ? (UI.screen || 'session') : null; } window.scrollTo(0, 0); render(); },
  goHoy: () => { UI.tab = 'hoy'; UI.screen = null; render(); window.scrollTo(0, 0); },
  goSession: () => { UI.tab = 'hoy'; UI.screen = 'session'; render(); window.scrollTo(0, 0); },
  toOverview: () => { closeSheet(); UI.screen = null; window.scrollTo(0, 0); render(); },
  backToSession: () => { UI.tab = 'hoy'; UI.screen = UI.draft && timerOn() && TM.slot === UI.draft.slot ? 'log' : 'session'; window.scrollTo(0, 0); render(); },
  pauseSession: async () => { const o = E.openSession(ST); if (!o) return; await emit(E.sessionElapsed(o).paused ? 'SESSION_RESUME' : 'SESSION_PAUSE', { id: o.id }); },
  update: () => applyUpdate(),
  checkUpdate: () => checkUpdate(true),
  pickDay: el => { UI.hoyDay = el.dataset.v === E.nextRefDay(ST) ? null : el.dataset.v; render(); },
  planWhy: el => { const plan = E.planDay(ST, UI.hoyDay || E.nextRefDay(ST), today()); openSheet('planWhy', { it: plan.items[+el.dataset.v] }); },
  mapList: () => { UI.mapList = !UI.mapList; render(); },
  muscleTap: el => openSheet('muscle', { m: el.dataset.v }),
  start: async el => {
    ensureAudio();
    const cur = E.openSession(ST);
    if (cur && !cur.stale) { if (!armed(el, 'Tocá otra vez: cierra la sesión en curso')) return; await emit('SESSION_END', { id: cur.id, note: 'Cerrada al empezar otra' }); }
    const dayId = el.dataset.v === undefined ? (UI.hoyDay || E.nextRefDay(ST)) : (el.dataset.v || null), t = today();
    const p = dayId ? E.planDay(ST, dayId, t) : null;
    UI.hoyDay = null; UI.screen = 'session'; UI.draft = null; LS.set('draft', null); LS.set('drafts',null); LS.set('draftSlots',null); stopTimer();
    await emit('SESSION_START', { id: 'S' + uid(), date: t, dayId, plan: p ? p.items : [], gymId: ST.settings.activeGym, mesoWeek: p?.meso.week || null, deload: !!p?.meso.deload });
    keepAwake(); window.scrollTo(0, 0);
  },
  endStale: () => { const o = E.openSession(ST); if (o) emit('SESSION_END', { id: o.id, note: 'Cerrada después' }); },
  resume: async () => { const o = E.openSession(ST); if (o) { await emit('SESSION_END', { id: o.id }); UI.screen = 'session'; await emit('SESSION_START', { id: 'S' + uid(), date: o.date, dayId: o.dayId, plan: o.plan, gymId: o.gymId, mesoWeek: o.mesoWeek, deload: o.deload }); } },
  openEx: el => { ensureAudio(); const slot = el.dataset.v; if (UI.draft?.slot === slot && UI.draft.sessionId === E.openSession(ST)?.id) { UI.slot = slot; UI.screen = 'log'; window.scrollTo(0, 0); render(); } else goLog(slot); },
  close: () => { readDraftInputs(); UI.screen = 'session'; window.scrollTo(0, 0); render(); },
  closeSheet: () => closeSheet(),
  step: () => {},
  rir: el => { readDraftInputs(); UI.draft.rir = +el.dataset.v; UI.needRir = false; saveDraft(); render(); },
  useWarm: el => { readDraftInputs(); Object.assign(UI.draft, { load: +el.dataset.l, reps: +el.dataset.r, warmup: true, rir: 4 }); saveDraft(); render(); },
  toggleWarm: () => { readDraftInputs(); UI.draft.warmup = !UI.draft.warmup; saveDraft(); render(); },
  addDrop: () => { readDraftInputs(); const d = UI.draft; const prev = d.drops.at(-1)?.load ?? d.load; d.drops.push({ load: E.nearestLoad(ST, d.exId, prev * 0.75), reps: null }); saveDraft(); render(); },
  pain: el => { readDraftInputs(); UI.draft.pain = UI.draft.pain === el.dataset.v ? null : el.dataset.v; saveDraft(); render(); },
  moreToggle: el => { UI.moreOpen = !el.open; },
  useAdj: el => { readDraftInputs(); Object.assign(UI.draft, { load: +el.dataset.l, reps: +el.dataset.r, ignoreAdj: true }); saveDraft(); render(); },
  ignoreAdj: () => { readDraftInputs(); UI.draft.ignoreAdj = true; saveDraft(); render(); },
  useAlt: () => { readDraftInputs(); const c = logCtx(); if (c.sug.alt) Object.assign(UI.draft, { load: c.sug.alt.load, reps: c.sug.alt.reps }); saveDraft(); render(); },
  saveSet: async () => {
    if (UI.saving) return; // bloqueo de doble envío
    ensureAudio(); readDraftInputs();
    const d = UI.draft; const open = E.openSession(ST);
    if (!open) { UI.screen = null; return render(); }
    if (open.gymId && open.gymId !== ST.settings.activeGym) return toast('Volvé al gimnasio de la sesión para guardar');
    if (d.context && d.context !== E.currentKey(ST, d.exId)) {
      initDraft(d.slot, d.exId); render(); return toast('Cambió el equipo. Revisá los valores antes de guardar.');
    }
    if (invalidSet(d)) return toast(invalidSet(d));
    if (d.rir == null && !d.warmup) { UI.needRir = true; render(); return toast('Marcá el RIR real'); }
    const drops = d.drops.filter(x => x.load != null && x.reps > 0);
    const ex = E.exInfo(ST, d.exId);
    const id = d.setId;
    UI.saving = true; render();
    try {
      await emit('SET', { id, sessionId: open.id, date: open.date, slot: d.slot, exId: d.exId, load: d.load ?? 0, reps: d.reps, rir: d.warmup ? (d.rir ?? 4) : d.rir, warmup: !!d.warmup, drops, pain: d.pain, unit: ex.unit, machine: E.machineFor(ST, d.exId), gymId: open.gymId || ST.settings.activeGym }, { silent: true });
    } catch (e) { UI.saving = false; render(); return toast('No se guardó (almacenamiento). Tus datos siguen en pantalla: reintentá.', '', { a: 'saveSet', label: 'Reintentar' }); }
    UI.saving = false;
    const saved = ST.sets.find(s => s.id === id);
    const prs = saved ? E.prsForSet(ST, saved) : [];
    const wasWarm = d.warmup;
    // nuevo borrador para la próxima serie (los valores se conservan)
    Object.assign(d, { setId: 'T' + uid(), drops: [], pain: null, rir: null, ignoreAdj: false });
    if (wasWarm) { d.warmup = false; const sug = E.suggestion(ST, d.exId, findItem(d.slot).it, { excludeSession: open.id }); if (sug.load != null) { d.load = sug.load; d.reps = sug.reps; } }
    saveDraft();
    const undo = { a: 'undoSet', v: id, label: 'Deshacer' };
    if (prs.length) toast('★ Récord de ' + prs.map(p => PR_LABEL[p.type]).join(', '), 'pr', undo); else toast('Serie guardada', '', undo);
    const partner = partnerOf(open, d.slot);
    if (partner && !wasWarm) {
      const sets = E.sessionSets(ST, open.id);
      const mine = sets.filter(s => s.slot === d.slot && !s.warmup).length, theirs = sets.filter(s => s.slot === partner && !s.warmup).length;
      if (theirs < mine) { goLog(partner); toast('Superserie: ahora ' + E.exInfo(ST, UI.draft.exId).name, '', undo); return; }
    }
    const { it } = findItem(d.slot);
    startRest(wasWarm ? 60 : restFor(d.exId, it), { label: nextLabelAfter(open, d.slot, d.exId), slot: d.slot, exId: d.exId, sessionId: open.id });
    render();
  },
  undoSet: async el => {
    const id = el.dataset.v; const s = ST.sets.find(x => x.id === id); if (!s) return;
    await emit('DEL', { id }, { silent: true });
    if (UI.draft && UI.draft.slot === s.slot && UI.draft.exId===s.exId && E.currentKey(ST,s.exId)===E.setKey(ST,s)) Object.assign(UI.draft, { load: +s.load || 0, reps: s.reps, rir: s.rir, warmup: !!s.warmup, drops: (s.drops || []).map(x => ({ ...x })), pain: s.pain || null });
    if (TM.slot === s.slot) stopTimer();
    saveDraft(); $('#toast').className = 'toast'; render(); toast('Serie deshecha');
  },
  tAdj: el => {
    const delta=Number(el.dataset.v);
    const total=Math.max(15,Math.min(900,TM.total+delta));
    TM.end=Math.max(Date.now(),TM.end)+(total-TM.total)*1000;
    TM.total=total;
    // ±15 s afecta solo al descanso en curso: no cambia el valor por defecto del ejercicio.
    if (TM.end > Date.now()) TM.done = false; persistTimer(); tick(); },
  tSkip: () => { readDraftInputs(); const wasFull = TM.mode === 'full'; stopTimer(); $('#full').className = ''; if (UI.draft && UI.screen !== 'log' && !wasFull) { /* desde la barra flotante */ } render(); },
  tFull: () => { readDraftInputs(); TM.mode = 'full'; persistTimer(); $('#full').className = ''; tick(); },
  tMin: () => { TM.mode = 'panel'; persistTimer(); $('#full').className = ''; render(); },
  tFloat: () => { readDraftInputs(); TM.mode = 'float'; persistTimer(); $('#full').className = ''; render(); },
  tOpen: () => { TM.mode = 'panel'; persistTimer(); if (UI.draft?.slot !== TM.slot) goLog(TM.slot); else { UI.tab = 'hoy'; UI.screen = 'log'; UI.slot = TM.slot; render(); } window.scrollTo(0, 0); },
  restSet: async el => { readDraftInputs(); await emit('EX_PREF', { exId: UI.draft.exId, rest: +el.dataset.v }); },
  super: async el => { readDraftInputs(); const o = E.openSession(ST); await emit('SUPERSET', { sessionId: o.id, a: UI.draft.slot, b: el.dataset.v }); toast('Superserie armada'); },
  unsuper: async el => { readDraftInputs(); const o = E.openSession(ST); await emit('SUPERSET', { sessionId: o.id, a: UI.draft.slot, b: el.dataset.v, off: true }); },
  exNote: el => emit('EX_PREF', { exId: el.dataset.v, note: el.value }, { silent: true }),
  goal: async el => { const m = String(el.value).trim().replace(',', '.').match(/^(\d+(?:\.\d+)?)\s*[x×]\s*(\d+)$/i); if (!el.value.trim()) return emit('EX_PREF', { exId: el.dataset.v, goal: null }, { silent: UI.tab!=='progreso' }); if (!m || !(+m[1]>0) || !(+m[2]>0)) return toast('Escribí la meta como 150 x 8'); await emit('EX_PREF', { exId: el.dataset.v, goal: { load: +m[1], reps: +m[2] } }, { silent: UI.tab!=='progreso' }); toast('Meta guardada'); },
  machineSheet: el => { readDraftInputs(); openSheet('machine', { exId: el.dataset.v }); },
  machinePick: async el => {
    const exId = UI.sdraft.exId, gym = ST.settings.activeGym, name = el.dataset.v;
    await emit('EX_PREF', { exId, machines: { ...ST.exPrefs[exId]?.machines, [gym]: name } }, { silent: true });
    if (UI.draft?.exId === exId && E.openSession(ST)?.id === UI.draft.sessionId) initDraft(UI.draft.slot, exId);
    renderSheet(); render(); toast(name ? `Máquina: ${name}` : 'Máquina sin identificar');
  },
  machineNew: async () => {
    const name = ($('#sheet [data-s=mname]')?.value || '').trim().slice(0, 40);
    if (!name) return toast('Escribí un nombre, p. ej. “Prensa 45° del fondo”');
    A.machinePick({ dataset: { v: name } });
  },
  machineAssign: async el => {
    if (!armed(el, 'Tocá otra vez para confirmar')) return;
    const exId = UI.sdraft.exId, gym = ST.settings.activeGym, name = E.machineFor(ST, exId);
    const ids = ST.sets.filter(s => s.exId === exId && s.gymId === gym && !s.machine).map(s => s.id);
    await emitMany(ids.map(id => ['SET_EDIT', { id, machine: name }]), { silent: true });
    if (UI.draft?.exId === exId) initDraft(UI.draft.slot, exId);
    renderSheet(); render(); toast(`${plural(ids.length, 'serie', 'series')} asignadas a ${name}`);
  },
  unit: async el => {
    const { slot, exId } = UI.draft;
    await emit('EX_PREF', { exId, unit: el.value }, { silent: true });
    initDraft(slot, exId); render(); toast('Unidad cambiada: el historial anterior queda aparte');
  },
  editSet: el => { readDraftInputs(); const s = ST.sets.find(x => x.id === el.dataset.v); if (s) openSheet('editSet', JSON.parse(JSON.stringify(s))); },
  editRir: el => { readSheetFields(); UI.sdraft.rir = +el.dataset.v; renderSheet(); },
  editWarm: () => { readSheetFields(); UI.sdraft.warmup = !UI.sdraft.warmup; renderSheet(); },
  editPain: el => { readSheetFields(); UI.sdraft.pain = UI.sdraft.pain === el.dataset.v ? null : el.dataset.v; renderSheet(); },
  saveEdit: async () => { readSheetFields(); const s = UI.sdraft; if (invalidSet(s)) return toast(invalidSet(s)); const old = ST.sets.find(x => x.id === s.id); closeSheet(); await emit('SET_EDIT', { id: s.id, load: s.load ?? 0, reps: s.reps, rir: s.rir, warmup: !!s.warmup, pain: s.pain || null }); syncDrafts(old); toast('Serie corregida: récords recalculados'); },
  delSet: async el => { if (!armed(el, 'Tocá otra vez para borrar')) return; const old = ST.sets.find(x => x.id === el.dataset.v); closeSheet(); await emit('DEL', { id: el.dataset.v }); syncDrafts(old); toast('Serie borrada'); },
  del: el => { UI.pick = UI.pick.filter(x => x !== el.dataset.v); emit('DEL', { id: el.dataset.v }); },
  pickerAdd: () => openSheet('picker', { mode: 'add' }),
  pickerSwap: () => { readDraftInputs(); openSheet('picker', { mode: 'swap', from: UI.draft.exId }); },
  pickQ: el => { UI.sdraft.q = el.value; renderSheet(); },
  pickM: el => { UI.sdraft.m = el.dataset.v || null; renderSheet(); },
  pickEq: el => { UI.sdraft.eq = el.dataset.v || null; renderSheet(); },
  pickEx: el => {
    const p = UI.sdraft;
    if (p.mode === 'prep') { const x = E.exInfo(ST, el.dataset.v); const g = R.GOALS[UI.prep.goal] || R.GOALS.hipertrofia; const [lo, hi, rir] = g[x.kind === 'comp' ? 'comp' : 'iso']; UI.prep.items.push({ ex: x.id, sets: 3, lo, hi, rir, rest: restFor(x.id), why: 'Agregado' }); closeSheet(); render(); return; }
    if (p.mode === 'add') { const open = E.openSession(ST); if (!open) return closeSheet(); closeSheet(); goLog('x' + uid(), el.dataset.v); return; }
    p.chosen = el.dataset.v; renderSheet();
  },
  swapBusy: () => { const id = UI.sdraft.chosen; closeSheet(); initDraft(UI.draft.slot, id); render(); toast('Cambiado solo por hoy'); },
  swapUnavail: async el => {
    if (!armed(el, 'Tocá otra vez para confirmar')) return;
    const from = UI.sdraft.from, id = UI.sdraft.chosen, g = E.activeGym(ST);
    closeSheet(); initDraft(UI.draft.slot, id);
    await setSettings({ gyms: ST.settings.gyms.map(x => (x.id === g.id ? { ...x, unavailable: [...new Set([...(x.unavailable || []), from])] } : x)) });
    toast(`${E.exInfo(ST, from).name}: no disponible en ${g.name}`);
  },
  endSheet: () => openSheet('end', { fb: {}, note: '' }),
  fb: el => { readSheetFields(); const fb = UI.sdraft.fb; const m = el.dataset.m; fb[m] = { ...(fb[m] || {}), [el.dataset.q]: +el.dataset.v }; renderSheet(); },
  endSession: async el => {
    readSheetFields();
    const o = E.openSession(ST); const fb = UI.sdraft.fb || {}; const note = UI.sdraft.note || '';
    if(UI.ending)return;
    if (o) {
      const evs = Object.entries(fb).filter(([, v]) => v.soreness != null && v.pump != null && v.workload != null).map(([m, v]) => ['FEEDBACK', { id: 'F' + uid(), sessionId: o.id, date: o.date, muscle: m, ...v }]);
      UI.ending=true;
      try { await emitMany([...evs, ['SESSION_END', { id: o.id, note }]],{silent:true}); }
      catch { return toast('No se pudo cerrar la sesión. Tus series se conservan.'); }
      finally { UI.ending=false; }
      closeSheet(); stopTimer(); UI.draft=null; UI.screen=null;
      for(const k of ['draft','drafts','draftSlots']) LS.set(k,null);
      render();
      openSheet('finished',{id:o.id});
      if (evs.length) toast(`Sensaciones guardadas: ajustan ${evs.length} músculo${evs.length > 1 ? 's' : ''}`);
    }
    if (lock) { lock.release().catch(() => {}); lock = null; }
    if (el.dataset.v === 'backup') exportBackup('full');
  },
  discard: async el => { if (!armed(el, 'Tocá otra vez: se borra la sesión')) return; const o = E.openSession(ST); stopTimer(); UI.draft = null; LS.set('draft', null); LS.set('drafts',null); LS.set('draftSlots',null); UI.screen = null; if (o) await emit('DEL', { id: o.id }); },
  swimSheet: () => openSheet('swim', { date: today(), minutes: null, meters: null, rpe: null }),
  swimRpe: el => { readSheetFields(); UI.sdraft.rpe = +el.dataset.v; renderSheet(); },
  saveSwim: async () => { readSheetFields(); const s = UI.sdraft; if (!(s.minutes > 0) || !s.rpe) return toast('Faltan minutos o esfuerzo'); closeSheet(); await emit('SWIM', { id: 'W' + uid(), date: s.date, minutes: s.minutes, rpe: s.rpe, meters: s.meters }); toast('Nado guardado'); },
  bodySheet: () => openSheet('body', { date: today(), standard: true }),
  saveBody: async () => { readSheetFields(); const s = UI.sdraft; if (s.smm == null && s.weight == null) return toast('Cargá al menos peso o músculo'); closeSheet(); await emit('BODY', { id: 'B' + uid(), date: s.date, weight: s.weight, smm: s.smm, fat: s.fat, standard: !!s.standard }); toast('Medición guardada'); },
  measureSheet: () => openSheet('measure', { date: today() }),
  saveMeasure: async () => { readSheetFields(); const s = UI.sdraft; const v = ['waist', 'arm', 'chest', 'thigh', 'hip']; if (!v.some(k => s[k] > 0)) return toast('Cargá al menos una medida'); closeSheet(); await emit('MEASURE', { id: 'M' + uid(), date: s.date, ...Object.fromEntries(v.map(k => [k, s[k] ?? null])) }); toast('Medidas guardadas'); },
  weightSheet: () => openSheet('weight', { date: today() }),
  saveWeight: async () => { readSheetFields(); const s = UI.sdraft; if (!(s.kg > 0)) return toast('Peso inválido'); closeSheet(); await emit('WEIGHT', { id: 'P' + uid(), date: s.date, kg: s.kg }); toast('Peso guardado'); },
  pose: el => { UI.pose = el.dataset.v; render(); },
  posef: el => { UI.posef = el.dataset.v || null; UI.pick = []; render(); },
  photoAdd: async el => { try { const data = await compressImage(await readFile(el, 'url')); await emit('PHOTO', { id: 'Q' + uid(), date: today(), data, pose: UI.pose }); toast('Foto guardada'); } catch { toast('No se pudo leer la imagen'); } finally { el.value = ''; } },
  photoPick: el => { const id = el.dataset.v; UI.pick = UI.pick.includes(id) ? UI.pick.filter(x => x !== id) : [...UI.pick, id].slice(-2); render(); },
  photoCmp: () => { if (UI.pick.length === 2) openSheet('photoCmp', { ids: UI.pick.slice().sort((a, b) => (ST.photos.find(p => p.id === a)?.date < ST.photos.find(p => p.id === b)?.date ? -1 : 1)) }); },
  phase: el => setSettings({ phase: el.value || null, phaseFrom: ST.settings.phaseFrom || today() }),
  phaseFrom: el => setSettings({ phaseFrom: el.value || null }),
  range: el => { const n = num(el.value); if (n == null || n < 0) return toast('Número inválido'); const S = { ...ST.settings, [el.dataset.v]: n }; if (!(S.rangeLow < S.rangeWork && S.rangeWork < S.rangeHigh)) { toast('Tienen que ir en orden: bajo < trabajo < alto'); el.value = ST.settings[el.dataset.v]; return; } setSettings({ [el.dataset.v]: n }); },
  mesoStart: el => setSettings({ meso: el.value ? { start: el.value, weeks: ST.settings.meso?.weeks || 5 } : null }),
  mesoWeeks: el => setSettings({ meso: el.value ? { start: ST.settings.meso?.start || E.weekStart(today()), weeks: +el.value } : null }),
  priority: el => { const p = new Set(ST.settings.priorities || []); p.has(el.dataset.v) ? p.delete(el.dataset.v) : p.add(el.dataset.v); setSettings({ priorities: [...p] }); },
  minutes: el => setSettings({ sessionMinutes: +el.dataset.v }),
  restDef: el => setSettings({ [el.dataset.v]: +el.value }),
  theme: async el => { LS.set('theme', el.dataset.v); document.documentElement.dataset.theme = el.dataset.v; await savePref({ theme: el.dataset.v }); render(); },
  ajTab: el => { UI.ajustes = el.dataset.v; render(); },
  gymSheet: () => openSheet('gymPick', {}),
  gymActive: async el => { if (E.openSession(ST)?.gymId && E.openSession(ST).gymId !== el.dataset.v) return toast('Terminá la sesión antes de cambiar de gimnasio'); const was = UI.sheet; await setSettings({ activeGym: el.dataset.v }); if (was === 'gymPick') closeSheet(); toast('Gimnasio: ' + E.activeGym(ST).name); },
  gymEdit: el => { const g = ST.settings.gyms.find(x => x.id === el.dataset.v); openSheet('gymEdit', g ? JSON.parse(JSON.stringify(g)) : { ...JSON.parse(JSON.stringify(E.DEFAULT_GYM)), id: 'g' + uid(), name: 'Otro gimnasio', isNew: true }); },
  gymSave: async () => {
    const g = UI.sdraft; const v = k => $(`#sheet [data-g=${k}]`)?.value;
    const out = { id: g.id, name: (v('name') || '').trim() || 'Gimnasio', bar: num(v('bar')) ?? 20, smithBar: num(v('smithBar')) ?? 0, machineStep: num(v('machineStep')) || 5, cableStep: num(v('cableStep')) || 2.5,
      plates: String(v('plates') || '').split(',').map(num).filter(x => x > 0).sort((a, b) => b - a), dumbbells: v('dumbbells') || '', unavailable: [...document.querySelectorAll('#sheet [data-un]')].filter(x => x.checked).map(x => x.dataset.un) };
    if (!out.plates.length) return toast('Faltan los discos');
    const gyms = ST.settings.gyms.filter(x => x.id !== g.id).concat(out);
    closeSheet(); await setSettings({ gyms, ...(g.isNew && !E.openSession(ST) ? { activeGym: g.id } : {}) }); toast('Gimnasio guardado');
  },
  gymDel: async el => { if (E.openSession(ST)) return toast('Terminá la sesión antes de borrar un gimnasio'); if (!armed(el, 'Tocá otra vez para borrar')) return; const id = UI.sdraft.id; closeSheet(); const gyms = ST.settings.gyms.filter(x => x.id !== id); await setSettings({ gyms, activeGym: gyms[0].id }); },
  week: el => { UI.week = E.addDays(UI.week || E.weekStart(today()), +el.dataset.v); render(); },
  weekMuscle: el => { UI.tab = 'progreso'; UI.prog.sub = 'musculos'; UI.prog.mweek = UI.week || E.weekStart(today()); UI.prog.mm = el.dataset.v; render(); window.scrollTo(0, 0); },
  progSub: el => { UI.prog.sub = el.dataset.v; render(); },
  progRange: el => { UI.prog.range = el.dataset.v; render(); },
  progEx: el => { closeSheet(); UI.tab = 'progreso'; UI.prog.sub = 'ejercicios'; UI.prog.ex = el.dataset.v; render(); window.scrollTo(0, 0); },
  progExSel: el => { UI.prog.ex = el.value; render(); },
  progMetric: el => { UI.prog.metric = el.dataset.v; render(); },
  mweek: el => { UI.prog.mweek = E.addDays(UI.prog.mweek, +el.dataset.v); render(); },
  mmTap: el => { UI.prog.mm = UI.prog.mm === el.dataset.v ? null : el.dataset.v; render(); },
  ptSession: el => openSheet('session', { id: el.dataset.v, exId: UI.screen === 'log' ? UI.draft?.exId : UI.prog.ex }),
  exportSheet: () => openSheet('exportS', {}),
  export: el => exportBackup(el.dataset.v || 'full'),
  exportCSV: async () => { try { await download(E.exportCSV(ST), `forza-series-${today()}.csv`, 'text/csv'); toast('CSV listo'); } catch (e) { if (e.name !== 'AbortError') toast('No se pudo exportar'); } },
  aiSheet: () => openSheet('ai', {}),
  copyAI: async () => { try { await navigator.clipboard.writeText(E.exportForAI(ST, today())); toast('Copiado: pegalo en Claude'); } catch { toast('No se pudo copiar'); } },
  copyBackup: async () => { try { await navigator.clipboard.writeText(JSON.stringify(E.makeBackup(EVENTS.filter(e => e.type !== 'PHOTO'), APP_VERSION))); await emit('BACKUP', { events: EVENTS.length, via: 'portapapeles', photos: false }); toast('Respaldo copiado: pegalo en Notas o Archivos'); } catch { toast('No se pudo copiar'); } },
  pasteSheet: () => openSheet('paste', {}),
  savePaste: () => { const txt = $('#sheet [data-s=text]')?.value || ''; try { const evs = E.parseBackup(txt); openSheet('confirmImport', { events: evs, verify: E.verifyBackup(evs) }); } catch (e) { toast(e instanceof SyntaxError ? 'El texto no es JSON válido' : e.message); } },
  importBackup: async el => { try { const evs = E.parseBackup(await readFile(el)); openSheet('confirmImport', { events: evs, verify: E.verifyBackup(evs) }); } catch (e) { toast(e.message || 'Archivo inválido'); } finally { el.value = ''; } },
  cloudSend: async () => { const email = ($('[data-c=email]')?.value || '').trim(); if (!/^\S+@\S+\.\S+$/.test(email)) return toast('Revisá el email'); try { await CLOUD.sendCode(email); UI.cloud = { email, sent: true }; render(); toast('Te mandamos un código'); } catch (e) { cloudErr(e); } },
  cloudVerify: async () => { const code = ($('[data-c=code]')?.value || '').trim(); try { await CLOUD.verifyCode(UI.cloud.email, code); UI.cloud = {}; render(); toast('Sesión iniciada'); } catch (e) { cloudErr(e); } },
  cloudGoogle: () => { location.href = CLOUD.googleUrl(location.origin + location.pathname); },
  cloudOut: async () => { await CLOUD.signOut(); UI.cloud = {}; render(); toast('Sesión cerrada. Tus datos siguen en el teléfono'); },
  cloudList: async () => { try { UI.cloud = { ...UI.cloud, list: await CLOUD.list() }; render(); } catch (e) { cloudErr(e); } },
  cloudUpload: async el => {
    // Teléfono compartido: si los datos de este teléfono ya se subieron con otra cuenta, pedir confirmación.
    const s = CLOUD.session(), owner = LS.get('cloud.owner');
    if (owner && s && owner.id !== (s.user_id || s.email) && !armed(el, `Ya se subieron con ${owner.email || 'otra cuenta'}: tocá otra vez para subir a esta`)) return;
    const evs = EVENTS.filter(e => e.type !== 'PHOTO');
    try { const r = await CLOUD.upload(E.makeBackup(evs, APP_VERSION), { sets: ST.sets.length, photos: false, device: navigator.platform || null }); LS.set('cloud.owner', { id: s?.user_id || s?.email, email: s?.email || null }); await emit('BACKUP', { events: evs.length, via: 'nube', photos: false }, { silent: true }); UI.cloud = { ...UI.cloud, list: await CLOUD.list() }; render(); toast('Copia guardada y confirmada en la nube: ' + new Date(r.created_at).toLocaleTimeString('es-ES')); }
    catch (e) { cloudErr(e); }
  },
  cloudRestore: async el => { try { const evs = E.parseBackup(JSON.stringify(await CLOUD.get(el.dataset.v))); openSheet('confirmImport', { events: evs, verify: E.verifyBackup(evs) }); } catch (e) { cloudErr(e); } },
  // ---------- P-18 · preparar ----------
  prepOpen: el => { UI.prep = prepDefaults(el?.dataset?.v ? { split: el.dataset.v } : {}); if (el?.dataset?.v) { A.prepGen(); return; } UI.screen = 'prep'; window.scrollTo(0, 0); render(); },
  prepClose: () => { UI.screen = null; render(); window.scrollTo(0, 0); },
  prepMode: el => { UI.prep.mode = el.dataset.v; if (el.dataset.v === 'today' && !UI.prep.items.length) UI.prep.step = 'choose'; render(); },
  prepSplit: el => { UI.prep.split = el.dataset.v; render(); },
  prepMin: el => { UI.prep.minutes = +el.dataset.v; UI.prep.open = true; render(); },
  prepGoal: el => { UI.prep.goal = el.dataset.v; UI.prep.open = true; render(); },
  prepPri: el => { const p = new Set(UI.prep.priorities); p.has(el.dataset.v) ? p.delete(el.dataset.v) : p.add(el.dataset.v); UI.prep.priorities = [...p]; UI.prep.open = true; render(); },
  prepEq: el => { const all = UI.prep.equip.length ? new Set(UI.prep.equip) : new Set(ALL_EQUIP); all.has(el.dataset.v) ? all.delete(el.dataset.v) : all.add(el.dataset.v); UI.prep.equip = all.size === ALL_EQUIP.length ? [] : [...all]; UI.prep.open = true; render(); },
  prepGen: () => {
    const P = UI.prep;
    if (P.split === 'custom') Object.assign(P, { items: [], warnings: [], name: P.name || 'Mi entrenamiento' });
    else { const w = R.generateWorkout(ST, P.split, prepOpts(P)); Object.assign(P, { items: w.items, warnings: w.warnings, name: P.name || `${w.name} · ${fshort(today())}` }); }
    P.step = 'review'; UI.screen = 'prep'; window.scrollTo(0, 0); render();
  },
  prepBack: () => { UI.prep.step = 'choose'; render(); },
  prepName: el => { UI.prep.name = el.value.trim(); },
  prepSets: el => { const it = UI.prep.items[+el.dataset.v]; it.sets = Math.max(1, Math.min(8, it.sets + +el.dataset.d)); render(); },
  prepMove: el => { const i = +el.dataset.v, j = i + +el.dataset.d, a = UI.prep.items; [a[i], a[j]] = [a[j], a[i]]; render(); },
  prepDel: el => { UI.prep.items.splice(+el.dataset.v, 1); render(); },
  prepRegen: el => { const i = +el.dataset.v, before = UI.prep.items[i].ex; UI.prep.items = R.regenerateItem(ST, UI.prep.items, i, prepOpts(UI.prep)); if (UI.prep.items[i].ex === before) toast('No hay otra opción para ese músculo con este equipo'); render(); },
  prepItem: el => openSheet('prepItem', { i: +el.dataset.v }),
  prepItemSave: () => {
    const it = UI.prep.items[UI.sdraft.i]; const v = k => $(`#sheet [data-p=${k}]`)?.value;
    const n = k => { const x = num(v(k)); return x == null ? it[k] : x; };
    const next = { ...it, sets: Math.max(1, Math.round(n('sets'))), lo: Math.round(n('lo')), hi: Math.round(n('hi')), rir: Math.round(n('rir')), rest: Math.round(n('rest')), note: (v('note') || '').trim() };
    if (!(next.lo > 0 && next.hi >= next.lo)) return toast('Revisá el rango de repeticiones');
    UI.prep.items[UI.sdraft.i] = next; closeSheet(); render();
  },
  prepAdd: () => openSheet('picker', { mode: 'prep', q: '' }),
  prepStart: async el => {
    const P = UI.prep; const cur = E.openSession(ST);
    if (cur && !cur.stale) { if (!armed(el, 'Tocá otra vez: cierra la sesión en curso')) return; await emit('SESSION_END', { id: cur.id, note: 'Cerrada al empezar otra' }); }
    ensureAudio(); UI.screen = 'session'; UI.draft = null; LS.set('draft', null); LS.set('drafts', null); LS.set('draftSlots', null); stopTimer();
    await emit('SESSION_START', { id: 'S' + uid(), date: today(), dayId: null, name: P.name || 'Entrenamiento', templateId: P.templateId, split: P.split && P.split !== 'custom' ? P.split : null, plan: R.toSessionPlan(P.items, P.name), gymId: ST.settings.activeGym });
    keepAwake(); window.scrollTo(0, 0);
  },
  prepSave: async () => {
    const P = UI.prep; const id = P.templateId || 'T' + uid(); const now = new Date().toISOString();
    await emit('TEMPLATE', { id, name: P.name || 'Mi rutina', split: P.split, goal: P.goal, minutes: P.minutes, items: P.items.map(x => ({ ...x })), updated: now, ...(P.templateId ? {} : { created: now }) }, { silent: true });
    P.templateId = id; toast('Guardada en Mis rutinas'); render();
  },
  tplStart: async el => { const t = ST.templates[el.dataset.v]; UI.prep = prepDefaults({ ...t, templateId: t.id, items: t.items.map(x => ({ ...x })), step: 'review', warnings: [] }); await A.prepStart(el); },
  tplEdit: el => { const t = ST.templates[el.dataset.v]; UI.prep = prepDefaults({ split: t.split, goal: t.goal, minutes: t.minutes, name: t.name, templateId: t.id, items: t.items.map(x => ({ ...x })), step: 'review', mode: 'today' }); render(); },
  tplDup: async el => { const t = ST.templates[el.dataset.v]; const now = new Date().toISOString(); await emit('TEMPLATE', { ...t, id: 'T' + uid(), name: t.name + ' (copia)', items: t.items.map(x => ({ ...x })), created: now, updated: now, archived: false }, { silent: true }); toast('Rutina duplicada'); render(); },
  tplArchive: async el => { if (!armed(el, 'Tocá otra vez')) return; await emit('TEMPLATE', { id: el.dataset.v, archived: true, updated: new Date().toISOString() }, { silent: true }); toast('Rutina archivada: el historial no cambia'); render(); },
  weekSplit: el => { UI.prep.weekSplit = el.dataset.v; UI.prep.days = [...R.WEEK_SPLITS[el.dataset.v].suggest]; render(); },
  weekDay: el => { const d = +el.dataset.v, s = new Set(UI.prep.days); s.has(d) ? s.delete(d) : s.add(d); UI.prep.days = [...s].sort(); render(); },
  weekSave: async () => { const P = UI.prep; await emit('WEEK_PLAN', { id: 'W' + uid(), name: R.WEEK_SPLITS[P.weekSplit].name, split: P.weekSplit, days: P.days, start: E.weekStart(today()), active: true }, { silent: true }); toast('Plan semanal activo'); UI.screen = null; render(); window.scrollTo(0, 0); },
  weekOff: async el => { await emit('WEEK_PLAN', { id: el.dataset.v, active: false }, { silent: true }); toast('Plan desactivado'); render(); },
  // ---------- P-18 · biblioteca ----------
  libOpen: el => { UI.libFrom = el?.dataset?.v || 'hoy'; UI.screen = 'library'; window.scrollTo(0, 0); render(); },
  libClose: () => { UI.screen = UI.libFrom === 'prep' ? 'prep' : null; render(); window.scrollTo(0, 0); },
  libQ: el => { UI.lib.q = el.value; render(); const i = $('[data-a=libQ]'); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } },
  libM: el => { UI.lib.m = el.dataset.v; render(); },
  libEq: el => { UI.lib.eq = el.dataset.v; render(); },
  libArch: () => { UI.lib.arch = !UI.lib.arch; render(); },
  // La ficha se abre encima: no cambia el borrador ni detiene el descanso.
  ficha: el => { if (UI.screen === 'log') readDraftInputs(); openSheet('ficha', { id: el.dataset.v }); },
  exNew: () => openSheet('exNew', { name: UI.lib?.q || '', equip: 'maquina', prim: 'pecho', kind: 'iso', unit: 'kg', sec: [] }),
  exSec: el => { readExFields(); const s = new Set(UI.sdraft.sec || []); s.has(el.dataset.v) ? s.delete(el.dataset.v) : s.add(el.dataset.v); UI.sdraft.sec = [...s]; renderSheet(); },
  exEdit: el => {
    const x = E.exInfo(ST, el.dataset.v); const fi = x.custom ? x.ficha : ST.exPrefs[x.id]?.ficha;
    const prim = Object.entries(x.muscles).find(([, w]) => w >= 1)?.[0] || 'pecho';
    openSheet('exNew', { id: x.id, name: x.name, variant: x.variant || '', equip: x.equip, prim, kind: x.kind, unit: x.unit, link: x.link || '', sec: Object.entries(x.muscles).filter(([, w]) => w > 0 && w < 1).map(([m]) => m), ...draftFromFicha(fi || {}) });
  },
  exSave: async el => {
    readExFields(); const D = UI.sdraft; const ficha = fichaFromDraft(D);
    if (D.id && !E.exInfo(ST, D.id).custom) { closeSheet(); await emit('EX_PREF', { exId: D.id, ficha }, { silent: true }); toast('Notas de técnica guardadas'); render(); return openSheet('ficha', { id: D.id }); }
    const name = (D.name || '').trim(); if (!name) return toast('Falta el nombre');
    if (!D.id) { const sims = L.similarExercises(E.allExercises(ST).filter(x => !x.archived), name + ' ' + (D.variant || '')); if (sims.length && !D.dupOk) { D.dupOk = true; renderSheet(); const b = $('#sheet [data-a=exSave]'); if (b) b.textContent = 'Crear igual'; toast('Hay ejercicios parecidos: revisalos o tocá Crear igual'); return; } }
    const muscles = { [D.prim]: 1, ...Object.fromEntries((D.sec || []).filter(m => m !== D.prim).map(m => [m, 0.5])) };
    const id = D.id || 'u_' + uid();
    const link = /^https?:\/\//.test((D.link || '').trim()) ? D.link.trim() : '';
    await emit('EXERCISE', { id, name: D.variant ? `${name} (${D.variant.trim()})` : name, baseName: name, variant: (D.variant || '').trim(), muscles, unit: D.unit, inc: D.unit === 'kg' ? 2.5 : 1, kind: D.kind, equip: D.equip, link, ficha, custom: true }, { silent: true });
    closeSheet(); toast(D.id ? 'Ejercicio actualizado: el historial se conserva' : 'Ejercicio creado'); openSheet('ficha', { id }); render();
  },
  exLookup: async () => {
    readExFields(); const D = UI.sdraft; const term = [D.name, D.variant].filter(Boolean).join(' ').trim();
    if (term.length < 3) return toast('Escribí el nombre primero');
    if (navigator.onLine === false) return toast('Sin conexión: completala a mano y reintentá después');
    try { D.lookup = await LOOKUP.search(term); renderSheet(); } catch (e) { toast('No se pudo consultar wger: ' + e.message + '. Completala a mano.'); }
  },
  exLookupPick: async el => {
    readExFields(); const D = UI.sdraft;
    try {
      const p = await LOOKUP.proposal(el.dataset.v);
      Object.assign(D, { desc: p.desc || D.desc, steps: p.steps.join('\n') || D.steps, tips: p.tips.join('\n') || D.tips, source: p.source, attribution: p.attribution, fetchedAt: p.fetchedAt, lang: p.lang, lookup: null });
      renderSheet(); toast('Propuesta cargada: revisala y editala antes de guardar');
    } catch (e) { toast('No se pudo traer la ficha: ' + e.message); }
  },
  fichaReview: async el => { await emit('EX_PREF', { exId: el.dataset.v, fichaReview: { by: 'Joaquín', date: today() } }, { silent: true }); toast('Ficha marcada como revisada'); render(); openSheet('ficha', { id: el.dataset.v }); },
  exArchive: async el => { const x = E.exInfo(ST, el.dataset.v); await emit('EXERCISE', { id: x.id, archived: !x.archived }, { silent: true }); closeSheet(); toast(x.archived ? 'Restaurado' : 'Archivado: su historial se conserva'); render(); },
  doImport: async () => {
    const ev = UI.sdraft?.events, expect = UI.sdraft?.verify?.counts; closeSheet(); if (!ev) return;
    try { await replaceAll(ev); } catch { EVENTS = (await loadAll()).sort((a, b) => a.seq - b.seq); ST = E.replay(EVENTS); render(); return toast('No se importó nada: tus datos siguen como estaban', 'pr'); }
    // Importar es explícito: las preferencias del respaldo reemplazan las del teléfono. No se migra el espejo anterior.
    if (!ST.prefs._migratedLS) { try { await emit('PREF', { _migratedLS: true }, { silent: true }); } catch {} }
    mirrorPrefs();
    UI.screen = null; UI.draft = null; LS.set('draft', null); LS.set('drafts',null); LS.set('draftSlots',null); stopTimer(); render();
    const got = E.stateCounts(ST);
    toast(JSON.stringify(got) === JSON.stringify(expect) ? 'Respaldo restaurado y verificado' : 'Restaurado, pero los recuentos no coinciden: revisá', JSON.stringify(got) === JSON.stringify(expect) ? '' : 'pr');
  },
};

// ---------- eventos ----------
document.addEventListener('click', e => {
  const el = e.target.closest('[data-a]');
  if (!el || el.tagName === 'SELECT' || el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') return;
  if (el.tagName === 'DETAILS') { A.moreToggle?.(el); return; }
  const fn = A[el.dataset.a]; if (fn) { e.preventDefault(); fn(el); }
});
document.addEventListener('change', e => {
  const el = e.target.closest('select[data-a], input[data-a], textarea[data-a]');
  if (el) { const fn = A[el.dataset.a]; if (fn) fn(el); return; }
  if (e.target.matches('#app input[data-f]')) { readDraftInputs(); refreshDraftView(); }
  // Nuevo ejercicio: al terminar de escribir el nombre se muestran los parecidos.
  // Solo se actualiza el recuadro: redibujar la hoja haría perder el toque en Guardar.
  else if (e.target.matches('#sheet [data-n=name], #sheet [data-n=variant]') && UI.sheet === 'exNew') { readExFields(); UI.sdraft.dupOk = false; const box = $('#dupbox'); if (box) box.innerHTML = dupBox(UI.sdraft); }
});
document.addEventListener('input', e => {
  if(e.target.id==='reveal') { $('#sheet .compare').style.setProperty('--cut',e.target.value+'%'); return; }
  if (e.target.matches('[data-a=pickQ]')) A.pickQ(e.target);
  else if (e.target.matches('[data-a=libQ]')) A.libQ(e.target);
  else if (e.target.matches('#app input[data-f]')) readDraftInputs();
});
// − / +: un toque cambia un paso; mantener pulsado repite. Teclado (Enter/Espacio) también funciona.
let holdT = null, holdI = null;
const holdStop = () => { clearTimeout(holdT); clearInterval(holdI); holdT = holdI = null; };
document.addEventListener('pointerdown', e => {
  const b = e.target.closest('[data-hold]'); if (!b) return;
  e.preventDefault(); readDraftInputs();
  const go = () => stepDraft(b.dataset.f, +b.dataset.v);
  go(); holdT = setTimeout(() => { holdI = setInterval(go, 90); }, 420);
});
['pointerup', 'pointercancel', 'pointerleave'].forEach(t => document.addEventListener(t, holdStop));
document.addEventListener('keydown', e => {
  const b = e.target.closest?.('[data-hold]');
  if (b && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); readDraftInputs(); stepDraft(b.dataset.f, +b.dataset.v); }
  if (e.key === 'Escape' && UI.sheet) closeSheet();
});
document.addEventListener('focusin', e => { if (e.target.matches('#app input[data-f]')) e.target.select?.(); });

boot();
