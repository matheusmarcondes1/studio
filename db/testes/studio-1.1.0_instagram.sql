\set ON_ERROR_STOP on
\pset pager off
-- ============================================================
-- Teste do Studio 1.1.0: o Instagram conectado e os números.
-- Roda num banco com a base do SOMA (membro/db: esqueleto, v15 a v24,
-- os testes da 2.18.0 e da 2.24.0 a 2.26.0, o Vault de mentira):
--   bash db/testes/rodar.sh
-- Confere: quem lê (quem entra no Studio) e quem não lê; o painel (os
-- totais do período vêm prontos, a comparação com o anterior, os
-- seguidores novos, a série, o último post que não é story); os
-- publicados com a classificação do Studio; o analytics por pilar,
-- formato, dia e hora; ligar os posts às publicações pelo id e pelo
-- link; vincular à mão (só a gestão); o token no Vault, que nem
-- authenticated nem anon leem; uma execução por vez; e a migração de
-- novo, sem estragar nada.
-- ============================================================
create or replace function ok(cond boolean, txt text) returns void language plpgsql as $$
begin
  if cond then raise notice '  ok   %', txt;
  else raise exception 'FALHOU: %', txt; end if;
end $$;
create or replace function eu(p_reg integer) returns void language plpgsql as $$
begin
  perform set_config('teste.uid', coalesce((select id::text from perfis where registro = p_reg limit 1), ''), false);
end $$;
create or replace function pode_executar(p_role text, p_fn text) returns boolean language sql as $$
  select has_function_privilege(p_role, p_fn, 'execute') $$;

\ir ../studio-1.1.0_instagram.sql

-- ------------------------------------------------------------
-- os dados, como a Edge Function gravaria (com a service role)
--   duas publicações do Studio: POST-A (educar, carrossel) e POST-B
--   (conectar, imagem); quatro posts na conta: m1 (a POST-A, pelo id),
--   m2 (a POST-B, pelo link), m3 (feito fora do Studio) e s1 (um story)
-- ------------------------------------------------------------
insert into studio_publicacoes (id, titulo, status, pilar, formato, redes, ig_media_id)
values ('aaaaaaaa-0000-0000-0000-000000000001', 'Como funciona o sensor de glicose', 'producao', 'educar', 'carrossel', '{instagram}', 'm1');
insert into studio_publicacoes (id, titulo, status, pilar, formato, redes, link)
values ('aaaaaaaa-0000-0000-0000-000000000002', 'Aniversário da Carla', 'producao', 'conectar', 'imagem', '{instagram}', 'https://www.instagram.com/p/BBB2/?igsh=x');

insert into studio_integracoes (rede, caminho, conta_id, usuario, nome, seguidores, publicacoes, ultima_sincronizacao)
values ('instagram', 'instagram_login', '1784', 'neurodynamics.dev', 'NeuroDynamics', 1240, 87, now());

insert into studio_ig_conta_dia (dia, seguidores, seguidores_novos, deixaram_de_seguir, alcance, visualizacoes, interacoes)
select current_date - k, 1240 - k * 3, 5, 2, 300 + k, 900 + k * 2, 40 + k from generate_series(1, 20) k;
insert into studio_ig_conta_periodos (dias, ate, alcance, visualizacoes, contas_engajadas, interacoes) values
  (7, current_date - 1, 1500, 6400, 210, 300),
  (7, current_date - 8, 1200, 5100, 180, 260),
  (14, current_date - 1, 2600, 12000, 330, 560);

insert into studio_ig_midias (media_id, tipo, produto, link, legenda, publicado_em) values
  ('m1', 'CAROUSEL_ALBUM', 'FEED', 'https://www.instagram.com/p/AAA1/', 'Como funciona o sensor contínuo de glicose', now() - interval '3 days'),
  ('m2', 'IMAGE', 'FEED', 'https://www.instagram.com/p/BBB2/', 'Hoje é dia de celebrar a Carla!', now() - interval '6 days'),
  ('m3', 'VIDEO', 'REELS', 'https://www.instagram.com/reel/CCC3/', 'Bastidores no LABBIO', now() - interval '10 days'),
  ('s1', 'IMAGE', 'STORY', 'https://www.instagram.com/stories/x/1/', null, now() - interval '2 hours');
insert into studio_ig_midia_metricas (media_id, coletado_em, horas, alcance, interacoes, salvos, compartilhamentos) values
  ('m1', now() - interval '2 days', 24, 400, 30, 10, 4),
  ('m1', now() - interval '1 hour', 71, 900, 80, 25, 9),
  ('m2', now() - interval '1 hour', 143, 600, 90, 3, 2),
  ('m3', now() - interval '1 hour', 239, 2000, 120, 8, 30),
  ('s1', now() - interval '30 minutes', 2, 150, 6, null, 1);

-- 1. quem lê
do $$ declare r jsonb; begin
  raise notice 'Quem lê';
  perform eu(23); r := studio_ig_painel(7);
  perform ok(r->>'status' = 'ok', 'quem entra no Studio (Diego, Comunicação) lê o painel');
  perform eu(11); r := studio_ig_painel(7);
  perform ok(r->>'status' = 'sem_permissao', 'quem não entra (Bruno, Sinais) não lê');
  perform ok((studio_ig_publicados())->>'status' = 'sem_permissao' and (studio_ig_analytics())->>'status' = 'sem_permissao',
             'nem os publicados, nem o analytics');
end $$;
-- a RLS das tabelas: pela mesma regra
set role authenticated;
select set_config('teste.uid', (select id::text from perfis where registro = 11), false);
do $$ begin perform ok((select count(*) from studio_ig_midias) = 0, 'a tabela de posts, para quem não entra, vem vazia'); end $$;
select set_config('teste.uid', (select id::text from perfis where registro = 23), false);
do $$ begin perform ok((select count(*) from studio_ig_midias) = 4, 'para quem entra, vem inteira'); end $$;
do $$ begin
  begin
    insert into studio_ig_midias (media_id) values ('x');
    perform ok(false, 'authenticated não escreve nos posts');
  exception when insufficient_privilege then perform ok(true, 'authenticated não escreve nos posts (só a service role)'); end;
end $$;
reset role;

-- 2. o painel
do $$ declare r jsonb; begin
  raise notice 'O painel';
  perform eu(4); r := studio_ig_painel(7);
  perform ok((r->'periodo'->>'ate')::date = current_date - 1 and (r->'periodo'->>'de')::date = current_date - 7, 'o período termina ontem e tem 7 dias');
  perform ok((r->'totais'->>'alcance')::int = 1500, 'o alcance do período é o total da Meta (1.500), não a soma dos dias');
  perform ok((r->'anterior'->>'alcance')::int = 1200, 'e o anterior, do mesmo tamanho, vem para comparar');
  perform ok((r->'seguidores'->>'novos')::int = 35 and (r->'seguidores'->>'deixaram')::int = 14, 'seguidores novos e quem deixou de seguir, somados nos 7 dias');
  perform ok((r->'seguidores'->>'atual')::int = 1237, 'os seguidores de agora são os do último dia');
  perform ok((r->'seguidores'->>'variacao')::int = 21, 'e a variação no período sai dos retratos do dia');
  perform ok(jsonb_array_length(r->'serie') = 7, 'a série tem um ponto por dia');
  perform ok(r->'ultimo_post'->>'media_id' = 'm1', 'o último post é o mais novo que não é story');
  perform ok((r->'ultimo_post'->>'alcance')::int = 900, 'com as métricas da última coleta');
  perform ok(r->'integracao'->>'usuario' = 'neurodynamics.dev', 'e o estado da conta conectada');
  perform ok(not (r->'integracao' ? 'token'), 'sem token nenhum na resposta');
  r := studio_ig_painel(14);
  perform ok((r->'totais'->>'alcance')::int = 2600 and r->'anterior' = 'null'::jsonb, '14 dias: o total de 14, e sem anterior coletado, sem comparação');
  r := studio_ig_painel(5);
  perform ok((r->'periodo'->>'dias')::int = 7, 'um período que não existe vira 7 dias');
end $$;

-- 3. ligar os posts às publicações
do $$ declare n integer; begin
  raise notice 'Ligar os posts';
  n := studio_ig_ligar_midias();
  perform ok(n >= 2, 'duas ligações: pelo id do post e pelo link');
  perform ok((select publicacao_id from studio_ig_midias where media_id = 'm1') = 'aaaaaaaa-0000-0000-0000-000000000001'
             and (select vinculo from studio_ig_midias where media_id = 'm1') = 'studio', 'm1 é a POST-A, pelo id que o Studio guardou');
  perform ok((select publicacao_id from studio_ig_midias where media_id = 'm2') = 'aaaaaaaa-0000-0000-0000-000000000002'
             and (select vinculo from studio_ig_midias where media_id = 'm2') = 'link', 'm2 é a POST-B, pelo link (sem o ?igsh do fim)');
  perform ok((select ig_media_id from studio_publicacoes where id = 'aaaaaaaa-0000-0000-0000-000000000002') = 'm2', 'e a publicação guarda o id do post');
  perform ok((select publicacao_id from studio_ig_midias where media_id = 'm3') is null, 'o post feito fora fica sem publicação');
end $$;

-- 4. os publicados e o analytics
do $$ declare r jsonb; begin
  raise notice 'Publicados e analytics';
  perform eu(23); r := studio_ig_publicados(10);
  perform ok(jsonb_array_length(r->'posts') = 4, 'os quatro posts, também o de fora e o story');
  perform ok(r->'posts'->0->>'media_id' = 's1' and r->'posts'->1->>'media_id' = 'm1', 'o mais novo primeiro');
  perform ok(r->'posts'->1->>'pilar' = 'educar' and r->'posts'->1->>'formato' = 'carrossel', 'com o pilar e o formato do Studio');
  r := studio_ig_analytics(90);
  perform ok((r->>'posts')::int = 3, 'o analytics conta os posts de feed e reels (o story fica de fora)');
  perform ok(exists (select 1 from jsonb_array_elements(r->'por_pilar') x where x->>'rotulo' = 'educar' and (x->>'alcance_medio')::int = 900),
             'por pilar, com o alcance médio das últimas métricas');
  perform ok(exists (select 1 from jsonb_array_elements(r->'por_pilar') x where x->>'rotulo' = 'sem_pilar'), 'o post de fora entra como sem pilar');
  perform ok(exists (select 1 from jsonb_array_elements(r->'por_pilar') x where x->>'rotulo' = 'conectar' and (x->>'engajamento')::numeric = 15.00),
             'a taxa de engajamento é interações sobre alcance (90 / 600 = 15%)');
  perform ok(jsonb_array_length(r->'melhores') = 3 and r->'melhores'->0->>'media_id' = 'm3', 'os melhores, pelas interações');
  perform ok(jsonb_array_length(r->'por_hora') >= 1 and jsonb_array_length(r->'por_dia') >= 1, 'e os horários e dias da semana');
end $$;

-- 5. vincular à mão
do $$ declare r jsonb; begin
  raise notice 'Vincular à mão';
  perform eu(23); r := studio_ig_vincular('m3', 'aaaaaaaa-0000-0000-0000-000000000002');
  perform ok(r->>'status' = 'sem_permissao', 'quem só entra no Studio não vincula');
  perform eu(4); r := studio_ig_vincular('m3', 'aaaaaaaa-0000-0000-0000-000000000002');
  perform ok(r->>'status' = 'ok' and (select vinculo from studio_ig_midias where media_id = 'm3') = 'manual', 'a gestão vincula');
  perform ok((select ig_media_id from studio_publicacoes where id = 'aaaaaaaa-0000-0000-0000-000000000002') = 'm3'
             and (select publicacao_id from studio_ig_midias where media_id = 'm2') = 'aaaaaaaa-0000-0000-0000-000000000002',
             'a publicação passa a apontar para o post novo');
  perform studio_ig_ligar_midias();
  perform ok((select vinculo from studio_ig_midias where media_id = 'm3') = 'manual', 'e a ligação automática não desfaz o que foi à mão');
  r := studio_ig_vincular('m3', null);
  perform ok((select publicacao_id from studio_ig_midias where media_id = 'm3') is null, 'desvincular solta o post');
  r := studio_ig_vincular('zzz', null);
  perform ok(r->>'status' = 'nao_encontrado', 'post que não existe');
end $$;

-- 6. o token e as funções da Edge Function
do $$ begin
  raise notice 'O token';
  perform ok(not pode_executar('authenticated', 'public.studio_ig_token()') and not pode_executar('anon', 'public.studio_ig_token()'),
             'nem authenticated nem anon leem o token');
  perform ok(not pode_executar('authenticated', 'public.studio_ig_token_definir(text)'), 'nem o gravam');
  perform ok(not pode_executar('authenticated', 'public.studio_cron_token()'), 'nem leem a senha do relógio');
  perform ok(pode_executar('service_role', 'public.studio_ig_token()') and pode_executar('service_role', 'public.studio_ig_ligar_midias()'),
             'a service role (a Edge Function) chama as dela');
  perform ok(pode_executar('authenticated', 'public.studio_ig_painel(integer)'), 'e o painel é de quem está logado');
  perform studio_ig_token_definir('IGAA-um-token');
  perform ok(studio_ig_token() = 'IGAA-um-token', 'o token vai para o Vault');
  perform studio_ig_token_definir('IGAA-outro');
  perform ok(studio_ig_token() = 'IGAA-outro' and (select count(*) from vault.secrets where name = 'studio_instagram_token') = 1, 'trocar não duplica');
  perform studio_ig_token_definir(null);
  perform ok(studio_ig_token() is null, 'desconectar apaga');
  perform ok(length(studio_cron_token()) = 48, 'a senha do relógio nasceu na migração');
end $$;

-- 7. uma execução por vez
do $$ declare a bigint; b bigint; c bigint; begin
  raise notice 'Uma execução por vez';
  a := studio_ig_execucao_inicio('sincronizar', 'relogio');
  b := studio_ig_execucao_inicio('sincronizar', 'tela');
  perform ok(a is not null and b is null, 'com uma sincronização rodando, a segunda não começa');
  perform ok(studio_ig_execucao_inicio('renovar', 'relogio') is not null, 'outra ação, sim');
  perform studio_ig_execucao_fim(a, 'ok', '{"posts":4}');
  c := studio_ig_execucao_inicio('sincronizar', 'tela');
  perform ok(c is not null and c > a, 'terminada, a próxima começa');
  update studio_ig_execucoes set inicio = now() - interval '20 minutes' where id = c;
  perform ok(studio_ig_execucao_inicio('sincronizar', 'relogio') is not null, 'uma que travou há mais de 10 minutos não segura as outras');
  perform ok((select status from studio_ig_execucoes where id = c) = 'abandonada', 'e fica marcada como abandonada');
end $$;

-- 8. de novo, sem estragar
\ir ../studio-1.1.0_instagram.sql
do $$ begin
  perform ok((select count(*) from studio_ig_midias) = 4 and (select count(*) from studio_ig_conta_dia) = 20, 'rodar de novo não apaga os números');
  perform ok((select count(*) from vault.secrets where name = 'studio_cron_token') = 1, 'nem cria outra senha do relógio');
  perform ok((select count(*) from migracoes where id = 'studio-1.1.0_instagram') = 1, 'e a migração está registrada uma vez');
end $$;
