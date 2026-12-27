/* ============================================================
   PRÉVIA DO FEED (#/feed) · a grade do perfil, antes de publicar
   As três colunas do perfil do Instagram, no recorte 3:4 que ele usa
   na grade: em cima, o que está programado (do mais distante ao mais
   próximo, como vai ficar), e depois o que já saiu. Stories e Reels
   que não vão para o feed ficam de fora. Ao lado, o equilíbrio: quantos
   posts de cada pilar (um traço por post) e a ordem deles na grade.
   ============================================================ */
import { $, esc, ic } from '../nucleo/soma.js';
import { PILARES, rotuloStatus } from '../nucleo/vocabulario';
import { sb } from '../nucleo/estado';
import { lerPublicados, type Post } from '../instagram/api';
import { barras } from '../graficos/graficos';

interface Pub { id: string; codigo: string; titulo: string; status: string; data_publicacao: string | null; redes: string[] | null;
  formato: string | null; pilar: string | null; imagens: { caminho: string }[] | null }
const feedM = { todos: true };

export async function telaFeed(): Promise<void> {
  $('#main').innerHTML = UI.cab({ titulo: 'Prévia do feed', info: 'O que está programado fica em cima, com a data. O que já saiu, embaixo.',
    acoes: [`<div class="seg" role="radiogroup" aria-label="O que entra">
      <button type="button" role="radio" aria-checked="${feedM.todos}" class="${feedM.todos ? 'on' : ''}" onclick="feedTodos(true)">Tudo com data</button>
      <button type="button" role="radio" aria-checked="${!feedM.todos}" class="${!feedM.todos ? 'on' : ''}" onclick="feedTodos(false)">Só o aprovado</button></div>`] })
    + `<div id="feed-corpo">${UI.esqueleto(6)}</div>`;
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
  if (!prog.length && !saiu.length){ el.innerHTML = UI.vazio({ titulo: 'Nada programado e nenhum post coletado.' }); return; }
  const pil = (k: string | null) => k ? PILARES[k] : null;
  /* a ordem da grade, com o pilar de cada um */
  const ordem = [...prog.map(p => ({ id: p.id, pilar: p.pilar, foi: false, nome: p.titulo })), ...saiu.map(p => ({ id: p.media_id, pilar: p.pilar || null, foi: true, nome: p.titulo_studio || p.legenda || 'Sem legenda' }))];
  const porPilar = Object.entries(PILARES).map(([k, [nome, , cor]]) => ({ rotulo: nome, cor, valor: ordem.filter(x => x.pilar === k).length })).map(x => ({ ...x, dica: `${x.valor} ${x.valor === 1 ? 'post' : 'posts'}` }));
  const sem = ordem.filter(x => !x.pilar).length;
  el.innerHTML = `<div class="feed-perfil">
    <div class="feed-grade">
      ${prog.map(p => { const u = urls[p.imagens?.[0]?.caminho || ''], pl = pil(p.pilar);
        return `<a class="feed-it prog st-${esc(p.status)}" data-post="${esc(p.id)}" href="#/${esc(p.codigo)}" title="${esc(p.titulo)}">
          ${u ? `<img src="${esc(u)}" alt="">` : `<span class="feed-sem">${ic('imagem')}<span>${esc(p.titulo)}</span></span>`}
          <span class="feed-rot"><b>${esc(new Date(p.data_publicacao as string).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }))}</b>
            ${esc(rotuloStatus(p.status))}</span>
          ${pl ? `<span class="feed-pil" style="--c:${pl[2]}" title="${esc(pl[0])}"></span>` : ''}</a>`; }).join('')}
      ${saiu.map(p => `<a class="feed-it" data-post="${esc(p.media_id)}" href="${esc(p.link || '#/publicados')}" target="_blank" rel="noopener" title="${esc((p.legenda || '').slice(0, 80))}">
          ${p.miniatura || p.media_url ? `<img src="${esc(p.miniatura || p.media_url || '')}" alt="" loading="lazy">` : `<span class="feed-sem">${ic('imagem')}</span>`}
          ${p.produto === 'REELS' ? `<span class="feed-tipo">${ic('play')}</span>` : p.tipo === 'CAROUSEL_ALBUM' ? `<span class="feed-tipo">${ic('camadas')}</span>` : ''}</a>`).join('')}
    </div>
    <aside class="feed-lado">
      <section class="card"><h2>Pilares</h2>${barras(porPilar, { titulo: 'Posts por pilar', unidades: true })}
        ${sem ? `<p class="feed-nota">${sem} sem pilar</p>` : ''}</section>
      <section class="card"><h2>Ordem na grade</h2>
        <ol class="feed-ordem" style="--col:${ordem.length > 24 ? 24 : Math.max(12, ordem.length)}">${ordem.map(x => `<li class="${x.foi ? 'foi' : ''}${pil(x.pilar) ? '' : ' sem'}"><a href="#/feed" data-ir="${esc(x.id)}" class="gr-m"${pil(x.pilar) ? ` style="--dado:${pil(x.pilar)![2]}"` : ''}
          data-val="${esc(x.nome.slice(0, 60))}" data-rot="${esc((pil(x.pilar)?.[0] || 'Sem pilar') + (x.foi ? ', publicado' : ', programado'))}" aria-label="${esc(`${x.nome.slice(0, 60)}, ${pil(x.pilar)?.[0] || 'sem pilar'}`)}"></a></li>`).join('')}</ol>
        <p class="feed-nota">${prog.length} programados e ${saiu.length} publicados</p></section></aside></div>`;
}
/* o traço da ordem leva à peça na grade */
document.addEventListener('click', e => {
  const a = (e.target as Element).closest?.('.feed-ordem [data-ir]') as HTMLElement | null; if (!a) return;
  e.preventDefault(); document.querySelectorAll('.achado').forEach(x => x.classList.remove('achado'));
  const c = document.querySelector<HTMLElement>(`.feed-it[data-post="${CSS.escape(a.dataset.ir || '')}"]`);
  c?.classList.add('achado'); c?.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' });
});
export function feedTodos(v: boolean): void { feedM.todos = v; telaFeed(); }
Object.assign(window, { feedTodos });
