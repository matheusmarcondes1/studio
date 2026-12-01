# studio-instagram

A Edge Function do Studio que fala com a API da Meta: conecta a conta do
Instagram (o token vai para o Vault), coleta os números e, desde a 1.2.0,
publica o que foi aprovado na hora marcada. Desde a 1.5.0, fala também com
o Figma: conecta o token pessoal (no Vault) e puxa a arte de um frame
(`figma_estado`, `figma_conectar`, `figma_desconectar`, `figma_puxar`). O que cada ação faz e quem pode
chamar está no cabeçalho de `index.ts`.

## Publicar

Arquivo único, sem dependências, como as funções do SOMA:

```sh
supabase functions deploy studio-instagram --project-ref rxzmkyjttzzpwtodqkve
```

ou cole `index.ts` no editor de Edge Functions do painel do Supabase, com o
nome `studio-instagram`. Deixe a verificação de JWT ligada: a tela manda o JWT
de quem está logado, e o relógio do banco manda o da service role (a v32 sabe
assinar um) junto com a senha `x-studio-cron`.

Antes: as migrações `db/studio-1.1.0_instagram.sql`,
`db/studio-1.2.0_publicacao_auto.sql` e `db/studio-1.5.0_editar_fora.sql`. Variável opcional: `IG_GRAPH_VERSAO`
(padrão `v26.0`).

## O relógio

A 1.1.0 agenda no `pg_cron` (quando ele está ligado):

| Tarefa | Quando | O quê |
|---|---|---|
| `studio-ig-diario` | 6h10 de Brasília | ontem e anteontem, os totais de 7, 14 e 30 dias, os posts dos últimos 30 dias e, às segundas, o público |
| `studio-ig-recentes` | de hora em hora, aos 25 min | os posts das últimas 48 horas e os stories no ar |
| `studio-ig-token` | segunda, 5h40 | renova o token de 60 dias (login do Instagram) |
| `studio-ig-publicar` (1.2.0) | a cada 5 minutos | publica as aprovadas com a hora vencida |

```sql
select jobname, schedule, active from cron.job where jobname like 'studio-ig-%';
select acao, origem, inicio, status, detalhe from studio_ig_execucoes order by inicio desc limit 10;
```

## Testar

`npm run test:unidade` (na raiz do Studio) roda `testes/unidade/instagram.test.ts`
e `testes/unidade/figma.test.ts`: a lógica pura e a função inteira, com a Meta,
o Figma, o Storage e o banco de mentira. A leitura de
verdade, com o token, é `scripts/ensaio-instagram.mjs` (só lê).
