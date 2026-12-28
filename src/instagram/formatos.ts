/* ============================================================
   O FORMATO DE CADA POST · o nome e a cor, iguais em toda tela
   Um traço na cor do formato vai junto do post, sempre com o nome por
   perto: azul é imagem, amarelo é carrossel, rosa é reels, lilás é
   stories. As cores estão em src/estilos/graficos.css (--fmt-*) e se
   distinguem entre si e do verde das barrinhas também para quem não vê
   todas as cores. Vídeo no feed e o que não é do Instagram ficam neutros.
   ============================================================ */
export type Formato = 'imagem' | 'carrossel' | 'reels' | 'stories' | 'video' | 'outro';
export const FORMATOS_IG: [Formato, string, string][] = [['imagem', 'Imagem', 'Imagem'], ['carrossel', 'Carrossel', 'Carrossel'], ['reels', 'Reels', 'Reels'], ['stories', 'Stories', 'Story'], ['video', 'Vídeo', 'Vídeo'], ['outro', 'Outro', 'Outro']];

/** o que a Meta diz (produto e tipo) vale mais que o formato planejado no Studio */
export function formatoDe(p: { produto?: string | null; tipo?: string | null; formato?: string | null }): Formato {
  if (p.produto === 'STORY') return 'stories';
  if (p.produto === 'REELS') return 'reels';
  if (p.tipo) return p.tipo === 'CAROUSEL_ALBUM' ? 'carrossel' : p.tipo === 'VIDEO' ? 'video' : 'imagem';
  return p.formato === 'imagem' || p.formato === 'carrossel' || p.formato === 'reels' || p.formato === 'stories' || p.formato === 'video' ? p.formato : 'outro';
}
/** a chave de um grupo do analytics: o formato do Studio ou, no que veio de fora, produto_tipo */
export function formatoDoGrupo(k: string): Formato {
  const [produto, ...tipo] = k.toUpperCase().split('_');
  return ['FEED', 'REELS', 'STORY'].includes(produto) ? formatoDe({ produto, tipo: tipo.join('_') || null }) : formatoDe({ formato: k });
}
export const nomeDoFormato = (f: Formato, varios = false): string => FORMATOS_IG.find(x => x[0] === f)![varios ? 1 : 2];
/** o traço da cor, para o lado do nome ou do post */
export const marca = (f: Formato): string => `<i class="fmt fmt-${f}" aria-hidden="true"></i>`;
export const marcaComNome = (f: Formato): string => `<span class="fmt-nome">${marca(f)}${nomeDoFormato(f)}</span>`;
/** a legenda, só com os formatos que aparecem, sempre na mesma ordem */
export function legenda(l: Formato[], mais = ''): string {
  const tem = new Set(l), itens = FORMATOS_IG.filter(([f]) => tem.has(f)).map(([f, nome]) => `<span class="fmt-nome">${marca(f)}${nome}</span>`).join('');
  return itens || mais ? `<p class="fmt-legenda">${itens}${mais}</p>` : '';
}
