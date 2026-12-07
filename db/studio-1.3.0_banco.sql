-- ============================================================
-- STUDIO 1.3.0 — MIGRAÇÃO · NeuroDynamics
-- O BANCO DE IMAGENS, MAIOR E MAIS VISUAL.
--
-- O banco de imagens (2.24.0 a 2.26.0, do tempo do SOMA) era só de
-- fotos, do Unsplash e do Pexels. Agora:
--
--   OS TIPOS      foto, vídeo (b-roll), ilustração e 3D, ícone, áudio
--                 (trilha e efeito) e marca (logos de parceiros), cada
--                 um com a largura, a altura, a duração, a orientação
--                 e a cor dominante; e o arquivo em si (midia) quando
--                 não é imagem.
--   AS ORIGENS    Unsplash, Pexels, Pixabay (foto, ilustração, vídeo),
--                 Iconify (ícones de licença aberta), link e as fotos
--                 da equipe (propria), enviadas por quem entra no
--                 Studio, com o autor e o consentimento de quem aparece.
--                 As da equipe ficam no bucket privado "banco"; uma só
--                 vai para fora (o brand, o site) quando a gestão a
--                 marca como pública (o bucket "banco-publico").
--   AS COLEÇÕES   quadros da equipe (Cybathlon 2026, LABBIO…) e as
--                 favoritas de cada pessoa.
--   OS USOS       em que publicações cada item entrou (pela peça do
--                 criador), para não repetir a mesma foto em seguida.
--
-- O contrato público continua o mesmo: fotos_banco_publico devolve só
-- as fotos aprovadas, com os mesmos campos (o brand/scripts/fotos.mjs e
-- a skill banco-de-imagens leem por ela). Os tipos novos e as fotos da
-- equipe que não são públicas ficam de fora dela.
--
-- Pré-requisitos: as do banco de imagens (2.24.0, 2.25.0, 2.26.0, no
-- SOMA) e o Studio 1.1.0. Segura para rodar mais de uma vez.
-- COMO USAR: cole o arquivo INTEIRO no SQL Editor e Run.
-- ============================================================

do $$
begin
  if to_regprocedure('public.foto_decidir(uuid,text,text,text)') is null then
    raise exception using message = 'Falta o banco de imagens do SOMA (2.24.0 a 2.26.0) antes desta migração.';
  end if;
end $$;

-- ============================================================
-- 1. OS TIPOS, AS MEDIDAS E AS ORIGENS
-- ------------------------------------------------------------
alter table public.fotos add column if not exists tipo text not null default 'foto';
alter table public.fotos add column if not exists midia text;            -- o arquivo do vídeo ou do áudio (o endereço do banco)
alter table public.fotos add column if not exists arquivo text;          -- as da equipe: o caminho no bucket "banco"
alter table public.fotos add column if not exists largura integer;
alter table public.fotos add column if not exists altura integer;
alter table public.fotos add column if not exists duracao numeric;       -- segundos (vídeo, áudio)
alter table public.fotos add column if not exists cor text;              -- a cor dominante, #RRGGBB
alter table public.fotos add column if not exists publica boolean not null default false;
alter table public.fotos add column if not exists consentimento text;
do $$ begin
  alter table public.fotos add column orientacao text generated always as (
    case when largura is null or altura is null or altura = 0 then null
         when largura::numeric / altura > 1.05 then 'paisagem'
         when largura::numeric / altura < 0.95 then 'retrato' else 'quadrado' end) stored;
exception when duplicate_column then null; end $$;
do $$
declare c text;
begin
  -- o check das origens nasceu na 2.24.0 sem nome: troca pelo de agora
  for c in select conname from pg_constraint where conrelid = 'public.fotos'::regclass and contype = 'c'
            and pg_get_constraintdef(oid) ~ 'banco' and pg_get_constraintdef(oid) ~ 'unsplash' loop
    execute format('alter table public.fotos drop constraint %I', c);
  end loop;
  alter table public.fotos add constraint fotos_banco_ok check (banco in ('unsplash','pexels','pixabay','iconify','propria','link'));
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.fotos add constraint fotos_tipo_ok check (tipo in ('foto','video','ilustracao','icone','audio','marca'));
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.fotos add constraint fotos_consentimento_ok check (consentimento is null or consentimento in ('sem_pessoas','autorizado','nao_sei'));
exception when duplicate_object then null; end $$;
create index if not exists fotos_tipo on public.fotos (tipo, status);
comment on column public.fotos.publica is
  'As fotos da equipe (banco propria) só saem do Studio (fotos_banco_publico, o brand, o site) quando a gestão as marca como públicas.';

alter table public.studio_config add column if not exists pixabay_chave text;
comment on column public.studio_config.pixabay_chave is 'API Key do Pixabay (fotos, ilustrações e vídeos). Como as do Unsplash e do Pexels, é usada no navegador.';

-- o endereço aceito: o CDN de cada banco
create or replace function public.foto_imagem_valida(p_banco text, p_url text)
returns boolean language sql immutable
set search_path = public as $$
  select p_url is not null and p_url !~ '\s' and case
    when p_banco = 'unsplash' then p_url ~ '^https://images\.unsplash\.com/'
    when p_banco = 'pexels'   then p_url ~ '^https://(images|videos)\.pexels\.com/'
    when p_banco = 'pixabay'  then p_url ~ '^https://(cdn\.pixabay\.com|pixabay\.com/(get|images|videos))/'
    when p_banco = 'iconify'  then p_url ~ '^https://api\.iconify\.design/'
    when p_banco = 'propria'  then p_url ~ '^https://[a-z0-9-]+\.supabase\.co/storage/v1/object/public/banco-publico/'
    else p_url ~ '^https://' end;
$$;

-- ============================================================
-- 2. PÔR ITENS NOVOS DOS BANCOS (admin), com os tipos novos
--    A mesma regra da 2.26.0: só o admin põe, e vão para a avaliação.
-- ------------------------------------------------------------
create or replace function public.fotos_adicionar(p_fotos jsonb)
returns jsonb language plpgsql volatile security definer
set search_path = public as $$
declare
  v_reg integer := public.portal_registro_atual();
  e jsonb; i integer := 0; v_ins boolean;
  v_banco text; v_id text; v_tema text; v_img text; v_pag text; v_tipo text; v_midia text;
  n_novas integer := 0; n_reat integer := 0; n_rep integer := 0;
begin
  if coalesce(public.papel_atual(), '') <> 'admin' then return jsonb_build_object('status', 'sem_permissao'); end if;
  if p_fotos is null or jsonb_typeof(p_fotos) <> 'array' or jsonb_array_length(p_fotos) = 0 then
    return jsonb_build_object('status', 'invalido', 'campo', 'fotos'); end if;
  if jsonb_array_length(p_fotos) > 100 then
    return jsonb_build_object('status', 'invalido', 'campo', 'fotos', 'motivo', 'no máximo 100 por vez'); end if;
  for e in select x from jsonb_array_elements(p_fotos) x loop
    i := i + 1;
    v_banco := e->>'banco'; v_id := nullif(trim(coalesce(e->>'banco_id', '')), '');
    v_tema := nullif(e->>'tema', ''); v_pag := nullif(trim(coalesce(e->>'pagina', '')), '');
    v_tipo := coalesce(nullif(e->>'tipo', ''), 'foto');
    if v_banco is null or v_banco not in ('unsplash','pexels','pixabay','iconify','link') or v_id is null or length(v_id) > 300 then
      return jsonb_build_object('status', 'invalido', 'campo', 'banco_id', 'item', i); end if;
    if v_tipo not in ('foto','video','ilustracao','icone','audio','marca') then
      return jsonb_build_object('status', 'invalido', 'campo', 'tipo', 'item', i); end if;
    if v_tema is not null and not exists (select 1 from foto_temas where chave = v_tema) then
      return jsonb_build_object('status', 'invalido', 'campo', 'tema', 'item', i); end if;
    if v_pag is not null and v_pag !~ '^https://' then
      return jsonb_build_object('status', 'invalido', 'campo', 'pagina', 'item', i); end if;
  end loop;
  for e in select x from jsonb_array_elements(p_fotos) x loop
    v_banco := e->>'banco'; v_img := nullif(trim(coalesce(e->>'imagem', '')), '');
    v_tipo := coalesce(nullif(e->>'tipo', ''), 'foto'); v_midia := nullif(trim(coalesce(e->>'midia', '')), '');
    if v_img is not null and not public.foto_imagem_valida(v_banco, v_img) then v_img := null; end if;
    if v_midia is not null and not public.foto_imagem_valida(v_banco, v_midia) then v_midia := null; end if;
    insert into fotos as f (banco, banco_id, pagina, imagem, descricao, tema, tags, autor, licenca, busca, origem, criado_por, status, manual,
                            tipo, midia, largura, altura, duracao, cor)
    values (v_banco, trim(e->>'banco_id'), nullif(trim(coalesce(e->>'pagina', '')), ''), v_img,
            left(coalesce(nullif(trim(coalesce(e->>'descricao', '')), ''), 'Item adicionado por link'), 300),
            nullif(e->>'tema', ''), public.foto_tags_limpas(e->'tags'),
            left(nullif(trim(coalesce(e->>'autor', '')), ''), 120),
            case v_banco when 'unsplash' then 'Licença Unsplash' when 'pexels' then 'Licença Pexels' when 'pixabay' then 'Licença de conteúdo do Pixabay'
                         else left(nullif(trim(coalesce(e->>'licenca', '')), ''), 120) end,
            left(nullif(trim(coalesce(e->>'busca', '')), ''), 120),
            case when e->>'origem' = 'busca' then 'busca' else 'link' end, v_reg, 'fila', false,
            v_tipo, v_midia, nullif(e->>'largura', '')::integer, nullif(e->>'altura', '')::integer,
            nullif(e->>'duracao', '')::numeric, case when e->>'cor' ~ '^#[0-9A-Fa-f]{6}$' then upper(e->>'cor') end)
    on conflict (banco, banco_id) do update
       set status = 'fila', manual = false, decidida_em = null, decidida_por = null,
           enquadramento = null, paleta = null,
           imagem = coalesce(f.imagem, excluded.imagem), autor = coalesce(f.autor, excluded.autor),
           tema = coalesce(f.tema, excluded.tema), midia = coalesce(f.midia, excluded.midia),
           tags = case when cardinality(f.tags) = 0 then excluded.tags else f.tags end,
           atualizado_em = now()
     where f.status = 'descartada'
    returning (xmax = 0) into v_ins;
    if not found then n_rep := n_rep + 1;
    elsif v_ins then n_novas := n_novas + 1;
    else n_reat := n_reat + 1; end if;
  end loop;
  return jsonb_build_object('status', 'ok', 'novas', n_novas, 'reativadas', n_reat, 'repetidas', n_rep);
end $$;

-- ============================================================
-- 3. AS DA EQUIPE: quem entra no Studio envia; a gestão aprova
--    O arquivo já subiu para o bucket "banco", na pasta do envio; aqui
--    entram o autor, o consentimento de quem aparece e as medidas, e o
--    item vai para a avaliação, como os outros.
-- ------------------------------------------------------------
create or replace function public.fotos_enviar(p_itens jsonb)
returns jsonb language plpgsql volatile security definer
set search_path = public as $$
declare
  v_reg integer := public.portal_registro_atual(); e jsonb; i integer := 0; n integer := 0;
  v_tipo text; v_arq text; v_cons text;
begin
  if not public.studio_pode_acessar() then return jsonb_build_object('status', 'sem_permissao'); end if;
  if p_itens is null or jsonb_typeof(p_itens) <> 'array' or jsonb_array_length(p_itens) = 0 or jsonb_array_length(p_itens) > 50 then
    return jsonb_build_object('status', 'invalido', 'campo', 'itens'); end if;
  for e in select x from jsonb_array_elements(p_itens) x loop
    i := i + 1;
    v_tipo := coalesce(nullif(e->>'tipo', ''), 'foto'); v_arq := nullif(trim(coalesce(e->>'arquivo', '')), '');
    v_cons := nullif(e->>'consentimento', '');
    if v_tipo not in ('foto','video','ilustracao','audio','marca') then return jsonb_build_object('status', 'invalido', 'campo', 'tipo', 'item', i); end if;
    if v_arq is null or v_arq !~ '^equipe/[0-9a-z-]+/[^/]+$' then return jsonb_build_object('status', 'invalido', 'campo', 'arquivo', 'item', i); end if;
    if v_tipo in ('foto','video') and (v_cons is null or v_cons not in ('sem_pessoas','autorizado','nao_sei')) then
      return jsonb_build_object('status', 'invalido', 'campo', 'consentimento', 'item', i); end if;
    if nullif(e->>'tema', '') is not null and not exists (select 1 from foto_temas where chave = e->>'tema') then
      return jsonb_build_object('status', 'invalido', 'campo', 'tema', 'item', i); end if;
  end loop;
  for e in select x from jsonb_array_elements(p_itens) x loop
    insert into fotos (banco, banco_id, arquivo, descricao, tema, tags, autor, licenca, origem, criado_por, status, manual,
                       tipo, largura, altura, duracao, cor, consentimento)
    values ('propria', e->>'arquivo', e->>'arquivo',
            left(coalesce(nullif(trim(coalesce(e->>'descricao', '')), ''), 'Da equipe'), 300),
            nullif(e->>'tema', ''), public.foto_tags_limpas(e->'tags'),
            left(coalesce(nullif(trim(coalesce(e->>'autor', '')), ''), public.studio_meu_nome()), 120),
            'Própria (NeuroDynamics)', 'equipe', v_reg, 'fila', false,
            coalesce(nullif(e->>'tipo', ''), 'foto'), nullif(e->>'largura', '')::integer, nullif(e->>'altura', '')::integer,
            nullif(e->>'duracao', '')::numeric, case when e->>'cor' ~ '^#[0-9A-Fa-f]{6}$' then upper(e->>'cor') end, nullif(e->>'consentimento', ''))
    on conflict (banco, banco_id) do nothing;
    if found then n := n + 1; end if;
  end loop;
  return jsonb_build_object('status', 'ok', 'novas', n);
end $$;

-- Levar uma da equipe para fora: a gestão, com o arquivo já copiado
-- para o bucket público. Sem consentimento de quem aparece, não sai.
create or replace function public.foto_publicar_fora(p_foto uuid, p_imagem text)
returns jsonb language plpgsql volatile security definer
set search_path = public as $$
declare f fotos;
begin
  if not public.studio_gestor() then return jsonb_build_object('status', 'sem_permissao'); end if;
  select * into f from fotos where id = p_foto for update;
  if f.id is null then return jsonb_build_object('status', 'nao_encontrada'); end if;
  if f.banco <> 'propria' then return jsonb_build_object('status', 'invalido', 'campo', 'banco'); end if;
  if p_imagem is null then
    update fotos set publica = false, imagem = null, atualizado_em = now() where id = p_foto;
    return jsonb_build_object('status', 'ok', 'publica', false);
  end if;
  if f.status <> 'aprovada' then return jsonb_build_object('status', 'nao_aprovada'); end if;
  if coalesce(f.consentimento, 'nao_sei') = 'nao_sei' then return jsonb_build_object('status', 'sem_consentimento'); end if;
  if not public.foto_imagem_valida('propria', p_imagem) then return jsonb_build_object('status', 'invalido', 'campo', 'imagem'); end if;
  update fotos set publica = true, imagem = p_imagem, atualizado_em = now() where id = p_foto;
  return jsonb_build_object('status', 'ok', 'publica', true);
end $$;

-- O consentimento depois do envio: a gestão confirma ou corrige. Se
-- volta para "não sei", a foto sai de fora na hora.
create or replace function public.foto_consentimento_definir(p_foto uuid, p_consentimento text)
returns jsonb language plpgsql volatile security definer
set search_path = public as $$
begin
  if not public.studio_gestor() then return jsonb_build_object('status', 'sem_permissao'); end if;
  if p_consentimento is null or p_consentimento not in ('sem_pessoas','autorizado','nao_sei') then
    return jsonb_build_object('status', 'invalido', 'campo', 'consentimento'); end if;
  update fotos set consentimento = p_consentimento, atualizado_em = now(),
         publica = case when p_consentimento = 'nao_sei' then false else publica end,
         imagem  = case when p_consentimento = 'nao_sei' then null else imagem end
   where id = p_foto and banco = 'propria';
  if not found then return jsonb_build_object('status', 'nao_encontrada'); end if;
  return jsonb_build_object('status', 'ok', 'consentimento', p_consentimento,
                            'publica', (select publica from fotos where id = p_foto));
end $$;

-- ============================================================
-- 4. O CONTRATO PÚBLICO, O MESMO: só fotos, só as aprovadas, e as da
--    equipe só quando públicas. Os campos não mudam.
-- ------------------------------------------------------------
create or replace function public.fotos_banco_publico(p_tags text[] default null, p_tema text default null)
returns jsonb language sql stable security definer
set search_path = public as $$
  with sel as (
    select f.*, t.nome as tema_nome, t.familia
      from fotos f left join foto_temas t on t.chave = f.tema
     where f.status = 'aprovada' and f.tipo = 'foto'
       and (f.banco <> 'propria' or (f.publica and f.imagem is not null))
       and (p_tema is null or f.tema = p_tema)
       and (p_tags is null or cardinality(p_tags) = 0
            or exists (select 1 from unnest(f.tags) x, unnest(p_tags) y where lower(x) = lower(trim(y))))
     order by f.decidida_em desc nulls last, f.criado_em desc
     limit 500)
  select jsonb_build_object('status', 'ok', 'total', (select count(*) from sel), 'fotos', coalesce(jsonb_agg(jsonb_build_object(
           'banco', banco, 'banco_id', banco_id, 'pagina', pagina, 'imagem', imagem, 'descricao', descricao,
           'tema', tema, 'tema_nome', tema_nome, 'familia', familia, 'tags', to_jsonb(tags),
           'autor', autor, 'licenca', licenca, 'enquadramento', enquadramento, 'paleta', paleta)
           order by decidida_em desc nulls last, criado_em desc), '[]'::jsonb))
    from sel;
$$;

-- Quem não entra no Studio (a galeria da Marca, no SOMA) lê só as fotos
-- aprovadas, e as da equipe só quando públicas; o resto do banco (os
-- vídeos, os ícones, os áudios, as da equipe sem consentimento para
-- fora) fica para quem entra no Studio, como a fila.
drop policy if exists fotos_select on public.fotos;
create policy fotos_select on public.fotos for select to authenticated
  using ((status = 'aprovada' and tipo = 'foto' and (banco <> 'propria' or publica)) or (select public.foto_curador()));

-- ============================================================
-- 5. AS COLEÇÕES E AS FAVORITAS
-- ------------------------------------------------------------
create table if not exists public.foto_colecoes (
  id         uuid primary key default gen_random_uuid(),
  nome       text not null check (length(trim(nome)) between 1 and 80),
  descricao  text,
  ordem      integer not null default 100,
  criado_por integer,
  criado_em  timestamptz not null default now()
);
create table if not exists public.foto_colecao_itens (
  colecao_id uuid not null references public.foto_colecoes(id) on delete cascade,
  foto_id    uuid not null references public.fotos(id) on delete cascade,
  ordem      integer not null default 100,
  posto_por  integer,
  posto_em   timestamptz not null default now(),
  primary key (colecao_id, foto_id)
);
create table if not exists public.foto_favoritas (
  registro integer not null,
  foto_id  uuid not null references public.fotos(id) on delete cascade,
  criado_em timestamptz not null default now(),
  primary key (registro, foto_id)
);
alter table public.foto_colecoes enable row level security;
alter table public.foto_colecao_itens enable row level security;
alter table public.foto_favoritas enable row level security;
-- coleções: quem entra no Studio lê e monta; apagar uma coleção, quem criou ou a gestão
drop policy if exists foto_colecoes_select on public.foto_colecoes;
create policy foto_colecoes_select on public.foto_colecoes for select to authenticated using (public.studio_pode_acessar());
drop policy if exists foto_colecoes_insert on public.foto_colecoes;
create policy foto_colecoes_insert on public.foto_colecoes for insert to authenticated
  with check (public.studio_pode_acessar() and criado_por = public.portal_registro_atual());
drop policy if exists foto_colecoes_update on public.foto_colecoes;
create policy foto_colecoes_update on public.foto_colecoes for update to authenticated
  using (public.studio_pode_acessar()) with check (public.studio_pode_acessar());
drop policy if exists foto_colecoes_delete on public.foto_colecoes;
create policy foto_colecoes_delete on public.foto_colecoes for delete to authenticated
  using (criado_por = public.portal_registro_atual() or public.studio_gestor());
drop policy if exists foto_colecao_itens_rw on public.foto_colecao_itens;
create policy foto_colecao_itens_rw on public.foto_colecao_itens for all to authenticated
  using (public.studio_pode_acessar()) with check (public.studio_pode_acessar());
-- favoritas: cada um as suas
drop policy if exists foto_favoritas_rw on public.foto_favoritas;
create policy foto_favoritas_rw on public.foto_favoritas for all to authenticated
  using (registro = public.portal_registro_atual()) with check (registro = public.portal_registro_atual());
grant select, insert, update, delete on public.foto_colecoes, public.foto_colecao_itens, public.foto_favoritas to authenticated;

-- ============================================================
-- 6. OS USOS: em que publicações cada item entrou
--    Pela peça do criador (peca->'fotos': o id do banco, desde a 1.3.0,
--    ou o endereço da imagem, nas peças de antes).
-- ------------------------------------------------------------
create or replace function public.fotos_usos()
returns jsonb language sql stable security definer
set search_path = public as $$
  select case when not public.studio_pode_acessar() then jsonb_build_object('status', 'sem_permissao') else
    jsonb_build_object('status', 'ok', 'usos', coalesce((
      select jsonb_object_agg(foto_id, usos) from (
        select f.id as foto_id, jsonb_agg(distinct jsonb_build_object('codigo', p.codigo, 'titulo', p.titulo, 'status', p.status,
                 'data', coalesce(p.publicado_em, p.data_publicacao))) as usos
          from studio_publicacoes p
          cross join lateral jsonb_each(coalesce(p.peca->'fotos', '{}'::jsonb)) pf(ref, x)
          join fotos f on f.id::text = pf.x->>'foto_id'
                       or (f.imagem is not null and split_part(pf.x->>'url', '?', 1) = split_part(f.imagem, '?', 1))
         where p.status <> 'arquivada'
         group by f.id) u), '{}'::jsonb)) end;
$$;

do $$
declare f text;
begin
  foreach f in array array['fotos_enviar(jsonb)','foto_publicar_fora(uuid,text)','foto_consentimento_definir(uuid,text)','fotos_usos()','fotos_adicionar(jsonb)'] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
  revoke execute on function public.fotos_banco_publico(text[], text) from public;
  grant execute on function public.fotos_banco_publico(text[], text) to anon, authenticated;
end $$;

-- ============================================================
-- 7. OS BUCKETS
--    "banco", privado: as da equipe, para quem entra no Studio (por
--    link assinado). "banco-publico": as que a gestão levou para fora.
-- ------------------------------------------------------------
do $$
begin
  if to_regclass('storage.buckets') is null then
    raise notice 'Sem o schema storage: os buckets do banco ficam para quando houver.'; return;
  end if;
  insert into storage.buckets (id, name, public, file_size_limit)
  values ('banco', 'banco', false, 200 * 1024 * 1024), ('banco-publico', 'banco-publico', true, 25 * 1024 * 1024)
  on conflict (id) do nothing;
  execute 'drop policy if exists banco_insert on storage.objects';
  execute $p$create policy banco_insert on storage.objects for insert to authenticated
    with check (bucket_id = 'banco' and public.studio_pode_acessar())$p$;
  execute 'drop policy if exists banco_select on storage.objects';
  execute $p$create policy banco_select on storage.objects for select to authenticated
    using (bucket_id = 'banco' and public.studio_pode_acessar())$p$;
  execute 'drop policy if exists banco_delete on storage.objects';
  execute $p$create policy banco_delete on storage.objects for delete to authenticated
    using (bucket_id = 'banco' and (owner = auth.uid() or public.studio_gestor()))$p$;
  execute 'drop policy if exists banco_publico_insert on storage.objects';
  execute $p$create policy banco_publico_insert on storage.objects for insert to authenticated
    with check (bucket_id = 'banco-publico' and public.studio_gestor())$p$;
  execute 'drop policy if exists banco_publico_delete on storage.objects';
  execute $p$create policy banco_publico_delete on storage.objects for delete to authenticated
    using (bucket_id = 'banco-publico' and public.studio_gestor())$p$;
end $$;

-- ============================================================
-- 8. REGISTRO
-- ------------------------------------------------------------
insert into public.migracoes (id, descricao) values
  ('studio-1.3.0_banco', 'Studio 1.3.0: o banco de imagens maior. fotos ganha o tipo (foto, vídeo, ilustração, ícone, áudio, marca), as medidas, a orientação, a cor, o arquivo e a mídia; as origens Pixabay, Iconify e as da equipe (propria, com o consentimento, no bucket privado banco; públicas pela gestão, no banco-publico); fotos_enviar, foto_publicar_fora, foto_consentimento_definir, fotos_usos; as coleções e as favoritas; fotos_adicionar com os tipos novos; fotos_banco_publico com o mesmo contrato (só fotos, e as da equipe só quando públicas); studio_config.pixabay_chave')
on conflict (id) do nothing;

-- ============================================================
-- FIM, STUDIO 1.3.0
-- ============================================================
