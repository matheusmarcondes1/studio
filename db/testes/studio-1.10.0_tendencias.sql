\set ON_ERROR_STOP on
\pset pager off
-- ============================================================
-- Teste do Studio 1.10.0: cada indicador contra a sua meta.
-- Confere: as janelas (dias, semana, mês e dia, sem se sobrepor); a
-- conta em cada uma, com o total da Meta à parte da soma dos dias; a
-- janela incompleta, que volta vazia; o dia que veio dos posts; o
-- cronograma, com o que venceu e o que foi remarcado depois de vencido;
-- o post contra os outros na mesma idade; o que há dentro de uma janela;
-- quem lê; e a migração de novo.
-- Começa do zero: apaga o que os testes de antes puseram.
-- ============================================================
\ir ../studio-1.10.0_tendencias.sql

delete from studio_ig_midia_metricas; delete from studio_ig_midias; delete from studio_ig_conta_dia; delete from studio_ig_conta_periodos;
delete from studio_historico; delete from studio_publicacoes;

create or replace function hoje_br() returns date language sql as $$ select (now() at time zone 'America/Sao_Paulo')::date $$;
create or replace function janela(r jsonb, p_k integer) returns jsonb language sql as $$
  select x from jsonb_array_elements(r->'janelas') x where (x->>'k')::int = p_k $$;
-- às h horas (de Brasília) de n dias atrás
create or replace function atras(n integer, h numeric default 12) returns timestamptz language sql as $$
  select (hoje_br() - n)::timestamp at time zone 'America/Sao_Paulo' + make_interval(mins => (h * 60)::int) $$;

-- 400 dias de conta: na janela k de 7 dias, cada dia tem 100 + k de alcance.
-- A Meta fechou a de agora e as 10 de antes, com menos que a soma: quem viu
-- em dois dias é uma conta só. O dia de 24 dias atrás ficou sem alcance.
insert into studio_ig_conta_dia (dia, alcance, visualizacoes, contas_engajadas, interacoes, seguidores_novos, deixaram_de_seguir, curtidas, comentarios, compartilhamentos, salvos)
  select hoje_br() - i, case when i = 24 then null else 100 + (i - 1) / 7 end, 200, 10, 20, 3, 1, 10, 2, 1, 1 from generate_series(1, 400) i;
insert into studio_ig_conta_periodos (dias, ate, alcance, visualizacoes, contas_engajadas, interacoes)
  select 7, hoje_br() - 1 - 7 * k, 500 + k, 1400, 60, 140 from generate_series(0, 10) k;

do $$ declare r jsonb; j jsonb; begin
  raise notice 'As janelas';
  perform ok((select count(*) from studio_janelas('dias', 7, '2026-12-26') where k >= 0) = 53, '7 dias: a de agora e 52 de antes, 12 meses');
  perform ok((select bool_and(a.de = b.ate + 1) from studio_janelas('dias', 7, '2026-12-26') a join studio_janelas('dias', 7, '2026-12-26') b on b.k = a.k + 1 where a.k >= 0), 'uma termina na véspera da outra');
  perform ok((select ate - de + 1 from studio_janelas('dias', 30, '2026-12-26') where k = 3) = 30, 'do mesmo tamanho');
  perform ok((select count(*) from studio_janelas('dias', 180, '2026-12-26') where k > 0) = 4 and (select count(*) from studio_janelas('dias', 365, '2026-12-26') where k > 0) = 4, 'com 180 e 365 dias, quatro janelas');
  perform ok((select extract(isodow from ate) = extract(isodow from date '2026-12-26') and ate = '2025-12-27' from studio_janelas('dias', 30, '2026-12-26') where k = -1), 'e a do ano anterior, terminando no mesmo dia da semana');
  perform ok((select (de, ate) = (date '2026-11-01', date '2026-11-26') from studio_janelas('mes', 30, '2026-12-26') where k = 1), 'o mês, até o mesmo dia');
  perform ok((select (de, ate) = (date '2026-01-01', date '2026-01-31') from studio_janelas('mes', 30, '2026-02-28') where k = 1), 'um mês fechado contra meses fechados');
  perform ok((select (de, ate) = (date '2026-02-01', date '2026-02-28') from studio_janelas('mes', 30, '2026-03-30') where k = 1), 'fevereiro termina antes');
  perform ok((select (de, ate) = (date '2026-12-14', date '2026-12-16') from studio_janelas('semana', 7, '2026-12-23') where k = 1), 'a semana, da segunda até o mesmo dia');
  perform ok((select (de, ate) = (date '2026-12-16', date '2026-12-16') from studio_janelas('dia', 7, '2026-12-23') where k = 1), 'e o dia, uma semana antes');
end $$;

do $$ declare r jsonb; j jsonb; begin
  raise notice 'A conta';
  perform eu(23); r := studio_ig_tendencias('dias', 7);
  perform ok(r->>'status' = 'ok' and (r->>'ate')::date = hoje_br() - 1 and not (r->>'aberta')::boolean, 'termina no último dia lido');
  j := janela(r, 0);
  perform ok((j->>'alcance')::int = 500 and (j->>'alcance_dias')::int = 700, 'o total da Meta e a soma dos dias, cada um no seu campo');
  perform ok((j->>'novos')::int = 21 and (j->>'deixaram')::int = 7, 'quem seguiu e quem deixou');
  perform ok((j->>'curtidas')::int = 70 and (j->>'salvos')::int = 7, 'as interações por tipo');
  j := janela(r, 3);
  perform ok(j->>'alcance' = '503' and not j ? 'alcance_dias' and (j->>'visualizacoes_dias')::int = 1400, 'faltou o alcance de um dia: a soma dele volta vazia, as outras não');
  j := janela(r, 20);
  perform ok(not j ? 'alcance' and (j->>'alcance_dias')::int = 840, 'sem o total da Meta, fica a soma dos dias');
  perform ok(janela(r, 52) is not null and janela(r, 53) is null, '52 janelas para trás');
  r := studio_ig_tendencias('dias', 30);
  perform ok((janela(r, 0)->>'alcance_dias')::int = 2947, 'em 30 dias, um dia faltando ainda passa');
  perform ok((janela(r, -1)->>'novos')::int = 90 and janela(r, 12) is not null, 'e a mesma época do ano anterior vem à parte');
  perform ok((studio_ig_tendencias('dias', 8)->>'dias')::int = 30 and studio_ig_tendencias('outra', 7)->>'modo' = 'dias', 'o que não existe cai no padrão');
  r := studio_ig_tendencias('dias', 365);
  perform ok(janela(r, 0) ? 'novos' and coalesce(not janela(r, 1) ? 'novos', true), 'o ano de antes, com 35 dias lidos, não vira um ano pequeno');
end $$;

do $$ declare r jsonb; begin
  raise notice 'O mês, a semana e o dia';
  perform eu(23);
  r := studio_ig_tendencias('mes', 30, (date_trunc('month', hoje_br()) - interval '1 day')::date);
  perform ok((janela(r, 0)->>'curtidas')::int = 10 * extract(day from date_trunc('month', hoje_br()) - interval '1 day')::int, 'o mês passado inteiro');
  perform ok(jsonb_array_length(r->'janelas') between 12 and 13, 'com os 12 de antes que foram lidos');
  r := studio_ig_tendencias('dia', 7, hoje_br() - 1);
  perform ok((janela(r, 0)->>'curtidas')::int = 10 and (janela(r, 52)->>'curtidas')::int = 10, 'o dia, contra o mesmo dia da semana');
  perform ok((studio_ig_tendencias('dia', 7, hoje_br())->>'aberta')::boolean, 'hoje ainda não fechou: sem comparação');
  perform ok((studio_ig_tendencias('semana', 7, hoje_br() + 7)->>'aberta')::boolean and (studio_ig_tendencias('mes', 7, hoje_br() + 40)->>'aberta')::boolean, 'nem a semana e o mês que não começaram');
  r := studio_ig_tendencias('semana', 7, hoje_br() - 7);
  perform ok((janela(r, 0)->>'curtidas')::int = 70 and (janela(r, 0)->>'de')::date = date_trunc('week', hoje_br() - 7)::date, 'a semana passada, da segunda ao domingo');
  -- um dia em que a Meta não respondeu as interações
  update studio_ig_conta_dia set curtidas = null, comentarios = null, compartilhamentos = null, salvos = null where dia = hoje_br() - 9;
  insert into studio_ig_midias (media_id, tipo, produto, publicado_em) values ('buraco', 'IMAGE', 'FEED', atras(9, 1));
  insert into studio_ig_midia_metricas (media_id, coletado_em, curtidas, comentarios, compartilhamentos, salvos) select 'buraco', atras(9, 1 + h), h * 3, 0, 0, 0 from generate_series(1, 20) h;
  r := studio_ig_tendencias('dia', 7, hoje_br() - 9);
  perform ok((janela(r, 0)->>'curtidas')::int = 60, 'o dia que a conta não respondeu vem das leituras dos posts');
  delete from studio_ig_midias where media_id = 'buraco'; update studio_ig_conta_dia set curtidas = 10, comentarios = 2, compartilhamentos = 1, salvos = 1 where dia = hoje_br() - 9;
end $$;

-- posts: um a cada 7 dias, às 12h, por 70 dias; o de k semanas atrás rende 60 + 6k curtidas por hora
insert into studio_ig_midias (media_id, tipo, produto, legenda, publicado_em) select 'p' || k, case when k % 2 = 0 then 'CAROUSEL_ALBUM' else 'IMAGE' end, 'FEED', 'Post ' || k, atras(3 + 7 * k) from generate_series(0, 10) k;
insert into studio_ig_midias (media_id, tipo, produto, legenda, publicado_em) values ('st', 'IMAGE', 'STORY', 'Um story', atras(1));
insert into studio_ig_midia_metricas (media_id, coletado_em, curtidas, alcance, interacoes, salvos, compartilhamentos)
  select 'p' || k, atras(3 + 7 * k) + make_interval(hours => h), h * (60 + 6 * k), h * 100, h * (10 + k), h, h from generate_series(0, 10) k cross join generate_series(1, 40) h where k > 0 or h <= 30;

do $$ declare r jsonb; begin
  raise notice 'O ritmo e os posts por janela';
  perform eu(23); r := studio_ig_tendencias('dias', 7);
  perform ok((janela(r, 0)->>'ritmo')::numeric = 1 and (janela(r, 0)->>'ritmo_posts')::int = 1, 'as curtidas por minuto dos posts da janela');
  perform ok((janela(r, 5)->>'ritmo')::numeric = 1.5, 'e as das janelas de antes');
  perform ok(not janela(studio_ig_tendencias('dia', 7, hoje_br() - 3), 0) ? 'ritmo', 'no dia, na semana e no mês não se calcula');
  r := studio_cronograma(7);
  perform ok(r->>'fonte' = 'conta' and (janela(r, 0)->>'posts')::int = 1 and (janela(r, 9)->>'posts')::int = 1, 'um post por semana, sem contar o story');
  perform ok(janela(r, 11) is null, 'antes do primeiro post não há zero, há falta de leitura');
  delete from studio_ig_midias where media_id = 'p4'; r := studio_cronograma(7);
  perform ok((janela(r, 4)->>'posts')::int = 0, 'e uma semana sem post, no meio, é zero');
end $$;

do $$ declare r jsonb; i jsonb; begin
  raise notice 'O cronograma';
  perform set_config('session_replication_role', 'replica', true);   -- sem as regras de aprovação: aqui só interessam as datas
  insert into studio_publicacoes (id, titulo, status, redes, data_publicacao, publicado_em) values
    ('aaaaaaaa-0000-0000-0000-000000000001', 'No dia, noutra hora', 'publicada', '{instagram}', atras(3, 18), atras(3, 9)),
    ('aaaaaaaa-0000-0000-0000-000000000002', 'Virou a noite', 'publicada', '{instagram}', atras(5, 23), atras(4, 0.5)),
    ('aaaaaaaa-0000-0000-0000-000000000003', 'Dois dias depois', 'publicada', '{instagram}', atras(6), atras(4)),
    ('aaaaaaaa-0000-0000-0000-000000000004', 'Venceu', 'pronta', '{instagram}', atras(2), null),
    ('aaaaaaaa-0000-0000-0000-000000000005', 'Ainda vai sair', 'pronta', '{instagram}', now() + interval '2 days', null),
    ('aaaaaaaa-0000-0000-0000-000000000006', 'Desistiram', 'arquivada', '{instagram}', atras(2), null),
    ('aaaaaaaa-0000-0000-0000-000000000007', 'Remarcada depois de vencer', 'publicada', '{linkedin}', atras(4), atras(4)),
    ('aaaaaaaa-0000-0000-0000-000000000008', 'Remarcada a tempo', 'publicada', '{linkedin}', atras(4), atras(4)),
    ('aaaaaaaa-0000-0000-0000-000000000009', 'A conta diz a hora', 'publicada', '{instagram}', atras(3), atras(1));
  update studio_ig_midias set publicacao_id = 'aaaaaaaa-0000-0000-0000-000000000009' where media_id = 'p0';
  insert into studio_historico (publicacao_id, acao, detalhe, criado_em) values
    ('aaaaaaaa-0000-0000-0000-000000000007', 'agendou', to_char(atras(7) at time zone 'America/Sao_Paulo', 'DD/MM/YYYY HH24:MI'), atras(9)),
    ('aaaaaaaa-0000-0000-0000-000000000007', 'agendou', to_char(atras(4) at time zone 'America/Sao_Paulo', 'DD/MM/YYYY HH24:MI'), atras(6)),
    ('aaaaaaaa-0000-0000-0000-000000000008', 'agendou', to_char(atras(6) at time zone 'America/Sao_Paulo', 'DD/MM/YYYY HH24:MI'), atras(9)),
    ('aaaaaaaa-0000-0000-0000-000000000008', 'agendou', to_char(atras(4) at time zone 'America/Sao_Paulo', 'DD/MM/YYYY HH24:MI'), atras(7)),
    ('aaaaaaaa-0000-0000-0000-000000000008', 'agendou', 'sem data', atras(12));
  perform set_config('session_replication_role', 'origin', true);
  perform eu(23); r := studio_cronograma(7); i := janela(r, 0);
  perform ok((i->>'marcados')::int = 8, 'as datas que já passaram: sete publicações e uma data perdida (' || (i->>'marcados') || ')');
  perform ok((i->>'no_prazo')::int = 5, 'cinco no prazo: no dia, até 2 horas depois, e a hora que a conta diz (' || (i->>'no_prazo') || ')');
  perform ok((select count(*) from jsonb_array_elements(r->'marcadas') x where (x->>'remarcada')::boolean and x->>'titulo' = 'Remarcada depois de vencer') = 1, 'remarcar depois de vencer não apaga o atraso');
  perform ok(not exists (select 1 from jsonb_array_elements(r->'marcadas') x where (x->>'remarcada')::boolean and x->>'titulo' = 'Remarcada a tempo'), 'remarcar a tempo não é atraso');
  perform ok(not exists (select 1 from jsonb_array_elements(r->'marcadas') x where x->>'titulo' in ('Desistiram', 'Ainda vai sair')), 'a arquivada e a que ainda não venceu ficam de fora');
  perform ok((select not (x->>'no_prazo')::boolean and x->'saiu' = 'null'::jsonb from jsonb_array_elements(r->'marcadas') x where x->>'titulo' = 'Venceu'), 'a que venceu sem sair conta contra');
  perform ok(not janela(r, 1) ? 'marcados', 'uma semana sem nada marcado não tem taxa');
end $$;

do $$ declare r jsonb; begin
  raise notice 'O post, na mesma idade';
  perform eu(23); r := studio_ig_na_idade();
  perform ok(r->'post'->>'media_id' = 'p0' and (r->>'horas')::int = 30, 'o último que saiu, sem contar o story');
  perform ok(jsonb_array_length(r->'outros') = 9 and (select bool_and((x->>'alcance')::int = 3000) from jsonb_array_elements(r->'outros') x), 'cada um dos outros às 30 horas, e não no fim');
  perform ok((studio_ig_na_idade('p9')->'outros'->0->>'media_id') = 'p10' and jsonb_array_length(studio_ig_na_idade('p9')->'outros') = 1, 'só os que saíram antes dele');
  insert into studio_ig_midia_metricas (media_id, coletado_em, alcance, interacoes) values ('p10', atras(1), 9999, 9);
  insert into studio_ig_midias (media_id, tipo, produto, publicado_em) values ('velho', 'IMAGE', 'FEED', now() - interval '300 days');
  insert into studio_ig_midia_metricas (media_id, coletado_em, alcance, interacoes) values ('velho', now() - interval '1 day', 700, 70);
  perform ok(not exists (select 1 from jsonb_array_elements(studio_ig_na_idade()->'outros') x where x->>'media_id' = 'velho'), 'o que só tem leitura antiga não se compara com um post de um dia');
  perform ok((studio_ig_na_idade('nada')->'post') = 'null'::jsonb, 'sem post, vazio');
end $$;

do $$ declare r jsonb; begin
  raise notice 'Dentro da janela';
  perform eu(23); r := studio_ig_dentro(hoje_br() - 14, hoje_br() - 1);
  perform ok(jsonb_array_length(r->'dias') = 14 and jsonb_array_length(r->'posts') = 2, 'os dias e os posts, sem o story');
  perform ok((select sum((x->>'posts')::int) from jsonb_array_elements(r->'antes') x) = 9, 'e os formatos dos 12 meses de antes');
  perform ok(studio_ig_dentro(null, hoje_br())->>'status' = 'invalido' and studio_ig_dentro(hoje_br(), hoje_br() - 1)->>'status' = 'invalido' and studio_ig_dentro(hoje_br() - 900, hoje_br())->>'status' = 'invalido', 'datas fora de ordem ou longas demais não passam');
end $$;

do $$ declare r jsonb; begin
  raise notice 'Sem o Instagram';
  delete from studio_ig_midias; delete from studio_ig_conta_dia; delete from studio_ig_conta_periodos;
  perform eu(23);
  r := studio_ig_tendencias('dias', 7); perform ok(r->>'status' = 'ok' and jsonb_array_length(r->'janelas') = 1 and not janela(r, 0) ? 'alcance', 'a conta volta sem número nenhum');
  r := studio_ig_tendencias('mes', 7, hoje_br() - 40); perform ok(r->>'status' = 'ok', 'o mês também');
  r := studio_cronograma(7); perform ok(r->>'fonte' = 'studio' and (janela(r, 0)->>'posts')::int = 6, 'os posts vêm do que a equipe marcou como publicado (' || coalesce(janela(r, 0)->>'posts', 'vazio') || ')');
  perform ok((janela(r, 0)->>'no_prazo')::int = 4, 'e, sem a hora da conta, vale a de quem marcou');
end $$;

do $$ begin
  raise notice 'Quem lê';
  perform eu(11);
  perform ok(studio_ig_tendencias()->>'status' = 'sem_permissao' and studio_cronograma()->>'status' = 'sem_permissao' and studio_ig_na_idade()->>'status' = 'sem_permissao'
             and studio_ig_dentro(hoje_br() - 7, hoje_br())->>'status' = 'sem_permissao', 'quem não entra no Studio não lê');
  perform ok(not has_function_privilege('anon', 'public.studio_ig_tendencias(text, integer, date)', 'execute') and not has_function_privilege('anon', 'public.studio_cronograma(integer)', 'execute')
             and has_function_privilege('authenticated', 'public.studio_ig_dentro(date, date)', 'execute'), 'nem quem não entrou');
  perform ok(not has_function_privilege('authenticated', 'public.studio_marcadas()', 'execute') and not has_function_privilege('authenticated', 'public.studio_janelas(text, integer, date)', 'execute'), 'as contas de dentro não se chamam de fora');
end $$;

\ir ../studio-1.10.0_tendencias.sql
do $$ begin
  raise notice 'De novo';
  perform ok((select count(*) from migracoes where id = 'studio-1.10.0_tendencias') = 1, 'a migração roda duas vezes');
  perform ok((select count(*) from information_schema.columns where table_name = 'studio_integracoes' and column_name like 'historico%') = 4, 'com as quatro marcas da busca do passado');
end $$;
