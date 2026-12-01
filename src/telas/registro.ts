/* As telas novas do Studio (as que não vieram do SOMA). Cada uma se
   registra no roteador da casca; o legado (quadro, criador…) já está
   registrado lá. Os módulos são importados sob demanda: o primeiro
   acesso a uma tela baixa o código dela. */
import { registrarTela } from '../nucleo/casca';
import { jpegDePublicacao } from '../instagram/jpeg';

registrarTela('', { secao: '', desenha: async () => (await import('./inicio')).telaInicio() });
registrarTela('publicados', { secao: 'publicados', desenha: async () => (await import('./publicados')).telaPublicados() });
registrarTela('analytics', { secao: 'analytics', desenha: async () => (await import('./analytics')).telaAnalytics() });
registrarTela('feed', { secao: 'feed', desenha: async () => (await import('./feed')).telaFeed() });
registrarTela('versoes', { secao: 'versoes', desenha: async () => (await import('./versoes')).telaVersoes() });

/* a aba Integrações mora nas configurações do legado (mod-studio): ele
   chama esta, que baixa o módulo na hora */
Object.assign(window, {
  abrirIntegracoes: async (el: HTMLElement) => (await import('./integracoes')).cfgIntegracoes(el),
  /* a página da publicação (legado) chama o painel do Instagram (1.2.0) */
  painelPublicacaoIG: async (pub: Parameters<typeof import('./publicacao-ig').painelPublicacaoIG>[0], el: HTMLElement) =>
    (await import('./publicacao-ig')).painelPublicacaoIG(pub, el),
  /* o criador e Subir artes prontas (legado) geram o JPEG de publicação */
  jpegDePublicacao
});
