-- ============================================================
-- STUDIO 1.4.0 — MIGRAÇÃO · NeuroDynamics
-- AS VERSÕES NAVEGÁVEIS E O COMENTÁRIO NO PONTO EXATO DA ARTE.
--
--   AS VERSÕES     Cada vez que a arte, a peça, a legenda ou o vídeo
--                  mudam, a versão nova sobe (o gatilho de sempre) e a
--                  anterior fica guardada em studio_versoes, com as
--                  artes (que deixam de sair do bucket), a peça, a
--                  legenda e o vídeo. Voltar a uma versão anterior é
--                  uma versão nova: passa pela aprovação de novo.
--   OS COMENTÁRIOS Quem aprova (e quem entra no Studio) clica na arte e
--                  comenta ali: a versão, a lâmina e o ponto (x e y,
--                  de 0 a 1). Devolver leva os comentários marcados;
--                  quem faz resolve um por um.
--
-- Pré-requisitos: o Studio do SOMA (v23 em diante) e o Studio 1.2.0
-- (a coluna video). Segura para rodar mais de uma vez.
-- COMO USAR: cole o arquivo INTEIRO no SQL Editor e Run.
-- ============================================================

do $$
begin
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'studio_publicacoes' and column_name = 'video') then
    raise exception using message = 'Falta o Studio 1.2.0 (db/studio-1.2.0_publicacao_auto.sql) antes desta migração.';
  end if;
end $$;

-- ============================================================
-- 1. AS VERSÕES
-- ------------------------------------------------------------
create table if not exists public.studio_versoes (
  publicacao_id uuid not null references public.studio_publicacoes(id) on delete cascade,
  versao        integer not null check (versao >= 1),
  imagens       jsonb not null default '[]'::jsonb,
  peca          jsonb,
  legenda       text,
  video         jsonb,
  guardada_em   timestamptz not null default now(),   -- quando deixou de ser a atual
  primary key (publicacao_id, versao)
);
alter table public.studio_versoes enable row level security;
drop policy if exists studio_versoes_select on public.studio_versoes;
create policy studio_versoes_select on public.studio_versoes for select to authenticated using (public.studio_pode_acessar());
revoke insert, update, delete on public.studio_versoes from authenticated, anon;
grant select on public.studio_versoes to authenticated;
comment on table public.studio_versoes is
  'As versões anteriores de cada publicação (a atual é a própria publicação). Quem escreve é o gatilho tg_studio_pub_versoes.';

-- a versão subiu: guarda a que saiu de cena
create or replace function public.studio_pub_versao_guardar()
returns trigger language plpgsql security definer
set search_path = public as $$
begin
  if new.versao > old.versao then
    insert into studio_versoes (publicacao_id, versao, imagens, peca, legenda, video)
    values (old.id, old.versao, coalesce(old.imagens, '[]'::jsonb), old.peca, old.legenda, old.video)
    on conflict (publicacao_id, versao) do nothing;
  end if;
  return null;
end $$;
drop trigger if exists tg_studio_pub_versoes on public.studio_publicacoes;
create trigger tg_studio_pub_versoes after update on public.studio_publicacoes
  for each row execute function public.studio_pub_versao_guardar();

-- Voltar a uma versão anterior: a arte, a peça, a legenda e o vídeo dela
-- viram a versão nova (o gatilho sobe o número; se estava aprovada,
-- volta para aprovação, e quem voltou passa a ser quem mandou).
create or replace function public.studio_versao_restaurar(p_id uuid, p_versao integer)
returns jsonb language plpgsql volatile security definer
set search_path = public as $$
declare v studio_versoes; p studio_publicacoes; v_antes text; v_reg integer := public.portal_registro_atual();
begin
  if not public.studio_pode_acessar() then return jsonb_build_object('status', 'sem_permissao'); end if;
  select * into p from studio_publicacoes where id = p_id for update;
  if p.id is null then return jsonb_build_object('status', 'nao_encontrada'); end if;
  if p.status in ('publicada', 'arquivada') then return jsonb_build_object('status', 'publicada'); end if;
  if coalesce(p.publicacao_estado, '') in ('publicando', 'processando') then return jsonb_build_object('status', 'publicando'); end if;
  select * into v from studio_versoes where publicacao_id = p_id and versao = p_versao;
  if v.publicacao_id is null then return jsonb_build_object('status', 'invalido', 'campo', 'versao'); end if;
  if v.imagens is not distinct from coalesce(p.imagens, '[]'::jsonb) and v.peca is not distinct from p.peca
     and v.legenda is not distinct from p.legenda and v.video is not distinct from p.video then
    return jsonb_build_object('status', 'igual');   -- a versão escolhida é igual à atual: nada a fazer
  end if;
  v_antes := p.status;
  update studio_publicacoes set imagens = v.imagens, peca = v.peca, legenda = v.legenda, video = v.video
   where id = p_id returning * into p;
  insert into studio_historico (publicacao_id, registro, nome, acao, detalhe)
  values (p_id, v_reg, public.studio_meu_nome(), 'restaurou', 'a versão ' || p_versao || ', que agora é a ' || p.versao);
  if v_antes = 'pronta' and p.status = 'aprovacao' then
    update studio_publicacoes set enviado_por = v_reg, enviado_em = now() where id = p_id returning * into p;
    perform public.notificar(public.studio_aprovadores(), 'studio_aprovacao',
      p.codigo || ' · ' || p.titulo || ' voltou a uma versão anterior',
      public.studio_meu_nome() || ' voltou à versão ' || p_versao || '. A versão ' || p.versao || ' precisa de aprovação.',
      '#/studio/' || p.codigo);
  end if;
  return jsonb_build_object('status', 'ok', 'versao', p.versao, 'situacao', p.status);
end $$;

-- ============================================================
-- 2. OS COMENTÁRIOS NO PONTO
-- ------------------------------------------------------------
create table if not exists public.studio_comentarios (
  id            uuid primary key default gen_random_uuid(),
  publicacao_id uuid not null references public.studio_publicacoes(id) on delete cascade,
  versao        integer not null check (versao >= 1),
  lamina        integer not null default 0 check (lamina between 0 and 29),
  x             numeric check (x between 0 and 1),   -- sem x e y: sobre a lâmina inteira
  y             numeric check (y between 0 and 1),
  texto         text not null check (length(trim(texto)) between 1 and 2000),
  registro      integer,
  nome          text,
  criado_em     timestamptz not null default now(),
  resolvido_em  timestamptz,
  resolvido_por text,
  devolvido_em  timestamptz                            -- foi junto com uma devolução
);
create index if not exists studio_coment_pub on public.studio_comentarios (publicacao_id, versao);
alter table public.studio_comentarios enable row level security;
drop policy if exists studio_comentarios_select on public.studio_comentarios;
create policy studio_comentarios_select on public.studio_comentarios for select to authenticated using (public.studio_pode_acessar());
revoke insert, update, delete on public.studio_comentarios from authenticated, anon;
grant select on public.studio_comentarios to authenticated;

create or replace function public.studio_comentar(p jsonb)
returns jsonb language plpgsql volatile security definer
set search_path = public as $$
declare v_pub studio_publicacoes; v_c studio_comentarios; v_x numeric; v_y numeric; v_lam integer; v_txt text;
begin
  if not public.studio_pode_acessar() then return jsonb_build_object('status', 'sem_permissao'); end if;
  select * into v_pub from studio_publicacoes where id = nullif(p->>'publicacao_id', '')::uuid;
  if v_pub.id is null then return jsonb_build_object('status', 'nao_encontrada'); end if;
  v_txt := trim(coalesce(p->>'texto', ''));
  if v_txt = '' or length(v_txt) > 2000 then return jsonb_build_object('status', 'invalido', 'campo', 'texto'); end if;
  v_lam := coalesce(nullif(p->>'lamina', '')::integer, 0);
  if v_lam < 0 or v_lam >= greatest(1, jsonb_array_length(coalesce(v_pub.imagens, '[]'::jsonb))) then
    return jsonb_build_object('status', 'invalido', 'campo', 'lamina'); end if;
  v_x := nullif(p->>'x', '')::numeric; v_y := nullif(p->>'y', '')::numeric;
  if (v_x is null) <> (v_y is null) or v_x not between 0 and 1 or v_y not between 0 and 1 then
    return jsonb_build_object('status', 'invalido', 'campo', 'ponto'); end if;
  insert into studio_comentarios (publicacao_id, versao, lamina, x, y, texto, registro, nome)
  values (v_pub.id, v_pub.versao, v_lam, v_x, v_y, v_txt, public.portal_registro_atual(), coalesce(public.studio_meu_nome(), 'Alguém da equipe'))
  returning * into v_c;
  insert into studio_historico (publicacao_id, registro, nome, acao, detalhe)
  values (v_pub.id, v_c.registro, v_c.nome, 'comentou', 'na lâmina ' || (v_lam + 1) || ' da versão ' || v_pub.versao);
  return jsonb_build_object('status', 'ok', 'id', v_c.id, 'versao', v_c.versao);
end $$;

-- resolver (ou reabrir): quem entra no Studio
create or replace function public.studio_comentario_resolver(p_id uuid, p_resolvido boolean default true)
returns jsonb language plpgsql volatile security definer
set search_path = public as $$
begin
  if not public.studio_pode_acessar() then return jsonb_build_object('status', 'sem_permissao'); end if;
  update studio_comentarios set resolvido_em = case when p_resolvido then now() end,
         resolvido_por = case when p_resolvido then coalesce(public.studio_meu_nome(), 'Alguém da equipe') end
   where id = p_id;
  if not found then return jsonb_build_object('status', 'nao_encontrado'); end if;
  return jsonb_build_object('status', 'ok', 'resolvido', p_resolvido);
end $$;

-- apagar: quem escreveu, ou a gestão
create or replace function public.studio_comentario_apagar(p_id uuid)
returns jsonb language plpgsql volatile security definer
set search_path = public as $$
declare v studio_comentarios;
begin
  select * into v from studio_comentarios where id = p_id;
  if v.id is null then return jsonb_build_object('status', 'nao_encontrado'); end if;
  if not (public.studio_gestor() or (public.studio_pode_acessar() and v.registro = public.portal_registro_atual())) then
    return jsonb_build_object('status', 'sem_permissao'); end if;
  delete from studio_comentarios where id = p_id;
  return jsonb_build_object('status', 'ok');
end $$;

-- os comentários que foram junto com a devolução: quem aprova
create or replace function public.studio_comentarios_devolver(p_ids uuid[])
returns jsonb language plpgsql volatile security definer
set search_path = public as $$
declare n integer;
begin
  if not public.studio_pode_aprovar() then return jsonb_build_object('status', 'sem_permissao'); end if;
  update studio_comentarios set devolvido_em = now() where id = any(coalesce(p_ids, '{}')) and resolvido_em is null;
  get diagnostics n = row_count;
  return jsonb_build_object('status', 'ok', 'marcados', n);
end $$;

do $$
declare f text;
begin
  foreach f in array array['studio_versao_restaurar(uuid,integer)', 'studio_comentar(jsonb)', 'studio_comentario_resolver(uuid,boolean)',
                           'studio_comentario_apagar(uuid)', 'studio_comentarios_devolver(uuid[])'] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
  revoke execute on function public.studio_pub_versao_guardar() from public, anon, authenticated;
end $$;

-- ============================================================
-- 3. REGISTRO
-- ------------------------------------------------------------
insert into public.migracoes (id, descricao) values
  ('studio-1.4.0_revisao', 'Studio 1.4.0: as versões navegáveis (studio_versoes, guardadas pelo gatilho tg_studio_pub_versoes; studio_versao_restaurar, que vira versão nova e passa pela aprovação) e o comentário no ponto exato da arte (studio_comentarios; studio_comentar, studio_comentario_resolver, studio_comentario_apagar, studio_comentarios_devolver)')
on conflict (id) do nothing;

-- ============================================================
-- FIM, STUDIO 1.4.0
-- ============================================================
