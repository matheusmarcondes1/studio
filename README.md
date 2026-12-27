# Studio — studio.neurodynamics.dev

O Studio da NeuroDynamics: o planejamento, a criação, a aprovação, a
publicação e as métricas do conteúdo das redes. Saiu do SOMA na 1.0.0 e
continua com **a mesma conta e o mesmo banco** da equipe (o projeto Supabase
`rxzmkyjttzzpwtodqkve`): as publicações, as artes, as aprovações e o banco de
imagens são os de sempre. O plano está em [`PLANO.md`](PLANO.md).

## Desenvolvimento

```sh
npm ci
npm run dev          # http://localhost:8769, contra o banco de verdade (entra com a sua conta)
npm run build        # confere os tipos e gera dist/
npm test             # testes de unidade e de navegador (Supabase falso, sem rede)
```

Os testes de navegador geram um build à parte (`vite build --mode teste`, em
`dist-teste/`) em que `@supabase/supabase-js` é trocado pelo Supabase falso de
`testes/stub-supabase.js`. Para rodar só alguns: `node testes/rodar.mjs casca legado`.

## Como o código se organiza

| Onde | O quê |
|---|---|
| `index.html` | A casca: login, menu lateral, busca, modal, toast |
| `src/main.ts` | O começo: estilos, ícones, a ponte com o legado, as telas, `boot()` |
| `src/config.ts` | Os endereços e a chave publicável (as mesmas do SOMA) e a versão |
| `src/nucleo/estado.ts` | O estado da sessão e o cliente do Supabase |
| `src/nucleo/casca.ts` | Login, permissões (perguntadas ao banco), roteador, menu, busca, tema |
| `src/nucleo/soma.js` | Cópia fiel das utilidades da casca do SOMA que o legado usa |
| `src/nucleo/global.ts` | Expõe em `window` o que o legado chama pelo nome |
| `src/legado/` | `mod-studio.js`, `mod-criador.js`, `mod-fotos.js`: vieram do SOMA quase intactos, como scripts clássicos (os `onclick` dependem de escopo global) |
| `src/telas/` | As telas novas, em TypeScript (o início, publicados, analytics, interações, feed, integrações, o banco de imagens, a revisão, editar fora) |
| `src/exportar/` | O SVG de cada lâmina (um contexto que imita o do canvas), o pacote para editar e o kit de vídeo |
| `src/instagram/` | A conversa com a Edge Function e o JPEG de publicação |
| `src/graficos/` | Os gráficos em barrinhas das telas, com dica, teclado e tabela dos números |
| `src/estilos/` | `index.css` põe cada folha na sua camada: `soma-base.css` (o que veio do SOMA), `studio.css` e `graficos.css` |
| `public/ui/` | A biblioteca NRO UI, copiada do brand (`brand/scripts/distribuir-biblioteca.mjs`). Não edite aqui |
| `public/antigo.css`, `public/tema.js` | O design system de antes, na camada `antigo`, e o tema escolhido antes da primeira pintura |
| `public/ds/` | O design system, copiado do brand (`brand/scripts/distribuir.mjs`). Não edite aqui |
| `public/marcas/` | As logos que o criador desenha no canvas |
| `db/` | As migrações do Studio (`studio-<versão>_<assunto>.sql`), aplicadas no mesmo banco e registradas em `public.migracoes` |
| `supabase/functions/` | A Edge Function do Studio (`studio-instagram`: o Instagram e o Figma) |
| `testes/` | Os testes de navegador (Playwright), o Supabase falso, os de unidade (`testes/unidade/`, vitest) |
| `db/testes/` | Os testes de banco (`bash db/testes/rodar.sh`, num PostgreSQL 16 local com a base do SOMA) |
| `docs/` | O passo a passo do app da Meta e do token do Figma |

## Rotas

Por hash, como no SOMA, sem o prefixo `/studio` que tinham lá. O SOMA
redireciona os endereços antigos (`#/studio/POST-14` → `#/POST-14`).

| Rota | Tela |
|---|---|
| `#/` | Início |
| `#/quadro`, `#/calendario`, `#/ideias` | O planejamento |
| `#/criar[/<modelo>]`, `#/modelos` | O criador |
| `#/banco`, `#/banco/avaliar` | O banco de imagens: a galeria e a avaliação |
| `#/POST-14`, `#/POST-14/arte` | Uma publicação, e a arte dela no criador |
| `#/publicados`, `#/analytics`, `#/interacoes`, `#/feed` | O desempenho no Instagram |
| `#/config[/<aba>]` | Acesso e aprovação, contas, integrações, recursos |
| `#/versoes` | As notas de versão |

## As versões e as migrações

As notas de cada versão estão em `src/versoes.ts` (e na tela `#/versoes`). Cada
versão que mexe no banco tem a sua migração, para aplicar **nesta ordem**, no
SQL Editor do Supabase (cada uma é segura para rodar de novo):

| Versão | Migração | O que traz |
|---|---|---|
| 1.0.0 | (nenhuma) | O Studio fora do SOMA |
| 1.1.0 | `db/studio-1.1.0_instagram.sql` | O Instagram conectado e os números |
| 1.2.0 | `db/studio-1.2.0_publicacao_auto.sql` | A publicação automática do que foi aprovado |
| 1.3.0 | `db/studio-1.3.0_banco.sql` | O banco de imagens maior e mais visual |
| 1.4.0 | `db/studio-1.4.0_revisao.sql` | As versões navegáveis e o comentário no ponto |
| 1.5.0 | `db/studio-1.5.0_editar_fora.sql` | O Figma (o link do frame, o token no Vault) |
| 1.6.0 | `db/studio-1.6.0_kit_video.sql` | O kit para montar vídeos |
| 1.9.0 | `db/studio-1.9.0_interacoes.sql` | Quando as pessoas interagem: o mês, o relatório de um dia, a semana hora a hora, as primeiras 12 horas e os pesos |
| 1.10.0 | `db/studio-1.10.0_tendencias.sql` | Cada indicador em períodos do mesmo tamanho, o que saiu na data marcada, o último post na idade dos outros e até onde o passado do Instagram foi lido |

A Edge Function `studio-instagram` (`supabase/functions/studio-instagram/`)
acompanha a 1.1.0, a 1.2.0, a 1.5.0 e a 1.10.0: publique de novo depois de aplicar as
migrações. O passo a passo do app da Meta está em [`docs/meta-app.md`](docs/meta-app.md);
o do token do Figma, em [`docs/figma.md`](docs/figma.md).

## Publicar

O GitHub Actions (`.github/workflows/pages.yml`) confere os tipos, roda os
testes e publica `dist/` no GitHub Pages a cada push no `main`. O domínio vem
de `public/CNAME`; o DNS de `neurodynamics.dev` precisa de um registro CNAME
`studio` apontando para o GitHub Pages, e `https://studio.neurodynamics.dev`
precisa estar nas URLs de redirecionamento do Supabase Auth (para o link de
redefinição de senha).
