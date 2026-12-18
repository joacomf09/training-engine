// Mapa corporal frente/espalda coloreado por recuperación estimada (0–100).
const SHAPES = {
  front: [
    ['delt_ant', 'c', 31, 50, 9], ['delt_ant', 'c', 79, 50, 9],
    ['delt_lat', 'c', 22, 55, 6], ['delt_lat', 'c', 88, 55, 6],
    ['pecho', 'r', 37, 44, 17, 21, 7], ['pecho', 'r', 56, 44, 17, 21, 7],
    ['biceps', 'r', 18, 62, 10, 26, 5], ['biceps', 'r', 82, 62, 10, 26, 5],
    ['antebrazos', 'r', 14, 92, 9, 30, 4], ['antebrazos', 'r', 87, 92, 9, 30, 4],
    ['abdominales', 'r', 42, 68, 26, 40, 7],
    ['cuadriceps', 'r', 35, 114, 17, 50, 8], ['cuadriceps', 'r', 58, 114, 17, 50, 8],
    ['aductores', 'r', 51, 116, 8, 30, 3],
    [null, 'r', 37, 170, 12, 40, 6], [null, 'r', 61, 170, 12, 40, 6],
  ],
  back: [
    ['delt_post', 'c', 31, 50, 9], ['delt_post', 'c', 79, 50, 9],
    ['espalda', 'p', 'M37,44 L73,44 L68,96 L42,96 Z'],
    ['triceps', 'r', 18, 62, 10, 26, 5], ['triceps', 'r', 82, 62, 10, 26, 5],
    [null, 'r', 14, 92, 9, 30, 4], [null, 'r', 87, 92, 9, 30, 4],
    ['lumbares', 'r', 45, 96, 20, 15, 4],
    ['gluteos', 'r', 36, 112, 18, 21, 9], ['gluteos', 'r', 56, 112, 18, 21, 9],
    ['isquios', 'r', 35, 135, 17, 32, 7], ['isquios', 'r', 58, 135, 17, 32, 7],
    ['gemelos', 'r', 37, 170, 13, 36, 6], ['gemelos', 'r', 60, 170, 13, 36, 6],
  ],
};
export function recColor(r) {
  if (r == null || r >= 92) return 'var(--soft2)';
  if (r < 40) return 'var(--bad)';
  if (r < 70) return 'var(--warn)';
  return 'var(--ok)';
}
function fig(list, rec, dx) {
  let g = `<circle cx="${55 + dx}" cy="20" r="12" fill="var(--soft2)"/>`;
  for (const s of list) {
    const fill = s[0] ? recColor(rec[s[0]]) : 'var(--soft2)';
    const t = s[0] ? `<title>${s[0]}: ${rec[s[0]]} %</title>` : '';
    if (s[1] === 'c') g += `<circle cx="${s[2] + dx}" cy="${s[3]}" r="${s[4]}" fill="${fill}">${t}</circle>`;
    else if (s[1] === 'r') g += `<rect x="${s[2] + dx}" y="${s[3]}" width="${s[4]}" height="${s[5]}" rx="${s[6]}" fill="${fill}">${t}</rect>`;
    else g += `<path d="${s[2]}" transform="translate(${dx},0)" fill="${fill}">${t}</path>`;
  }
  return g;
}
export function bodyMap(rec) {
  return `<svg class="body" viewBox="0 0 230 222" role="img" aria-label="Recuperación estimada por músculo">
    ${fig(SHAPES.front, rec, 0)}${fig(SHAPES.back, rec, 120)}
    <text x="55" y="219" text-anchor="middle" class="ax">Frente</text><text x="175" y="219" text-anchor="middle" class="ax">Espalda</text></svg>`;
}
