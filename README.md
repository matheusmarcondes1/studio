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
| `src/telas/` | As telas novas, em TypeScript |
| `src/estilos/` | `soma-base.css` (as seções do `soma.css` de que o Studio precisa) e `studio.css` (o estilo novo) |
| `public/ds/` | O design system, copiado do brand (`brand/scripts/distribuir.mjs`). Não edite aqui |
| `public/marcas/` | As logos que o criador desenha no canvas |
| `db/` | As migrações do Studio (`studio-<versão>_<assunto>.sql`), aplicadas no mesmo banco e registradas em `public.migracoes` |
| `supabase/functions/` | As Edge Functions do Studio |
| `testes/` | Os testes de navegador (Playwright) e o Supabase falso |

## Rotas

Por hash, como no SOMA, sem o prefixo `/studio` que tinham lá. O SOMA
redireciona os endereços antigos (`#/studio/POST-14` → `#/POST-14`).

| Rota | Tela |
|---|---|
| `#/` | Início |
| `#/quadro`, `#/calendario`, `#/ideias` | O planejamento |
| `#/criar[/<modelo>]`, `#/modelos` | O criador |
| `#/banco` | O banco de imagens |
| `#/POST-14`, `#/POST-14/arte` | Uma publicação, e a arte dela no criador |
| `#/publicados`, `#/analytics`, `#/feed` | O desempenho no Instagram |
| `#/config[/<aba>]` | Acesso e aprovação, contas, integrações, recursos |
| `#/versoes` | As notas de versão |

## Publicar

O GitHub Actions (`.github/workflows/pages.yml`) confere os tipos, roda os
testes e publica `dist/` no GitHub Pages a cada push no `main`. O domínio vem
de `public/CNAME`; o DNS de `neurodynamics.dev` precisa de um registro CNAME
`studio` apontando para o GitHub Pages, e `https://studio.neurodynamics.dev`
precisa estar nas URLs de redirecionamento do Supabase Auth (para o link de
redefinição de senha).
