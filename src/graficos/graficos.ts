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
     mes        o calendário: um círculo por dia, o raio na medida do valor
     semana     7 dias de 24 horas, com a hora em que cada post saiu

   O número vai sempre escrito: o gráfico repete, não substitui. O melhor
   de cada gráfico leva o valor à vista; os outros, na dica (mouse, foco e
   setas do teclado) e na tabela (Ver os números). Os rótulos vêm do
   banco: entram escapados, e a dica usa textContent.
   ============================================================ */
import { esc } from '../nucleo/soma.js';

export interface Ponto { rotulo: string; /** por extenso, na dica e na tabela, quando o eixo só tem lugar para o curto */ longo?: string; valor: number | null; dica?: string; cor?: string; nota?: string }
export const fmt = (n: number | null | undefined, compacto = false): string =>
  n == null || !Number.isFinite(n) ? '—'
    : new Intl.NumberFormat('pt-BR', compacto && Math.abs(n) >= 10000 ? { notation: 'compact', maximumFractionDigits: 1 } : { maximumFractionDigits: 0 }).format(n);
export const fmtPct = (n: number | null | undefined): string => n == null ? '—' : new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 }).format(n) + '%';

export interface OpcoesGrafico { titulo: string; altura?: number; unidade?: string; rotulosX?: 'todos' | 'pontas' | 'alguns'; tabela?: boolean; vazio?: string;
  /** cada traço é uma unidade (uma pessoa, um post), enquanto couber */
  unidades?: boolean;
  /** o que fica entre o desenho e a tabela */
  legenda?: string;
  /** uma marca por coluna, embaixo dela (a classe da cor) */
  marcas?: string[];
  /** uma linha tracejada na altura da meta, com o nome dela na legenda */
  meta?: { valor: number; nome: string } | null;
  /** até onde vai a escala, quando não é o maior valor (100, numa parte do todo) */
  ate?: number;
  /** qual leva o destaque, quando não é o maior */
  destaque?: number;
  /** como escrever o número, quando não é um inteiro */
  escreve?: (n: number | null) => string }

const num = (v: number | null, o: OpcoesGrafico) => o.escreve ? o.escreve(v) : o.unidade === '%' ? fmtPct(v) : fmt(v) + (o.unidade ? ' ' + o.unidade : '');
const maior = (dados: Ponto[]) => Math.max(...dados.map(d => d.valor ?? 0), 0);
/* o índice do melhor, quando há um só */
const melhor = (dados: Ponto[]): number => { const mx = maior(dados), l = dados.flatMap((d, i) => d.valor === mx && mx > 0 ? [i] : []); return l.length === 1 ? l[0] : -1; };
/* o que se aponta: o primeiro entra pelo Tab, os outros pelas setas */
const alvo = (d: Ponto, i: number, o: OpcoesGrafico, classe = '', estilo = '') => { const val = d.dica || num(d.valor, o);
  return `class="gr-m${classe ? ' ' + classe : ''}" role="img" tabindex="${i ? -1 : 0}" aria-label="${esc(`${d.longo || d.rotulo}: ${val}`)}" data-i="${i}" data-rot="${esc(d.longo || d.rotulo)}" data-val="${esc(val)}"${estilo ? ` style="${estilo}"` : ''}`; };
/* o teto do gráfico cabe a meta, e a linha dela atravessa as colunas */
const teto = (dados: Ponto[], o: OpcoesGrafico) => Math.max(maior(dados), o.meta?.valor || 0, o.ate || 0) || 1;
const linhaMeta = (o: OpcoesGrafico, mx: number) => o.meta && o.meta.valor > 0 ? `<i class="gr-linha" style="--v:${(o.meta.valor / mx).toFixed(4)}" aria-hidden="true"></i>` : '';
const nomesX = (dados: Ponto[], o: OpcoesGrafico) => { const n = dados.length, k = o.rotulosX === 'todos' ? 1 : o.rotulosX === 'pontas' ? n - 1 : Math.ceil(n / 7);
  return dados.map((d, i) => (n - 1 - i) % (k || 1) ? '' : d.rotulo); };

const marcasX = (o: OpcoesGrafico, n: number) => o.marcas ? `<div class="gr-x gr-marcas" style="--n:${n}" aria-hidden="true">${o.marcas.map(c => `<span><i class="${c}"></i></span>`).join('')}</div>` : '';

/* COLUNAS: uma por categoria ou por dia, de traços empilhados */
export function colunas(dados: Ponto[], o: OpcoesGrafico): string {
  if (!dados.some(d => d.valor != null)) return vazio(o);
  if (dados.length > 16) return faixas(dados, o, larguraDa(dados.length));
  const mx = teto(dados, o), m = o.destaque ?? melhor(dados), h = o.altura || 128, un = o.unidades && mx <= h / 6, nomes = nomesX(dados, { rotulosX: 'todos', ...o });
  return moldura(o, `<div class="gr-cols" style="--n:${dados.length};--gh:${h}px">${dados.map((d, i) => `<div ${alvo(d, i, o, i === m ? 'melhor' : '')}>
      ${i === m ? `<b style="--v:${o.destaque == null ? (d.valor || 0) / mx : 1}">${esc(num(d.valor, o))}</b>` : ''}
      ${UI.barrinhas({ forma: 'regua', empe: true, v: d.valor || 0, ate: mx, ...(un ? { casas: mx } : { passo: 6 }), tom: i === m || m < 0 ? 'gr-forte' : 'gr-fraco' })}</div>`).join('')}${linhaMeta(o, mx)}</div>
    ${marcasX(o, dados.length)}<div class="gr-x" style="--n:${dados.length}" aria-hidden="true">${nomes.map(n => `<span>${esc(n)}</span>`).join('')}</div>`, dados);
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
  const n = dados.length, mx = teto(dados, o), m = o.destaque ?? melhor(dados), h = o.altura || 128, casas = n * larg - (larg > 1 ? 1 : 0);
  const tracos = (so: (i: number) => boolean) => dados.flatMap((d, i) => Array.from({ length: larg }, (_, k) => larg > 1 && k === larg - 1 || !so(i) ? null : d.valor)).slice(0, casas);
  /* com um destaque escolhido, ele é desenhado por cima, na cor forte */
  const camada = (v: (number | null)[], forte: boolean) => UI.barrinhas({ forma: 'historico', dados: v, casas, de: 0, ate: mx, zonas: o.destaque == null ? [[0, 'gr-fraco'], [mx, 'gr-forte']] : [[0, forte ? 'gr-forte' : 'gr-fraco']], altura: h });
  const nomes = nomesX(dados, { rotulosX: 'alguns', ...o });
  return moldura(o, `<div class="gr-faixas" style="--n:${n};--gh:${h}px" data-larg="${larg}">
      ${o.destaque == null ? camada(tracos(() => true), false) : camada(tracos(i => i !== m), false) + camada(tracos(i => i === m), true)}
      ${dados.map((d, i) => `<div ${alvo(d, i, o, i === m ? 'melhor' : '')}>${i === m ? `<b${i < n * .12 ? ' class="ini"' : i > n * .88 ? ' class="fim"' : ''}>${esc(num(d.valor, o))}</b>` : ''}</div>`).join('')}${linhaMeta(o, mx)}</div>
    ${marcasX(o, n)}<div class="gr-x${n > 16 ? ' solta' : ''}" style="--n:${n}" aria-hidden="true">${nomes.map(t => `<span>${esc(t)}</span>`).join('')}</div>`, dados);
}

/* BARRAS DEITADAS: categorias com nome longo. A cor é da categoria, quando ela tem uma */
export function barras(dados: Ponto[], o: OpcoesGrafico): string {
  if (!dados.some(d => d.valor != null)) return vazio(o);
  const m = melhor(dados), un = o.unidades && maior(dados) <= 40, mx = un ? Math.max(12, maior(dados)) : maior(dados) || 1;
  return moldura(o, `<div class="gr-barras">${dados.map((d, i) => `<div ${alvo(d, i, o, i === m ? 'melhor' : '', d.cor ? `${d.cor.startsWith('var(') ? '--gr-dado' : '--dado'}:${esc(d.cor)}` : '')}>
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

/* MÊS: o calendário, da segunda ao domingo. O raio de cada círculo é
   proporcional ao valor do dia; o maior do mês enche a casa. Sem número
   escrito: ele está na dica, na tabela e no que o dia abre. Cada post do
   dia é um traço no alto, na cor do formato. O dia é um
   botão: escolher chama a função da tela */
export interface DiaDoMes { dia: string; valor: number | null; rotulo: string; dica: string; nota?: string; posts?: string[]; futuro?: boolean; hoje?: boolean; escolhido?: boolean }
export function mes(dados: DiaDoMes[], o: OpcoesGrafico & { aoEscolher: string; semanaDe: (dia: string) => number }): string {
  const mx = Math.max(...dados.map(d => d.valor ?? 0), 0), m = melhor(dados.map(d => ({ rotulo: d.rotulo, valor: d.valor }))), foco = Math.max(0, dados.findIndex(d => d.escolhido));
  const linhas = dados.filter(d => !d.futuro).map(d => ({ rotulo: d.rotulo, valor: d.valor, dica: d.dica + (d.nota ? `: ${d.nota}` : '') }));
  return moldura(o, `<div class="gr-mes"><div class="gr-mes-dias" aria-hidden="true">${['seg', 'ter', 'qua', 'qui', 'sex', 'sáb', 'dom'].map(x => `<span>${x}</span>`).join('')}</div>
    <div class="gr-mes-grade" data-passo="7">${dados.map((d, i) => { const r = mx && d.valor ? Math.max(.06, d.valor / mx) : 0;
      return `<button type="button" class="gr-m gr-dia${i === m ? ' melhor' : ''}${d.futuro ? ' futuro' : ''}${d.hoje ? ' hoje' : ''}" ${d.futuro ? 'disabled' : `tabindex="${i === foco ? 0 : -1}" aria-pressed="${!!d.escolhido}" onclick="${esc(o.aoEscolher)}('${esc(d.dia)}')"`}
        data-i="${i}" data-rot="${esc(`${d.rotulo}${d.nota ? `: ${d.nota}` : ''}`)}" data-val="${esc(d.dica)}" style="--r:${r.toFixed(4)}${i ? '' : `;grid-column-start:${o.semanaDe(d.dia)}`}">
        <span class="gr-dia-n" aria-hidden="true">${Number(d.dia.slice(8))}</span><span class="gr-dia-posts" aria-hidden="true">${(d.posts || []).slice(0, 5).map(c => `<i class="${c}"></i>`).join('')}</span>
        <span class="gr-dia-disco">${r ? (r < .3 ? '<i class="mudo"></i>' : '<i><svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="37" pathLength="40"/></svg></i>') : ''}</span><span class="sr">${esc(`${d.rotulo}: ${d.dica}${d.nota ? `. ${d.nota}` : ''}`)}</span></button>`; }).join('')}</div></div>`, linhas);
}

/* SEMANA: uma linha por dia, 24 horas de traços. Em cima, a hora em que
   cada post saiu; à direita, o total do dia. Hora que ainda não chegou
   fica só com a base */
export interface DiaDaSemana { rotulo: string; nome: string; horas: (number | null)[]; dicas: string[]; total: string; destaque?: boolean;
  marcas: { hora: number; minuto: number; rotulo: string; previsto?: boolean; classe?: string }[] }
export function semana(dias: DiaDaSemana[], o: OpcoesGrafico & { marcasSemNome?: boolean }): string {
  const mx = Math.max(...dias.flatMap(d => d.horas.map(v => v || 0)), 0), T = 4; if (!mx && !dias.some(d => d.marcas.length)) return vazio(o);
  const eixo = `<span class="gr-sem-eixo" aria-hidden="true">${[0, 6, 12, 18].map(h => `<span style="grid-column:${h + 1}/span 6">${h}h</span>`).join('')}</span>`;
  const desenho = `<div class="gr-sem${dias.length === 1 ? ' um' : ''}" data-passo="24">${dias.map((d, k) => `<span class="gr-sem-dia${d.destaque ? ' on' : ''}" style="grid-row:${k + 1}">${d.rotulo}</span>
      <span class="gr-sem-faixa${d.destaque ? ' on' : ''}" style="grid-row:${k + 1}">${UI.barrinhas({ forma: 'historico', dados: d.horas.flatMap(v => Array.from({ length: T }, (_, j) => j === T - 1 ? null : v)).slice(0, 24 * T - 1), casas: 24 * T - 1, de: 0, ate: mx || 1, zonas: [[0, 'barra-vazia'], [.05, 'gr-fraco'], [mx || 1, 'gr-forte']] })}</span>
      ${d.horas.map((_, h) => { const n = k * 24 + h, rot = `${d.nome}, ${h}h`, marcas = d.marcas.filter(x => x.hora === h);
        return `<span class="gr-m" role="img" tabindex="${n ? -1 : 0}" style="grid-area:${k + 1}/${h + 2}" aria-label="${esc(`${rot}: ${d.dicas[h]}`)}" data-i="${n}" data-rot="${esc(rot)}" data-val="${esc(d.dicas[h])}">${marcas.map(x =>
          `<em class="gr-saiu${x.classe ? ' ' + x.classe : ''}${x.previsto ? ' previsto' : ''}${h > 19 || x.previsto && d.marcas.some(y => y !== x && !y.previsto && y.hora * 60 + y.minuto >= h * 60 + x.minuto && y.hora * 60 + y.minuto < h * 60 + x.minuto + 75) ? ' volta' : ''}" style="--m:${(x.minuto / 60).toFixed(3)}">${o.marcasSemNome && !x.previsto ? '' : `<span>${esc(x.rotulo)}</span>`}</em>`).join('')}</span>`; }).join('')}
      <b class="gr-sem-total" style="grid-row:${k + 1}">${esc(d.total)}</b>`).join('')}</div>${eixo}`;
  const horas = Array.from({ length: 24 }, (_, h) => h).filter(h => dias.some(d => d.horas[h]));
  return moldura(o, desenho, [], `<table><thead><tr><th scope="col">Hora</th>${dias.map(d => `<th scope="col" class="num">${esc(d.nome)}</th>`).join('')}</tr></thead>
    <tbody>${horas.map(h => `<tr><th scope="row">${h}h</th>${dias.map(d => `<td class="num">${esc(fmt(d.horas[h]))}</td>`).join('')}</tr>`).join('')}</tbody></table>`);
}

function vazio(o: OpcoesGrafico): string {
  return `<div class="gr gr-vazio">${UI.barrinhas({ forma: 'regua', v: 0, ate: 1, altura: 14 })}<p>${esc(o.vazio || 'Sem números para este gráfico.')}</p></div>`;
}
function moldura(o: OpcoesGrafico, desenho: string, dados: Ponto[], pronta = ''): string {
  const tabela = o.tabela === false ? '' : `<details class="gr-tab n-gt"><summary>Ver os números</summary>
      <div class="n-gt-rola" tabindex="0">${pronta || `<table><thead><tr><th scope="col">${esc(o.titulo)}</th><th scope="col" class="num">Valor</th></tr></thead>
      <tbody>${dados.map(d => `<tr><td>${esc(d.longo || d.rotulo)}</td><td class="num">${esc(d.dica || num(d.valor, o))}</td></tr>`).join('')}</tbody></table>`}</div></details>`;
  return `<div class="gr" role="group" aria-label="${esc(o.titulo)}">${desenho}${o.meta && o.meta.valor > 0 ? `<p class="fmt-legenda"><span class="fmt-nome"><i class="gr-traco" aria-hidden="true"></i>${esc(o.meta.nome)}</span></p>` : ''}${o.legenda || ''}${tabela}</div>`;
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
/* o dia tocado já abre o detalhe ao lado: a dica só vem com o teclado */
document.addEventListener('focusin', e => { const m = doAlvo(e); if (m && (!m.classList.contains('gr-dia') || m.matches(':focus-visible'))){ const r = m.getBoundingClientRect(); mostrar(m, r.left + r.width / 2, r.top); } });
document.addEventListener('focusout', e => { if (doAlvo(e)) esconder(); });
document.addEventListener('scroll', esconder, { passive: true });
document.addEventListener('keydown', e => {
  const m = doAlvo(e); if (!m) return;
  if (e.key === 'Escape') return esconder();
  const l = [...m.parentElement!.children].filter(x => x.classList.contains('gr-m') && !(x as HTMLButtonElement).disabled) as Alvo[], i = l.indexOf(m);
  /* no mês e na semana, para cima e para baixo muda de linha */
  const passo = Number((m.parentElement as HTMLElement).dataset.passo) || 1;
  const j = { ArrowRight: i + 1, ArrowDown: i + passo, ArrowLeft: i - 1, ArrowUp: i - passo, Home: 0, End: l.length - 1 }[e.key];
  if (j == null || !l[j]) return;
  e.preventDefault(); m.setAttribute('tabindex', '-1'); l[j].setAttribute('tabindex', '0'); l[j].focus();
});
