/* ============================================================
   ANALYTICS (#/analytics) · o que funciona
   Pelo que só o Studio sabe de cada post (o pilar e o formato) e pelo
   relógio (o dia da semana e o horário, em Brasília). As médias são
   das últimas métricas de cada post do período; a taxa de engajamento
   é interações sobre alcance. Abaixo, os seguidores novos por dia, o
   público e os melhores posts. Cada gráfico tem a tabela (Ver os
   números), e tudo sai em CSV.
   ============================================================ */
import { $, esc, cabecalho, ic, fmtD } from '../nucleo/soma.js';
import { PILARES, FORMATOS } from '../nucleo/vocabulario';
import { lerAnalytics, ErroStudio, type Analytics, type Grupo } from '../instagram/api';
import { barras, colunas, fmt, fmtPct, type Ponto } from '../graficos/graficos';

const anM = { dias: 90, medida: 'interacoes_medias' as keyof Grupo, dados: null as Analytics | null };
const MEDIDAS: [keyof Grupo, string, string][] = [['interacoes_medias', 'Interações', 'interações em média'], ['alcance_medio', 'Alcance', 'de alcance em média'],
  ['salvos_medios', 'Salvos', 'salvos em média'], ['compartilhamentos_medios', 'Compartilhamentos', 'compartilhamentos em média'], ['engajamento', 'Taxa de engajamento', 'de engajamento']];
const DIAS = ['', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado', 'Domingo'];
const nomePilar = (k: string) => k === 'sem_pilar' ? 'Sem pilar (de fora)' : PILARES[k]?.[0] || k;
const nomeFormato = (k: string) => FORMATOS[k] || ({ feed_image: 'Imagem (de fora)', feed_carousel_album: 'Carrossel (de fora)', reels_video: 'Reels (de fora)', feed_video: 'Vídeo (de fora)' } as Record<string, string>)[k] || k;

export async function telaAnalytics(): Promise<void> {
  $('#main').innerHTML = cabecalho({ espaco: 'Studio', titulo: 'Analytics',
    lead: 'O que funciona na conta: por pilar, por formato, pelo dia e pelo horário. As médias são das últimas métricas de cada post do período.',
    acoes: [`<button class="btn ghost" onclick="anCsv()">${ic('down')} Baixar CSV</button>`] })
    + `<div id="an-filtros"></div><div id="an-corpo"><div class="carregando"><span class="spin"></span> Carregando…</div></div>`;
  filtros();
  try { anM.dados = await lerAnalytics(anM.dias); }
  catch (e){ $('#an-corpo').innerHTML = `<div class="aviso-box ${(e as ErroStudio).status === 'sem_migracao' ? 'warn' : 'err'}">${esc((e as Error).message)}</div>`; return; }
  desenhar();
}

function filtros(): void {
  $('#an-filtros').innerHTML = `<div class="ferramentas">
    <div class="seg" role="radiogroup" aria-label="Período">${[30, 90, 180, 365].map(n =>
      `<button type="button" role="radio" aria-checked="${n === anM.dias}" class="${n === anM.dias ? 'on' : ''}" onclick="anDias(${n})">${n === 365 ? '1 ano' : n + ' dias'}</button>`).join('')}</div>
    <div class="fld"><label for="an-medida">Comparar por</label><select id="an-medida" onchange="anMedida(this.value)">
      ${MEDIDAS.map(([k, l]) => `<option value="${k}"${k === anM.medida ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select></div></div>`;
}

const pontos = (gs: Grupo[], nome: (k: string) => string): Ponto[] => {
  const m = MEDIDAS.find(x => x[0] === anM.medida)!;
  return gs.map(g => ({ rotulo: nome(g.rotulo), valor: g[anM.medida] as number | null,
    dica: (anM.medida === 'engajamento' ? fmtPct(g.engajamento) : fmt(g[anM.medida] as number | null)) + ' ' + m[2] + `, ${g.posts} ${g.posts === 1 ? 'post' : 'posts'}` }));
};

function desenhar(): void {
  const d = anM.dados; if (!d) return;
  const el = $('#an-corpo');
  if (!d.posts){ el.innerHTML = `<div class="vazio"><p>Nenhum post com métricas nos últimos ${anM.dias} dias. O analytics começa depois da primeira coleta.</p></div>`; return; }
  const m = MEDIDAS.find(x => x[0] === anM.medida)!;
  const unidade = anM.medida === 'engajamento' ? '%' : '';
  const ordemDia = [1, 2, 3, 4, 5, 6, 7].map(n => d.por_dia.find(g => Number(g.rotulo) === n) || { rotulo: String(n), posts: 0 } as Grupo);
  const horas = Array.from({ length: 24 }, (_, h) => d.por_hora.find(g => Number(g.rotulo) === h) || { rotulo: String(h).padStart(2, '0'), posts: 0 } as Grupo);
  const melhorPilar = [...d.por_pilar].filter(g => g.rotulo !== 'sem_pilar' && g.posts >= 2).sort((a, b) => Number(b[anM.medida] ?? 0) - Number(a[anM.medida] ?? 0))[0];
  const idade = Object.entries(d.publico?.idade || {}).sort((a, b) => a[0].localeCompare(b[0]));
  const cidades = Object.entries(d.publico?.cidade || {}).sort((a, b) => b[1] - a[1]).slice(0, 8);
  el.innerHTML = `
    <p class="small muted">${d.posts} posts desde ${esc(fmtD(d.desde))}.${melhorPilar ? ` O pilar que mais rende em ${esc(m[1].toLowerCase())}: <b>${esc(nomePilar(melhorPilar.rotulo))}</b>.` : ''}</p>
    <div class="an-grade">
      <section class="card"><h3>Por pilar</h3><p class="small muted">${esc(m[1])}, ${esc(m[2])}</p>
        ${barras(pontos(d.por_pilar, nomePilar), { titulo: 'Por pilar', unidade })}</section>
      <section class="card"><h3>Por formato</h3><p class="small muted">${esc(m[1])}, ${esc(m[2])}</p>
        ${barras(pontos(d.por_formato, nomeFormato), { titulo: 'Por formato', unidade })}</section>
      <section class="card"><h3>Pelo dia da semana</h3><p class="small muted">${esc(m[1])} dos posts publicados em cada dia</p>
        ${colunas(pontos(ordemDia, k => DIAS[Number(k)].slice(0, 3)), { titulo: 'Pelo dia da semana', rotulosX: 'todos', unidade })}</section>
      <section class="card"><h3>Pelo horário</h3><p class="small muted">${esc(m[1])} pela hora da publicação, em Brasília</p>
        ${colunas(pontos(horas, k => k + 'h'), { titulo: 'Pelo horário', rotulosX: 'alguns', unidade })}</section>
      <section class="card"><h3>Seguidores novos</h3><p class="small muted">Por dia</p>
        ${colunas(d.seguidores.map(s => ({ rotulo: s.dia.slice(8, 10) + '/' + s.dia.slice(5, 7), valor: s.novos, dica: fmt(s.novos) + ' novos seguidores' })), { titulo: 'Seguidores novos por dia', rotulosX: 'alguns', vazio: 'Ainda sem a série de seguidores.' })}</section>
      <section class="card"><h3>O público</h3>
        ${idade.length ? `<p class="small muted">Os seguidores, por idade</p>${barras(idade.map(([k, v]) => ({ rotulo: k, valor: v, dica: fmt(v) + ' seguidores' })), { titulo: 'Seguidores por idade' })}` : ''}
        ${cidades.length ? `<p class="small muted" style="margin-top:12px">As cidades com mais seguidores</p>${barras(cidades.map(([k, v]) => ({ rotulo: k, valor: v, dica: fmt(v) + ' seguidores' })), { titulo: 'Seguidores por cidade' })}` : ''}
        ${!idade.length && !cidades.length ? '<p class="small muted">A Meta só mostra o público de contas com 100 seguidores ou mais, e ele chega na primeira coleta de segunda-feira.</p>' : ''}</section>
    </div>
    <section class="card an-melhores"><h3>Os melhores posts do período</h3><p class="small muted">Pelas interações</p>
      <ol>${d.melhores.map(p => `<li>${p.miniatura ? `<img src="${esc(p.miniatura)}" alt="" loading="lazy">` : `<span class="an-sem">${ic('imagem')}</span>`}
        <span class="tx"><a href="${esc(p.link || '#/publicados')}" target="_blank" rel="noopener">${esc((p.legenda || 'Sem legenda').slice(0, 90))}</a>
        <span class="small muted">${esc(p.publicado_em ? fmtD(p.publicado_em) : '')}${p.pilar ? ', ' + esc(nomePilar(p.pilar)) : ''}</span></span>
        <span class="num"><b>${esc(fmt(p.interacoes))}</b> interações<br><span class="small muted">${esc(fmt(p.alcance))} de alcance</span></span></li>`).join('')}</ol></section>`;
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
