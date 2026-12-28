/* ============================================================
   PUBLICADOS (#/publicados) · os posts da conta, com as métricas
   Todos os posts que a Meta devolve, também os feitos fora do Studio:
   a miniatura, a data, o alcance, as interações, os salvos e os
   compartilhamentos da última coleta, e, quando veio do Studio, o
   código, o pilar e o formato. Filtra por tipo, pilar e origem,
   ordena por qualquer métrica e exporta em CSV. No alto, um traço por
   post, do mais antigo ao mais novo; em cada cartão, a métrica contra a
   maior da lista. Um post sem
   publicação pode ser vinculado a uma (a gestão).
   ============================================================ */
import { $, esc, ic, fmtD, toast, abreModal, fechaModal } from '../nucleo/soma.js';
import { PILARES } from '../nucleo/vocabulario';
import { sb } from '../nucleo/estado';
import { podeGerirStudio } from '../nucleo/casca';
import { lerPublicados, vincular, ErroStudio, type Post } from '../instagram/api';
import { formatoDe, nomeDoFormato, marca, legenda } from '../instagram/formatos';
import { colunas, regua, fmt, fmtPct } from '../graficos/graficos';

const pubM = { posts: [] as Post[], tipo: '', pilar: '', origem: '', ordem: 'data', vista: 'grade' as 'grade' | 'tabela' };
const TIPOS: [string, string][] = [['', 'Todos'], ['FEED', 'Feed'], ['REELS', 'Reels'], ['STORY', 'Stories']];
const ORDENS: [string, string][] = [['data', 'Mais novos'], ['alcance', 'Alcance'], ['interacoes', 'Interações'], ['salvos', 'Salvos'], ['compartilhamentos', 'Compartilhamentos']];
const taxa = (p: Post) => p.alcance && p.interacoes != null ? p.interacoes / p.alcance * 100 : null;
const rotTipo = (p: Post) => nomeDoFormato(formatoDe(p));

export async function telaPublicados(): Promise<void> {
  $('#main').innerHTML = UI.cab({ titulo: 'Publicados', info: 'As métricas são da última coleta. Em cada post, a régua compara com o maior da lista.',
    acoes: [`<button class="btn ghost" onclick="pubCsv()">${UI.ic('baixar')} Baixar CSV</button>`] })
    + `<div id="pub-filtros"></div><div id="pub-lista">${UI.esqueleto(6)}</div>`;
  try { pubM.posts = (await lerPublicados(200)).posts || []; }
  catch (e){ $('#pub-lista').innerHTML = UI.nota((e as ErroStudio).status === 'sem_migracao' ? 'atencao' : 'erro', `<p>${esc((e as Error).message)}</p>`); return; }
  desenhar();
}

function filtrados(): Post[] {
  const l = pubM.posts.filter(p => (!pubM.tipo || (p.produto || 'FEED') === pubM.tipo)
    && (!pubM.pilar || (pubM.pilar === 'sem' ? !p.pilar : p.pilar === pubM.pilar))
    && (!pubM.origem || (pubM.origem === 'studio' ? !!p.codigo : !p.codigo)));
  const k = pubM.ordem as keyof Post;
  return pubM.ordem === 'data' ? l : [...l].sort((a, b) => (Number(b[k] ?? -1)) - (Number(a[k] ?? -1)));
}

function desenhar(): void {
  const seg = (nome: string, ops: [string, string][], atual: string) => `<div class="seg" role="radiogroup" aria-label="${esc(nome)}">${ops.map(([k, l]) =>
    `<button type="button" role="radio" aria-checked="${k === atual}" class="${k === atual ? 'on' : ''}" onclick="pubFiltro('${nome}','${k}')">${esc(l)}</button>`).join('')}</div>`;
  const pilares = Object.entries(PILARES);
  $('#pub-filtros').innerHTML = `<div class="dt-ferr">
    ${seg('tipo', TIPOS, pubM.tipo)}
    ${seg('origem', [['', 'Todos'], ['studio', 'Do Studio'], ['fora', 'De fora']], pubM.origem)}
    <div class="fld"><label for="pub-pilar">Pilar</label><select id="pub-pilar" onchange="pubFiltro('pilar', this.value)">
      <option value="">Todos</option>${pilares.map(([k, [l]]) => `<option value="${k}"${pubM.pilar === k ? ' selected' : ''}>${esc(l)}</option>`).join('')}
      <option value="sem"${pubM.pilar === 'sem' ? ' selected' : ''}>Sem pilar</option></select></div>
    <div class="fld"><label for="pub-ordem">Ordenar por</label><select id="pub-ordem" onchange="pubFiltro('ordem', this.value)">
      ${ORDENS.map(([k, l]) => `<option value="${k}"${pubM.ordem === k ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select></div>
    ${seg('vista', [['grade', 'Grade'], ['tabela', 'Tabela']], pubM.vista)}
  </div>`;
  const l = filtrados();
  const el = $('#pub-lista');
  if (!pubM.posts.length){ el.innerHTML = UI.vazio({ titulo: 'Nenhum post coletado.', acaoHtml: '<a class="btn ghost" href="#/config/integracoes">Integrações</a>' }); return; }
  if (!l.length){ el.innerHTML = UI.vazio({ titulo: 'Nenhum post com esses filtros.' }); return; }
  const mx = maiores(l);
  el.innerHTML = linhaDoTempo(l) + (pubM.vista === 'tabela' ? tabela(l, mx) : `<div class="pub-grade">${l.map(p => cartao(p, mx)).join('')}</div>`);
}

const METRICAS: ['alcance' | 'interacoes' | 'salvos' | 'compartilhamentos', string][] = [['alcance', 'Alcance'], ['interacoes', 'Interações'], ['salvos', 'Salvos'], ['compartilhamentos', 'Compart.']];
type Maiores = Record<string, number>;
const maiores = (l: Post[]): Maiores => Object.fromEntries(METRICAS.map(([k]) => [k, Math.max(1, ...l.map(p => p[k] || 0))]));
const medida = (p: Post, k: typeof METRICAS[number][0], mx: Maiores) => p[k] == null ? '' : regua(p[k], mx[k], { tom: p[k] === mx[k] ? 'gr-forte' : 'gr-fraco', altura: 10 });

/* um traço (ou uma coluna) por post, no tempo; clicar leva ao cartão */
function linhaDoTempo(l: Post[]): string {
  const k = (pubM.ordem === 'data' ? 'alcance' : pubM.ordem) as typeof METRICAS[number][0], nome = ORDENS.find(o => o[0] === k)![1];
  const t = l.filter(p => p.publicado_em).sort((a, b) => a.publicado_em!.localeCompare(b.publicado_em!));
  return `<section class="card pub-linha" data-ids="${esc(t.map(p => p.media_id).join(' '))}"><header class="ig-cab"><h2>${esc(nome)} por post</h2><span class="dt-total" aria-live="polite"><b>${l.length}</b> ${l.length === 1 ? 'post' : 'posts'}</span></header>
    ${colunas(t.map(p => ({ rotulo: fmtD(p.publicado_em!).slice(0, 5), valor: p[k] ?? null, dica: `${fmt(p[k])}, ${rotTipo(p).toLowerCase()}, ${(p.titulo_studio || p.legenda || 'Sem legenda').slice(0, 60)}` })), { titulo: `${nome} por post`, altura: 84, tabela: false, rotulosX: t.length > 10 ? 'alguns' : 'todos', marcas: t.map(p => `fmt fmt-${formatoDe(p)}`), legenda: legenda(t.map(formatoDe)) })}</section>`;
}
function irAoPost(alvo: Element | null): void {
  const ids = (alvo?.closest('.pub-linha') as HTMLElement | null)?.dataset.ids?.split(' '), id = ids?.[Number((alvo as HTMLElement).dataset.i)];
  const c = id && document.querySelector<HTMLElement>(`[data-post="${CSS.escape(id)}"]`); if (!c) return;
  document.querySelectorAll('.achado').forEach(x => x.classList.remove('achado')); c.classList.add('achado');
  c.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' });
}
document.addEventListener('click', e => { const m = (e.target as Element).closest?.('.pub-linha .gr-m'); if (m) irAoPost(m); });
document.addEventListener('keydown', e => { const m = (e.target as Element).closest?.('.pub-linha .gr-m'); if (m && e.key === 'Enter') irAoPost(m); });

function cartao(p: Post, mx: Maiores): string {
  const pil = p.pilar ? PILARES[p.pilar] : null;
  const img = p.miniatura || p.media_url;
  return `<article class="card pub-card" data-post="${esc(p.media_id)}">
    <a class="pub-img${p.produto === 'STORY' ? ' story' : ''}" href="${esc(p.link || '#/publicados')}" target="_blank" rel="noopener" title="Abrir no Instagram">
      ${img ? `<img src="${esc(img)}" alt="" loading="lazy">` : `<span>${ic('imagem')}</span>`}<span class="pub-tipo">${marca(formatoDe(p))}${esc(rotTipo(p))}</span></a>
    <div class="pub-corpo">
      <p class="pub-data"><span>${esc(p.publicado_em ? fmtD(p.publicado_em) : '')}</span>${p.codigo ? `<a class="cab-cod" href="#/${esc(p.codigo)}">${esc(p.codigo)}</a>` : ''}${pil ? `<span class="pub-pilar" style="--c:${pil[2]}">${esc(pil[0])}</span>` : ''}</p>
      <p class="pub-leg">${esc((p.titulo_studio || p.legenda || 'Sem legenda').slice(0, 110))}</p>
      <dl class="pub-med">${METRICAS.map(([k, n]) => `<div><dt${k === 'compartilhamentos' ? ' title="Compartilhamentos"' : ''}>${n}</dt><dd>${esc(fmt(p[k]))}</dd>${medida(p, k, mx)}</div>`).join('')}</dl>
      ${!p.codigo && podeGerirStudio() && p.produto !== 'STORY' ? `<button class="btn ghost mini" onclick="pubVincular('${esc(p.media_id)}')">${ic('link')} Vincular</button>` : ''}
    </div></article>`;
}

function tabela(l: Post[], mx: Maiores): string {
  return `<div class="card pub-tabela" tabindex="0"><table><thead><tr><th scope="col">Data</th><th scope="col">Post</th><th scope="col">Tipo</th><th scope="col">Pilar</th>
    <th scope="col" class="num">Alcance</th><th scope="col" class="num">Interações</th><th scope="col" class="num">Taxa</th>
    <th scope="col" class="num">Salvos</th><th scope="col" class="num">Compartilh.</th></tr></thead>
    <tbody>${l.map(p => `<tr data-post="${esc(p.media_id)}"><td>${esc(p.publicado_em ? fmtD(p.publicado_em) : '')}</td>
      <td>${p.codigo ? `<a class="cab-cod" href="#/${esc(p.codigo)}">${esc(p.codigo)}</a> ` : ''}${p.link ? `<a href="${esc(p.link)}" target="_blank" rel="noopener">${esc((p.titulo_studio || p.legenda || 'Sem legenda').slice(0, 60))}</a>` : esc((p.legenda || '').slice(0, 60))}</td>
      <td><span class="fmt-nome">${marca(formatoDe(p))}${esc(rotTipo(p))}</span></td><td>${esc(p.pilar ? PILARES[p.pilar]?.[0] || p.pilar : '—')}</td>
      <td class="num">${esc(fmt(p.alcance))}${medida(p, 'alcance', mx)}</td><td class="num">${esc(fmt(p.interacoes))}${medida(p, 'interacoes', mx)}</td><td class="num">${esc(fmtPct(taxa(p)))}</td>
      <td class="num">${esc(fmt(p.salvos))}${medida(p, 'salvos', mx)}</td><td class="num">${esc(fmt(p.compartilhamentos))}${medida(p, 'compartilhamentos', mx)}</td></tr>`).join('')}</tbody></table></div>`;
}

export function pubFiltro(k: string, v: string): void {
  if (k === 'tipo') pubM.tipo = v; else if (k === 'pilar') pubM.pilar = v; else if (k === 'origem') pubM.origem = v;
  else if (k === 'ordem') pubM.ordem = v; else if (k === 'vista') pubM.vista = v === 'tabela' ? 'tabela' : 'grade';
  desenhar();
}

/* o CSV: separado por ponto e vírgula, com BOM (o Excel em português abre certo) */
export function pubCsv(): void {
  const l = filtrados();
  const cel = (v: unknown) => { const s = v == null ? '' : String(v); return /[;"\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  const linhas = [['data', 'codigo', 'tipo', 'pilar', 'formato', 'alcance', 'visualizacoes', 'interacoes', 'taxa_engajamento', 'salvos', 'compartilhamentos', 'curtidas', 'comentarios', 'link', 'legenda'],
    ...l.map(p => [p.publicado_em?.slice(0, 10), p.codigo, rotTipo(p), p.pilar, p.formato, p.alcance, p.visualizacoes, p.interacoes,
      taxa(p)?.toFixed(2).replace('.', ','), p.salvos, p.compartilhamentos, p.curtidas_ult, p.comentarios_ult, p.link, (p.legenda || '').replace(/\s+/g, ' ')])];
  const blob = new Blob(['﻿' + linhas.map(r => r.map(cel).join(';')).join('\r\n')], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
  a.download = `instagram-publicados-${new Date().toISOString().slice(0, 10)}.csv`; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

export async function pubVincular(media: string): Promise<void> {
  const { data } = await sb.from('studio_publicacoes').select('id,codigo,titulo,status,data_publicacao').neq('status', 'arquivada').order('numero', { ascending: false }).limit(80);
  const p = pubM.posts.find(x => x.media_id === media);
  abreModal(`<h3>Vincular a uma publicação</h3>
    <p class="small muted">${esc((p?.legenda || '').slice(0, 140))}</p>
    <div class="fld"><label for="pv-pub">Publicação do Studio</label><select id="pv-pub">
      ${(data || []).map((x: { id: string; codigo: string; titulo: string }) => `<option value="${esc(x.id)}">${esc(x.codigo)}, ${esc(x.titulo)}</option>`).join('')}</select></div>
    <p class="mini muted">A publicação ganha o link do post, e as métricas dele passam a contar para o pilar e o formato dela.</p>
    <div class="acts" style="justify-content:flex-end"><button class="btn ghost" onclick="fechaModal()">Cancelar</button>
      <button class="btn solid" onclick="pubVincularOk('${esc(media)}')">Vincular</button></div>`);
}
export async function pubVincularOk(media: string): Promise<void> {
  const id = ($('#pv-pub') as HTMLSelectElement).value;
  try { await vincular(media, id); fechaModal(); toast('Post vinculado.'); await telaPublicados(); }
  catch (e){ toast((e as Error).message, true); }
}
Object.assign(window, { pubFiltro, pubCsv, pubVincular, pubVincularOk });
