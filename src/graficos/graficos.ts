/* ============================================================
   GRÁFICOS · os poucos que o Studio desenha, em SVG
   Uma série por gráfico, numa cor só (o acento da marca, --syn-borda:
   Synapse no escuro, Axon no claro, então o tema claro é escolhido,
   não invertido). Barras de no máximo 24 px, com a ponta arredondada e
   a base reta; linha de 2 px; grade de 1 px, recessiva; texto sempre
   na tinta de texto, nunca na cor do dado. A dica (hover e foco) mostra
   o valor primeiro; cada gráfico tem a tabela ao lado (Ver os números),
   para nada depender só do hover nem da cor. Os rótulos vêm do banco:
   entram escapados, e a dica usa textContent.
   ============================================================ */
import { esc } from '../nucleo/soma.js';

export interface Ponto { rotulo: string; valor: number | null; dica?: string }
export const fmt = (n: number | null | undefined, compacto = false): string =>
  n == null || !Number.isFinite(n) ? '—'
    : new Intl.NumberFormat('pt-BR', compacto && Math.abs(n) >= 10000 ? { notation: 'compact', maximumFractionDigits: 1 } : { maximumFractionDigits: 0 }).format(n);
export const fmtPct = (n: number | null | undefined): string => n == null ? '—' : new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 }).format(n) + '%';

/* os ticks do eixo: números redondos, de 0 ao máximo */
function ticks(max: number, n = 3): number[] {
  if (max <= 0) return [0];
  const passo0 = max / n, mag = Math.pow(10, Math.floor(Math.log10(passo0)));
  const passo = [1, 2, 2.5, 5, 10].map(m => m * mag).find(p => p >= passo0) || passo0;
  const out: number[] = [];
  for (let v = 0; v <= max + passo * 0.001; v += passo) out.push(Math.round(v * 100) / 100);
  if (out[out.length - 1] < max) out.push(out[out.length - 1] + passo);
  return out;
}
let nGrafico = 0;
const idNovo = () => 'gr' + (++nGrafico);

/* a barra com a ponta arredondada (4 px) e a base reta, de baixo para cima */
function colunaPath(x: number, y: number, w: number, h: number, r = 4): string {
  if (h <= 0) return '';
  const rr = Math.min(r, w / 2, h);
  return `M${x},${y + h}V${y + rr}Q${x},${y} ${x + rr},${y}H${x + w - rr}Q${x + w},${y} ${x + w},${y + rr}V${y + h}Z`;
}
function barraHPath(x: number, y: number, w: number, h: number, r = 4): string {
  if (w <= 0) return '';
  const rr = Math.min(r, h / 2, w);
  return `M${x},${y}H${x + w - rr}Q${x + w},${y} ${x + w},${y + rr}V${y + h - rr}Q${x + w},${y + h} ${x + w - rr},${y + h}H${x}Z`;
}

export interface OpcoesGrafico { titulo: string; altura?: number; largura?: number; unidade?: string; rotulosX?: 'todos' | 'pontas' | 'alguns'; tabela?: boolean; vazio?: string }

/* COLUNAS: uma magnitude por categoria ou por dia */
export function colunas(dados: Ponto[], o: OpcoesGrafico): string {
  const W = o.largura || 560, H = o.altura || 160, esq = 34, dir = 6, topo = 10, base = 22;
  const validos = dados.filter(d => d.valor != null) as (Ponto & { valor: number })[];
  if (!validos.length) return vazio(o);
  const max = Math.max(...validos.map(d => d.valor), 1), tk = ticks(max), topoV = tk[tk.length - 1];
  const banda = (W - esq - dir) / dados.length, bw = Math.min(24, Math.max(3, banda - 2));
  const y = (v: number) => topo + (H - topo - base) * (1 - v / topoV);
  const id = idNovo();
  const marcas = dados.map((d, i) => {
    const x = esq + i * banda + (banda - bw) / 2;
    const v = d.valor ?? 0, yy = y(v);
    const mostrarRot = o.rotulosX === 'todos' || (o.rotulosX === 'pontas' ? (i === 0 || i === dados.length - 1) : (dados.length <= 12 || i % Math.ceil(dados.length / 7) === 0));
    return `<g class="gr-m" tabindex="0" data-rot="${esc(d.rotulo)}" data-val="${esc(d.dica || fmt(d.valor) + (o.unidade ? ' ' + o.unidade : ''))}">
        <rect class="gr-hit" x="${esq + i * banda}" y="${topo}" width="${banda}" height="${H - topo - base}"></rect>
        ${d.valor == null ? '' : `<path class="gr-col" d="${colunaPath(x, yy, bw, H - base - yy)}"></path>`}
        ${mostrarRot ? `<text class="gr-tx" x="${x + bw / 2}" y="${H - 6}" text-anchor="middle">${esc(d.rotulo)}</text>` : ''}
      </g>`;
  }).join('');
  return moldura(id, o, `<svg viewBox="0 0 ${W} ${H}" class="gr-svg" role="img" aria-label="${esc(o.titulo)}">
      ${grade(tk, y, esq, W - dir)}${marcas}</svg>`, dados);
}

/* LINHA: uma série ao longo do tempo, com a mancha de 10% e o ponto no fim */
export function linha(dados: Ponto[], o: OpcoesGrafico): string {
  const W = o.largura || 560, H = o.altura || 160, esq = 34, dir = 10, topo = 10, base = 22;
  const validos = dados.map((d, i) => ({ ...d, i })).filter(d => d.valor != null) as (Ponto & { valor: number; i: number })[];
  if (validos.length < 2) return validos.length ? colunas(dados, o) : vazio(o);
  const max = Math.max(...validos.map(d => d.valor), 1), tk = ticks(max), topoV = tk[tk.length - 1];
  const x = (i: number) => esq + (W - esq - dir) * (dados.length === 1 ? 0.5 : i / (dados.length - 1));
  const y = (v: number) => topo + (H - topo - base) * (1 - v / topoV);
  const pts = validos.map(d => `${x(d.i).toFixed(1)},${y(d.valor).toFixed(1)}`);
  const ult = validos[validos.length - 1];
  const area = `M${x(validos[0].i)},${H - base}L${pts.join('L')}L${x(ult.i)},${H - base}Z`;
  const id = idNovo();
  const banda = (W - esq - dir) / Math.max(1, dados.length - 1);
  const alvos = dados.map((d, i) => {
    const mostrarRot = o.rotulosX === 'todos' || i === 0 || i === dados.length - 1 || (o.rotulosX !== 'pontas' && dados.length > 2 && i === Math.floor((dados.length - 1) / 2));
    return `<g class="gr-m gr-alvo" tabindex="0" data-x="${x(i).toFixed(1)}" data-rot="${esc(d.rotulo)}" data-val="${esc(d.dica || fmt(d.valor) + (o.unidade ? ' ' + o.unidade : ''))}">
      <rect class="gr-hit" x="${x(i) - banda / 2}" y="${topo}" width="${banda}" height="${H - topo - base}"></rect>
      ${mostrarRot ? `<text class="gr-tx" x="${x(i)}" y="${H - 6}" text-anchor="${i === 0 ? 'start' : i === dados.length - 1 ? 'end' : 'middle'}">${esc(d.rotulo)}</text>` : ''}</g>`;
  }).join('');
  return moldura(id, o, `<svg viewBox="0 0 ${W} ${H}" class="gr-svg" role="img" aria-label="${esc(o.titulo)}">
      ${grade(tk, y, esq, W - dir)}
      <path class="gr-area" d="${area}"></path>
      <polyline class="gr-linha" points="${pts.join(' ')}"></polyline>
      <line class="gr-mira" x1="0" x2="0" y1="${topo}" y2="${H - base}" hidden></line>
      <circle class="gr-ponto" cx="${x(ult.i)}" cy="${y(ult.valor)}" r="4"></circle>
      ${alvos}</svg>`, dados);
}

/* BARRAS DEITADAS: categorias com nome longo (pilar, formato, cidade) */
export function barras(dados: Ponto[], o: OpcoesGrafico): string {
  const validos = dados.filter(d => d.valor != null) as (Ponto & { valor: number })[];
  if (!validos.length) return vazio(o);
  const max = Math.max(...validos.map(d => d.valor), 1);
  /* a coluna dos nomes acompanha o mais longo (até 220): nada sai da borda */
  const maior = Math.max(...dados.map(d => d.rotulo.length));
  const W = o.largura || 560, rot = Math.round(Math.min(220, Math.max(64, maior * 6.6 + 16))), num = 64, lh = 30, bh = 14, H = dados.length * lh + 4;
  const larg = W - rot - num - 8;
  const id = idNovo();
  const linhas = dados.map((d, i) => {
    const w = d.valor == null ? 0 : Math.max(2, larg * d.valor / max), yy = i * lh + (lh - bh) / 2;
    return `<g class="gr-m" tabindex="0" data-rot="${esc(d.rotulo)}" data-val="${esc(d.dica || fmt(d.valor) + (o.unidade ? ' ' + o.unidade : ''))}">
      <rect class="gr-hit" x="0" y="${i * lh}" width="${W}" height="${lh}"></rect>
      <text class="gr-tx gr-cat" x="${rot - 10}" y="${yy + bh - 3}" text-anchor="end">${esc(d.rotulo)}</text>
      <path class="gr-col" d="${barraHPath(rot, yy, w, bh)}"></path>
      <text class="gr-tx gr-num" x="${rot + w + 6}" y="${yy + bh - 3}">${esc(fmt(d.valor) + (o.unidade && o.unidade.length <= 2 ? o.unidade : ''))}</text></g>`;
  }).join('');
  return moldura(id, o, `<svg viewBox="0 0 ${W} ${H}" class="gr-svg" role="img" aria-label="${esc(o.titulo)}">${linhas}</svg>`, dados);
}

function grade(tk: number[], y: (v: number) => number, x0: number, x1: number): string {
  return tk.map(v => `<line class="gr-grade" x1="${x0}" x2="${x1}" y1="${y(v)}" y2="${y(v)}"></line>
    <text class="gr-tx gr-eixo" x="${x0 - 6}" y="${y(v) + 3.5}" text-anchor="end">${esc(fmt(v, true))}</text>`).join('');
}
function vazio(o: OpcoesGrafico): string {
  return `<div class="gr gr-vazio"><p class="small muted">${esc(o.vazio || 'Ainda sem números para este gráfico.')}</p></div>`;
}
function moldura(id: string, o: OpcoesGrafico, svg: string, dados: Ponto[]): string {
  const tabela = o.tabela === false ? '' : `<details class="gr-tab"><summary>Ver os números</summary>
      <table><thead><tr><th scope="col">${esc(o.titulo)}</th><th scope="col" class="num">Valor</th></tr></thead>
      <tbody>${dados.map(d => `<tr><td>${esc(d.rotulo)}</td><td class="num">${esc(d.dica || fmt(d.valor))}</td></tr>`).join('')}</tbody></table></details>`;
  return `<div class="gr" id="${id}">${svg}${tabela}</div>`;
}

/* A dica: uma só, posicionada junto do ponteiro; o valor em destaque e o
   rótulo depois. No gráfico de linha, a mira vertical acompanha. */
let dicaEl: HTMLDivElement | null = null;
function dica(): HTMLDivElement {
  if (dicaEl && document.body.contains(dicaEl)) return dicaEl;
  dicaEl = document.createElement('div'); dicaEl.className = 'gr-dica'; dicaEl.setAttribute('role', 'tooltip'); dicaEl.hidden = true;
  const v = document.createElement('b'), r = document.createElement('span');
  dicaEl.append(v, r); document.body.appendChild(dicaEl); return dicaEl;
}
function mostrar(m: SVGGElement, cx: number, cy: number): void {
  const d = dica();
  (d.children[0] as HTMLElement).textContent = m.dataset.val || '';
  (d.children[1] as HTMLElement).textContent = m.dataset.rot || '';
  d.hidden = false;
  const w = d.offsetWidth, h = d.offsetHeight;
  d.style.left = Math.max(8, Math.min(innerWidth - w - 8, cx - w / 2)) + 'px';
  d.style.top = Math.max(8, cy - h - 12) + 'px';
  document.querySelectorAll('.gr-m.on').forEach(x => x !== m && x.classList.remove('on'));
  m.classList.add('on');
  const svg = m.ownerSVGElement, mira = svg?.querySelector<SVGLineElement>('.gr-mira');
  if (mira && m.dataset.x){ mira.setAttribute('x1', m.dataset.x); mira.setAttribute('x2', m.dataset.x); mira.removeAttribute('hidden'); }
}
function esconder(): void {
  if (dicaEl) dicaEl.hidden = true;
  document.querySelectorAll('.gr-m.on').forEach(x => x.classList.remove('on'));
  document.querySelectorAll('.gr-mira').forEach(x => x.setAttribute('hidden', ''));
}
document.addEventListener('pointermove', e => {
  const m = (e.target as Element)?.closest?.('.gr-m') as SVGGElement | null;
  if (m) mostrar(m, e.clientX, e.clientY); else if (dicaEl && !dicaEl.hidden) esconder();
});
document.addEventListener('focusin', e => {
  const m = (e.target as Element)?.closest?.('.gr-m') as SVGGElement | null;
  if (m){ const r = m.getBoundingClientRect(); mostrar(m, r.left + r.width / 2, r.top); }
});
document.addEventListener('focusout', e => { if ((e.target as Element)?.closest?.('.gr-m')) esconder(); });
document.addEventListener('scroll', esconder, { passive: true });
