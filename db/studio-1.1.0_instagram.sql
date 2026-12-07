-- ============================================================
-- STUDIO 1.1.0 — MIGRAÇÃO · NeuroDynamics
-- O INSTAGRAM CONECTADO, E OS NÚMEROS DA CONTA.
--
-- O Studio lê a conta do Instagram da equipe pela API oficial da Meta
-- e guarda os números aqui, dia a dia, para o painel, os publicados e
-- o analytics. Só leitura: a publicação automática é a 1.2.0.
--
--   INTEGRAÇÃO   a conta conectada (uma linha): quem é, quando
--                sincronizou, o último erro. O TOKEN NÃO MORA AQUI:
--                fica no Vault (studio_instagram_token), e só a Edge
--                Function studio-instagram o lê, com a service role.
--   A CONTA      um retrato por dia (seguidores, alcance,
--                visualizações, interações…) e os totais da Meta para
--                7, 14 e 30 dias. O alcance de vários dias NÃO é a soma
--                do alcance de cada dia (a mesma pessoa contaria duas
--                vezes): por isso os totais vêm à parte, prontos.
--   OS POSTS     todos os posts da conta, também os feitos fora do
--                Studio, ligados à publicação do Studio quando há
--                (pelo id do post ou pelo link), e as métricas de cada
--                um ao longo do tempo (uma linha por coleta).
--   O PÚBLICO    o retrato mais recente por idade, gênero, cidade e
--                país (a Meta só dá com 100 seguidores ou mais).
--   O RELÓGIO    o pg_cron chama a Edge Function pelo pg_net, com a
--                senha do Vault (o mesmo caminho do fila_chamar, da
--                v32): a coleta diária, a das últimas 48 horas de hora
--                em hora e a renovação do token.
--
-- Quem lê: quem entra no Studio (studio_pode_acessar). Quem escreve: só
-- a Edge Function, com a service role; e vincular um post antigo a uma
-- publicação, a gestão do Studio.
--
-- Pré-requisitos: v23 (o Studio) e v32 (o pg_net e o Vault). Mesmo
-- banco do SOMA; a linha desta migração vai para public.migracoes.
-- Segura para rodar mais de uma vez.
-- COMO USAR: cole o arquivo INTEIRO no SQL Editor e Run. Depois,
-- publique a Edge Function studio-instagram (supabase/functions/) e
-- conecte a conta em Studio › Configurações › Integrações.
-- ============================================================

do $$
begin
  if to_regclass('public.studio_publicacoes') is null or to_regprocedure('public.studio_pode_acessar()') is null then
    raise exception using message = 'Falta aplicar a v23 (o Studio) antes desta migração.';
  end if;
end $$;

-- a service role do Supabase (no PostgreSQL de teste, criada aqui)
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin bypassrls; end if;
end $$;

-- ============================================================
-- 1. A INTEGRAÇÃO
-- ------------------------------------------------------------
create table if not exists public.studio_integracoes (
  rede                 text primary key check (rede in ('instagram')),
  caminho              text not null default 'instagram_login' check (caminho in ('instagram_login','facebook_login')),
  conta_id             text,
  usuario              text,
  nome                 text,
  foto                 text,
  seguidores           integer,
  publicacoes          integer,
  token_expira_em      timestamptz,      -- vazio: o token do usuário do sistema não vence
  conectado_em         timestamptz,
  conectado_por        text,
  ultima_sincronizacao timestamptz,
  ultimo_erro          text,
  ultimo_erro_em       timestamptz,
  atualizado_em        timestamptz not null default now()
);
comment on table public.studio_integracoes is
  'A conta de cada rede que o Studio lê e onde publica. O token mora no Vault (studio_instagram_token); só a Edge Function o lê.';

-- ============================================================
-- 2. A CONTA, DIA A DIA, E OS TOTAIS DOS PERÍODOS
-- ------------------------------------------------------------
create table if not exists public.studio_ig_conta_dia (
  dia                 date primary key,
  seguidores          integer,
  seguidores_novos    integer,
  deixaram_de_seguir  integer,
  alcance             integer,
  visualizacoes       integer,
  contas_engajadas    integer,
  interacoes          integer,
  curtidas            integer,
  comentarios         integer,
  compartilhamentos   integer,
  salvos              integer,
  respostas           integer,
  cliques_link        integer,
  visitas_perfil      integer,
  coletado_em         timestamptz not null default now()
);
create table if not exists public.studio_ig_conta_periodos (
  dias              integer not null check (dias in (7, 14, 30)),
  ate               date not null,           -- o último dia do período (inclusive)
  alcance           integer,
  visualizacoes     integer,
  contas_engajadas  integer,
  interacoes        integer,
  coletado_em       timestamptz not null default now(),
  primary key (dias, ate)
);
comment on table public.studio_ig_conta_periodos is
  'Os totais da Meta (metric_type=total_value) para 7, 14 e 30 dias terminando em "ate". O alcance do período não é a soma dos dias.';

-- ============================================================
-- 3. OS POSTS E AS MÉTRICAS DE CADA UM
-- ------------------------------------------------------------
create table if not exists public.studio_ig_midias (
  media_id       text primary key,
  publicacao_id  uuid references public.studio_publicacoes(id) on delete set null,
  vinculo        text check (vinculo in ('studio','link','manual')),
  tipo           text,                 -- IMAGE, VIDEO, CAROUSEL_ALBUM
  produto        text,                 -- FEED, REELS, STORY
  link           text,
  legenda        text,
  publicado_em   timestamptz,
  miniatura      text,
  media_url      text,
  filhos         integer,
  curtidas       integer,
  comentarios    integer,
  atualizado_em  timestamptz not null default now()
);
create index if not exists studio_ig_midias_data on public.studio_ig_midias (publicado_em desc);
create index if not exists studio_ig_midias_pub on public.studio_ig_midias (publicacao_id);

create table if not exists public.studio_ig_midia_metricas (
  media_id           text not null references public.studio_ig_midias(media_id) on delete cascade,
  coletado_em        timestamptz not null default now(),
  horas              integer,          -- desde a publicação
  alcance            integer,
  visualizacoes      integer,
  curtidas           integer,
  comentarios        integer,
  salvos             integer,
  compartilhamentos  integer,
  interacoes         integer,
  visitas_perfil     integer,
  seguiram           integer,
  respostas          integer,
  tempo_medio_ms     integer,          -- Reels: o tempo médio assistido
  primary key (media_id, coletado_em)
);

alter table public.studio_publicacoes add column if not exists ig_media_id text;
create index if not exists studio_pub_ig_media on public.studio_publicacoes (ig_media_id);

-- ============================================================
-- 4. O PÚBLICO E O REGISTRO DAS EXECUÇÕES
-- ------------------------------------------------------------
create table if not exists public.studio_ig_publico (
  recorte      text primary key check (recorte in ('idade','genero','cidade','pais')),
  dados        jsonb not null default '{}'::jsonb,       -- {"25-34": 120, "35-44": 80…}
  coletado_em  timestamptz not null default now()
);
create table if not exists public.studio_ig_execucoes (
  id       bigserial primary key,
  acao     text not null,
  origem   text,
  inicio   timestamptz not null default now(),
  fim      timestamptz,
  status   text not null default 'rodando',
  detalhe  jsonb
);
create index if not exists studio_ig_exec_inicio on public.studio_ig_execucoes (inicio desc);

-- ============================================================
-- 5. QUEM LÊ E QUEM ESCREVE
--    Lê quem entra no Studio. Escreve só a service role (a Edge
--    Function), que passa por cima da RLS: as tabelas não têm política
--    de escrita para authenticated.
-- ------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['studio_integracoes','studio_ig_conta_dia','studio_ig_conta_periodos','studio_ig_midias',
                           'studio_ig_midia_metricas','studio_ig_publico','studio_ig_execucoes'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists %I on public.%I', t || '_select', t);
    execute format('create policy %I on public.%I for select to authenticated using (public.studio_pode_acessar())', t || '_select', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format('grant all on public.%I to service_role', t);
  end loop;
  grant usage, select on sequence public.studio_ig_execucoes_id_seq to service_role;
end $$;

-- ============================================================
-- 6. O QUE AS TELAS LEEM
-- ------------------------------------------------------------
-- as métricas mais recentes de cada post
create or replace view public.studio_ig_midias_ultimas
with (security_invoker = true) as
  select m.*, x.coletado_em as metricas_em, x.horas, x.alcance, x.visualizacoes, x.salvos, x.compartilhamentos,
         x.interacoes, x.visitas_perfil, x.seguiram, x.respostas, x.tempo_medio_ms,
         coalesce(x.curtidas, m.curtidas) as curtidas_ult, coalesce(x.comentarios, m.comentarios) as comentarios_ult
    from public.studio_ig_midias m
    left join lateral (select * from public.studio_ig_midia_metricas mm where mm.media_id = m.media_id
                        order by mm.coletado_em desc limit 1) x on true;
grant select on public.studio_ig_midias_ultimas to authenticated, service_role;

-- O PAINEL (#/): os números do período, a série por dia, o último post.
-- p_dias é 7, 14 ou 30. O período termina ontem (o dia de hoje ainda
-- não fechou na Meta); a comparação é com o período anterior, do mesmo
-- tamanho, quando ele já foi coletado.
create or replace function public.studio_ig_painel(p_dias integer default 7)
returns jsonb language plpgsql stable security definer
set search_path = public as $$
declare
  v_dias integer := case when p_dias in (7, 14, 30) then p_dias else 7 end;
  v_ate date; v_de date; i public.studio_integracoes; p public.studio_ig_conta_periodos; a public.studio_ig_conta_periodos;
  v_seg_ini integer; v_seg_fim integer; v_ult jsonb;
begin
  if not public.studio_pode_acessar() then return jsonb_build_object('status','sem_permissao'); end if;
  select * into i from studio_integracoes where rede = 'instagram';
  select max(ate) into v_ate from studio_ig_conta_periodos where dias = v_dias;
  v_ate := coalesce(v_ate, (select max(dia) from studio_ig_conta_dia), current_date - 1);
  v_de := v_ate - v_dias + 1;
  select * into p from studio_ig_conta_periodos where dias = v_dias and ate = v_ate;
  select * into a from studio_ig_conta_periodos where dias = v_dias and ate = v_de - 1;
  select seguidores into v_seg_fim from studio_ig_conta_dia where dia <= v_ate and seguidores is not null order by dia desc limit 1;
  select seguidores into v_seg_ini from studio_ig_conta_dia where dia < v_de and seguidores is not null order by dia desc limit 1;
  select to_jsonb(u) || jsonb_build_object('codigo', sp.codigo, 'titulo_studio', sp.titulo)
    into v_ult
    from studio_ig_midias_ultimas u left join studio_publicacoes sp on sp.id = u.publicacao_id
   where coalesce(u.produto, 'FEED') <> 'STORY'
   order by u.publicado_em desc nulls last limit 1;
  return jsonb_build_object(
    'status', 'ok',
    'integracao', case when i.rede is null then null else jsonb_build_object(
        'conectada', true, 'caminho', i.caminho, 'usuario', i.usuario, 'nome', i.nome, 'foto', i.foto,
        'seguidores', i.seguidores, 'publicacoes', i.publicacoes, 'token_expira_em', i.token_expira_em,
        'ultima_sincronizacao', i.ultima_sincronizacao, 'ultimo_erro', i.ultimo_erro, 'ultimo_erro_em', i.ultimo_erro_em) end,
    'periodo', jsonb_build_object('dias', v_dias, 'de', v_de, 'ate', v_ate),
    'totais', case when p.dias is null then null else jsonb_build_object('alcance', p.alcance, 'visualizacoes', p.visualizacoes,
        'contas_engajadas', p.contas_engajadas, 'interacoes', p.interacoes) end,
    'anterior', case when a.dias is null then null else jsonb_build_object('alcance', a.alcance, 'visualizacoes', a.visualizacoes,
        'contas_engajadas', a.contas_engajadas, 'interacoes', a.interacoes) end,
    'seguidores', jsonb_build_object('atual', coalesce(v_seg_fim, i.seguidores),
        'novos', (select sum(seguidores_novos) from studio_ig_conta_dia where dia between v_de and v_ate),
        'deixaram', (select sum(deixaram_de_seguir) from studio_ig_conta_dia where dia between v_de and v_ate),
        'variacao', case when v_seg_fim is not null and v_seg_ini is not null then v_seg_fim - v_seg_ini end),
    'serie', coalesce((select jsonb_agg(jsonb_build_object('dia', d.dia, 'alcance', d.alcance, 'visualizacoes', d.visualizacoes,
        'interacoes', d.interacoes, 'seguidores', d.seguidores, 'novos', d.seguidores_novos) order by d.dia)
        from studio_ig_conta_dia d where d.dia between v_de and v_ate), '[]'::jsonb),
    'ultimo_post', v_ult);
end $$;

-- OS PUBLICADOS (#/publicados): os posts da conta, mais novos primeiro,
-- com as últimas métricas e, quando veio do Studio, a classificação.
create or replace function public.studio_ig_publicados(p_limite integer default 60, p_antes timestamptz default null)
returns jsonb language plpgsql stable security definer
set search_path = public as $$
begin
  if not public.studio_pode_acessar() then return jsonb_build_object('status','sem_permissao'); end if;
  return jsonb_build_object('status', 'ok', 'posts', coalesce((
    select jsonb_agg(x order by (x->>'publicado_em') desc nulls last) from (
      select to_jsonb(u) || jsonb_build_object('codigo', sp.codigo, 'titulo_studio', sp.titulo, 'pilar', sp.pilar,
               'categoria', sp.categoria, 'formato', sp.formato) as x
        from studio_ig_midias_ultimas u left join studio_publicacoes sp on sp.id = u.publicacao_id
       where p_antes is null or u.publicado_em < p_antes
       order by u.publicado_em desc nulls last
       limit least(greatest(coalesce(p_limite, 60), 1), 200)) q), '[]'::jsonb));
end $$;

-- O ANALYTICS (#/analytics): o que funciona, pelo que só o Studio sabe
-- (o pilar e o formato de cada publicação) e pelo relógio. As médias
-- são das últimas métricas de cada post do período; a taxa de
-- engajamento é interações sobre alcance. O horário é o de Brasília.
create or replace function public.studio_ig_analytics(p_dias integer default 90)
returns jsonb language plpgsql stable security definer
set search_path = public as $$
declare v_de timestamptz := now() - make_interval(days => least(greatest(coalesce(p_dias, 90), 7), 730));
begin
  if not public.studio_pode_acessar() then return jsonb_build_object('status','sem_permissao'); end if;
  return (
    with base as (
      select u.*, sp.pilar, sp.formato, sp.categoria,
             (u.publicado_em at time zone 'America/Sao_Paulo') as local
        from studio_ig_midias_ultimas u left join studio_publicacoes sp on sp.id = u.publicacao_id
       where u.publicado_em >= v_de and coalesce(u.produto, 'FEED') <> 'STORY'),
    grupo as (
      select chave, rotulo, count(*)::integer as posts,
             round(avg(alcance))::integer as alcance_medio, round(avg(interacoes))::integer as interacoes_medias,
             round(avg(salvos))::integer as salvos_medios, round(avg(compartilhamentos))::integer as compartilhamentos_medios,
             case when sum(alcance) > 0 then round(sum(interacoes)::numeric / sum(alcance) * 100, 2) end as engajamento
        from (select 'pilar' as chave, coalesce(pilar, 'sem_pilar') as rotulo, * from base
              union all select 'formato', coalesce(formato, lower(coalesce(produto, '') || '_' || coalesce(tipo, ''))), * from base
              union all select 'dia', extract(isodow from local)::text, * from base
              union all select 'hora', lpad(extract(hour from local)::text, 2, '0'), * from base) g
       group by chave, rotulo)
    select jsonb_build_object('status', 'ok', 'desde', v_de,
      'posts', (select count(*) from base),
      'por_pilar',   coalesce((select jsonb_agg(to_jsonb(g) - 'chave' order by g.interacoes_medias desc nulls last) from grupo g where chave = 'pilar'), '[]'),
      'por_formato', coalesce((select jsonb_agg(to_jsonb(g) - 'chave' order by g.interacoes_medias desc nulls last) from grupo g where chave = 'formato'), '[]'),
      'por_dia',     coalesce((select jsonb_agg(to_jsonb(g) - 'chave' order by g.rotulo) from grupo g where chave = 'dia'), '[]'),
      'por_hora',    coalesce((select jsonb_agg(to_jsonb(g) - 'chave' order by g.rotulo) from grupo g where chave = 'hora'), '[]'),
      'melhores',    coalesce((select jsonb_agg(x) from (select jsonb_build_object('media_id', media_id, 'link', link, 'miniatura', coalesce(miniatura, media_url),
                         'legenda', left(legenda, 120), 'publicado_em', publicado_em, 'interacoes', interacoes, 'alcance', alcance,
                         'salvos', salvos, 'compartilhamentos', compartilhamentos, 'pilar', pilar) as x
                       from base order by interacoes desc nulls last limit 6) m), '[]'),
      'seguidores',  coalesce((select jsonb_agg(jsonb_build_object('dia', dia, 'seguidores', seguidores, 'novos', seguidores_novos) order by dia)
                       from studio_ig_conta_dia where dia >= v_de::date), '[]'),
      'publico',     coalesce((select jsonb_object_agg(recorte, dados) from studio_ig_publico), '{}'::jsonb))
  );
end $$;

-- Vincular um post feito fora do Studio (ou antes dele) a uma
-- publicação: a gestão do Studio. O link da publicação vem junto.
create or replace function public.studio_ig_vincular(p_media text, p_publicacao uuid)
returns jsonb language plpgsql volatile security definer
set search_path = public as $$
declare m public.studio_ig_midias;
begin
  if not public.studio_gestor() then return jsonb_build_object('status','sem_permissao'); end if;
  select * into m from studio_ig_midias where media_id = p_media;
  if m.media_id is null then return jsonb_build_object('status','nao_encontrado'); end if;
  if p_publicacao is null then
    update studio_ig_midias set publicacao_id = null, vinculo = null where media_id = p_media;
    update studio_publicacoes set ig_media_id = null where ig_media_id = p_media;
    return jsonb_build_object('status','ok');
  end if;
  if not exists (select 1 from studio_publicacoes where id = p_publicacao) then return jsonb_build_object('status','nao_encontrada'); end if;
  update studio_publicacoes set ig_media_id = null where ig_media_id = p_media and id <> p_publicacao;
  update studio_ig_midias set publicacao_id = p_publicacao, vinculo = 'manual' where media_id = p_media;
  update studio_publicacoes set ig_media_id = p_media, link = coalesce(nullif(link, ''), m.link) where id = p_publicacao;
  return jsonb_build_object('status','ok');
end $$;

-- ============================================================
-- 7. O QUE SÓ A EDGE FUNCTION CHAMA (service role)
-- ------------------------------------------------------------
-- o token, no Vault
create or replace function public.studio_ig_token()
returns text language sql stable security definer
set search_path = public as $$
  select decrypted_secret from vault.decrypted_secrets where name = 'studio_instagram_token' limit 1;
$$;
create or replace function public.studio_ig_token_definir(p_token text)
returns void language plpgsql volatile security definer
set search_path = public as $$
declare v_id uuid;
begin
  select id into v_id from vault.secrets where name = 'studio_instagram_token';
  if p_token is null or p_token = '' then
    if v_id is not null then delete from vault.secrets where id = v_id; end if;
    return;
  end if;
  if v_id is null then perform vault.create_secret(p_token, 'studio_instagram_token', 'O token da conta do Instagram do Studio (studio-instagram)');
  else perform vault.update_secret(v_id, p_token); end if;
end $$;
-- a senha que o relógio do banco manda junto, para a função saber que é ele
create or replace function public.studio_cron_token()
returns text language sql stable security definer
set search_path = public as $$
  select decrypted_secret from vault.decrypted_secrets where name = 'studio_cron_token' limit 1;
$$;
-- uma execução por vez, por ação: devolve o id, ou null se já há uma rodando
create or replace function public.studio_ig_execucao_inicio(p_acao text, p_origem text default null)
returns bigint language plpgsql volatile security definer
set search_path = public as $$
declare v_id bigint;
begin
  perform pg_advisory_xact_lock(hashtext('studio_ig_' || p_acao));
  if exists (select 1 from studio_ig_execucoes where acao = p_acao and status = 'rodando' and inicio > now() - interval '10 minutes') then
    return null;
  end if;
  update studio_ig_execucoes set status = 'abandonada', fim = now() where acao = p_acao and status = 'rodando';
  insert into studio_ig_execucoes (acao, origem) values (p_acao, left(p_origem, 30)) returning id into v_id;
  delete from studio_ig_execucoes where id <= coalesce((select id from studio_ig_execucoes order by id desc offset 500 limit 1), 0);
  return v_id;
end $$;
create or replace function public.studio_ig_execucao_fim(p_id bigint, p_status text, p_detalhe jsonb default null)
returns void language sql volatile security definer
set search_path = public as $$
  update studio_ig_execucoes set fim = now(), status = left(p_status, 20), detalhe = p_detalhe where id = p_id;
$$;
-- os posts se ligam às publicações: pelo id do post (o Studio publicou)
-- e, sem ele, pelo link que alguém pôs na publicação
create or replace function public.studio_ig_ligar_midias()
returns integer language plpgsql volatile security definer
set search_path = public as $$
declare n integer := 0; k integer;
begin
  update studio_ig_midias m set publicacao_id = p.id, vinculo = 'studio'
    from studio_publicacoes p where p.ig_media_id = m.media_id and m.publicacao_id is distinct from p.id and coalesce(m.vinculo, '') <> 'manual';
  get diagnostics k = row_count; n := n + k;
  update studio_ig_midias m set publicacao_id = p.id, vinculo = 'link'
    from studio_publicacoes p
   where m.publicacao_id is null and p.link is not null and p.ig_media_id is null
     and rtrim(split_part(p.link, '?', 1), '/') = rtrim(split_part(m.link, '?', 1), '/');
  get diagnostics k = row_count; n := n + k;
  update studio_publicacoes p set ig_media_id = m.media_id
    from studio_ig_midias m where m.publicacao_id = p.id and p.ig_media_id is null;
  return n;
end $$;

do $$
declare f text;
begin
  foreach f in array array['studio_ig_painel(integer)','studio_ig_publicados(integer,timestamp with time zone)',
                           'studio_ig_analytics(integer)','studio_ig_vincular(text,uuid)'] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated, service_role', f);
  end loop;
  foreach f in array array['studio_ig_token()','studio_ig_token_definir(text)','studio_cron_token()',
                           'studio_ig_execucao_inicio(text,text)','studio_ig_execucao_fim(bigint,text,jsonb)','studio_ig_ligar_midias()'] loop
    execute format('revoke execute on function public.%s from public, anon, authenticated', f);
    execute format('grant execute on function public.%s to service_role', f);
  end loop;
end $$;

-- ============================================================
-- 8. O RELÓGIO
--    A senha do relógio nasce aqui, no Vault (uma vez). O pg_cron
--    chama a função pelo pg_net, com ela e com o JWT da service role
--    (fila_jwt_servico, da v32, ou a chave guardada no Vault), como o
--    fila_chamar. Sem pg_cron ou pg_net, a sincronização sai pelo botão
--    "Atualizar agora" do painel.
-- ------------------------------------------------------------
do $$
begin
  if to_regnamespace('vault') is not null
     and not exists (select 1 from vault.secrets where name = 'studio_cron_token') then
    perform vault.create_secret(encode(extensions.gen_random_bytes(24), 'hex'), 'studio_cron_token',
      'A senha que o pg_cron manda à Edge Function studio-instagram');
  end if;
exception when undefined_function or invalid_schema_name then
  if not exists (select 1 from vault.secrets where name = 'studio_cron_token') then
    perform vault.create_secret(encode(gen_random_bytes(24), 'hex'), 'studio_cron_token',
      'A senha que o pg_cron manda à Edge Function studio-instagram');
  end if;
end $$;

create or replace function public.studio_ig_chamar(p_acao text, p_corpo jsonb default '{}'::jsonb)
returns bigint language plpgsql volatile security definer
set search_path = public as $$
declare v_token text; v_url text; v_jwt text; v_id bigint;
begin
  if to_regnamespace('net') is null then return null; end if;
  v_token := public.studio_cron_token();
  if v_token is null then return null; end if;
  v_url := rtrim(coalesce((select decrypted_secret from vault.decrypted_secrets where name = 'soma_url_projeto'),
                          'https://rxzmkyjttzzpwtodqkve.supabase.co'), '/');
  v_jwt := (select decrypted_secret from vault.decrypted_secrets where name = 'chave_servico' and decrypted_secret like 'ey%');
  if v_jwt is null and to_regprocedure('public.fila_jwt_servico()') is not null then v_jwt := public.fila_jwt_servico(); end if;
  execute 'select net.http_post(url := $1, body := $2, headers := $3, timeout_milliseconds := 120000)'
     into v_id
    using v_url || '/functions/v1/studio-instagram',
          coalesce(p_corpo, '{}'::jsonb) || jsonb_build_object('acao', p_acao, 'origem', 'relogio'),
          jsonb_strip_nulls(jsonb_build_object('Content-Type', 'application/json', 'x-studio-cron', v_token,
            'Authorization', case when v_jwt is not null then 'Bearer ' || v_jwt end));
  return v_id;
exception when others then
  raise warning 'studio_ig_chamar: %', sqlerrm;
  return null;
end $$;
revoke execute on function public.studio_ig_chamar(text, jsonb) from public, anon, authenticated;

do $$
begin
  if to_regnamespace('cron') is not null then
    -- todo dia às 6h10 de Brasília (9h10 UTC): o dia de ontem, os totais, os posts dos últimos 30 dias, o público
    perform cron.schedule('studio-ig-diario', '10 9 * * *', $c$select public.studio_ig_chamar('sincronizar', '{"escopo":"diario"}')$c$);
    -- de hora em hora: os posts das últimas 48 horas e os stories no ar (as métricas de story somem em 24 h)
    perform cron.schedule('studio-ig-recentes', '25 * * * *', $c$select public.studio_ig_chamar('sincronizar', '{"escopo":"recentes"}')$c$);
    -- toda segunda às 5h40 de Brasília: renova o token de 60 dias (login do Instagram)
    perform cron.schedule('studio-ig-token', '40 8 * * 1', $c$select public.studio_ig_chamar('renovar')$c$);
  else
    raise notice 'Sem o pg_cron: a coleta sai pelo botão Atualizar agora, no painel do Studio. Ligue o Cron e rode esta migração de novo.';
  end if;
end $$;

-- ============================================================
-- 9. REGISTRO
-- ------------------------------------------------------------
insert into public.migracoes (id, descricao) values
  ('studio-1.1.0_instagram', 'Studio 1.1.0: o Instagram conectado e os números. studio_integracoes (o token no Vault, studio_instagram_token), studio_ig_conta_dia e studio_ig_conta_periodos (os totais de 7, 14 e 30 dias), studio_ig_midias e studio_ig_midia_metricas, studio_ig_publico, studio_ig_execucoes; studio_publicacoes.ig_media_id; as leituras studio_ig_painel, studio_ig_publicados e studio_ig_analytics; studio_ig_vincular (gestão); as funções da Edge Function studio-instagram (service role) e o relógio (studio_ig_chamar, pg_cron)')
on conflict (id) do nothing;

-- ============================================================
-- FIM, STUDIO 1.1.0
-- Depois de rodar: publique a Edge Function studio-instagram e conecte
-- a conta em Studio › Configurações › Integrações (só o admin).
-- ============================================================
