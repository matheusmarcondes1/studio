-- ============================================================
-- STUDIO 1.5.0 — MIGRAÇÃO · NeuroDynamics
-- EDITAR FORA: O FIGMA.
--
-- O SVG e o pacote para editar saem do navegador (não precisam do
-- banco). O que precisa:
--   O FRAME        a publicação guarda o link do frame do Figma (com o
--                  node-id), para "Puxar do Figma".
--   O TOKEN        o token pessoal do Figma fica no Vault, como o da
--                  Meta: a Edge Function studio-instagram lê; nem o
--                  navegador nem uma tabela legível o veem. Quem
--                  conectou fica em studio_config.
--
-- Pré-requisitos: o Studio 1.1.0 (o Vault, a Edge Function). Segura para
-- rodar mais de uma vez.
-- COMO USAR: cole o arquivo INTEIRO no SQL Editor e Run.
-- ============================================================

alter table public.studio_publicacoes add column if not exists figma text;
comment on column public.studio_publicacoes.figma is 'O link do frame (ou da seção do carrossel) no Figma, com o node-id: de onde "Puxar do Figma" traz a arte.';
alter table public.studio_config add column if not exists figma_usuario text;
alter table public.studio_config add column if not exists figma_conectado_em timestamptz;
alter table public.studio_config add column if not exists figma_conectado_por text;

-- o link: figma.com/design|file|proto/<chave>/...?node-id=12-345
create or replace function public.studio_figma_link_valido(p text)
returns boolean language sql immutable as $$
  select p ~ '^https://(www\.)?figma\.com/(design|file|proto|board)/[A-Za-z0-9]{10,}(/[^?#\s]*)?\?([^#\s]*&)?node-id=[0-9]+(-|:|%3A)[0-9]+';
$$;

create or replace function public.studio_figma_vincular(p_id uuid, p_link text)
returns jsonb language plpgsql volatile security definer
set search_path = public as $$
declare v text := nullif(trim(coalesce(p_link, '')), '');
begin
  if not public.studio_pode_acessar() then return jsonb_build_object('status', 'sem_permissao'); end if;
  if v is not null and not public.studio_figma_link_valido(v) then
    return jsonb_build_object('status', 'invalido', 'campo', 'link'); end if;
  update studio_publicacoes set figma = v where id = p_id;
  if not found then return jsonb_build_object('status', 'nao_encontrada'); end if;
  return jsonb_build_object('status', 'ok', 'figma', v);
end $$;

create or replace function public.studio_figma_token()
returns text language sql stable security definer
set search_path = public as $$
  select decrypted_secret from vault.decrypted_secrets where name = 'studio_figma_token' limit 1;
$$;
create or replace function public.studio_figma_token_definir(p_token text)
returns void language plpgsql volatile security definer
set search_path = public as $$
declare v_id uuid;
begin
  select id into v_id from vault.secrets where name = 'studio_figma_token';
  if p_token is null or p_token = '' then
    if v_id is not null then delete from vault.secrets where id = v_id; end if;
    return;
  end if;
  if v_id is null then perform vault.create_secret(p_token, 'studio_figma_token', 'O token pessoal do Figma do Studio (studio-instagram, Puxar do Figma)');
  else perform vault.update_secret(v_id, p_token); end if;
end $$;

do $$
begin
  revoke execute on function public.studio_figma_vincular(uuid, text) from public, anon;
  grant execute on function public.studio_figma_vincular(uuid, text) to authenticated;
  revoke execute on function public.studio_figma_token() from public, anon, authenticated;
  revoke execute on function public.studio_figma_token_definir(text) from public, anon, authenticated;
  grant execute on function public.studio_figma_token(), public.studio_figma_token_definir(text) to service_role;
end $$;

insert into public.migracoes (id, descricao) values
  ('studio-1.5.0_editar_fora', 'Studio 1.5.0: editar fora. studio_publicacoes.figma (o link do frame) e studio_figma_vincular; o token do Figma no Vault (studio_figma_token, studio_figma_token_definir, só a service role); quem conectou em studio_config (figma_usuario, figma_conectado_em, figma_conectado_por)')
on conflict (id) do nothing;
