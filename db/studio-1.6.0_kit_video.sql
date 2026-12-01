-- ============================================================
-- STUDIO 1.6.0 — MIGRAÇÃO · NeuroDynamics
-- O KIT PARA MONTAR VÍDEOS.
--
-- Para publicações de Reels e vídeo, o Studio gera um ZIP com a capa,
-- as cartelas de cada take, as barras de nome, a tela de encerramento,
-- o sting da marca, os vídeos e a trilha escolhidos no banco, a legenda
-- em .srt, o roteiro e os créditos. O ZIP sai do navegador; o banco
-- guarda o que a equipe preencheu para ele (studio_publicacoes.kit):
--   roteiro    os takes, um por linha ("Título do take — o que se fala")
--   pessoas    as barras de nome ("Nome — cargo")
--   banco      os itens do banco de imagens (vídeos, áudios) escolhidos
--   orientacao 9x16 (Reels, stories) ou 16x9 (vídeo)
--   tema       a família da peça
-- Mexer no kit não é versão nova da arte.
--
-- Pré-requisito: o Studio 1.3.0 (o banco de imagens com os tipos).
-- Segura para rodar mais de uma vez.
-- COMO USAR: cole o arquivo INTEIRO no SQL Editor e Run.
-- ============================================================

alter table public.studio_publicacoes add column if not exists kit jsonb;
comment on column public.studio_publicacoes.kit is 'O kit de vídeo (1.6.0): {roteiro, pessoas, banco: [ids de fotos], orientacao, tema}.';

create or replace function public.studio_kit_salvar(p_id uuid, p_kit jsonb)
returns jsonb language plpgsql volatile security definer
set search_path = public as $$
declare v_banco jsonb; v_or text; v_tema text;
begin
  if not public.studio_pode_acessar() then return jsonb_build_object('status', 'sem_permissao'); end if;
  if p_kit is null then
    update studio_publicacoes set kit = null where id = p_id;
    if not found then return jsonb_build_object('status', 'nao_encontrada'); end if;
    return jsonb_build_object('status', 'ok');
  end if;
  if jsonb_typeof(p_kit) <> 'object' then return jsonb_build_object('status', 'invalido', 'campo', 'kit'); end if;
  if length(coalesce(p_kit->>'roteiro', '')) > 20000 then return jsonb_build_object('status', 'invalido', 'campo', 'roteiro'); end if;
  if length(coalesce(p_kit->>'pessoas', '')) > 4000 then return jsonb_build_object('status', 'invalido', 'campo', 'pessoas'); end if;
  v_or := coalesce(nullif(p_kit->>'orientacao', ''), '9x16');
  if v_or not in ('9x16', '16x9') then return jsonb_build_object('status', 'invalido', 'campo', 'orientacao'); end if;
  v_tema := nullif(p_kit->>'tema', '');
  if v_tema is not null and v_tema !~ '^[a-z]{2,20}$' then return jsonb_build_object('status', 'invalido', 'campo', 'tema'); end if;
  v_banco := coalesce(p_kit->'banco', '[]'::jsonb);
  if jsonb_typeof(v_banco) <> 'array' or jsonb_array_length(v_banco) > 30 then return jsonb_build_object('status', 'invalido', 'campo', 'banco'); end if;
  -- só itens do banco que existem e estão aprovados
  if exists (select 1 from jsonb_array_elements_text(v_banco) x
              where x !~ '^[0-9a-f-]{36}$' or not exists (select 1 from fotos f where f.id = x::uuid and f.status = 'aprovada')) then
    return jsonb_build_object('status', 'invalido', 'campo', 'banco'); end if;
  update studio_publicacoes set kit = jsonb_build_object('roteiro', coalesce(p_kit->>'roteiro', ''), 'pessoas', coalesce(p_kit->>'pessoas', ''),
         'banco', v_banco, 'orientacao', v_or, 'tema', v_tema)
   where id = p_id;
  if not found then return jsonb_build_object('status', 'nao_encontrada'); end if;
  return jsonb_build_object('status', 'ok');
end $$;
revoke execute on function public.studio_kit_salvar(uuid, jsonb) from public, anon;
grant execute on function public.studio_kit_salvar(uuid, jsonb) to authenticated;

insert into public.migracoes (id, descricao) values
  ('studio-1.6.0_kit_video', 'Studio 1.6.0: o kit para montar vídeos. studio_publicacoes.kit (o roteiro, as pessoas das barras de nome, os itens do banco, a orientação, o tema) e studio_kit_salvar')
on conflict (id) do nothing;
