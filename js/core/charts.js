/**
 * Gráficos SVG leves (sem bibliotecas externas).
 * Valores numéricos são formatados antes de entrar no SVG; rótulos passam
 * pelo escape do template html``.
 */
import { html, raw } from './dom.js';

/**
 * Gráfico de colunas.
 * @param {{label:string, value:number}[]} data
 * @param {{format?:(n:number)=>string, gradient?:[string,string], height?:number, ariaLabel?:string}} opts
 */
export function barChart(data, { format = (n) => String(n), gradient = ['#7c3aed', '#3b82f6'], height = 240, ariaLabel = 'Gráfico' } = {}) {
  const W = 600;
  const H = height;
  const pad = { t: 24, r: 12, b: 32, l: 12 };
  const max = Math.max(1, ...data.map((d) => Number(d.value) || 0));
  const innerW = W - pad.l - pad.r;
  const innerH = H - pad.t - pad.b;
  const slot = innerW / Math.max(1, data.length);
  const bw = Math.min(56, slot * 0.56);
  const gid = `bg${Math.random().toString(36).slice(2, 7)}`;
  const grid = [0.25, 0.5, 0.75, 1].map((f) => {
    const y = pad.t + innerH - innerH * f;
    return `<line class="grid-line" x1="${pad.l}" x2="${W - pad.r}" y1="${y}" y2="${y}"/>`;
  }).join('');
  const bars = data.map((d, i) => {
    const val = Number(d.value) || 0;
    const h = Math.max(val ? 3 : 0, (val / max) * innerH);
    const x = pad.l + slot * i + (slot - bw) / 2;
    const y = pad.t + innerH - h;
    return html`<g><rect class="bar" x="${x}" y="${y}" width="${bw}" height="${h}" rx="6" fill="url(#${gid})"><title>${d.label}: ${format(val)}</title></rect>
      <text x="${x + bw / 2}" y="${y - 6}" text-anchor="middle">${val ? format(val) : ''}</text>
      <text x="${x + bw / 2}" y="${H - 10}" text-anchor="middle">${d.label}</text></g>`;
  });
  return html`<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${ariaLabel}" preserveAspectRatio="none">
    <defs><linearGradient id="${gid}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${gradient[0]}"/><stop offset="1" stop-color="${gradient[1]}"/></linearGradient></defs>
    ${raw(grid)}${bars}</svg>`;
}

/** Barras horizontais com rótulo e valor. */
export function hBars(data, { format = (n) => String(n), color = 'linear-gradient(90deg,#7c3aed,#22d3ee)' } = {}) {
  const max = Math.max(1, ...data.map((d) => Number(d.value) || 0));
  return html`<div class="hbars">${data.map((d) => html`<div class="hbar">
    <div class="row"><span>${d.label}</span><span>${format(Number(d.value) || 0)}</span></div>
    <div class="progress"><span style="width:${((Number(d.value) || 0) / max) * 100}%;background:${raw(color)}"></span></div></div>`)}</div>`;
}
