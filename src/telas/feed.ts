/* ============================================================
   PRÉVIA DO FEED (#/feed) · a grade do perfil, antes de publicar
   As três colunas do perfil do Instagram, no recorte 3:4 que ele usa
   na grade: em cima, o que está programado (do mais distante ao mais
   próximo, como vai ficar), e depois o que já saiu. Stories e Reels
   que não vão para o feed ficam de fora. Serve para ver se o mês está
   equilibrado: as cores, os pilares, a sequência.
   ============================================================ */
import { $, esc, cabecalho, ic } from '../nucleo/soma.js';
import { PILARES, rotuloStatus } from '../nucleo/vocabulario';
import { sb } from '../nucleo/estado';
import { lerPublicados, type Post } from '../instagram/api';

interface Pub { id: string; codigo: string; titulo: string; status: string; data_publicacao: string | null; redes: string[] | null;
  formato: string | null; pilar: string | null; imagens: { caminho: string }[] | null }
const feedM = { todos: true };

export async function telaFeed(): Promise<void> {
  $('#main').innerHTML = cabecalho({ espaco: 'Studio', titulo: 'Prévia do feed',
    lead: 'A grade do perfil como vai ficar: o que está programado em cima, o que já saiu embaixo.',
    acoes: [`<div class="seg" role="radiogroup" aria-label="O que entra">
      <button type="button" role="radio" aria-checked="${feedM.todos}" class="${feedM.todos ? 'on' : ''}" onclick="feedTodos(true)">Tudo com data</button>
      <button type="button" role="radio" aria-checked="${!feedM.todos}" class="${!feedM.todos ? 'on' : ''}" onclick="feedTodos(false)">Só o aprovado</button></div>`] })
    + `<div id="feed-corpo"><div class="carregando"><span class="spin"></span> Carregando…</div></div>`;
  const [pubs, posts] = await Promise.all([
    Promise.resolve(sb.from('studio_publicacoes').select('id,codigo,titulo,status,data_publicacao,redes,formato,pilar,imagens')
      .in('status', ['producao', 'aprovacao', 'pronta']).order('data_publicacao', { ascending: false })).then(r => (r.data || []) as Pub[], () => [] as Pub[]),
    lerPublicados(60).then(r => r.posts, () => [] as Post[])
  ]);
  const agora = Date.now();
  const prog = pubs.filter(p => p.data_publicacao && new Date(p.data_publicacao).getTime() > agora - 3600e3
    && (p.redes || []).includes('instagram') && !['stories'].includes(p.formato || '') && (feedM.todos || p.status === 'pronta'));
  const caminhos = prog.map(p => p.imagens?.[0]?.caminho).filter(Boolean) as string[];
  const urls: Record<string, string> = {};
  if (caminhos.length){
    const { data } = await sb.storage.from('studio').createSignedUrls(caminhos, 3600);
    (data || []).forEach((x: { path: string | null; signedUrl: string }) => { if (x.path) urls[x.path] = x.signedUrl; });
  }
  const saiu = posts.filter(p => p.produto !== 'STORY');
  const el = $('#feed-corpo');
  if (!prog.length && !saiu.length){ el.innerHTML = '<div class="vazio"><p>Nada programado para o Instagram e nenhum post coletado ainda.</p></div>'; return; }
  const pil = (k: string | null) => k ? PILARES[k] : null;
  el.innerHTML = `<div class="feed-perfil">
    <div class="feed-grade">
      ${prog.map(p => { const u = urls[p.imagens?.[0]?.caminho || ''], pl = pil(p.pilar);
        return `<a class="feed-it prog st-${esc(p.status)}" href="#/${esc(p.codigo)}" title="${esc(p.titulo)}">
          ${u ? `<img src="${esc(u)}" alt="">` : `<span class="feed-sem">${ic('imagem')}<span>${esc(p.titulo)}</span></span>`}
          <span class="feed-rot"><b>${esc(new Date(p.data_publicacao as string).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }))}</b>
            ${esc(rotuloStatus(p.status))}</span>
          ${pl ? `<span class="feed-pil" style="--c:${pl[2]}" title="${esc(pl[0])}"></span>` : ''}</a>`; }).join('')}
      ${saiu.map(p => `<a class="feed-it" href="${esc(p.link || '#/publicados')}" target="_blank" rel="noopener" title="${esc((p.legenda || '').slice(0, 80))}">
          ${p.miniatura || p.media_url ? `<img src="${esc(p.miniatura || p.media_url || '')}" alt="" loading="lazy">` : `<span class="feed-sem">${ic('imagem')}</span>`}
          ${p.produto === 'REELS' ? `<span class="feed-tipo">${ic('play')}</span>` : p.tipo === 'CAROUSEL_ALBUM' ? `<span class="feed-tipo">${ic('camadas')}</span>` : ''}</a>`).join('')}
    </div>
    <p class="small muted feed-nota">${prog.length} programados (com a data e o status) e ${saiu.length} publicados. O ponto colorido é o pilar.</p></div>`;
}
export function feedTodos(v: boolean): void { feedM.todos = v; telaFeed(); }
Object.assign(window, { feedTodos });
