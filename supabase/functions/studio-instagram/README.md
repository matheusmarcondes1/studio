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
| `studio-ig-diario` | 6h10 de Brasília | ontem e anteontem, os totais de 7, 14 e 30 dias, os posts dos últimos 30 dias e, às segundas, o público. Desde a 1.10.0, no fim, um lote do passado |
| `studio-ig-recentes` | de hora em hora, aos 25 min | os posts das últimas 48 horas e os stories no ar |
| `studio-ig-token` | segunda, 5h40 | renova o token de 60 dias (login do Instagram) |
| `studio-ig-publicar` (1.2.0) | a cada 5 minutos | publica as aprovadas com a hora vencida |

```sql
select jobname, schedule, active from cron.job where jobname like 'studio-ig-%';
select acao, origem, inicio, status, detalhe from studio_ig_execucoes order by inicio desc limit 10;
```

## O passado (1.10.0)

A meta de cada indicador é a mediana do histórico dele, e a primeira coleta só
traz 30 dias. A execução diária do relógio termina com um lote do passado, e
guarda em `studio_integracoes.historico_*` até onde chegou:

1. **Os buracos**: dias em que a coleta não rodou, dentro dos últimos 90.
2. **Os dias mais antigos** que o primeiro lido, 30 por execução, cada um com os
   totais de 7, 14 e 30 dias que terminam nele. Acaba depois de 5 dias seguidos
   sem resposta (`historico_fim`).
3. **Os posts mais antigos**, 50 por execução, cada um com as métricas de hoje,
   até 2 anos (`historico_posts_fim`).

O lote para em 45 segundos ou quando a Meta pede uma pausa (limite de chamadas),
e a execução do dia seguinte continua dali. **Atualizar**, na tela, não busca o
passado. Sem a migração `db/studio-1.10.0_tendencias.sql`, a coleta é a de antes.

Até onde os dados voltam, segundo a documentação da Meta (conferida em dezembro
de 2026):

| O quê | Guardado por | Onde está escrito |
|---|---|---|
| Métricas da conta (alcance, visualizações, contas engajadas, interações…) | 90 dias | Instagram Platform › Insights |
| `follower_count` | 30 dias, sem o de hoje; só com 100 seguidores ou mais | IG User › Insights |
| `follows_and_unfollows` | 90 dias; só com 100 seguidores ou mais | IG User › Insights |
| Métricas dos posts | 2 anos, com até 48 horas de atraso | Instagram Platform › Insights |
| Chamadas em 24 horas | 4.800 × as impressões da conta no período | Rate limits |

Ou seja, conectando hoje, a conta começa com 90 dias de histórico, e os 12 meses
se completam com o uso. Os posts já chegam com até 2 anos. O total de uma janela
(alcance e contas engajadas não se somam por dia) só é pedido quando ela cabe
inteira nos 90 dias: além deles, voltaria menor do que foi.

```sql
select historico_desde, historico_fim, historico_posts_desde, historico_posts_fim from studio_integracoes;
-- para buscar de novo desde o começo:
update studio_integracoes set historico_desde = null, historico_fim = null, historico_posts_desde = null, historico_posts_fim = null;
```

## Testar

`npm run test:unidade` (na raiz do Studio) roda `testes/unidade/instagram.test.ts`
e `testes/unidade/figma.test.ts`: a lógica pura e a função inteira, com a Meta,
o Figma, o Storage e o banco de mentira. A leitura de
verdade, com o token, é `scripts/ensaio-instagram.mjs` (só lê).
