-- ============================================================
-- STUDIO 1.10.0 — MIGRAÇÃO · NeuroDynamics
-- CADA INDICADOR CONTRA A SUA META.
--
-- As telas mostram, ao lado de cada número, um rosto satisfeito ou
-- insatisfeito. A meta é a mediana do próprio histórico: a janela de
-- agora contra as janelas do mesmo tamanho nos 12 meses de antes. As
-- funções daqui devolvem as janelas, cruas; a mediana, a escolha da base
-- de comparação e as observações são da tela (src/instagram/metas.ts).
--
--   AS JANELAS     dias (7, 14, 30, 90, 180 ou 365, terminando no último
--                  dia lido), semana (até o mesmo dia da semana), mês (até
--                  o mesmo dia do mês) ou dia (o mesmo dia da semana).
--   O ALCANCE      e as contas engajadas não se somam: quem viu na terça e
--                  na quarta é uma conta só. O total da Meta para a janela
--                  vem à parte da soma dos dias (…_dias), e a tela compara
--                  total com total ou soma com soma, nunca um com o outro.
--   SEM LEITURA    uma janela com dias faltando volta vazia, não menor.
--                  Tolera um dia em cada 14.
--   O CRONOGRAMA   o que saiu no dia marcado (ou até 2 horas da hora
--                  marcada) sobre o que estava marcado. O que venceu sem
--                  sair conta contra, e remarcar depois de vencido não
--                  apaga: a data perdida está em studio_historico.
--   O POST         comparado com os outros na mesma idade: a leitura de
--                  cada um mais perto do tempo no ar que este tem.
--
-- A Edge Function studio-instagram passa a buscar o passado aos poucos,
-- um lote por dia, e guarda aqui até onde chegou.
--
-- Pré-requisito: o Studio 1.9.0 (as interações).
-- Segura para rodar mais de uma vez.
-- COMO USAR: cole o arquivo INTEIRO no SQL Editor e Run.
-- ============================================================

do $$ begin
  if to_regprocedure('public.studio_ig_arrancada(integer)') is null then
    raise exception using message = 'Falta aplicar a db/studio-1.9.0_interacoes.sql antes desta migração.';
  end if;
end $$;

-- ============================================================
-- 1. ATÉ ONDE A BUSCA DO PASSADO CHEGOU
-- ------------------------------------------------------------
alter table public.studio_integracoes add column if not exists historico_desde date;
alter table public.studio_integracoes add column if not exists historico_fim timestamptz;
alter table public.studio_integracoes add column if not exists historico_posts_desde timestamptz;
alter table public.studio_integracoes add column if not exists historico_posts_fim timestamptz;
comment on column public.studio_integracoes.historico_desde is
  'O dia mais antigo da conta que a coleta já pediu à Meta. A próxima execução diária continua daqui para trás (1.10.0).';
comment on column public.studio_integracoes.historico_fim is 'Quando a Meta parou de devolver dias antigos da conta: a busca do passado acabou (1.10.0).';
comment on column public.studio_integracoes.historico_posts_desde is 'O post mais antigo já lido na busca do passado (1.10.0).';
comment on column public.studio_integracoes.historico_posts_fim is 'Quando acabaram os posts antigos com métricas: a Meta as guarda por 2 anos (1.10.0).';

-- ============================================================
-- 2. AS JANELAS
-- ------------------------------------------------------------
-- k = 0 é a de agora; 1, 2, 3… as de antes, sem se sobrepor. São 12 meses
-- de história, ou quatro janelas quando elas passam de 90 dias. k = -1 é o
-- mesmo período do ano anterior, 52 semanas antes (o mesmo dia da semana):
-- no mês, na semana e no dia, ela já é uma das janelas.
create or replace function public.studio_janelas(p_modo text, p_dias integer, p_ate date)
returns table (k integer, de date, ate date)
language sql immutable
set search_path = public as $$
  select x.k, p_ate - x.k * p_dias - p_dias + 1, p_ate - x.k * p_dias
    from generate_series(0, greatest(365, 4 * p_dias) / p_dias) x(k) where p_modo = 'dias'
  union all select -1, p_ate - 364 - p_dias + 1, p_ate - 364 where p_modo = 'dias'
  union all select x.k, date_trunc('week', p_ate)::date - 7 * x.k, p_ate - 7 * x.k from generate_series(0, 52) x(k) where p_modo = 'semana'
  union all select x.k, p_ate - 7 * x.k, p_ate - 7 * x.k from generate_series(0, 52) x(k) where p_modo = 'dia'
  union all select x.k, i.i, case when p_ate = (date_trunc('month', p_ate) + interval '1 month - 1 day')::date then i.fim else least(i.fim, i.i + (p_ate - date_trunc('month', p_ate)::date)) end
    from generate_series(0, 12) x(k)
    cross join lateral (select (date_trunc('month', p_ate) - make_interval(months => x.k))::date as i,
                               (date_trunc('month', p_ate) - make_interval(months => x.k) + interval '1 month - 1 day')::date as fim) i where p_modo = 'mes';
$$;

-- a conta em cada janela. p_ref: um dia da semana, do mês ou o próprio dia.
create or replace function public.studio_ig_tendencias(p_modo text default 'dias', p_dias integer default 30, p_ref date default null)
returns jsonb language plpgsql stable security definer
set search_path = public as $$
declare
  v_modo text := case when p_modo in ('dias', 'semana', 'mes', 'dia') then p_modo else 'dias' end;
  v_dias integer := case when p_dias in (7, 14, 30, 90, 180, 365) then p_dias else 30 end;
  v_ontem date := (now() at time zone 'America/Sao_Paulo')::date - 1;
  v_lido date; v_ate date; v_de date; v_falta_de date; v_falta_ate date;
begin
  if not public.studio_pode_acessar() then return jsonb_build_object('status', 'sem_permissao'); end if;
  -- as janelas de dias terminam onde o painel termina
  select max(p.ate) into v_lido from studio_ig_conta_periodos p where p.dias = v_dias;
  v_lido := least(coalesce(v_lido, (select max(d.dia) from studio_ig_conta_dia d)), v_ontem);
  v_ate := case v_modo
    when 'semana' then least(date_trunc('week', coalesce(p_ref, v_ontem))::date + 6, v_ontem)
    when 'mes' then least((date_trunc('month', coalesce(p_ref, v_ontem)) + interval '1 month - 1 day')::date, v_ontem)
    when 'dia' then coalesce(p_ref, v_ontem)
    -- uma coleta parada há mais de uma semana não é a janela de agora
    else case when v_lido >= v_ontem - 7 then v_lido else v_ontem end end;
  -- o mês, a semana ou o dia que ainda não tem um dia fechado
  if v_ate > v_ontem or (v_modo = 'mes' and v_ate < date_trunc('month', coalesce(p_ref, v_ontem))::date)
     or (v_modo = 'semana' and v_ate < date_trunc('week', coalesce(p_ref, v_ontem))::date) then
    return jsonb_build_object('status', 'ok', 'modo', v_modo, 'dias', v_dias, 'ate', v_ate, 'aberta', true, 'janelas', '[]'::jsonb);
  end if;
  select min(j.de) into v_de from studio_janelas(v_modo, v_dias, v_ate) j;
  -- os dias que a conta não respondeu, desde a primeira leitura, vêm das leituras dos posts
  select min(g.d), max(g.d) into v_falta_de, v_falta_ate
    from generate_series(greatest(v_de, (select min(dia) from studio_ig_conta_dia where curtidas is not null)), v_ate, interval '1 day') s(t)
    cross join lateral (select s.t::date as d) g
   where v_modo <> 'dias' and not exists (select 1 from studio_ig_conta_dia c where c.dia = g.d and coalesce(c.curtidas, c.comentarios, c.compartilhamentos, c.salvos) is not null);
  return (
    with j as materialized (select x.*, x.ate - x.de + 1 as n from studio_janelas(v_modo, v_dias, v_ate) x),
    tipos as materialized (
      select c.dia, c.curtidas, c.comentarios, c.compartilhamentos, c.salvos from studio_ig_conta_dia c
       where c.dia between v_de and v_ate and coalesce(c.curtidas, c.comentarios, c.compartilhamentos, c.salvos) is not null
      union all
      select f.dia, f.curtidas, f.comentarios, f.compartilhamentos, f.salvos from studio_ig_dias(coalesce(v_falta_de, date '1970-01-02'), coalesce(v_falta_ate, date '1970-01-01')) f
       where v_falta_de is not null and f.fonte = 'posts'),
    t as (
      select j.k, sum(x.curtidas) as curtidas, sum(x.comentarios) as comentarios, sum(x.compartilhamentos) as compartilhamentos, sum(x.salvos) as salvos
        from j join tipos x on x.dia between j.de and j.ate group by j.k, j.n having count(*) >= j.n - j.n / 14),
    -- cada medida só vale com os dias dela lidos
    c as (
      select j.k, count(*) as lidos,
             case when count(d.alcance) >= j.n - j.n / 14 then sum(d.alcance) end as alcance,
             case when count(d.visualizacoes) >= j.n - j.n / 14 then sum(d.visualizacoes) end as visualizacoes,
             case when count(d.contas_engajadas) >= j.n - j.n / 14 then sum(d.contas_engajadas) end as engajadas,
             case when count(d.interacoes) >= j.n - j.n / 14 then sum(d.interacoes) end as interacoes,
             case when count(d.seguidores_novos) >= j.n - j.n / 14 then sum(d.seguidores_novos) end as novos,
             case when count(d.deixaram_de_seguir) >= j.n - j.n / 14 then sum(d.deixaram_de_seguir) end as deixaram
        from j join studio_ig_conta_dia d on d.dia between j.de and j.ate group by j.k, j.n),
    r as (   -- as curtidas por minuto dos posts que saíram na janela
      select j.k, round(avg((p->>'por_minuto')::numeric), 4) as ritmo, count(*) as ritmo_posts
        from (select 1 where v_modo = 'dias' and exists (select 1 from studio_ig_midia_metricas)) z
        cross join lateral jsonb_array_elements(studio_ig_arrancada(730)->'posts') p
        join j on ((p->>'publicado_em')::timestamptz at time zone 'America/Sao_Paulo')::date between j.de and j.ate
       where (p->>'completo')::boolean group by j.k)
    select jsonb_build_object('status', 'ok', 'modo', v_modo, 'dias', v_dias, 'ate', v_ate, 'aberta', false,
      'desde', (select min(dia) from studio_ig_conta_dia), 'pesos', (select pesos_interacoes from studio_config limit 1),
      'historico', (select jsonb_build_object('desde', i.historico_desde, 'completo', i.historico_fim is not null) from studio_integracoes i where i.rede = 'instagram'),
      'janelas', coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('k', j.k, 'de', j.de, 'ate', j.ate,
        'alcance', p.alcance, 'visualizacoes', p.visualizacoes, 'engajadas', p.contas_engajadas, 'interacoes', p.interacoes,
        'alcance_dias', c.alcance, 'visualizacoes_dias', c.visualizacoes, 'engajadas_dias', c.engajadas, 'interacoes_dias', c.interacoes,
        'novos', c.novos, 'deixaram', c.deixaram,
        'curtidas', t.curtidas, 'comentarios', t.comentarios, 'compartilhamentos', t.compartilhamentos, 'salvos', t.salvos,
        'ritmo', r.ritmo, 'ritmo_posts', r.ritmo_posts)) order by j.k)
        filter (where j.k = 0 or p.dias is not null or c.k is not null or t.k is not null or r.k is not null), '[]'::jsonb))
      from j left join c on c.k = j.k left join t on t.k = j.k left join r on r.k = j.k
      left join studio_ig_conta_periodos p on v_modo = 'dias' and p.dias = v_dias and p.ate = j.ate);
end $$;

-- ============================================================
-- 3. O CRONOGRAMA
-- ------------------------------------------------------------
-- cada data que uma publicação teve e que já passou. A que foi remarcada
-- depois de vencida continua aqui, como perdida.
create or replace function public.studio_marcadas()
returns table (id uuid, codigo text, titulo text, status text, formato text, marcada timestamptz, saiu timestamptz, no_prazo boolean, remarcada boolean)
language sql stable security definer
set search_path = public as $$
  with p as (
    select x.id, x.codigo, x.titulo, x.status, x.formato, x.data_publicacao,
           case when x.status = 'publicada' then coalesce((select min(m.publicado_em) from studio_ig_midias m where m.publicacao_id = x.id), x.publicado_em) end as saiu
      from studio_publicacoes x where x.status <> 'arquivada'),
  h as (
    select h.publicacao_id, h.criado_em, lag(h.quando) over (partition by h.publicacao_id order by h.criado_em, h.id) as antes
      from (select y.*, case when y.detalhe ~ '^\d{2}/\d{2}/\d{4} \d{2}:\d{2}$'
                             then to_timestamp(y.detalhe, 'DD/MM/YYYY HH24:MI')::timestamp at time zone 'America/Sao_Paulo' end as quando
              from studio_historico y where y.acao = 'agendou') h)
  select p.id, p.codigo, p.titulo, p.status, p.formato, p.data_publicacao, p.saiu,
         coalesce((p.saiu at time zone 'America/Sao_Paulo')::date = (p.data_publicacao at time zone 'America/Sao_Paulo')::date
                  or abs(extract(epoch from p.saiu - p.data_publicacao)) <= 7200, false), false
    from p where p.data_publicacao < now()
  union all
  select p.id, p.codigo, p.titulo, p.status, p.formato, h.antes, p.saiu, false, true
    from h join p on p.id = h.publicacao_id where h.antes < h.criado_em and (p.saiu is null or p.saiu > h.criado_em) and h.antes is distinct from p.data_publicacao;
$$;

create or replace function public.studio_cronograma(p_dias integer default 30)
returns jsonb language plpgsql stable security definer
set search_path = public as $$
declare
  v_dias integer := case when p_dias in (7, 14, 30, 90, 180, 365) then p_dias else 30 end;
  v_ate date := (now() at time zone 'America/Sao_Paulo')::date - 1;
  v_conta boolean := exists (select 1 from studio_ig_midias where coalesce(produto, 'FEED') <> 'STORY');
begin
  if not public.studio_pode_acessar() then return jsonb_build_object('status', 'sem_permissao'); end if;
  return (
    with j as materialized (select x.* from studio_janelas('dias', v_dias, v_ate) x),
    -- os posts da conta ou, sem o Instagram, o que a equipe marcou como publicado
    s as materialized (
      select (m.publicado_em at time zone 'America/Sao_Paulo')::date as dia from studio_ig_midias m where v_conta and m.publicado_em is not null and coalesce(m.produto, 'FEED') <> 'STORY'
      union all select (p.publicado_em at time zone 'America/Sao_Paulo')::date from studio_publicacoes p where not v_conta and p.status = 'publicada' and p.publicado_em is not null),
    m as materialized (select x.*, (x.marcada at time zone 'America/Sao_Paulo')::date as dia from studio_marcadas() x),
    a as (select j.k, count(*) as marcados, count(*) filter (where m.no_prazo) as no_prazo from j join m on m.dia between j.de and j.ate group by j.k)
    select jsonb_build_object('status', 'ok', 'dias', v_dias, 'ate', v_ate, 'fonte', case when v_conta then 'conta' else 'studio' end,
      'janelas', (select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('k', j.k, 'de', j.de, 'ate', j.ate,
           -- antes do primeiro post não há zero, há falta de leitura; a de agora conta sempre o que saiu
           'posts', case when j.de >= (select min(dia) from s) or (j.k = 0 and exists (select 1 from s)) then (select count(*) from s where s.dia between j.de and j.ate) end,
           'marcados', a.marcados, 'no_prazo', a.no_prazo)) order by j.k)
         from j left join a on a.k = j.k where j.k = 0 or a.k is not null or j.de >= (select min(dia) from s)),
      'marcadas', coalesce((select jsonb_agg(to_jsonb(m) - 'id' - 'dia' order by m.marcada) from m join j on j.k = 0 and m.dia between j.de and j.ate), '[]'::jsonb)));
end $$;

-- ============================================================
-- 4. UM POST CONTRA OS OUTROS, NA MESMA IDADE
-- ------------------------------------------------------------
-- Sem p_media, o último que saiu. De cada outro post dos 12 meses de
-- antes, a leitura mais perto da idade deste, a até um quarto dela (ou 3
-- horas). Depois de 30 dias um post quase não muda: vale qualquer
-- leitura dali em diante.
create or replace function public.studio_ig_na_idade(p_media text default null)
returns jsonb language plpgsql stable security definer
set search_path = public as $$
declare m public.studio_ig_midias; x public.studio_ig_midia_metricas; v_h numeric; v_b numeric;
begin
  if not public.studio_pode_acessar() then return jsonb_build_object('status', 'sem_permissao'); end if;
  select * into m from studio_ig_midias q where coalesce(q.produto, 'FEED') <> 'STORY' and q.publicado_em is not null and (p_media is null or q.media_id = p_media)
   order by q.publicado_em desc limit 1;
  select * into x from studio_ig_midia_metricas q where q.media_id = m.media_id and coalesce(q.alcance, q.interacoes) is not null order by q.coletado_em desc limit 1;
  if x.media_id is null then return jsonb_build_object('status', 'ok', 'post', null, 'outros', '[]'::jsonb); end if;
  v_h := extract(epoch from x.coletado_em - m.publicado_em) / 3600; v_b := least(v_h, 720);
  return jsonb_build_object('status', 'ok', 'horas', round(v_h),
    'post', studio_ig_post_curto(m) || jsonb_build_object('alcance', x.alcance, 'interacoes', x.interacoes, 'salvos', x.salvos, 'compartilhamentos', x.compartilhamentos),
    'outros', coalesce((select jsonb_agg(studio_ig_post_curto(o) - 'miniatura' || jsonb_build_object('alcance', l.alcance, 'interacoes', l.interacoes, 'salvos', l.salvos, 'compartilhamentos', l.compartilhamentos) order by o.publicado_em)
      from studio_ig_midias o
      cross join lateral (select q.* from (select y.*, extract(epoch from y.coletado_em - o.publicado_em) / 3600 as h from studio_ig_midia_metricas y where y.media_id = o.media_id and coalesce(y.alcance, y.interacoes) is not null) q
        where q.h >= v_b - greatest(3, v_b / 4) and (v_h >= 720 or q.h <= v_h + greatest(3, v_h / 4))
        order by abs(q.h - v_h) limit 1) l
     where o.media_id <> m.media_id and coalesce(o.produto, 'FEED') <> 'STORY' and o.publicado_em < m.publicado_em and o.publicado_em >= m.publicado_em - interval '365 days'), '[]'::jsonb));
end $$;

-- ============================================================
-- 5. O QUE HÁ DENTRO DE UMA JANELA
-- ------------------------------------------------------------
-- os dias da conta, os posts que saíram e quanto cada formato rendia nos
-- 12 meses de antes: de onde a tela tira as observações.
create or replace function public.studio_ig_dentro(p_de date, p_ate date)
returns jsonb language plpgsql stable security definer
set search_path = public as $$
declare v_a timestamptz := p_de::timestamp at time zone 'America/Sao_Paulo'; v_b timestamptz := (p_ate + 1)::timestamp at time zone 'America/Sao_Paulo';
begin
  if not public.studio_pode_acessar() then return jsonb_build_object('status', 'sem_permissao'); end if;
  if p_de is null or p_ate is null or p_ate < p_de or p_ate - p_de > 366 then return jsonb_build_object('status', 'invalido', 'campo', 'de'); end if;
  return (
    with b as (
      select m.publicado_em, studio_ig_post_curto(m) as curto, u.alcance, u.interacoes, u.visualizacoes, u.curtidas, u.comentarios, u.salvos, u.compartilhamentos, u.seguiram
        from studio_ig_midias m
        left join lateral (select x.* from studio_ig_midia_metricas x where x.media_id = m.media_id order by x.coletado_em desc limit 1) u on true
       where m.publicado_em >= v_a - interval '365 days' and m.publicado_em < v_b and coalesce(m.produto, 'FEED') <> 'STORY')
    select jsonb_build_object('status', 'ok', 'de', p_de, 'ate', p_ate,
      'dias', coalesce((select jsonb_agg(jsonb_build_object('dia', d.dia, 'alcance', d.alcance, 'visualizacoes', d.visualizacoes, 'engajadas', d.contas_engajadas, 'interacoes', d.interacoes,
          'novos', d.seguidores_novos, 'deixaram', d.deixaram_de_seguir, 'curtidas', d.curtidas, 'comentarios', d.comentarios, 'compartilhamentos', d.compartilhamentos, 'salvos', d.salvos) order by d.dia)
        from studio_ig_conta_dia d where d.dia between p_de and p_ate), '[]'::jsonb),
      'posts', coalesce((select jsonb_agg(b.curto || jsonb_build_object('alcance', b.alcance, 'interacoes', b.interacoes, 'visualizacoes', b.visualizacoes, 'curtidas', b.curtidas, 'comentarios', b.comentarios,
          'salvos', b.salvos, 'compartilhamentos', b.compartilhamentos, 'seguiram', b.seguiram) order by b.publicado_em) from b where b.publicado_em >= v_a), '[]'::jsonb),
      'antes', coalesce((select jsonb_agg(to_jsonb(g)) from (select b.curto->>'produto' as produto, b.curto->>'tipo' as tipo, b.curto->>'formato' as formato, count(*) as posts,
          sum(b.alcance) as alcance, sum(b.interacoes) as interacoes, sum(b.visualizacoes) as visualizacoes from b where b.publicado_em < v_a group by 1, 2, 3) g), '[]'::jsonb)));
end $$;

-- ============================================================
-- 6. QUEM CHAMA
-- ------------------------------------------------------------
do $$
declare f text;
begin
  foreach f in array array['studio_ig_tendencias(text, integer, date)', 'studio_cronograma(integer)', 'studio_ig_na_idade(text)', 'studio_ig_dentro(date, date)'] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
  foreach f in array array['studio_janelas(text, integer, date)', 'studio_marcadas()'] loop
    execute format('revoke execute on function public.%s from public, anon, authenticated', f);
  end loop;
end $$;

insert into public.migracoes (id, descricao) values
  ('studio-1.10.0_tendencias', 'Studio 1.10.0: cada indicador contra a sua meta. studio_ig_tendencias (a conta em janelas de dias, semana, mês ou dia, 12 meses para trás), studio_cronograma (posts por janela e o que saiu na data marcada), studio_ig_na_idade (o post contra os outros na mesma idade) e studio_ig_dentro (os dias, os posts e os formatos de uma janela); studio_integracoes.historico_* (até onde a busca do passado chegou)')
on conflict (id) do nothing;
