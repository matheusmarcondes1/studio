/* As telas novas do Studio (as que não vieram do SOMA). Cada uma se
   registra no roteador da casca; o legado (quadro, criador…) já está
   registrado lá. Os módulos são importados sob demanda: o primeiro
   acesso a uma tela baixa o código dela. */
import { registrarTela, legado } from '../nucleo/casca';
import { jpegDePublicacao } from '../instagram/jpeg';

registrarTela('', { secao: '', desenha: async () => (await import('./inicio')).telaInicio() });
registrarTela('publicados', { secao: 'publicados', desenha: async () => (await import('./publicados')).telaPublicados() });
registrarTela('analytics', { secao: 'analytics', desenha: async () => (await import('./analytics')).telaAnalytics() });
registrarTela('interacoes', { secao: 'interacoes', desenha: async () => (await import('./interacoes')).telaInteracoes() });
registrarTela('feed', { secao: 'feed', desenha: async () => (await import('./feed')).telaFeed() });
/* o banco de imagens (1.3.0): a galeria é nova; a avaliação, a de sempre (legado) */
registrarTela('banco', { secao: 'banco', desenha: async (rt) => rt.sub === 'avaliar' ? legado('banco').desenha(rt) : (await import('./banco')).telaBanco() });
registrarTela('versoes', { secao: 'versoes', desenha: async () => (await import('./versoes')).telaVersoes() });

/* a aba Integrações mora nas configurações do legado (mod-studio): ele
   chama esta, que baixa o módulo na hora */
Object.assign(window, {
  abrirIntegracoes: async (el: HTMLElement) => (await import('./integracoes')).cfgIntegracoes(el),
  /* a página da publicação (legado) chama o painel do Instagram (1.2.0) */
  painelPublicacaoIG: async (pub: Parameters<typeof import('./publicacao-ig').painelPublicacaoIG>[0], el: HTMLElement) =>
    (await import('./publicacao-ig')).painelPublicacaoIG(pub, el),
  /* as versões e os comentários na arte (1.4.0), na página da publicação */
  painelRevisao: async (pub: Parameters<typeof import('./revisao').painelRevisao>[0], el: HTMLElement) =>
    (await import('./revisao')).painelRevisao(pub, el),
  /* o que saiu na data (1.10.0), na barra do calendário (legado) */
  calPrazo: async () => (await import('./satisfacao')).calPrazo(),
  /* o kit para montar o vídeo (1.6.0), na página da publicação */
  painelKit: async (pub: Parameters<typeof import('../exportar/kit').painelKit>[0], el: HTMLElement) => (await import('../exportar/kit')).painelKit(pub, el),
  /* editar fora (1.5.0): o Figma e o Canva, na página da publicação */
  painelFora: async (pub: Parameters<typeof import('./fora').painelFora>[0], el: HTMLElement) => (await import('./fora')).painelFora(pub, el),
  /* editar fora (1.5.0): o SVG de cada lâmina e o pacote para editar */
  crSvgDaLamina: async (peca: unknown, i: number) => (await import('../exportar/pacote')).crSvgDaLamina(peca as never, i),
  crBaixarSvg: async () => (await import('../exportar/pacote')).crBaixarSvg(),
  crBaixarPacote: async (aviso?: (t: string) => void) => (await import('../exportar/pacote')).crBaixarPacote(aviso),
  /* o criador e Subir artes prontas (legado) geram o JPEG de publicação */
  jpegDePublicacao
});
