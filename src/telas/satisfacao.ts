/* ============================================================
   SATISFAÇÃO · o rosto ao lado do número e a análise que ele abre
   Rosto satisfeito, verde: o número alcançou a meta. Insatisfeito,
   vermelho: não alcançou. Neutro: não há histórico para julgar. A seta
   ao lado é outra coisa: para onde o número foi desde o período anterior.
   A meta é a mediana do histórico (src/instagram/metas.ts). Escolher
   outra base, na análise, muda o rosto só dentro dela.
   ============================================================ */
import { esc } from '../nucleo/soma.js';
import { lerDentro, lerCronograma, type ArrancadaLida, type Cronograma, type Dentro } from '../instagram/api';
import { PESOS_PADRAO, type Pesos } from '../instagram/interacoes';
import { formatoDe, marcaComNome } from '../instagram/formatos';
import { doCronograma, avaliar, bases, escrever, distancia, quando, contar, observar, postsQuePuxaram, volumeDe, atrasos, data, POR_POST, type Avaliacao, type ChaveBase, type Indicador, type Situacao } from '../instagram/metas';
import { colunas, linha, regua, fmt } from '../graficos/graficos';

export interface Contexto { pesos?: Pesos; crono?: Cronograma | null; arranque?: ArrancadaLida | null }
const abertos = new Map<string, { i: Indicador; c: Contexto }>();

/* ---------------- o rosto ---------------- */
const BOCA: Record<Situacao, string> = { bom: 'M7.8 13.8c.9 1.9 2.4 2.9 4.2 2.9s3.3-1 4.2-2.9', ruim: 'M7.8 17c.9-1.9 2.4-2.9 4.2-2.9s3.3 1 4.2 2.9', sem: 'M8.4 15.2h7.2' };
const SETA = { sobe: 'M3 11 11 3M5 3h6v6', desce: 'M3 3l8 8M11 5v6H5', igual: 'M2 7h10M8.4 3.4 12 7l-3.6 3.6' };
const NOME: Record<Situacao, string> = { bom: 'na meta', ruim: 'abaixo da meta', sem: 'sem histórico para comparar' }, PARA = { sobe: 'subindo', desce: 'caindo', igual: 'estável' };
const desenho = (s: Situacao) => `<svg class="rosto-cara" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M8.8 8.6v1.8M15.2 8.6v1.8"/><path d="${BOCA[s]}"/></svg>`;
const seta = (a: Avaliacao) => a.seta ? `<svg class="rosto-seta" viewBox="0 0 14 14" aria-hidden="true"><path d="${SETA[a.seta]}"/></svg>` : '';
function dizer(i: Indicador, a: Avaliacao): string {
  if (a.valor == null) return `${i.nome}: sem leitura no período`;
  return `${i.nome}: ${escrever(a.valor, i.un)}, ${NOME[a.situacao]}${a.base ? `, que é ${escrever(a.base.valor, i.un)}` : ''}${a.seta ? `, ${PARA[a.seta]}` : ''}`;
}
/** o botão com o rosto. Sem o indicador (a migração 1.10.0 não foi aplicada), nada */
export function rosto(id: string, i: Indicador | null | undefined, c: Contexto = {}): string {
  if (!i) return ''; abertos.set(id, { i, c }); const a = avaliar(i);
  return `<button type="button" class="rosto ${a.situacao}" id="mt-${esc(id)}" aria-haspopup="dialog" aria-label="${esc(dizer(i, a))}. Ver análise" title="${esc(a.base ? `Meta: ${escrever(a.base.valor, i.un)}` : a.valor == null ? 'Sem leitura' : 'Sem histórico')}" onclick="mtAbrir('${esc(id)}')">${desenho(a.situacao)}${seta(a)}</button>`;
}
/* a escala de uma parte do todo vai até 100% */
const cheio = (i: Indicador) => i.medida === 'aderencia' ? 100 : 0;
/* a série curta: cada janela ocupa os mesmos traços, e a de agora é a mais forte. A meta atravessa as duas partes */
function serie(i: Indicador, a: Avaliacao): string {
  const l = [...i.antes].reverse().slice(-20).map(j => j.valor); if (!l.length) return '<span class="mt-serie"></span>';
  const larg = Math.max(2, Math.round(40 / (l.length + 1))), ate = Math.max(1e-9, ...l, a.valor || 0, cheio(i)), v = a.base ? a.base.valor / ate : 0;
  const parte = (v: (number | null)[], tom: string) => { const d = v.flatMap(x => Array.from({ length: larg }, (_, k) => k === larg - 1 ? null : x)).slice(0, -1); return `<span style="flex:${v.length}">${UI.barrinhas({ forma: 'historico', dados: d, casas: d.length, de: 0, ate, zonas: [[0, tom]], altura: 28 })}</span>`; };
  return `<span class="mt-serie">${parte(l, 'gr-fraco')}${a.valor != null ? parte([a.valor], 'gr-forte') : ''}${v > 0 ? `<i class="gr-linha" style="--v:${Math.min(1, v).toFixed(4)}" aria-hidden="true"></i>` : ''}</span>`;
}
/** a linha inteira é o botão: o rosto, o nome, o número, a meta e a série */
export function linhaDeMeta(id: string, i: Indicador, c: Contexto = {}): string {
  abertos.set(id, { i, c }); const a = avaliar(i);
  return `<li><button type="button" class="mt-linha" id="mt-${esc(id)}" aria-haspopup="dialog" onclick="mtAbrir('${esc(id)}')"><span class="rosto ${a.situacao}">${desenho(a.situacao)}${seta(a)}</span>
    <span class="mt-nome">${esc(i.medida === 'ritmo' ? 'Curtidas por minuto' : i.nome)}</span><b>${esc(escrever(a.valor, i.un))}</b><small>${a.base ? `meta ${esc(escrever(a.base.valor, i.un))}` : a.valor == null ? 'sem leitura' : 'sem histórico'}</small>
    ${serie(i, a)}<span class="sr">${a.base ? `, ${NOME[a.situacao]}` : ''}${a.seta ? `, ${PARA[a.seta]}` : ''}. Ver análise</span></button></li>`;
}
/** a marca da meta nas réguas da tela. A meta feita da soma dos dias não se põe ao lado do total da Meta */
export const marcaDaMeta = (i: Indicador | null | undefined): number | null => { const a = avaliar(i); return i && i.conta !== 'soma' && a.base ? a.base.valor : null; };

/* ---------------- a análise ---------------- */
let folha: HTMLDialogElement | null = null, vez = 0;
const bloco = (nome: string, corpo: string, info = '') => corpo ? `<section class="rel-bloco"><h3>${nome}${info ? UI.info(info, 'Sobre ' + nome.toLowerCase()) : ''}</h3>${corpo}</section>` : '';
const cor: Record<Situacao, string> = { bom: 'ok', ruim: 'erro', sem: 'gr-forte' };

function topo(i: Indicador, a: Avaliacao): string {
  const b = a.base; if (a.valor == null) return `<div class="mt-topo"><span class="rosto grande sem">${desenho('sem')}</span><p class="ig-sub">${i.medida === 'aderencia' ? `Nada marcado nos últimos ${i.dias} dias.` : 'Sem leitura no período.'}</p></div>`;
  const d = b ? distancia(a.valor, b.valor, i.un) : '', alvo = b?.chave === 'historico' ? 'meta' : 'base';
  return `<div class="mt-topo"><span class="rosto grande ${a.situacao}">${desenho(a.situacao)}</span>
      <p class="ig-num"><b class="ig-valor">${esc(escrever(a.valor, i.un))}</b><span class="ig-sub">${b ? `<b>${d === 'igual' ? `igual à ${alvo}` : `${esc(d)} da ${alvo}`}</b>, ${esc(escrever(b.valor, i.un))}<br>${esc(b.nome)}`
        : i.antes.length ? `sem meta: histórico de ${esc(contar(i.antes.length, i))}, e o mínimo é 2` : 'sem histórico para comparar'}</span></p></div>
    ${b && b.valor > 0 ? regua(Math.max(0, a.valor), cheio(i) || Math.max(a.valor, b.valor) * 1.1, { meta: b.valor, tom: cor[a.situacao], altura: 18, rotulo: `${escrever(a.valor, i.un)}, a ${alvo} é ${escrever(b.valor, i.un)}` }) : ''}`;
}
function historico(i: Indicador, a: Avaliacao): string {
  const l = [...i.antes].reverse(); if (!l.length) return ''; if (i.atual) l.push(i.atual); const ref = l[l.length - 1].ate, w = (v: number | null) => escrever(v, i.un);
  const o = { titulo: i.nome, altura: 132, ate: cheio(i), rotulosX: l.length > 8 ? 'alguns' as const : 'todos' as const, escreve: w, ...(i.atual ? { destaque: l.length - 1 } : {}), meta: a.base ? { valor: a.base.valor, nome: `${a.base.nome}: ${w(a.base.valor)}` } : null };
  const p = l.map(j => ({ rotulo: i.escala === 'mes' ? quando(j, 'mes', ref).replace(/^1 a \d+ de /, '').slice(0, 3) : `${j.ate.slice(8)}/${j.ate.slice(5, 7)}`, valor: j.valor, dica: `${w(j.valor)}${j.todo && i.medida === 'aderencia' ? `, ${fmt(j.parte)} de ${fmt(j.todo)}` : ''}`, longo: `${quando(j, i.escala, ref)}${j.titulo ? `, ${j.titulo.slice(0, 60)}` : ''}` }));
  /* o eixo leva o nome curto; a dica e a tabela, o inteiro */
  return (p.length > 16 ? linha : colunas)(p, o);
}
function basesHtml(i: Indicador, escolhida: ChaveBase): string {
  const l = bases(i), v = i.atual?.valor; if (v == null || !l.length) return '';
  return `<fieldset class="mt-bases"><legend>Comparar com</legend>${l.map(b => `<label><input type="radio" name="mt-base" value="${b.chave}"${b.chave === escolhida ? ' checked' : ''} onchange="mtBase('${b.chave}')"><span>${esc(b.nome)}${b.chave === 'historico' ? ', a meta' : ''}<small>${esc(b.nota)}</small></span><b>${esc(escrever(b.valor, i.un))}</b><em>${esc(distancia(v, b.valor, i.un))}</em></label>`).join('')}</fieldset>`;
}
function destaques(i: Indicador, c: Contexto, d: Dentro | null): string {
  const meta = avaliar(i).base?.valor ?? null, pesos = c.pesos || PESOS_PADRAO, ritmos = new Map((c.arranque?.posts || []).filter(p => p.completo).map(p => [p.media_id, p.por_minuto]));
  const l = observar(i, meta, { dentro: d, pesos, ritmos, volume: i.escala === 'periodo' && c.crono?.dias === i.dias ? volumeDe(c.crono) : null });
  const posts = d && i.escala !== 'dia' ? postsQuePuxaram(i, d.posts.map(p => ({ ...p, por_minuto: ritmos.get(p.media_id) })), pesos) : [], tarde = i.medida === 'aderencia' && c.crono ? atrasos(c.crono.marcadas, new Date().toISOString()) : [];
  const elo = (t: string, link?: string | null) => link ? `<a href="${esc(link)}" target="_blank" rel="noopener">${esc(t)}</a>` : esc(t);
  return bloco('Destaques', l.length ? `<dl class="in-fatos">${l.map(x => `<div><dt>${esc(x.rotulo)}</dt><dd>${esc(x.valor)}</dd>${x.nota ? `<dd class="ig-sub">${esc(x.nota)}</dd>` : ''}</div>`).join('')}</dl>` : '')
    + bloco('Posts que mais pesaram', posts.length ? `<ol class="rel-origem">${posts.map(({ x, valor }, k) => `<li><span class="tx"><span>${elo((x.titulo || 'Sem legenda').slice(0, 80), x.link)}</span><small>${marcaComNome(formatoDe(x))}, ${esc(data(x.publicado_em.slice(0, 10), i.atual!.ate))}</small></span><b>${esc(escrever(valor, i.un === 'ritmo' ? 'ritmo' : 'n'))} <small>${esc(POR_POST[i.medida] || '')}</small></b>${regua(valor, posts[0].valor, { tom: k ? 'gr-fraco' : 'gr-forte', altura: 10 })}</li>`).join('')}</ol>` : '')
    + bloco('Fora do prazo', tarde.length ? `<ul class="mt-tarde">${tarde.slice(0, 8).map(({ x, texto }) => `<li><a href="#/${esc(x.codigo)}">${esc(x.titulo)}</a><small>${esc(x.codigo)}, ${esc(texto)}</small></li>`).join('')}</ul>${tarde.length > 8 ? `<p class="ig-sub">E mais ${tarde.length - 8}.</p>` : ''}` : '');
}
const EXPLICA: Partial<Record<Indicador['medida'], string>> = { aderencia: 'O que venceu sem sair conta contra, mesmo que tenha sido remarcado depois.', saldo: 'O saldo é quem seguiu menos quem deixou de seguir.', engajamento: 'Interações sobre contas alcançadas.',
  ritmo: 'O que o post juntou até completar 12 horas, dividido por 720.', pontos: 'Um ponto é uma interação vezes o peso do seu tipo.' };
function subtitulo(i: Indicador): string {
  const a = i.atual, q = !a ? `Últimos ${i.dias} dias` : i.escala === 'post' ? `${a.titulo!.slice(0, 60)}, ${data(a.de, a.ate)}` : quando(a, i.escala, a.ate);
  return q + (i.medida === 'aderencia' ? ': no dia marcado ou até 2 horas da hora marcada' : '') + (a?.todo && i.medida === 'aderencia' ? `, ${fmt(a.parte)} de ${fmt(a.todo)}` : '');
}
/* a unidade da análise, para o (i): o que se compara com o quê */
const oQue = (i: Indicador) => ({ periodo: `dos períodos de ${i.dias} dias dos ${i.dias > 90 ? 'anos anteriores' : '12 meses anteriores'}`, semana: 'das 52 semanas anteriores, até o mesmo dia', mes: 'dos 12 meses anteriores, até o mesmo dia', dia: 'do mesmo dia da semana nas 52 semanas anteriores', post: 'dos posts dos 12 meses anteriores, cada um no mesmo tempo no ar' })[i.escala];

let atual: { i: Indicador; c: Contexto; base: ChaveBase } | null = null;
export async function mtAbrir(id: string): Promise<void> {
  const r = abertos.get(id); if (!r) return; const { i, c } = r, eu = ++vez, a = avaliar(i);
  atual = { i, c, base: 'historico' };
  const temDentro = !!i.atual && i.escala !== 'post' && i.medida !== 'aderencia';
  const f = folha = NRO.folha({ titulo: i.nome, subtitulo: subtitulo(i), aoFechar: () => { if (folha === f){ folha = null; atual = null; } document.getElementById(`mt-${id}`)?.focus({ preventScroll: true }); },
    corpoHtml: `<div class="rel mt"><div id="mt-topo" aria-live="polite">${topo(i, a)}</div>${i.conta === 'soma' ? '<p class="ig-sub">Soma dos dias: quem viu em dois dias conta duas vezes. Ainda não há total da Meta para os períodos antigos.</p>' : ''}
      ${basesHtml(i, 'historico')}${bloco('Histórico', `<div id="mt-hist">${historico(i, a)}</div>`.replace('<div id="mt-hist"></div>', ''), `A meta é a mediana ${oQue(i)}, sem o atual. Zero não conta como meta cumprida. ${EXPLICA[i.medida] || ''}`.trim())}
      <div id="mt-dest" class="rel">${temDentro ? UI.esqueleto(3) : destaques(i, c, null)}</div></div>` });
  f.classList.add('in-rel');
  if (!temDentro) return;
  const d = await lerDentro(i.atual!.de, i.atual!.ate).catch(() => null), el = f.querySelector('#mt-dest');
  if (eu === vez && el) el.innerHTML = destaques(i, c, d);
}
/** outra base: muda o rosto, a distância e a linha do gráfico, só aqui */
export function mtBase(k: ChaveBase): void {
  if (!atual || !folha) return; atual.base = k; const a = avaliar(atual.i, k);
  folha.querySelector('#mt-topo')!.innerHTML = topo(atual.i, a); const h = folha.querySelector('#mt-hist'); if (h) h.innerHTML = historico(atual.i, a);
}
/* o que saiu na data, na barra do calendário. A tela se redesenha a cada
   mudança: o último número volta na hora, e a leitura nova o confirma */
let prazo: Cronograma | null = null;
export async function calPrazo(): Promise<void> {
  const por = () => { const el = document.getElementById('cal-prazo'), i = prazo && doCronograma(prazo).aderencia; if (!el || !i) return;
    el.innerHTML = `No prazo em ${prazo!.dias} dias <b>${esc(i.atual ? escrever(i.atual.valor, '%') : 'nada marcado')}</b>${rosto('cal-aderencia', i, { crono: prazo })}`; };
  por(); prazo = await lerCronograma(30).catch(() => null); por();
}
Object.assign(window, { mtAbrir, mtBase });
