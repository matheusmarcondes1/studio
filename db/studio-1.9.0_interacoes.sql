-- ============================================================
-- STUDIO 1.9.0 — MIGRAÇÃO · NeuroDynamics
-- QUANDO AS PESSOAS INTERAGEM.
--
-- A tela Interações (#/interacoes) mostra o mês num calendário, a
-- semana hora a hora e a velocidade das curtidas nas primeiras 12 horas
-- de cada post. Tudo sai do que a coleta da 1.1.0 já guarda: nenhuma
-- chamada nova à Meta e nada muda na Edge Function.
--
--   OS PESOS     quanto vale cada tipo de interação na soma do dia
--                (studio_config.pesos_interacoes). A tela multiplica;
--                as funções devolvem as quatro contagens, cruas. Quem
--                muda é a gestão do Studio.
--   O DIA        curtidas, comentários, compartilhamentos e salvamentos
--                que a Meta conta por dia para a conta inteira
--                (studio_ig_conta_dia). O dia que ainda não fechou, e o
--                que a Meta não respondeu, vêm da diferença entre as
--                leituras dos posts.
--   A HORA       a diferença entre duas leituras seguidas do mesmo post,
--                dividida pelas horas que ela atravessa. Só entram
--                leituras a até 3 horas uma da outra: na prática, as
--                primeiras 48 horas de cada post, coletadas de hora em
--                hora. O que vem depois só tem dia, e volta à parte
--                (sem_hora), para a tela dizer.
--   A ARRANCADA  as curtidas acumuladas em cada uma das 12 primeiras
--                horas, interpoladas entre as leituras vizinhas. Curtidas
--                por minuto é o acumulado às 12 horas sobre 720. Um post
--                sem leitura perto das 12 horas fica de fora, contado em
--                sem_leitura; o que ainda não tem 12 horas vem parcial.
--
-- Pré-requisito: o Studio 1.1.0 (o Instagram).
-- Segura para rodar mais de uma vez.
-- COMO USAR: cole o arquivo INTEIRO no SQL Editor e Run.
-- ============================================================

do $$ begin
  if to_regclass('public.studio_ig_midia_metricas') is null then
    raise exception using message = 'Falta aplicar a db/studio-1.1.0_instagram.sql antes desta migração.';
  end if;
end $$;

-- ============================================================
-- 1. OS PESOS
-- ------------------------------------------------------------
alter table public.studio_config add column if not exists pesos_interacoes jsonb not null
  default '{"curtidas":1,"comentarios":2,"salvos":3,"compartilhamentos":4}'::jsonb;
comment on column public.studio_config.pesos_interacoes is
  'Quanto vale cada tipo de interação na tela Interações (1.9.0): {curtidas, comentarios, salvos, compartilhamentos}, de 0 a 10.';

create or replace function public.studio_ig_pesos_salvar(p_pesos jsonb)
returns jsonb language plpgsql volatile security definer
set search_path = public as $$
declare k text; v numeric; v_novo jsonb := '{}'::jsonb; v_soma numeric := 0;
begin
  if not public.studio_gestor() then return jsonb_build_object('status', 'sem_permissao'); end if;
  if p_pesos is null or jsonb_typeof(p_pesos) <> 'object' then return jsonb_build_object('status', 'invalido', 'campo', 'pesos'); end if;
  foreach k in array array['curtidas', 'comentarios', 'salvos', 'compartilhamentos'] loop
    if jsonb_typeof(p_pesos->k) is distinct from 'number' then return jsonb_build_object('status', 'invalido', 'campo', k); end if;
    v := round((p_pesos->>k)::numeric, 1);
    if v < 0 or v > 10 then return jsonb_build_object('status', 'invalido', 'campo', k); end if;
    v_novo := v_novo || jsonb_build_object(k, v); v_soma := v_soma + v;
  end loop;
  -- com tudo em zero não sobra nada para somar
  if v_soma = 0 then return jsonb_build_object('status', 'invalido', 'campo', 'pesos'); end if;
  update studio_config set pesos_interacoes = v_novo;
  return jsonb_build_object('status', 'ok', 'pesos', v_novo);
end $$;

-- ============================================================
-- 2. O QUE CADA POST GANHOU ENTRE DUAS LEITURAS
-- ------------------------------------------------------------
-- A primeira leitura conta a partir da publicação, quando tudo era zero.
-- Uma curtida desfeita não vira interação negativa.
create or replace function public.studio_ig_ganhos()
returns table (media_id text, ini timestamptz, fim timestamptz, curtidas numeric, comentarios numeric, compartilhamentos numeric, salvos numeric)
language sql stable security definer
set search_path = public as $$
  with l as (
    select x.media_id, m.publicado_em, x.coletado_em, x.curtidas, x.comentarios, x.compartilhamentos, x.salvos,
           lag(x.coletado_em) over w as antes, lag(x.curtidas) over w as a_cur, lag(x.comentarios) over w as a_com,
           lag(x.compartilhamentos) over w as a_cpt, lag(x.salvos) over w as a_sal
      from studio_ig_midia_metricas x join studio_ig_midias m on m.media_id = x.media_id
     where m.publicado_em is not null and x.coletado_em > m.publicado_em
       and coalesce(x.curtidas, x.comentarios, x.compartilhamentos, x.salvos) is not null
    window w as (partition by x.media_id order by x.coletado_em))
  select l.media_id, coalesce(l.antes, l.publicado_em), l.coletado_em,
         greatest(coalesce(l.curtidas - case when l.antes is null then 0 else l.a_cur end, 0), 0)::numeric,
         greatest(coalesce(l.comentarios - case when l.antes is null then 0 else l.a_com end, 0), 0)::numeric,
         greatest(coalesce(l.compartilhamentos - case when l.antes is null then 0 else l.a_cpt end, 0), 0)::numeric,
         greatest(coalesce(l.salvos - case when l.antes is null then 0 else l.a_sal end, 0), 0)::numeric
    from l;
$$;

-- as interações de cada hora do relógio, de p_de até p_ate. p_vao é a
-- maior distância entre leituras que ainda vale: o ganho se divide pelas
-- horas do intervalo, na proporção do tempo.
create or replace function public.studio_ig_por_hora(p_de timestamptz, p_ate timestamptz, p_vao interval default interval '3 hours')
returns table (hora timestamptz, curtidas numeric, comentarios numeric, compartilhamentos numeric, salvos numeric)
language sql stable security definer
set search_path = public as $$
  select h.h, sum(g.curtidas * f.f), sum(g.comentarios * f.f), sum(g.compartilhamentos * f.f), sum(g.salvos * f.f)
    from studio_ig_ganhos() g
    cross join lateral generate_series(date_trunc('hour', greatest(g.ini, p_de)), least(g.fim, p_ate), interval '1 hour') h(h)
    cross join lateral (select extract(epoch from least(g.fim, p_ate, h.h + interval '1 hour') - greatest(g.ini, p_de, h.h))
                               / extract(epoch from g.fim - g.ini) as f) f
   where g.fim > p_de and g.ini < p_ate and g.fim > g.ini and g.fim - g.ini <= p_vao and f.f > 0
   group by h.h;
$$;

-- o post como as três visões mostram
create or replace function public.studio_ig_post_curto(m public.studio_ig_midias)
returns jsonb language sql stable security definer
set search_path = public as $$
  select jsonb_build_object('media_id', m.media_id, 'publicado_em', m.publicado_em, 'produto', m.produto, 'tipo', m.tipo, 'link', m.link,
         'miniatura', coalesce(m.miniatura, m.media_url), 'titulo', coalesce(nullif(sp.titulo, ''), left(m.legenda, 120)),
         'codigo', sp.codigo, 'pilar', sp.pilar, 'formato', sp.formato)
    from (select 1) z left join studio_publicacoes sp on sp.id = m.publicacao_id;
$$;

-- ============================================================
-- 3. O MÊS: UM TOTAL POR DIA
-- ------------------------------------------------------------
-- fonte: conta (o que a Meta fechou para o dia) ou posts (a diferença
-- entre as leituras, com até 36 horas entre elas: a coleta é diária).
create or replace function public.studio_ig_dias(p_de date, p_ate date)
returns table (dia date, curtidas integer, comentarios integer, compartilhamentos integer, salvos integer, fonte text)
language sql stable security definer
set search_path = public as $$
  with conta as (
    select d.dia, d.curtidas, d.comentarios, d.compartilhamentos, d.salvos from studio_ig_conta_dia d
     where d.dia between p_de and p_ate and coalesce(d.curtidas, d.comentarios, d.compartilhamentos, d.salvos) is not null),
  posts as (
    select (h.hora at time zone 'America/Sao_Paulo')::date as dia, round(sum(h.curtidas))::integer as curtidas, round(sum(h.comentarios))::integer as comentarios,
           round(sum(h.compartilhamentos))::integer as compartilhamentos, round(sum(h.salvos))::integer as salvos
      from studio_ig_por_hora(p_de::timestamp at time zone 'America/Sao_Paulo', (p_ate + 1)::timestamp at time zone 'America/Sao_Paulo', interval '36 hours') h
     group by 1)
  select c.dia, c.curtidas, c.comentarios, c.compartilhamentos, c.salvos, 'conta' from conta c
  union all
  select p.dia, p.curtidas, p.comentarios, p.compartilhamentos, p.salvos, 'posts' from posts p
   where not exists (select 1 from conta c where c.dia = p.dia);
$$;

create or replace function public.studio_ig_mes(p_mes date default null)
returns jsonb language plpgsql stable security definer
set search_path = public as $$
declare
  v_hoje date := (now() at time zone 'America/Sao_Paulo')::date;
  v_de date := date_trunc('month', coalesce(p_mes, v_hoje))::date;
  v_ate date := (date_trunc('month', coalesce(p_mes, v_hoje)) + interval '1 month - 1 day')::date;
  v_desde date; v_dias jsonb; v_ult date; v_ant_de date; v_ant_ate date; v_ant jsonb;
begin
  if not public.studio_pode_acessar() then return jsonb_build_object('status', 'sem_permissao'); end if;
  select least((select min(dia) from studio_ig_conta_dia where coalesce(curtidas, comentarios, compartilhamentos, salvos) is not null),
               (select min((fim at time zone 'America/Sao_Paulo')::date) from studio_ig_ganhos() where fim - ini <= interval '36 hours')) into v_desde;
  select coalesce(jsonb_agg(to_jsonb(d) order by d.dia), '[]'::jsonb), max(d.dia) into v_dias, v_ult from studio_ig_dias(v_de, v_ate) d;
  -- o mês anterior até o mesmo dia, só quando ele foi coletado inteiro
  v_ant_de := (v_de - interval '1 month')::date;
  v_ant_ate := least(v_ant_de + (coalesce(v_ult, v_ate) - v_de), v_de - 1);
  if v_desde <= v_ant_de and v_ult is not null then
    select jsonb_build_object('ate', v_ant_ate, 'curtidas', sum(curtidas), 'comentarios', sum(comentarios),
           'compartilhamentos', sum(compartilhamentos), 'salvos', sum(salvos)) into v_ant from studio_ig_dias(v_ant_de, v_ant_ate);
  end if;
  return jsonb_build_object('status', 'ok', 'mes', v_de, 'desde', v_desde, 'hoje', v_hoje,
    'pesos', (select pesos_interacoes from studio_config limit 1),
    'dias', v_dias, 'anterior', v_ant,
    'posts', coalesce((select jsonb_agg(studio_ig_post_curto(m) order by m.publicado_em) from studio_ig_midias m
       where (m.publicado_em at time zone 'America/Sao_Paulo')::date between v_de and v_ate), '[]'::jsonb));
end $$;

-- ============================================================
-- 4. A SEMANA, HORA A HORA
-- ------------------------------------------------------------
-- p_inicio cai em qualquer dia da semana (começa na segunda). Com
-- p_semanas maior que 1, a média das semanas que terminam nela: a semana
-- típica da conta, só com as semanas que já tinham leitura.
create or replace function public.studio_ig_semana(p_inicio date default null, p_semanas integer default 1)
returns jsonb language plpgsql stable security definer
set search_path = public as $$
declare
  v_n integer := least(greatest(coalesce(p_semanas, 1), 1), 26);
  v_ini date := date_trunc('week', coalesce(p_inicio, (now() at time zone 'America/Sao_Paulo')::date))::date;
  v_desde date; v_de date; v_a timestamptz; v_b timestamptz;
begin
  if not public.studio_pode_acessar() then return jsonb_build_object('status', 'sem_permissao'); end if;
  select min((ini at time zone 'America/Sao_Paulo')::date) into v_desde from studio_ig_ganhos() where fim - ini <= interval '3 hours';
  v_n := greatest(1, least(v_n, (v_ini - date_trunc('week', coalesce(v_desde, v_ini))::date) / 7 + 1));
  v_de := v_ini - 7 * (v_n - 1);
  v_a := v_de::timestamp at time zone 'America/Sao_Paulo'; v_b := (v_ini + 7)::timestamp at time zone 'America/Sao_Paulo';
  return jsonb_build_object('status', 'ok', 'inicio', v_ini, 'semanas', v_n, 'desde', v_desde,
    'pesos', (select pesos_interacoes from studio_config limit 1),
    'horas', coalesce((select jsonb_agg(to_jsonb(x) order by x.dia, x.hora) from (
        select extract(isodow from h.hora at time zone 'America/Sao_Paulo')::integer as dia, extract(hour from h.hora at time zone 'America/Sao_Paulo')::integer as hora,
               round(sum(h.curtidas) / v_n, 1) as curtidas, round(sum(h.comentarios) / v_n, 1) as comentarios,
               round(sum(h.compartilhamentos) / v_n, 1) as compartilhamentos, round(sum(h.salvos) / v_n, 1) as salvos
          from studio_ig_por_hora(v_a, v_b) h group by 1, 2) x), '[]'::jsonb),
    'sem_hora', (select jsonb_build_object('curtidas', round(coalesce(sum(s * curtidas), 0) / v_n), 'comentarios', round(coalesce(sum(s * comentarios), 0) / v_n),
               'compartilhamentos', round(coalesce(sum(s * compartilhamentos), 0) / v_n), 'salvos', round(coalesce(sum(s * salvos), 0) / v_n))
          from (select 1 as s, t.* from studio_ig_por_hora(v_a, v_b, interval '36 hours') t union all select -1, t.* from studio_ig_por_hora(v_a, v_b) t) z),
    'posts', coalesce((select jsonb_agg(studio_ig_post_curto(m) order by m.publicado_em) from studio_ig_midias m
       where m.publicado_em >= v_a and m.publicado_em < v_b), '[]'::jsonb),
    -- o que vai sair: nesta semana ou, na semana típica, nos próximos 7 dias
    'programados', coalesce((
       select jsonb_agg(jsonb_build_object('codigo', p.codigo, 'titulo', p.titulo, 'status', p.status, 'formato', p.formato, 'data_publicacao', p.data_publicacao) order by p.data_publicacao)
         from studio_publicacoes p where p.status in ('producao', 'aprovacao', 'pronta') and 'instagram' = any (p.redes)
          and p.data_publicacao >= greatest(now(), case when coalesce(p_semanas, 1) > 1 then now() else v_a end)
          and p.data_publicacao < case when coalesce(p_semanas, 1) > 1 then now() + interval '7 days' else v_b end), '[]'::jsonb));
end $$;

-- ============================================================
-- 5. A ARRANCADA: AS PRIMEIRAS 12 HORAS DE CADA POST
-- ------------------------------------------------------------
create or replace function public.studio_ig_arrancada(p_dias integer default 90)
returns jsonb language plpgsql stable security definer
set search_path = public as $$
declare v_dias integer := least(greatest(coalesce(p_dias, 90), 7), 730);
begin
  if not public.studio_pode_acessar() then return jsonb_build_object('status', 'sem_permissao'); end if;
  return (
    with m as (
      select x.* from studio_ig_midias x
       where x.publicado_em >= now() - make_interval(days => v_dias) and coalesce(x.produto, 'FEED') <> 'STORY'),
    l as (   -- as leituras, com o zero da publicação
      select media_id, publicado_em, publicado_em as em, 0 as curtidas from m
      union all select x.media_id, m.publicado_em, x.coletado_em, x.curtidas from studio_ig_midia_metricas x join m on m.media_id = x.media_id
       where x.curtidas is not null and x.coletado_em > m.publicado_em),
    s as (   -- cada leitura com a seguinte
      select l.*, lead(em) over w as prox, lead(curtidas) over w as prox_c from l window w as (partition by media_id order by em)),
    c as (   -- o acumulado em cada hora, entre a leitura de antes e a de depois
      select s.media_id, h.h, case
               when s.prox - s.em <= interval '3 hours'
                 then s.curtidas + (s.prox_c - s.curtidas) * extract(epoch from t.t - s.em) / extract(epoch from s.prox - s.em)
               -- às 48 horas a coleta de hora em hora já parou: vale a última leitura
               when h.h = 48 and s.em > s.publicado_em and t.t - s.em <= interval '3 hours' and t.t <= now() then s.curtidas end as v
        from s cross join (select generate_series(0, 12) as h union all select 48) h
        cross join lateral (select s.publicado_em + make_interval(hours => h.h) as t) t
       where s.em <= t.t and (s.prox is null or s.prox > t.t)),
    k as (
      select media_id, round(max(v) filter (where h = 12), 1) as em_12h, round(max(v) filter (where h = 48), 1) as em_48h,
             jsonb_agg(round(v, 1) order by h) filter (where h <= 12) as curva from c group by media_id),
    u as (   -- a última leitura dentro das 12 horas
      select distinct on (media_id) media_id, curtidas as ate_agora, extract(epoch from em - publicado_em) / 60 as minutos
        from l where em > publicado_em and em <= publicado_em + interval '12 hours' order by media_id, em desc),
    r as (
      select k.*, u.ate_agora, u.minutos, m.publicado_em,
             case when k.em_12h is not null then true when m.publicado_em > now() - interval '15 hours' and u.minutos >= 30 then false end as completo
        from m join k on k.media_id = m.media_id left join u on u.media_id = m.media_id)
    select jsonb_build_object('status', 'ok', 'dias', v_dias,
      'sem_leitura', (select count(*) from r where completo is null),
      'posts', coalesce((select jsonb_agg(studio_ig_post_curto(m) || jsonb_build_object('completo', r.completo, 'curva', r.curva, 'em_48h', r.em_48h,
           'curtidas', round(case when r.completo then r.em_12h else r.ate_agora end), 'minutos', case when r.completo then 720 else round(r.minutos) end,
           'por_minuto', round(case when r.completo then r.em_12h / 720 else r.ate_agora / r.minutos end, 4)) order by r.publicado_em desc)
         from r join studio_ig_midias m on m.media_id = r.media_id where r.completo is not null), '[]'::jsonb)));
end $$;

-- ============================================================
-- 6. O DIA, POR INTEIRO
-- ------------------------------------------------------------
-- O relatório de um dia: o total e os 28 dias de antes, para comparar;
-- as horas; quanto cada post rendeu nele, seja de quando for; o que saiu;
-- os números da conta; e o que havia na agenda que a equipe toda vê
-- (evento só de convidados ou privado não entra).
create or replace function public.studio_ig_dia(p_dia date)
returns jsonb language plpgsql stable security definer
set search_path = public as $$
declare
  v_a timestamptz := p_dia::timestamp at time zone 'America/Sao_Paulo';
  v_b timestamptz := (p_dia + 1)::timestamp at time zone 'America/Sao_Paulo';
begin
  if not public.studio_pode_acessar() then return jsonb_build_object('status', 'sem_permissao'); end if;
  if p_dia is null then return jsonb_build_object('status', 'invalido', 'campo', 'dia'); end if;
  return jsonb_build_object('status', 'ok', 'dia', p_dia,
    'total', (select to_jsonb(d) from studio_ig_dias(p_dia, p_dia) d),
    'antes', coalesce((select jsonb_agg(to_jsonb(d) order by d.dia) from studio_ig_dias(p_dia - 28, p_dia - 1) d), '[]'::jsonb),
    'horas', coalesce((select jsonb_agg(jsonb_build_object('hora', extract(hour from h.hora at time zone 'America/Sao_Paulo')::integer,
         'curtidas', round(h.curtidas, 1), 'comentarios', round(h.comentarios, 1), 'compartilhamentos', round(h.compartilhamentos, 1), 'salvos', round(h.salvos, 1)) order by h.hora)
       from studio_ig_por_hora(v_a, v_b) h), '[]'::jsonb),
    'origem', coalesce((select jsonb_agg(studio_ig_post_curto(m) || jsonb_build_object('curtidas', round(o.curtidas), 'comentarios', round(o.comentarios),
         'compartilhamentos', round(o.compartilhamentos), 'salvos', round(o.salvos)) order by m.publicado_em desc)
       from (select g.media_id, sum(g.curtidas * f.f) as curtidas, sum(g.comentarios * f.f) as comentarios, sum(g.compartilhamentos * f.f) as compartilhamentos, sum(g.salvos * f.f) as salvos
               from studio_ig_ganhos() g
               cross join lateral (select extract(epoch from least(g.fim, v_b) - greatest(g.ini, v_a)) / extract(epoch from g.fim - g.ini) as f) f
              where g.fim > v_a and g.ini < v_b and g.fim > g.ini and g.fim - g.ini <= interval '36 hours' group by g.media_id) o
       join studio_ig_midias m on m.media_id = o.media_id
      where round(o.curtidas) + round(o.comentarios) + round(o.compartilhamentos) + round(o.salvos) > 0), '[]'::jsonb),
    'posts', coalesce((select jsonb_agg(studio_ig_post_curto(m) || jsonb_build_object('alcance', u.alcance, 'interacoes', u.interacoes) order by m.publicado_em)
       from studio_ig_midias m left join lateral (select x.alcance, x.interacoes from studio_ig_midia_metricas x where x.media_id = m.media_id order by x.coletado_em desc limit 1) u on true
      where m.publicado_em >= v_a and m.publicado_em < v_b), '[]'::jsonb),
    'ultimo', (select studio_ig_post_curto(m) from studio_ig_midias m where m.publicado_em < v_a order by m.publicado_em desc limit 1),
    'conta', (select to_jsonb(c) - 'coletado_em' from studio_ig_conta_dia c where c.dia = p_dia),
    'conta_media', (select jsonb_build_object('dias', count(*), 'alcance', round(avg(c.alcance), 1), 'visualizacoes', round(avg(c.visualizacoes), 1), 'visitas_perfil', round(avg(c.visitas_perfil), 1),
         'seguidores_novos', round(avg(c.seguidores_novos), 1), 'deixaram_de_seguir', round(avg(c.deixaram_de_seguir), 1))
       from studio_ig_conta_dia c where c.dia between p_dia - 28 and p_dia - 1),
    'agenda', coalesce((select jsonb_agg(jsonb_build_object('titulo', a.titulo, 'tipo', a.tipo, 'hora', to_char(a.hora, 'HH24:MI')) order by a.hora nulls first, a.titulo) from (
         select e.titulo, 'evento' as tipo, e.hora_inicio as hora from eventos e
          where e.visibilidade = 'equipe' and coalesce(e.status, '') <> 'Cancelado' and e.data <= p_dia and coalesce(e.data_fim, e.data) >= p_dia
         union all
         select c.titulo, coalesce(c.tipo, 'evento'), null::time from calendario_itens c
          where c.registro is null and c.data_inicio <= p_dia and coalesce(c.data_fim, c.data_inicio) >= p_dia) a), '[]'::jsonb));
end $$;

-- ============================================================
-- 7. QUEM CHAMA
-- ------------------------------------------------------------
do $$
declare f text;
begin
  -- as visões e os pesos: quem está logado (cada função confere o resto)
  foreach f in array array['studio_ig_mes(date)', 'studio_ig_semana(date, integer)', 'studio_ig_arrancada(integer)', 'studio_ig_dia(date)', 'studio_ig_pesos_salvar(jsonb)'] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
  -- as contas de dentro: ninguém de fora
  foreach f in array array['studio_ig_ganhos()', 'studio_ig_por_hora(timestamptz, timestamptz, interval)', 'studio_ig_dias(date, date)',
                           'studio_ig_post_curto(public.studio_ig_midias)'] loop
    execute format('revoke execute on function public.%s from public, anon, authenticated', f);
  end loop;
end $$;

insert into public.migracoes (id, descricao) values
  ('studio-1.9.0_interacoes', 'Studio 1.9.0: quando as pessoas interagem. studio_config.pesos_interacoes e studio_ig_pesos_salvar; studio_ig_mes (um total por dia), studio_ig_semana (hora a hora), studio_ig_dia (o relatório de um dia) e studio_ig_arrancada (as curtidas das primeiras 12 horas), do que a coleta já guarda')
on conflict (id) do nothing;
