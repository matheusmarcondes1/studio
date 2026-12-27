\set ON_ERROR_STOP on
\pset pager off
-- ============================================================
-- Teste do Studio 1.9.0: quando as pessoas interagem.
-- Confere: os pesos (quem muda, os limites); o mês (o dia fechado vem
-- da conta, o que falta vem das leituras); a semana hora a hora, sem
-- repartir por hora o que só tem dia; a semana típica; o que está
-- programado; as curtidas por minuto das primeiras 12 horas, com o post
-- parcial e o que ficou sem leitura; quem lê; e a migração de novo.
-- Usa os posts do teste da 1.1.0 (m1, m2, m3 e s1, sem curtidas lidas).
-- ============================================================
\ir ../studio-1.9.0_interacoes.sql

-- x1: publicado numa terça, 10/03/2026, às 12h de Brasília. Ganha uma
-- curtida por minuto durante 20 horas, 10 comentários entre 18h25 e
-- 19h25, e 4 compartilhamentos depois da última leitura de hora em hora
insert into studio_ig_midias (media_id, tipo, produto, legenda, publicado_em) values
  ('x1', 'IMAGE', 'FEED', 'Uma terça de março', '2026-03-10 12:00-03'),
  ('r1', 'IMAGE', 'FEED', 'Uma curtida por minuto', now() - interval '5 days'),
  ('r2', 'VIDEO', 'REELS', 'Saiu há 4 horas', now() - interval '4 hours'),
  ('r3', 'IMAGE', 'FEED', 'A coleta parou', now() - interval '20 days');
insert into studio_ig_midia_metricas (media_id, coletado_em, horas, curtidas, comentarios, compartilhamentos, salvos)
select 'x1', timestamptz '2026-03-10 12:25-03' + make_interval(hours => k), k, least(k * 60 + 25, 1200), case when k >= 7 then 10 else 0 end, 0, 0 from generate_series(0, 47) k
union all select 'x1', timestamptz '2026-03-13 06:10-03', 66, 1200, 10, 4, 0
union all select 'r1', now() - interval '5 days' + make_interval(hours => k, mins => 25), k, least(k * 60 + 25, 1200), 0, 0, 0 from generate_series(0, 47) k
union all select 'r2', now() - interval '4 hours' + make_interval(hours => k, mins => 25), k, k * 30 + 12, 0, 0, 0 from generate_series(0, 3) k
union all select 'r3', now() - interval '20 days' + make_interval(mins => m), m / 60, m, 0, 0, 0 from unnest(array[145, 1800]) m;
insert into studio_ig_conta_dia (dia, curtidas, comentarios, compartilhamentos, salvos) values ('2026-03-11', 500, 3, 2, null);
insert into studio_publicacoes (id, titulo, status, redes, data_publicacao) values
  ('99999999-0000-0000-0000-000000000001', 'Sai daqui a uma hora', 'producao', '{instagram}', now() + interval '1 hour'),
  ('99999999-0000-0000-0000-000000000002', 'Só no LinkedIn', 'producao', '{linkedin}', now() + interval '1 hour');

create or replace function na_hora(r jsonb, p_dia integer, p_hora integer, p_campo text) returns numeric language sql as $$
  select (x->>p_campo)::numeric from jsonb_array_elements(r->'horas') x where (x->>'dia')::int = p_dia and (x->>'hora')::int = p_hora $$;
create or replace function no_dia(r jsonb, p_dia text) returns jsonb language sql as $$
  select x from jsonb_array_elements(r->'dias') x where x->>'dia' = p_dia $$;
create or replace function o_post(r jsonb, p_id text) returns jsonb language sql as $$
  select x from jsonb_array_elements(r->'posts') x where x->>'media_id' = p_id $$;

do $$ declare r jsonb; begin
  raise notice 'Os pesos';
  perform ok((select pesos_interacoes = '{"curtidas":1,"comentarios":2,"salvos":3,"compartilhamentos":4}'::jsonb from studio_config), 'nascem 1, 2, 3 e 4');
  perform eu(23);
  perform ok((studio_ig_pesos_salvar('{"curtidas":1,"comentarios":1,"salvos":1,"compartilhamentos":1}'))->>'status' = 'sem_permissao', 'quem só entra no Studio não muda');
  perform eu(4);
  perform ok((studio_ig_pesos_salvar('{"curtidas":1,"comentarios":11,"salvos":1,"compartilhamentos":1}'))->>'campo' = 'comentarios', 'de 0 a 10');
  perform ok((studio_ig_pesos_salvar('{"curtidas":1,"comentarios":-1,"salvos":1,"compartilhamentos":1}'))->>'campo' = 'comentarios', 'nem negativo');
  perform ok((studio_ig_pesos_salvar('{"curtidas":"1","comentarios":1,"salvos":1,"compartilhamentos":1}'))->>'campo' = 'curtidas', 'só número');
  perform ok((studio_ig_pesos_salvar('{"curtidas":1}'))->>'campo' = 'comentarios', 'os quatro');
  perform ok((studio_ig_pesos_salvar('{"curtidas":0,"comentarios":0,"salvos":0,"compartilhamentos":0}'))->>'campo' = 'pesos', 'tudo zero não soma nada');
  perform ok((studio_ig_pesos_salvar(null))->>'status' = 'invalido', 'nem vazio');
  r := studio_ig_pesos_salvar('{"curtidas":1,"comentarios":2.55,"salvos":0,"compartilhamentos":5,"lixo":9}');
  perform ok(r->>'status' = 'ok' and (r->'pesos'->>'comentarios')::numeric in (2.5, 2.6) and not (r->'pesos' ? 'lixo'), 'a gestão muda, com uma casa, e só os quatro campos');
  perform ok(studio_ig_mes('2026-03-01')->'pesos' = r->'pesos', 'e a tela lê o que ficou');
end $$;

do $$ declare r jsonb; d jsonb; begin
  raise notice 'O mês';
  perform eu(11);
  perform ok((studio_ig_mes())->>'status' = 'sem_permissao' and (studio_ig_semana())->>'status' = 'sem_permissao' and (studio_ig_arrancada())->>'status' = 'sem_permissao',
             'quem não entra no Studio não lê');
  perform eu(23); r := studio_ig_mes('2026-03-18');
  perform ok(r->>'status' = 'ok' and r->>'mes' = '2026-03-01', 'qualquer dia do mês serve');
  d := no_dia(r, '2026-03-10');
  perform ok((d->>'curtidas')::int = 720 and d->>'fonte' = 'posts', 'sem o dia da conta, a soma das leituras: 12 horas, 720 curtidas');
  perform ok((d->>'comentarios')::int = 10, 'e os comentários do mesmo dia');
  d := no_dia(r, '2026-03-11');
  perform ok((d->>'curtidas')::int = 500 and d->>'fonte' = 'conta' and d->'salvos' = 'null'::jsonb, 'com o dia da conta, vale o da Meta, e o que ela não respondeu fica sem valor');
  perform ok((select sum((x->>'compartilhamentos')::int) from jsonb_array_elements(r->'dias') x where x->>'fonte' = 'posts') = 4, 'o que chegou entre duas leituras distantes ainda conta no dia');
  perform ok(o_post(r, 'x1') is not null and o_post(r, 'x1')->>'titulo' = 'Uma terça de março', 'com os posts do mês');
  perform ok(r->>'desde' = '2026-03-10', 'e o primeiro dia com leitura');
  perform ok(r->'anterior' = 'null'::jsonb, 'fevereiro não foi coletado: sem comparação');
  r := studio_ig_mes('2026-04-01');
  perform ok(jsonb_array_length(r->'dias') = 0, 'abril, sem leitura nenhuma, volta vazio');
end $$;

do $$ declare r jsonb; begin
  raise notice 'O mês anterior';
  insert into studio_ig_conta_dia (dia, curtidas, comentarios, compartilhamentos, salvos)
    select d::date, 10, 1, 1, 1 from generate_series(date '2026-02-01', date '2026-02-28', interval '1 day') d;
  r := studio_ig_mes('2026-03-01');
  perform ok((r->'anterior'->>'curtidas')::int = 10 * extract(day from (r->'anterior'->>'ate')::date)::int, 'soma até o mesmo dia do mês');
  perform ok(r->'anterior'->>'ate' = '2026-02-13', 'que é o último com leitura em março');
  delete from studio_ig_conta_dia where dia between '2026-02-01' and '2026-02-28';
end $$;

do $$ declare r jsonb; begin
  raise notice 'A semana';
  perform eu(23); r := studio_ig_semana('2026-03-13');
  perform ok(r->>'inicio' = '2026-03-09', 'começa na segunda');
  perform ok(na_hora(r, 2, 12, 'curtidas') = 60 and na_hora(r, 2, 23, 'curtidas') = 60 and na_hora(r, 3, 6, 'curtidas') = 60, 'uma por minuto: 60 em cada hora, de terça às 12h a quarta às 7h');
  perform ok(coalesce(na_hora(r, 2, 11, 'curtidas'), 0) = 0 and coalesce(na_hora(r, 3, 9, 'curtidas'), 0) = 0, 'nada antes de sair nem depois de parar');
  perform ok(na_hora(r, 2, 18, 'comentarios') = 5.8 and na_hora(r, 2, 19, 'comentarios') = 4.2, 'o que chega entre 18h25 e 19h25 se divide entre as duas horas');
  perform ok((select sum((x->>'compartilhamentos')::numeric) from jsonb_array_elements(r->'horas') x) = 0, 'o que veio depois das 48 horas não ganha uma hora inventada');
  perform ok((r->'sem_hora'->>'compartilhamentos')::int = 4 and (r->'sem_hora'->>'curtidas')::int = 0, 'e volta à parte');
  perform ok(jsonb_array_length(r->'posts') = 1 and o_post(r, 'x1') is not null, 'com o post da semana');
  r := studio_ig_semana('2026-03-16', 8);
  perform ok((r->>'semanas')::int = 2, 'a semana típica só conta as semanas que já tinham leitura');
  perform ok(na_hora(r, 2, 12, 'curtidas') = 30, 'e divide por elas');
  r := studio_ig_semana(((now() + interval '1 hour') at time zone 'America/Sao_Paulo')::date);
  perform ok(jsonb_array_length(r->'programados') = 1 and r->'programados'->0->>'titulo' = 'Sai daqui a uma hora', 'o programado para o Instagram aparece; o do LinkedIn, não');
  perform ok(jsonb_array_length(studio_ig_semana('2026-03-16', 8)->'programados') = 1, 'a semana típica traz o que sai nos próximos 7 dias');
end $$;

do $$ declare r jsonb; p jsonb; begin
  raise notice 'As primeiras 12 horas';
  perform eu(23); r := studio_ig_arrancada(30);
  p := o_post(r, 'r1');
  perform ok((p->>'completo')::boolean and (p->>'por_minuto')::numeric = 1 and (p->>'curtidas')::int = 720, '720 curtidas em 12 horas: uma por minuto');
  perform ok(jsonb_array_length(p->'curva') = 13 and (p->'curva'->>0)::numeric = 0 and (p->'curva'->>6)::numeric = 360, 'a curva começa no zero e passa por 360 às 6 horas');
  perform ok((p->>'em_48h')::numeric = 1200, 'e o acumulado às 48 horas');
  p := o_post(r, 'r2');
  perform ok(not (p->>'completo')::boolean and (p->>'minutos')::int = 205 and (p->>'por_minuto')::numeric = round(102 / 205.0, 4), 'com 4 horas, a taxa é a do tempo já lido');
  perform ok(p->'curva'->12 = 'null'::jsonb and (p->'curva'->>3)::numeric > 0, 'e a curva para onde a leitura parou');
  perform ok(o_post(r, 'r3') is null and (r->>'sem_leitura')::int = (select count(*) from studio_ig_midias where publicado_em > now() - interval '30 days' and coalesce(produto, 'FEED') <> 'STORY') - 2,
             'sem leitura perto das 12 horas, o post fica de fora, contado: só r1 e r2 têm');
  perform ok(o_post(r, 's1') is null, 'story não tem curtida: não entra');
  perform ok(o_post(r, 'x1') is null and o_post(studio_ig_arrancada(730), 'x1') is not null, 'só os do período');
end $$;

insert into eventos (titulo, data, hora_inicio, status, visibilidade) values ('Visita aberta', '2026-03-10', '14:00', 'Confirmado', 'equipe'),
  ('Conversa reservada', '2026-03-10', '15:00', 'Confirmado', 'convidados'), ('Desmarcada', '2026-03-10', '16:00', 'Cancelado', 'equipe');
insert into calendario_itens (titulo, tipo, data_inicio, data_fim, registro) values ('Semana do cérebro', 'evento', '2026-03-09', '2026-03-15', null), ('Só meu', 'prazo', '2026-03-10', null, 23);
insert into studio_ig_conta_dia (dia, alcance, seguidores_novos) values ('2026-03-08', 100, 4), ('2026-03-09', 300, 8) on conflict (dia) do update set alcance = excluded.alcance, seguidores_novos = excluded.seguidores_novos;
do $$ declare r jsonb; p jsonb; begin
  raise notice 'O dia, por inteiro';
  perform eu(11); perform ok((studio_ig_dia('2026-03-10'))->>'status' = 'sem_permissao', 'quem não entra no Studio não lê');
  perform eu(23); perform ok((studio_ig_dia(null))->>'campo' = 'dia', 'precisa do dia');
  r := studio_ig_dia('2026-03-10');
  perform ok((r->'total'->>'curtidas')::int = 720 and r->'total' = no_dia(studio_ig_mes('2026-03-01'), '2026-03-10'), 'o total é o mesmo do calendário');
  select x into p from jsonb_array_elements(r->'origem') x where x->>'media_id' = 'x1';
  perform ok((p->>'curtidas')::int = 720 and (p->>'comentarios')::int = 10 and p->>'titulo' = 'Uma terça de março', 'quanto cada post rendeu nele');
  perform ok((select sum((x->>'curtidas')::numeric) from jsonb_array_elements(r->'horas') x) = 720 and (r->'horas'->0->>'hora')::int = 12, 'as horas, a partir da publicação');
  perform ok(jsonb_array_length(r->'posts') = 1 and r->'posts'->0->>'media_id' = 'x1', 'o que saiu no dia');
  perform ok((r->'conta_media'->>'alcance')::numeric = 200 and (r->'conta_media'->>'seguidores_novos')::numeric = 6, 'a conta, contra a média dos dias de antes');
  perform ok((select array_agg(x->>'titulo') from jsonb_array_elements(r->'agenda') x) = array['Semana do cérebro', 'Visita aberta'], 'a agenda que a equipe toda vê: nem a de convidados, nem a cancelada, nem o marco pessoal');
  r := studio_ig_dia('2026-03-13');
  perform ok(jsonb_array_length(r->'posts') = 0 and r->'ultimo'->>'media_id' = 'x1', 'num dia sem post, qual foi o último');
end $$;

do $$ begin
  raise notice 'Quem chama';
  perform ok(not pode_executar('anon', 'public.studio_ig_mes(date)') and not pode_executar('anon', 'public.studio_ig_pesos_salvar(jsonb)') and not pode_executar('anon', 'public.studio_ig_dia(date)'), 'o anon não chama');
  perform ok(pode_executar('authenticated', 'public.studio_ig_semana(date, integer)') and pode_executar('authenticated', 'public.studio_ig_arrancada(integer)'), 'quem está logado, sim');
  perform ok(not pode_executar('authenticated', 'public.studio_ig_ganhos()') and not pode_executar('authenticated', 'public.studio_ig_por_hora(timestamptz, timestamptz, interval)')
             and not pode_executar('authenticated', 'public.studio_ig_dias(date, date)') and not pode_executar('authenticated', 'public.studio_ig_post_curto(public.studio_ig_midias)'), 'mas não as contas de dentro');
end $$;

-- a migração de novo
\ir ../studio-1.9.0_interacoes.sql
do $$ begin
  perform ok((select (pesos_interacoes->>'compartilhamentos')::numeric = 5 from studio_config), 'rodar de novo não desfaz os pesos da equipe');
  perform ok((select count(*) from migracoes where id = 'studio-1.9.0_interacoes') = 1, 'e registra uma vez');
end $$;
