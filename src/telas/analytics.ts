/* ============================================================
   ANALYTICS (#/analytics) · o que funciona
   Primeiro as metas: os nove indicadores do período contra o próprio
   histórico. Depois a resposta: o melhor pilar, formato, dia e horário, cada um
   contra a média dos posts do período. Depois, de onde ela vem.
   Pelo que só o Studio sabe de cada post (o pilar e o formato) e pelo
   relógio (o dia da semana e o horário, em Brasília). As médias são
   das últimas métricas de cada post do período; a taxa de engajamento
   é interações sobre alcance. Abaixo, os seguidores novos por dia, o
   público e os melhores posts. Cada gráfico tem a tabela (Ver os
   números), e tudo sai em CSV.
   ============================================================ */
import { $, esc, ic, fmtD } from '../nucleo/soma.js';
import { PILARES, FORMATOS } from '../nucleo/vocabulario';
import { formatoDoGrupo } from '../instagram/formatos';
import { lerAnalytics, lerTendencias, lerCronograma, ErroStudio, type Analytics, type Grupo } from '../instagram/api';
import { daConta, doCronograma, avaliar, type Indicador } from '../instagram/metas';
import { rosto, linhaDeMeta, type Contexto } from './satisfacao';
import { barras, colunas, relogio, regua, fmt, fmtPct, type Ponto } from '../graficos/graficos';

const anM = { dias: 90, medida: 'interacoes_medias' as keyof Grupo, dados: null as Analytics | null, metas: null as { l: Indicador[]; ctx: Contexto } | null };
const MEDIDAS: [keyof Grupo, string, string][] = [['interacoes_medias', 'Interações', 'interações em média'], ['alcance_medio', 'Alcance', 'de alcance em média'],
  ['salvos_medios', 'Salvos', 'salvos em média'], ['compartilhamentos_medios', 'Compartilhamentos', 'compartilhamentos em média'], ['engajamento', 'Taxa de engajamento', 'de engajamento']];
const DIAS = ['', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado', 'Domingo'];
const nomePilar = (k: string) => k === 'sem_pilar' ? 'Sem pilar (de fora)' : PILARES[k]?.[0] || k;
const nomeFormato = (k: string) => FORMATOS[k] || ({ feed_image: 'Imagem (de fora)', feed_carousel_album: 'Carrossel (de fora)', reels_video: 'Reels (de fora)', feed_video: 'Vídeo (de fora)' } as Record<string, string>)[k] || k;

export async function telaAnalytics(): Promise<void> {
  $('#main').innerHTML = UI.cab({ titulo: 'Analytics', info: 'As médias são das últimas métricas de cada post do período. A taxa de engajamento é interações sobre alcance.',
    acoes: [`<button class="btn ghost" onclick="anCsv()">${UI.ic('baixar')} Baixar CSV</button>`] })
    + `<div id="an-filtros"></div><div id="an-corpo">${UI.esqueleto(6)}</div>`;
  filtros();
  const n = anM.dias; anM.metas = null;
  /* sem a migração 1.10.0, a tela é a de antes */
  const metas = Promise.all([lerTendencias('dias', n), lerCronograma(n)]).then(([t, crono]) => { const c = daConta(t), { posts, aderencia } = doCronograma(crono);
    return { l: [c.saldo, c.alcance, c.engajamento, c.visualizacoes, c.interacoes, c.engajadas, c.ritmo, posts, aderencia], ctx: { crono } }; }, () => null);
  try { const [d, m] = await Promise.all([lerAnalytics(n), metas]); if (n !== anM.dias) return; anM.dados = d; anM.metas = m; }
  catch (e){ $('#an-corpo').innerHTML = UI.nota((e as ErroStudio).status === 'sem_migracao' ? 'atencao' : 'erro', `<p>${esc((e as Error).message)}</p>`); return; }
  filtros(); desenhar();
}

function filtros(): void {
  $('#an-filtros').innerHTML = `<div class="dt-ferr">
    <div class="seg" role="radiogroup" aria-label="Período">${[30, 90, 180, 365].map(n =>
      `<button type="button" role="radio" aria-checked="${n === anM.dias}" class="${n === anM.dias ? 'on' : ''}" onclick="anDias(${n})">${n === 365 ? '1 ano' : n + ' dias'}</button>`).join('')}</div>
    <div class="fld"><label for="an-medida">Comparar por</label><select id="an-medida" onchange="anMedida(this.value)">
      ${MEDIDAS.map(([k, l]) => `<option value="${k}"${k === anM.medida ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select></div>
    ${anM.dados?.posts ? `<span class="dt-total"><b>${anM.dados.posts}</b> posts desde ${esc(fmtD(anM.dados.desde))}</span>` : ''}</div>`;
}

const valor = (g: Grupo) => g[anM.medida] as number | null;
const escrito = (v: number | null) => anM.medida === 'engajamento' ? fmtPct(v) : fmt(v);
const nPosts = (n: number) => `${n} ${n === 1 ? 'post' : 'posts'}`;
const pontos = (gs: Grupo[], nome: (k: string) => string, extra?: (g: Grupo) => Partial<Ponto>): Ponto[] => {
  const m = MEDIDAS.find(x => x[0] === anM.medida)!;
  return gs.map(g => ({ rotulo: nome(g.rotulo), valor: valor(g), dica: g.posts ? `${escrito(valor(g))} ${m[2]}, ${nPosts(g.posts)}` : 'nenhum post', ...extra?.(g) }));
};
/* a média do período: cada grupo pesa pelos posts que tem */
const media = (gs: Grupo[]): number => { const l = gs.filter(g => g.posts && valor(g) != null), n = l.reduce((a, g) => a + g.posts, 0); return n ? l.reduce((a, g) => a + g.posts * (valor(g) as number), 0) / n : 0; };
/* o melhor grupo: com dois posts ou mais, quando houver algum assim */
const melhorDe = (gs: Grupo[]): Grupo | undefined => { const l = gs.filter(g => g.posts && valor(g) != null && g.rotulo !== 'sem_pilar'), b = l.filter(g => g.posts >= 2); return (b.length ? b : l).sort((x, y) => (valor(y) || 0) - (valor(x) || 0))[0]; };

function resposta(pergunta: string, gs: Grupo[], nome: (k: string) => string): string {
  /* o que veio de fora não tem pilar: fica fora da disputa e da média dela */
  const l = gs.filter(x => x.posts && valor(x) != null && x.rotulo !== 'sem_pilar'), g = melhorDe(l), md = media(l); if (!g) return `<div class="an-resposta"><span>${esc(pergunta)}</span><b>—</b><small>nenhum post</small></div>`;
  const v = valor(g) || 0, dif = md ? Math.round((v - md) / md * 100) : 0, so = l.length === 1;
  return `<div class="an-resposta"><span>${esc(pergunta)}</span><b>${esc(nome(g.rotulo))}</b>
    ${regua(v, Math.max(v, md) * 1.15, { meta: so ? null : md, altura: 16, rotulo: `${nome(g.rotulo)}: ${escrito(v)}${so ? '' : `, a média é ${escrito(md)}`}` })}
    <small><b>${esc(escrito(v))}</b> ${so ? 'sem outro para comparar' : dif > 0 ? `${dif}% acima da média` : dif < 0 ? `${-dif}% abaixo da média` : 'na média'}, ${nPosts(g.posts)}</small></div>`;
}

/* os nove indicadores do período, cada um contra o próprio histórico */
function metasDoPeriodo(): string {
  const m = anM.metas; if (!m) return '';
  /* sem conta conectada, sete não têm número nenhum: ficam as que têm, e o cabeçalho conta as outras */
  const l = m.l.filter(i => i.atual || i.antes.length), fora = m.l.length - l.length; if (!l.length) return '';
  const s = l.map(i => avaliar(i).situacao), boas = s.filter(x => x === 'bom').length, com = s.filter(x => x !== 'sem').length;
  return `<section class="card an-metas"><header class="ig-cab"><h2>Metas${UI.info(`A meta de cada indicador é a mediana dos períodos de ${anM.dias} dias anteriores a este. A linha em cada série é a meta.`, 'Sobre as metas')}</h2>
      <span class="ig-sub">${com ? `<b>${boas} de ${com}</b> na meta` : 'sem histórico para comparar'}${com && com < s.length ? `, ${s.length - com} sem histórico` : ''}${fora ? `, ${fora} sem leitura do Instagram` : ''}</span></header>
    <ul>${l.map(i => linhaDeMeta('an-' + i.medida, i, m.ctx)).join('')}</ul></section>`;
}

function desenhar(): void {
  const d = anM.dados; if (!d) return;
  const el = $('#an-corpo');
  if (!d.posts){ el.innerHTML = metasDoPeriodo() + UI.vazio({ titulo: `Nenhum post com métricas nos últimos ${anM.dias} dias.` }); return; }
  const m = MEDIDAS.find(x => x[0] === anM.medida)!;
  const unidade = anM.medida === 'engajamento' ? '%' : '';
  const ordemDia = [1, 2, 3, 4, 5, 6, 7].map(n => d.por_dia.find(g => Number(g.rotulo) === n) || { rotulo: String(n), posts: 0 } as Grupo);
  const horas = Array.from({ length: 24 }, (_, h) => d.por_hora.find(g => Number(g.rotulo) === h) || { rotulo: String(h).padStart(2, '0'), posts: 0 } as Grupo);
  const hora = (k: string) => Number(k) + 'h';
  const topHoras = [...d.por_hora].filter(g => g.posts && valor(g) != null).sort((a, b) => (valor(b) || 0) - (valor(a) || 0)).slice(0, 4);
  const idade = Object.entries(d.publico?.idade || {}).sort((a, b) => a[0].localeCompare(b[0]));
  const cidades = Object.entries(d.publico?.cidade || {}).sort((a, b) => b[1] - a[1]).slice(0, 8);
  const corPilar = (g: Grupo): Partial<Ponto> => ({ cor: PILARES[g.rotulo]?.[2], nota: nPosts(g.posts) }), nota = (g: Grupo): Partial<Ponto> => ({ nota: nPosts(g.posts) });
  const mxPost = Math.max(1, ...d.melhores.map(p => p.interacoes || 0));
  const pessoas = (l: [string, number][]) => l.map(([k, v]) => ({ rotulo: k, valor: v, dica: fmt(v) + ' seguidores' }));
  el.innerHTML = `${metasDoPeriodo()}
    <section class="card an-respostas" aria-label="O que mais rende">${resposta('Pilar', d.por_pilar, nomePilar)}${resposta('Formato', d.por_formato, nomeFormato)}${resposta('Dia', ordemDia, k => DIAS[Number(k)])}${resposta('Horário', d.por_hora, hora)}</section>
    <div class="an-grade">
      <section class="card"><h2>Por pilar</h2><p class="an-sub">${esc(m[1])}${unidade ? '' : ' em média'}</p>
        ${barras(pontos(d.por_pilar, nomePilar, corPilar), { titulo: 'Por pilar', unidade })}</section>
      <section class="card"><h2>Por formato</h2><p class="an-sub">${esc(m[1])}${unidade ? '' : ' em média'}</p>
        ${barras(pontos(d.por_formato, nomeFormato, g => ({ ...nota(g), cor: `var(--fmt-${formatoDoGrupo(g.rotulo)})` })), { titulo: 'Por formato', unidade })}</section>
      <section class="card menor"><h2>Dia da semana</h2><p class="an-sub">Dia em que o post saiu</p>
        ${colunas(pontos(ordemDia, k => DIAS[Number(k)].slice(0, 3).toLowerCase()), { titulo: 'Dia da semana', altura: 190, rotulosX: 'todos', unidade })}</section>
      <section class="card maior"><h2>Horário</h2><p class="an-sub">Hora em que o post saiu, em Brasília</p>
        <div class="an-hora">${relogio(pontos(horas, hora), { titulo: 'Horário', unidade, tabela: false, meio: melhorDe(d.por_hora) ? 'melhor hora' : '' })}
          <ol>${topHoras.map((g, i) => `<li><b>${esc(hora(g.rotulo))}</b><small>${esc(nPosts(g.posts))}</small><span>${esc(escrito(valor(g)))}</span>${regua(valor(g), valor(topHoras[0]) || 1, { tom: i ? 'gr-fraco' : 'gr-forte', altura: 12 })}</li>`).join('')}</ol></div></section>
      <section class="card toda"><h2>Seguidores novos${rosto('an-novos', anM.metas?.l[0], anM.metas?.ctx)}</h2><p class="an-sub">Por dia</p>
        ${colunas(d.seguidores.map(s => ({ rotulo: s.dia.slice(8, 10) + '/' + s.dia.slice(5, 7), valor: s.novos, dica: fmt(s.novos) + ' novos seguidores' })), { titulo: 'Seguidores novos por dia', altura: 130, rotulosX: 'alguns', vazio: 'A série começa na primeira coleta.' })}</section>
      <section class="card toda"><h2>Público</h2><p class="an-sub">Seguidores da conta</p>
        ${idade.length || cidades.length ? `<div class="an-publico">${idade.length ? `<div><h3>Idade</h3>${colunas(pessoas(idade), { titulo: 'Seguidores por idade', altura: 180, rotulosX: 'todos' })}</div>` : ''}
          ${cidades.length ? `<div><h3>Cidade</h3>${barras(pessoas(cidades), { titulo: 'Seguidores por cidade' })}</div>` : ''}</div>`
        : UI.vazio({ titulo: 'Público só a partir de 100 seguidores.' })}</section>
    </div>
    <section class="card an-melhores"><h2>Melhores posts</h2>
      <ol>${d.melhores.map(p => `<li>${p.miniatura ? `<img src="${esc(p.miniatura)}" alt="" loading="lazy">` : `<span class="an-sem">${ic('imagem')}</span>`}
        <span class="tx"><a href="${esc(p.link || '#/publicados')}" target="_blank" rel="noopener">${esc((p.legenda || 'Sem legenda').slice(0, 90))}</a>
        <small>${esc(p.publicado_em ? fmtD(p.publicado_em) : '')}${p.pilar ? ', ' + esc(nomePilar(p.pilar)) : ''}</small></span>
        <span class="num"><span><b>${esc(fmt(p.interacoes))}</b> interações, ${esc(fmt(p.alcance))} de alcance</span>${regua(p.interacoes, mxPost, { tom: p.interacoes === mxPost ? 'gr-forte' : 'gr-fraco' })}</span></li>`).join('')}</ol></section>`;
}

export function anDias(n: number): void { anM.dias = n; telaAnalytics(); }
export function anMedida(k: string): void { anM.medida = k as keyof Grupo; filtros(); desenhar(); }
export function anCsv(): void {
  const d = anM.dados; if (!d) return;
  const linhas: (string | number | null)[][] = [['recorte', 'grupo', 'posts', 'alcance_medio', 'interacoes_medias', 'salvos_medios', 'compartilhamentos_medios', 'taxa_engajamento']];
  for (const [rec, gs, nome] of [['pilar', d.por_pilar, nomePilar], ['formato', d.por_formato, nomeFormato], ['dia', d.por_dia, (k: string) => DIAS[Number(k)]], ['hora', d.por_hora, (k: string) => k + 'h']] as [string, Grupo[], (k: string) => string][])
    for (const g of gs) linhas.push([rec, nome(g.rotulo), g.posts, g.alcance_medio, g.interacoes_medias, g.salvos_medios, g.compartilhamentos_medios, g.engajamento == null ? null : String(g.engajamento).replace('.', ',')]);
  const cel = (v: unknown) => { const s = v == null ? '' : String(v); return /[;"\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  const blob = new Blob(['﻿' + linhas.map(r => r.map(cel).join(';')).join('\r\n')], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
  a.download = `instagram-analytics-${anM.dias}-dias.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
Object.assign(window, { anDias, anMedida, anCsv });
