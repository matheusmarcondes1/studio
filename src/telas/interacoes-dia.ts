/* ============================================================
   INTERAÇÕES · O RELATÓRIO DE UM DIA
   Abre ao escolher um dia no calendário, numa folha ao lado, e anda de
   um dia para o outro. Na ordem: quanto rendeu e contra o quê; o que
   houve (os posts que saíram e a agenda da equipe); as horas; de que
   posts vieram as interações, também dos antigos; os tipos, contra a
   mistura de sempre; e os números da conta. A comparação é sempre com
   os 28 dias de antes. Os dados vêm de studio_ig_dia.
   ============================================================ */
import { esc, ic } from '../nucleo/soma.js';
import { lerDia, lerTendencias, ErroStudio, type DiaInteiro, type ArrancadaLida, type NumeroDaConta } from '../instagram/api';
import { TIPOS, pontos, quantas, grade, pico, faixaForte, mediaDiaria, mistura, tipoAcima, origemDoDia, somar, posicao, emBrasilia, diaDaSemana, mediaPorMinuto, fmtRitmo, type Pesos } from '../instagram/interacoes';
import { formatoDe, marcaComNome, legenda } from '../instagram/formatos';
import { deInteracoes } from '../instagram/metas';
import { rosto } from './satisfacao';
import { DIAS, nomeDia, nomeMes, maiuscula, horaDe, pts, plural, parte, curto } from '../instagram/dizer';
import { semana, regua, fmt, fmtPct } from '../graficos/graficos';

export interface Contexto { pesos: Pesos; hoje: string; dias: { dia: string; v: number }[]; arranque: ArrancadaLida | null; aoFechar: () => void }
let folha: HTMLDialogElement | null = null, atual = '';

const CONTA: [NumeroDaConta, string][] = [['alcance', 'Alcance'], ['visualizacoes', 'Visualizações'], ['visitas_perfil', 'Visitas ao perfil'], ['seguidores_novos', 'Seguidores novos'], ['deixaram_de_seguir', 'Deixaram de seguir']];
const AGENDA: Record<string, string> = { evento: 'Agenda', feriado: 'Feriado', prazo: 'Prazo', ufmg: 'Calendário da UFMG', equipe: 'Marco da equipe', processo_seletivo: 'Processo seletivo' };
const vezes = (n: number) => new Intl.NumberFormat('pt-BR', { maximumFractionDigits: n < 10 ? 1 : 0 }).format(n) + '×';
const titulo = (t?: string | null, n = 80) => esc((t || 'Sem legenda').slice(0, n));
const elo = (p: { link?: string | null; titulo?: string | null }) => p.link ? `<a href="${esc(p.link)}" target="_blank" rel="noopener">${titulo(p.titulo)}</a>` : titulo(p.titulo);
const diasEntre = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86400e3);
const haQuanto = (iso: string, dia: string) => { const n = diasEntre(emBrasilia(iso).dia, dia); return n <= 0 ? 'neste dia' : n === 1 ? 'na véspera' : `${n} dias antes`; };
const bloco = (nome: string, corpo: string, info = '') => corpo ? `<section class="rel-bloco"><h3>${nome}${info ? UI.info(info, 'Sobre ' + nome.toLowerCase()) : ''}</h3>${corpo}</section>` : '';

export async function abrirDia(dia: string, c: Contexto): Promise<void> {
  atual = dia;
  const i = c.dias.findIndex(d => d.dia === dia), vizinho = (n: number, texto: (d: string) => string) => { const d = c.dias[i + n]; return i < 0 || !d ? '<span></span>' : `<button type="button" class="btn ghost mini" onclick="inDia('${d.dia}')">${texto(`${DIAS[diaDaSemana(d.dia)].slice(0, 3)}, ${Number(d.dia.slice(8))}`)}</button>`; };
  const pe = vizinho(-1, t => `${ic('back')} ${t}`) + vizinho(1, t => `${t} ${ic('chevron')}`), nome = maiuscula(nomeDia(dia));
  if (folha?.isConnected){ folha.querySelector('h2')!.textContent = nome; folha.querySelector('.n-folha-pe')!.innerHTML = pe; folha.querySelector('.n-folha-corpo')!.setAttribute('aria-busy', 'true'); }
  else { folha = NRO.folha({ titulo: nome, corpoHtml: UI.esqueleto(6), peHtml: pe, aoFechar: () => { folha = null; atual = ''; c.aoFechar(); } }); folha.classList.add('in-rel'); }
  const corpo = folha.querySelector<HTMLElement>('.n-folha-corpo')!;
  try { const d = await lerDia(dia); if (atual !== dia) return; corpo.innerHTML = relatorio(d, c); corpo.scrollTop = 0; }
  catch (e){ if (atual === dia) corpo.innerHTML = UI.nota((e as ErroStudio).status === 'sem_migracao' ? 'atencao' : 'erro', `<p>${esc((e as Error).message)}</p>`); }
  corpo.removeAttribute('aria-busy');
  /* a meta do dia: o mesmo dia da semana nos 12 meses de antes. Hoje ainda soma, e não se julga */
  const t = dia < c.hoje ? await lerTendencias('dia', 7, dia).catch(() => null) : null, lugar = corpo.querySelector('.rel>.ig-num');
  if (t && !t.aberta && atual === dia) lugar?.insertAdjacentHTML('beforeend', rosto('dia-pontos', deInteracoes(t, c.pesos).pontos, { pesos: c.pesos }));
}

function relatorio(d: DiaInteiro, c: Contexto): string {
  const total = pontos(d.total, c.pesos), media = mediaDiaria(d.antes, c.pesos), eHoje = d.dia === c.hoje, lidos = c.dias.map(x => x.v);
  const cab = total == null ? `<p class="ig-sub">Sem leitura neste dia.</p>`
    : `<p class="ig-num"><b class="ig-valor">${esc(fmt(total))}</b><span class="ig-sub">${Math.round(total) === 1 ? 'ponto' : 'pontos'}, de ${esc(plural(quantas(d.total), 'interação', 'interações'))}${eHoje ? ' até agora' : ''}<br>${posicao(total, lidos)}º de ${lidos.length} dias em ${esc(nomeMes(d.dia))}</span></p>
      ${media ? regua(total, Math.max(total, media), { meta: media, tom: 'gr-forte', altura: 16, rotulo: `${pts(total)}, a média é ${fmt(media)}` }) : ''}`;
  return `<div class="rel">${cab}${fatos(d, c, total, media)}${bloco('No dia', oQueHouve(d, c))}${total ? bloco('Hora a hora', horas(d, c), 'Só o que chegou nas primeiras 48 horas de cada post tem hora.') : ''}
    ${total ? bloco('De onde veio', origem(d, c, total)) : ''}${total ? bloco('Tipo', tipos(d, c), 'A marca em cada régua é quanto o tipo costuma pesar: a média dos 28 dias anteriores.') : ''}${bloco('Conta', conta(d, eHoje), 'A comparação é com a média dos 28 dias anteriores.')}</div>`;
}

/* o que se destaca, contra os 28 dias de antes */
function fatos(d: DiaInteiro, c: Contexto, total: number | null, media: number | null): string {
  const g = grade(d.horas.map(h => ({ ...h, dia: 1 })), c.pesos), p = pico(g), f = faixaForte(g), t = tipoAcima(d.total, d.antes, c.pesos), novos = d.conta?.seguidores_novos, mNovos = d.conta_media.dias >= 7 ? d.conta_media.seguidores_novos : null;
  const l: [string, string, string][] = [];
  if (total != null && media) l.push(['Tamanho', vezes(total / media), `a média dos 28 dias anteriores, ${fmt(media)}`]);
  if (p && f) l.push(['Hora mais ativa', `${p.hora}h`, `${parte(f.parte)} das ${f.de}h às ${f.ate}h`]);
  if (t) l.push(['Tipo acima do normal', TIPOS.find(x => x[0] === t.tipo)![1], `${parte(t.parte)} dos pontos, ${parte(t.media)} em média`]);
  if (novos != null) l.push(['Seguidores novos', fmt(novos), mNovos != null ? `${fmt(mNovos)} em média` : '']);
  return l.length ? `<dl class="in-fatos">${l.map(([a, b, n]) => `<div><dt>${a}</dt><dd>${esc(b)}</dd><dd class="ig-sub">${esc(n)}</dd></div>`).join('')}</dl>` : '';
}

/* os posts que saíram e a agenda que a equipe toda vê */
function oQueHouve(d: DiaInteiro, c: Contexto): string {
  const media = c.arranque ? mediaPorMinuto(c.arranque.posts) : null;
  const saiu = d.posts.map(p => { const r = c.arranque?.posts.find(x => x.media_id === p.media_id), taxa = p.alcance && p.interacoes != null ? p.interacoes / p.alcance * 100 : null;
    const n = [p.alcance != null ? `${fmt(p.alcance)} de alcance` : '', taxa != null ? `${fmtPct(taxa)} de engajamento` : '', r ? `${fmtRitmo(r.por_minuto)} curtidas por minuto${r.completo && media != null ? `, a média é ${fmtRitmo(media)}` : ''}` : ''].filter(Boolean);
    return `<li>${p.miniatura ? `<img src="${esc(p.miniatura)}" alt="" loading="lazy">` : `<span class="an-sem">${ic('imagem')}</span>`}<span class="tx"><span>${elo(p)}${p.codigo ? ` <a class="cab-cod" href="#/${esc(p.codigo)}">${esc(p.codigo)}</a>` : ''}</span><small>${marcaComNome(formatoDe(p))}, ${esc(horaDe(p.publicado_em))}</small>${n.length ? `<small>${esc(n.join('; '))}</small>` : ''}</span></li>`; });
  const agenda = d.agenda.map(a => `<li><span class="an-sem baixo">${ic('agenda')}</span><span class="tx"><span>${esc(a.titulo)}</span><small>${esc([AGENDA[a.tipo] || 'Agenda', a.hora ? a.hora.replace(':00', 'h').replace(':', 'h').replace(/^0/, '') : ''].filter(Boolean).join(', '))}</small></span></li>`);
  const u = d.ultimo, sem = d.posts.length ? '' : `<p class="ig-sub">Nenhum post.${u ? ` O último saiu ${haQuanto(u.publicado_em, d.dia)}: ${titulo(u.titulo, 60)}.` : ''}</p>`;
  return sem + (saiu.length || agenda.length ? `<ul class="in-lista">${saiu.join('')}${agenda.join('')}</ul>` : '');
}

function horas(d: DiaInteiro, c: Contexto): string {
  const g = grade(d.horas.map(h => ({ ...h, dia: 1 })), c.pesos)[0], agora = emBrasilia(new Date()), passou = (h: number) => d.dia < agora.dia || h <= agora.hora;
  const saem = d.posts.map(p => ({ p, i: emBrasilia(p.publicado_em) }));
  if (!g.some(v => v) && !saem.length) return '<p class="ig-sub">Nenhuma interação com hora: só vieram de posts com mais de 48 horas.</p>';
  return semana([{ rotulo: '', nome: maiuscula(DIAS[diaDaSemana(d.dia)]), total: '', horas: g.map((v, h) => passou(h) ? v : null),
    dicas: g.map((v, h) => [saem.filter(x => x.i.hora === h).map(x => `saiu: ${(x.p.titulo || 'Sem legenda').slice(0, 50)}`).join('; '), passou(h) ? v ? pts(v) : 'nenhuma interação' : 'ainda não chegou'].filter(Boolean).join('. ')),
    marcas: saem.map(({ p, i }) => ({ hora: i.hora, minuto: i.minuto, rotulo: horaDe(p.publicado_em), classe: `fmt-${formatoDe(p)}` })) }], { titulo: `Pontos por hora em ${curto(d.dia)}`, legenda: legenda(d.posts.map(formatoDe)) });
}

function origem(d: DiaInteiro, c: Contexto, total: number): string {
  const { posts, resto } = origemDoDia(d.origem, total, c.pesos), mx = Math.max(1, resto, ...posts.map(p => p.v)), base = posts.reduce((s, p) => s + p.v, 0) + resto;
  const linha = (nome: string, nota: string, v: number, tom: string) => `<li><span class="tx"><span>${nome}</span>${nota ? `<small>${nota}</small>` : ''}</span><b>${esc(parte(v / base))}</b>${regua(v, mx, { tom, altura: 10, rotulo: pts(v) })}</li>`;
  return posts.length ? `<ol class="rel-origem">${posts.map(({ x, v }, i) => linha(elo(x), `${marcaComNome(formatoDe(x))}, saiu ${haQuanto(x.publicado_em, d.dia)}`, v, i ? 'gr-fraco' : 'gr-forte')).join('')}${resto / base >= .01 ? linha('Outros posts', '', resto, 'gr-fraco') : ''}</ol>` : '<p class="ig-sub">Sem leitura por post neste dia.</p>';
}

function tipos(d: DiaInteiro, c: Contexto): string {
  const m = mistura(d.total, c.pesos), a = mistura(somar(d.antes), c.pesos); if (!m) return '';
  const mx = Math.max(...TIPOS.map(([k]) => Math.max(m[k], a?.[k] || 0)));
  return `<ul class="rel-tipos">${TIPOS.map(([k, nome]) => `<li><span>${nome} <small>${esc(fmt(d.total![k]))} de peso ${esc(String(c.pesos[k]).replace('.', ','))}</small></span><b>${esc(parte(m[k]))}</b>${regua(m[k], mx, { meta: a ? a[k] : undefined, tom: m[k] === Math.max(...Object.values(m)) ? 'gr-forte' : 'gr-fraco', altura: 10, rotulo: `${parte(m[k])} dos pontos${a ? `, ${parte(a[k])} em média` : ''}` })}</li>`).join('')}</ul>`;
}

function conta(d: DiaInteiro, eHoje: boolean): string {
  const l = CONTA.filter(([k]) => d.conta?.[k] != null); if (!l.length) return eHoje ? '<p class="ig-sub">A Meta fecha os números de hoje amanhã.</p>' : '';
  return `<dl class="rel-conta">${l.map(([k, nome]) => { const v = d.conta![k] as number, m = d.conta_media.dias >= 7 ? d.conta_media[k] : null, dif = m ? (v - m) / m * 100 : null;
    return `<div><dt>${nome}</dt><dd>${esc(fmt(v))}</dd>${dif != null ? `<dd class="ig-sub">${Math.abs(dif) < 5 ? 'na média' : `${esc(fmtPct(Math.round(Math.abs(dif))))} ${dif > 0 ? 'acima' : 'abaixo'} da média`}</dd>` : ''}</div>`; }).join('')}</dl>`;
}
export const relatorioAberto = () => !!folha?.isConnected;
export const fecharRelatorio = () => { if (folha?.isConnected) folha.close(); };
