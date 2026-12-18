import * as E from './engine.js';
export function numeric(value) {
  const s = String(value ?? '').trim();
  if (!/^(?:\d+(?:[.,]\d+)?|[.,]\d+)$/.test(s)) return null;
  const n = Number(s.replace(',', '.'));
  return Number.isFinite(n) && n <= 99999 ? n : null;
}
export function invalidSet(s) {
  if (numeric(s.load) == null) return 'Ingresá la carga. Si entrenás sin peso extra, escribí 0.';
  if (!Number.isSafeInteger(s.reps) || s.reps < 1) return 'Ingresá repeticiones enteras mayores que cero.';
  if ((s.drops || []).some(x => numeric(x.load) == null || !Number.isSafeInteger(x.reps) || x.reps < 1)) return 'Completá la carga y las repeticiones del drop o quitalo.';
  return '';
}
export const draftKey = d => JSON.stringify([d.sessionId,d.slot,d.exId,d.context]);
export function totals(sets) {
  const groups = new Map();
  for (const s of sets) if (!s.warmup && s.unit && s.load != null)
    groups.set(s.unit,(groups.get(s.unit)||0)+s.load*s.reps);
  return [...groups];
}
export function monthGrid(date) {
  const first = date.slice(0,7)+'-01';
  const start = E.weekStart(first);
  return Array.from({length:42},(_,i)=>E.addDays(start,i));
}
export function comparePeriod(tl,today,key) {
  const month=today.slice(0,7)+'-01';
  const start=key==='month'?month:E.addDays(today,-27);
  const prior=key==='month'?E.addDays(month,-1).slice(0,7)+'-01':E.addDays(start,-28);
  const best=xs=>xs.filter(x=>x.e1rm>0).sort((a,b)=>b.e1rm-a.e1rm)[0];
  const past=tl.filter(x=>x.date<=today);
  if(key==='first') return [past.length>1?past[0]:null,past.at(-1)];
  return [best(past.filter(x=>x.date>=prior&&x.date<start)),best(past.filter(x=>x.date>=start))];
}
