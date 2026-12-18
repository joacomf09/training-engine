// Gráficos SVG sin librerías. Devuelven strings. Ancho lógico 340: el SVG escala al ancho del contenedor.
const W = 340;
const f1 = n => String(Math.round(n * 10) / 10).replace('.', ',');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function scale(vals, pad = 0.08, zero = false) {
  const v = vals.filter(x => x != null && Number.isFinite(x));
  if (!v.length) return { min: 0, max: 1 };
  let min = Math.min(...v), max = Math.max(...v);
  if (zero) min = Math.min(0, min);
  if (min === max) { min -= 1; max += 1; }
  const r = max - min;
  return { min: zero ? min : min - r * pad, max: max + r * pad };
}

// series: [{ name, color, values: [num|null], dashed, dots }] alineadas con labels.
export function lineChart({ labels, series, h = 170, band, yFmt = f1, markers = [] }) {
  const L = 34, R = 18, T = 12, B = 24, iw = W - L - R, ih = h - T - B;
  const all = series.flatMap(s => s.values).concat(band ? band : []);
  const { min, max } = scale(all);
  const x = i => L + (labels.length <= 1 ? iw / 2 : (i / (labels.length - 1)) * iw);
  const y = v => T + ih - ((v - min) / (max - min)) * ih;
  let g = '';
  for (let k = 0; k <= 3; k++) {
    const v = min + ((max - min) * k) / 3, yy = y(v);
    g += `<line x1="${L}" x2="${W - R}" y1="${yy}" y2="${yy}" stroke="var(--line)" stroke-width="1"/><text x="${L - 6}" y="${yy + 4}" text-anchor="end" class="ax">${esc(yFmt(v))}</text>`;
  }
  if (band) g += `<rect x="${L}" width="${iw}" y="${y(band[1])}" height="${Math.max(0, y(band[0]) - y(band[1]))}" fill="var(--ok)" opacity=".10"/>`;
  const step = Math.max(1, Math.ceil(labels.length / 6));
  labels.forEach((l, i) => { if (i % step === 0 || i === labels.length - 1) g += `<text x="${x(i)}" y="${h - 6}" text-anchor="middle" class="ax">${esc(l)}</text>`; });
  for (const s of series) {
    let d = '', pen = false;
    s.values.forEach((v, i) => { if (v == null) { pen = false; return; } d += `${pen ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`; pen = true; });
    g += `<path d="${d}" fill="none" stroke="${s.color}" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round" ${s.dashed ? 'stroke-dasharray="5 4"' : ''}/>`;
    if (s.dots !== false) s.values.forEach((v, i) => { if (v != null) g += `<circle cx="${x(i)}" cy="${y(v)}" r="3" fill="${s.color}"/>`; });
  }
  for (const m of markers) { const v = series[0].values[m.i]; if (v == null) continue; g += `<circle cx="${x(m.i)}" cy="${y(v)}" r="6" fill="none" stroke="var(--gold)" stroke-width="2"/>`; }
  const legend = series.length > 1 ? `<div class="legend">${series.map(s => `<span><i style="background:${s.color}"></i>${esc(s.name)}</span>`).join('')}</div>` : '';
  return `<svg class="chart" viewBox="0 0 ${W} ${h}" role="img">${g}</svg>${legend}`;
}

export function barChart({ labels, values, h = 150, band, colors, yFmt = f1, valueLabels = true }) {
  const L = 28, R = 6, T = 14, B = 24, iw = W - L - R, ih = h - T - B;
  const { max } = scale(values.concat(band ? [band[1]] : []), 0.12, true);
  const y = v => T + ih - (v / max) * ih;
  const bw = iw / values.length;
  let g = '';
  if (band) g += `<rect x="${L}" width="${iw}" y="${y(band[1])}" height="${y(band[0]) - y(band[1])}" fill="var(--ok)" opacity=".10"/>`;
  g += `<line x1="${L}" x2="${W - R}" y1="${y(0)}" y2="${y(0)}" stroke="var(--line)"/>`;
  values.forEach((v, i) => {
    const xx = L + i * bw + bw * 0.18, ww = bw * 0.64, yy = y(v || 0);
    g += `<rect x="${xx}" y="${yy}" width="${ww}" height="${Math.max(0, y(0) - yy)}" rx="3" fill="${colors ? colors[i] : 'var(--accent)'}"/>`;
    if (valueLabels && v) g += `<text x="${xx + ww / 2}" y="${yy - 4}" text-anchor="middle" class="ax">${esc(yFmt(v))}</text>`;
    g += `<text x="${xx + ww / 2}" y="${h - 6}" text-anchor="middle" class="ax">${esc(labels[i])}</text>`;
  });
  return `<svg class="chart" viewBox="0 0 ${W} ${h}" role="img">${g}</svg>`;
}

export function spark(points, color = 'var(--accent)') {
  const p = points.filter(x => x != null); if (p.length < 2) return '';
  const min = Math.min(...p), max = Math.max(...p), w = 84, hh = 28, r = max - min || 1;
  const d = p.map((v, i) => `${(i / (p.length - 1)) * (w - 4) + 2},${hh - 2 - ((v - min) / r) * (hh - 4)}`).join(' ');
  return `<svg class="spark" viewBox="0 0 ${w} ${hh}"><polyline points="${d}" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
}
