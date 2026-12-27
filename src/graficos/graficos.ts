/* ============================================================
   GRÁFICOS · os que o Studio desenha, em barrinhas
   Tudo com o mesmo traço da NRO UI (public/ui, UI.barrinhas): o aceso é
   o que há, o apagado é o que cabe. Uma pergunta por gráfico:

     colunas    quanto em cada dia ou categoria (até 16, colunas de
                traços; mais que isso, um traço por dia)
     linha      o mesmo, para uma medida que varia no tempo: faixas largas
     barras     categorias com nome longo (pilar, formato, cidade)
     relogio    as 24 horas, em volta do mostrador
     regua      um valor contra uma referência, ao lado do número

   O número vai sempre escrito: o gráfico repete, não substitui. O melhor
   de cada gráfico leva o valor à vista; os outros, na dica (mouse, foco e
   setas do teclado) e na tabela (Ver os números). Os rótulos vêm do
   banco: entram escapados, e a dica usa textContent.
   ============================================================ */
import { esc } from '../nucleo/soma.js';

export interface Ponto { rotulo: string; valor: number | null; dica?: string; cor?: string; nota?: string }
export const fmt = (n: number | null | undefined, compacto = false): string =>
  n == null || !Number.isFinite(n) ? '—'
    : new Intl.NumberFormat('pt-BR', compacto && Math.abs(n) >= 10000 ? { notation: 'compact', maximumFractionDigits: 1 } : { maximumFractionDigits: 0 }).format(n);
export const fmtPct = (n: number | null | undefined): string => n == null ? '—' : new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 }).format(n) + '%';

export interface OpcoesGrafico { titulo: string; altura?: number; unidade?: string; rotulosX?: 'todos' | 'pontas' | 'alguns'; tabela?: boolean; vazio?: string;
  /** cada traço é uma unidade (uma pessoa, um post), enquanto couber */
  unidades?: boolean }

const num = (v: number | null, o: OpcoesGrafico) => o.unidade === '%' ? fmtPct(v) : fmt(v) + (o.unidade ? ' ' + o.unidade : '');
const maior = (dados: Ponto[]) => Math.max(...dados.map(d => d.valor ?? 0), 0);
/* o índice do melhor, quando há um só */
const melhor = (dados: Ponto[]): number => { const mx = maior(dados), l = dados.flatMap((d, i) => d.valor === mx && mx > 0 ? [i] : []); return l.length === 1 ? l[0] : -1; };
/* o que se aponta: o primeiro entra pelo Tab, os outros pelas setas */
const alvo = (d: Ponto, i: number, o: OpcoesGrafico, classe = '', estilo = '') => { const val = d.dica || num(d.valor, o);
  return `class="gr-m${classe ? ' ' + classe : ''}" role="img" tabindex="${i ? -1 : 0}" aria-label="${esc(`${d.rotulo}: ${val}`)}" data-i="${i}" data-rot="${esc(d.rotulo)}" data-val="${esc(val)}"${estilo ? ` style="${estilo}"` : ''}`; };
const nomesX = (dados: Ponto[], o: OpcoesGrafico) => { const n = dados.length, k = o.rotulosX === 'todos' ? 1 : o.rotulosX === 'pontas' ? n - 1 : Math.ceil(n / 7);
  return dados.map((d, i) => (n - 1 - i) % (k || 1) ? '' : d.rotulo); };

/* COLUNAS: uma por categoria ou por dia, de traços empilhados */
export function colunas(dados: Ponto[], o: OpcoesGrafico): string {
  if (!dados.some(d => d.valor != null)) return vazio(o);
  if (dados.length > 16) return faixas(dados, o, larguraDa(dados.length));
  const mx = maior(dados) || 1, m = melhor(dados), h = o.altura || 128, un = o.unidades && mx <= h / 6, nomes = nomesX(dados, { rotulosX: 'todos', ...o });
  return moldura(o, `<div class="gr-cols" style="--n:${dados.length};--gh:${h}px">${dados.map((d, i) => `<div ${alvo(d, i, o, i === m ? 'melhor' : '')}>
      ${i === m ? `<b style="--v:${(d.valor || 0) / mx}">${esc(num(d.valor, o))}</b>` : ''}
      ${UI.barrinhas({ forma: 'regua', empe: true, v: d.valor || 0, ate: mx, ...(un ? { casas: mx } : { passo: 6 }), tom: i === m || m < 0 ? 'gr-forte' : 'gr-fraco' })}</div>`).join('')}</div>
    <div class="gr-x" style="--n:${dados.length}" aria-hidden="true">${nomes.map(n => `<span>${esc(n)}</span>`).join('')}</div>`, dados);
}

/* LINHA: uma medida ao longo do tempo. Cada dia é uma faixa de traços da
   mesma altura; com muitos dias, um traço por dia */
export function linha(dados: Ponto[], o: OpcoesGrafico): string {
  if (!dados.some(d => d.valor != null)) return vazio(o);
  return faixas(dados, o, larguraDa(dados.length));
}
/* quantos traços cada dia ocupa, com o vão entre os dias */
const larguraDa = (n: number) => n <= 7 ? 13 : n <= 14 ? 7 : n <= 31 ? 5 : n <= 60 ? 3 : 1;
function faixas(dados: Ponto[], o: OpcoesGrafico, larg: number): string {
  const n = dados.length, mx = maior(dados) || 1, m = melhor(dados), h = o.altura || 128, casas = n * larg - (larg > 1 ? 1 : 0);
  const v = dados.flatMap(d => Array.from({ length: larg }, (_, k) => larg > 1 && k === larg - 1 ? null : d.valor)).slice(0, casas);
  const nomes = nomesX(dados, { rotulosX: 'alguns', ...o });
  return moldura(o, `<div class="gr-faixas" style="--n:${n};--gh:${h}px" data-larg="${larg}">
      ${UI.barrinhas({ forma: 'historico', dados: v, casas, de: 0, ate: mx, zonas: [[0, 'gr-fraco'], [mx, 'gr-forte']], altura: h })}
      ${dados.map((d, i) => `<div ${alvo(d, i, o, i === m ? 'melhor' : '')}>${i === m ? `<b${i < n * .12 ? ' class="ini"' : i > n * .88 ? ' class="fim"' : ''}>${esc(num(d.valor, o))}</b>` : ''}</div>`).join('')}</div>
    <div class="gr-x${n > 16 ? ' solta' : ''}" style="--n:${n}" aria-hidden="true">${nomes.map(t => `<span>${esc(t)}</span>`).join('')}</div>`, dados);
}

/* BARRAS DEITADAS: categorias com nome longo. A cor é da categoria, quando ela tem uma */
export function barras(dados: Ponto[], o: OpcoesGrafico): string {
  if (!dados.some(d => d.valor != null)) return vazio(o);
  const m = melhor(dados), un = o.unidades && maior(dados) <= 40, mx = un ? Math.max(12, maior(dados)) : maior(dados) || 1;
  return moldura(o, `<div class="gr-barras">${dados.map((d, i) => `<div ${alvo(d, i, o, i === m ? 'melhor' : '', d.cor ? `--dado:${esc(d.cor)}` : '')}>
      <span>${esc(d.rotulo)}${d.nota ? ` <small>${esc(d.nota)}</small>` : ''}</span><b>${esc(num(d.valor, o))}</b>
      ${UI.barrinhas({ forma: 'regua', v: d.valor || 0, ate: mx, ...(un ? { casas: mx } : {}), tom: d.cor ? 'gr-dado' : i === m || m < 0 ? 'gr-forte' : 'gr-fraco', altura: 16 })}</div>`).join('')}</div>`, dados);
}

/* RELÓGIO: as 24 horas do dia, a meia-noite no alto. O traço cresce do
   centro para fora; no meio, a melhor hora */
export function relogio(dados: Ponto[], o: OpcoesGrafico & { meio?: string }): string {
  if (!dados.some(d => d.valor != null)) return vazio(o);
  const mx = maior(dados) || 1, m = melhor(dados), C = 130, r0 = 58, R = 110, T = 4;
  const p = (a: number, r: number) => `${(C + Math.sin(a) * r).toFixed(1)} ${(C - Math.cos(a) * r).toFixed(1)}`;
  const horas = dados.map((d, i) => { const k = d.valor == null ? 0 : d.valor / mx, a = (j: number) => (i + (j + .5) / T) / 24 * Math.PI * 2, a0 = i / 24 * Math.PI * 2, a1 = (i + 1) / 24 * Math.PI * 2;
    return `<g ${alvo(d, i, o, i === m ? 'melhor' : '')}><path class="gr-hit" d="M${p(a0, r0 - 4)}L${p(a0, R + 4)}A${R + 4} ${R + 4} 0 0 1 ${p(a1, R + 4)}L${p(a1, r0 - 4)}Z"></path>
      <path class="gr-trilho" d="${Array.from({ length: T }, (_, j) => `M${p(a(j), r0)}L${p(a(j), R)}`).join('')}"></path>
      ${k > 0 ? `<path class="gr-aceso" d="${Array.from({ length: T }, (_, j) => `M${p(a(j), r0)}L${p(a(j), r0 + Math.max(4, (R - r0) * k))}`).join('')}"></path>` : ''}</g>`; }).join('');
  return moldura(o, `<div class="gr-relogio"><svg viewBox="0 0 260 260" role="group" aria-label="${esc(o.titulo)}">${horas}
      ${[[0, C, 11], [6, 252, C + 4], [12, C, 257], [18, 8, C + 4]].map(([h, x, y]) => `<text x="${x}" y="${y}" text-anchor="middle" aria-hidden="true">${h}h</text>`).join('')}</svg>
    <div class="gr-meio" aria-hidden="true">${m >= 0 ? `<b>${esc(dados[m].rotulo)}</b><span>${esc(o.meio || num(dados[m].valor, o))}</span>` : '<span>sem destaque</span>'}</div></div>`, dados);
}

/* RÉGUA: um valor numa escala, com um traço alto na referência */
export function regua(v: number | null | undefined, ate: number, o: { rotulo?: string; meta?: number | null; tom?: string; altura?: number; casas?: number; zonas?: [number, string][]; inverso?: boolean } = {}): string {
  return UI.barrinhas({ forma: 'regua', v: v || 0, ate: ate || 1, tom: o.tom || 'gr-forte', altura: o.altura || 14, rotulo: o.rotulo,
    ...(o.meta != null ? { meta: o.meta } : {}), ...(o.casas ? { casas: o.casas } : {}), ...(o.zonas ? { zonas: o.zonas, inverso: o.inverso } : {}) });
}

function vazio(o: OpcoesGrafico): string {
  return `<div class="gr gr-vazio">${UI.barrinhas({ forma: 'regua', v: 0, ate: 1, altura: 14 })}<p>${esc(o.vazio || 'Sem números para este gráfico.')}</p></div>`;
}
function moldura(o: OpcoesGrafico, desenho: string, dados: Ponto[]): string {
  const tabela = o.tabela === false ? '' : `<details class="gr-tab n-gt"><summary>Ver os números</summary>
      <div class="n-gt-rola" tabindex="0"><table><thead><tr><th scope="col">${esc(o.titulo)}</th><th scope="col" class="num">Valor</th></tr></thead>
      <tbody>${dados.map(d => `<tr><td>${esc(d.rotulo)}</td><td class="num">${esc(d.dica || num(d.valor, o))}</td></tr>`).join('')}</tbody></table></div></details>`;
  return `<div class="gr" role="group" aria-label="${esc(o.titulo)}">${desenho}${tabela}</div>`;
}

/* A dica: uma só, junto do ponteiro ou do traço em foco; o valor em
   destaque e o rótulo depois. O traço apontado vira tinta. */
type Alvo = HTMLElement | SVGGElement;
interface Barrinhas extends HTMLElement { pinta?(o: Record<string, unknown>): void }
let dicaEl: HTMLDivElement | null = null, vivo: Alvo | null = null;
function dica(): HTMLDivElement {
  if (dicaEl && document.body.contains(dicaEl)) return dicaEl;
  dicaEl = document.createElement('div'); dicaEl.className = 'gr-dica'; dicaEl.setAttribute('role', 'tooltip'); dicaEl.hidden = true;
  const v = document.createElement('b'), r = document.createElement('span');
  dicaEl.append(v, r); document.body.appendChild(dicaEl); return dicaEl;
}
function acende(m: Alvo, sim: boolean): void {
  m.classList.toggle('on', sim);
  const f = m.parentElement as HTMLElement | null;
  if (f?.classList.contains('gr-faixas') && f.dataset.larg === '1') (f.querySelector('n-barrinhas') as Barrinhas | null)?.pinta?.({ alvo: sim ? Number(m.dataset.i) : -1 });
  else { const b = m.querySelector('n-barrinhas') as (Barrinhas & { antes?: string }) | null;
    if (b){ b.antes ??= JSON.parse(b.dataset.o || '{}').tom || 'gr-forte'; b.pinta?.({ tom: sim ? 'tinta' : b.antes }); } }
}
function mostrar(m: Alvo, cx: number, cy: number): void {
  const d = dica();
  if (vivo !== m){ if (vivo) acende(vivo, false); vivo = m; acende(m, true);
    (d.children[0] as HTMLElement).textContent = m.dataset.val || ''; (d.children[1] as HTMLElement).textContent = m.dataset.rot || ''; }
  d.hidden = false;
  const w = d.offsetWidth, h = d.offsetHeight, alto = cy - h - 12;
  d.style.left = Math.max(8, Math.min(innerWidth - w - 8, cx - w / 2)) + 'px';
  d.style.top = (alto < 8 ? cy + 18 : alto) + 'px';
}
function esconder(): void { if (dicaEl) dicaEl.hidden = true; if (vivo){ acende(vivo, false); vivo = null; } }
const doAlvo = (e: Event) => (e.target as Element)?.closest?.('.gr-m') as Alvo | null;
document.addEventListener('pointermove', e => { const m = doAlvo(e); if (m) mostrar(m, e.clientX, e.clientY); else if (vivo) esconder(); });
document.addEventListener('focusin', e => { const m = doAlvo(e); if (m){ const r = m.getBoundingClientRect(); mostrar(m, r.left + r.width / 2, r.top); } });
document.addEventListener('focusout', e => { if (doAlvo(e)) esconder(); });
document.addEventListener('scroll', esconder, { passive: true });
document.addEventListener('keydown', e => {
  const m = doAlvo(e); if (!m) return;
  if (e.key === 'Escape') return esconder();
  const l = [...m.parentElement!.children].filter(x => x.classList.contains('gr-m')) as Alvo[], i = l.indexOf(m);
  const j = { ArrowRight: i + 1, ArrowDown: i + 1, ArrowLeft: i - 1, ArrowUp: i - 1, Home: 0, End: l.length - 1 }[e.key];
  if (j == null || !l[j]) return;
  e.preventDefault(); m.setAttribute('tabindex', '-1'); l[j].setAttribute('tabindex', '0'); l[j].focus();
});
