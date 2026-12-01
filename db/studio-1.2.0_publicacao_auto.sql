-- ============================================================
-- STUDIO 1.2.0 — MIGRAÇÃO · NeuroDynamics
-- A PUBLICAÇÃO AUTOMÁTICA, SÓ DO QUE FOI APROVADO.
--
-- Na data marcada, o Studio publica sozinho no Instagram a publicação
-- que está em "Pronta para publicar". As regras de sempre continuam
-- valendo (v23): só a aprovação leva até "pronta", e mexer na arte ou
-- na legenda depois de aprovada devolve para aprovação. O que esta
-- migração acrescenta:
--
--   O PLANO         publicar_auto (ligado por padrão quando o Instagram
--                   está nas redes), o vídeo do Reels (video) e o
--                   estado da publicação automática: agendada,
--                   publicando, processando (o Reels que a Meta ainda
--                   prepara), publicada, falhou, manual.
--   A CHAVE GERAL   studio_config.publicacao_auto desliga tudo de uma
--                   vez; publicacao_ensaio faz o ensaio (a Meta aceita
--                   os contêineres, mas nada é publicado).
--   A VEZ           studio_pub_pegar marca, com trava, as publicações
--                   com a hora vencida (ou uma, pelo "Publicar agora")
--                   e confere de novo que a versão atual é a aprovada.
--   O RESULTADO     studio_pub_resultado grava o post (o id e o link),
--                   move para "Publicada", escreve no histórico e
--                   avisa; ou anota o erro e tenta de novo (em 5, 15 e
--                   60 minutos). Depois de três falhas, ou de um erro
--                   que pede uma pessoa (a arte, a proporção), para e
--                   avisa no sino e por e-mail.
--   A EDIÇÃO        enquanto publica, a publicação não aceita mudança
--                   na arte nem na legenda.
--   O RELÓGIO       studio-ig-publicar, a cada 5 minutos.
--
-- Pré-requisito: Studio 1.1.0 (db/studio-1.1.0_instagram.sql).
-- Segura para rodar mais de uma vez.
-- COMO USAR: cole o arquivo INTEIRO no SQL Editor e Run. Publique de
-- novo a Edge Function studio-instagram (a ação publicar).
-- ============================================================

do $$
begin
  if to_regclass('public.studio_integracoes') is null then
    raise exception using message = 'Falta aplicar a migração do Studio 1.1.0 (db/studio-1.1.0_instagram.sql) antes desta.';
  end if;
end $$;

-- ============================================================
-- 1. AS COLUNAS
-- ------------------------------------------------------------
alter table public.studio_publicacoes add column if not exists publicar_auto boolean not null default true;
alter table public.studio_publicacoes add column if not exists video jsonb;               -- {caminho, tamanho, capa}
alter table public.studio_publicacoes add column if not exists publicacao_estado text;
alter table public.studio_publicacoes add column if not exists publicacao_tentativas integer not null default 0;
alter table public.studio_publicacoes add column if not exists publicacao_erro text;
alter table public.studio_publicacoes add column if not exists publicacao_erro_em timestamptz;
alter table public.studio_publicacoes add column if not exists publicacao_proxima timestamptz;
alter table public.studio_publicacoes add column if not exists publicando_desde timestamptz;
alter table public.studio_publicacoes add column if not exists ig_container_id text;
do $$ begin
  alter table public.studio_publicacoes add constraint studio_pub_estado_ok
    check (publicacao_estado is null or publicacao_estado in ('agendada','publicando','processando','publicada','falhou','manual'));
exception when duplicate_object then null; end $$;
comment on column public.studio_publicacoes.publicacao_estado is
  'A publicação automática: agendada (aprovada, esperando a hora), publicando, processando (o Reels que a Meta prepara), publicada, falhou, manual (marcada à mão).';

alter table public.studio_config add column if not exists publicacao_auto boolean not null default true;
alter table public.studio_config add column if not exists publicacao_ensaio boolean not null default false;
comment on column public.studio_config.publicacao_auto is 'A chave geral: desligada, o Studio não publica nada sozinho (o lembrete da véspera continua).';
comment on column public.studio_config.publicacao_ensaio is 'Ensaio: a Edge Function cria os contêineres na Meta (confere a arte e a legenda), mas não publica.';

-- ============================================================
-- 2. O ESTADO ACOMPANHA O STATUS
--    Depois das regras da v23 (o nome do gatilho vem depois de
--    tg_studio_pub_regras na ordem alfabética, e é ela que decide o
--    status final).
-- ------------------------------------------------------------
create or replace function public.studio_pub_auto()
returns trigger language plpgsql
set search_path = public as $$
begin
  if tg_op = 'UPDATE' and old.publicacao_estado in ('publicando','processando')
     and old.publicando_desde > now() - interval '10 minutes'
     and (new.peca is distinct from old.peca or new.imagens is distinct from old.imagens
          or new.legenda is distinct from old.legenda or new.video is distinct from old.video) then
    raise exception using errcode = 'P0001', message = 'studio_publicando',
      detail = 'Esta publicação está saindo no Instagram agora. Espere um minuto e tente de novo.';
  end if;
  if new.status = 'pronta' then
    if tg_op = 'INSERT' or old.status is distinct from 'pronta' then
      new.publicacao_estado := case when new.publicar_auto and 'instagram' = any(new.redes) then 'agendada' end;
      new.publicacao_tentativas := 0; new.publicacao_erro := null; new.publicacao_erro_em := null;
      new.publicacao_proxima := null; new.ig_container_id := null;
    elsif new.publicar_auto is distinct from old.publicar_auto or new.redes is distinct from old.redes then
      new.publicacao_estado := case when new.publicar_auto and 'instagram' = any(new.redes)
                                    then coalesce(nullif(old.publicacao_estado, 'manual'), 'agendada') end;
    end if;
    -- mudou a data de uma que falhou: ganha as tentativas de volta
    if tg_op = 'UPDATE' and new.data_publicacao is distinct from old.data_publicacao and old.publicacao_estado = 'falhou' then
      new.publicacao_estado := 'agendada'; new.publicacao_tentativas := 0; new.publicacao_proxima := null;
    end if;
  elsif new.status = 'publicada' then
    if tg_op = 'UPDATE' and old.status is distinct from 'publicada' and coalesce(new.publicacao_estado, '') <> 'publicada' then
      new.publicacao_estado := 'manual';
    end if;
  else
    new.publicacao_estado := null; new.publicando_desde := null; new.ig_container_id := null;
  end if;
  return new;
end $$;
drop trigger if exists tg_studio_pub_zauto on public.studio_publicacoes;
create trigger tg_studio_pub_zauto before insert or update on public.studio_publicacoes
  for each row execute function public.studio_pub_auto();

-- ============================================================
-- 3. SALVAR: o vídeo do Reels e o publicar_auto pelo mesmo caminho
--    (studio_publicacao_salvar, da v23, continua sendo quem grava o
--    resto). Uma função pequena, para não reescrever a da v23.
-- ------------------------------------------------------------
create or replace function public.studio_publicacao_auto(p_id uuid, p_publicar_auto boolean default null, p_video jsonb default null, p_tirar_video boolean default false)
returns jsonb language plpgsql volatile security definer
set search_path = public as $$
declare v studio_publicacoes;
begin
  if not public.studio_pode_acessar() then return jsonb_build_object('status','sem_permissao'); end if;
  select * into v from studio_publicacoes where id = p_id for update;
  if v.id is null then return jsonb_build_object('status','nao_encontrada'); end if;
  if p_video is not null and (jsonb_typeof(p_video) <> 'object' or coalesce(p_video->>'caminho', '') !~ ('^' || p_id::text || '/')) then
    return jsonb_build_object('status','invalido','campo','video');
  end if;
  begin
    update studio_publicacoes set
      publicar_auto = coalesce(p_publicar_auto, publicar_auto),
      video = case when p_tirar_video then null when p_video is not null then p_video else video end
     where id = p_id returning * into v;
  exception when raise_exception then
    return jsonb_build_object('status', sqlerrm);
  end;
  return jsonb_build_object('status','ok','publicar_auto', v.publicar_auto, 'publicacao_estado', v.publicacao_estado, 'versao', v.versao);
end $$;

-- o vídeo também é a arte: trocá-lo numa publicação aprovada devolve para aprovação
create or replace function public.studio_pub_video_versao()
returns trigger language plpgsql
set search_path = public as $$
begin
  if new.video is distinct from old.video and new.versao = old.versao then
    new.versao := old.versao + 1;
    if old.status = 'pronta' and new.status = 'pronta' then
      new.status := 'aprovacao'; new.aprovado_em := null; new.publicacao_estado := null;
    end if;
  end if;
  return new;
end $$;
drop trigger if exists tg_studio_pub_video on public.studio_publicacoes;
create trigger tg_studio_pub_video before update on public.studio_publicacoes
  for each row execute function public.studio_pub_video_versao();

-- ============================================================
-- 4. O QUE SÓ A EDGE FUNCTION CHAMA (service role)
-- ------------------------------------------------------------
-- A vez: as publicações com a hora vencida (ou uma, pelo "Publicar
-- agora"), marcadas como publicando, com trava. Confere de novo, aqui,
-- que a versão atual é a aprovada: só ela sai.
create or replace function public.studio_pub_pegar(p_id uuid default null, p_limite integer default 3)
returns jsonb language plpgsql volatile security definer
set search_path = public as $$
declare
  c public.studio_config; r record; v_out jsonb := '[]'::jsonb; v_min integer;
begin
  select * into c from studio_config limit 1;
  v_min := coalesce(c.aprovacoes_minimas, 1);
  if p_id is null and not coalesce(c.publicacao_auto, true) then return jsonb_build_object('status','desligada','publicacoes','[]'::jsonb); end if;
  for r in
    select * from studio_publicacoes p
     where p.status = 'pronta' and 'instagram' = any(p.redes)
       and (p_id is not null and p.id = p_id
            or p_id is null and p.publicar_auto and p.data_publicacao <= now()
               and coalesce(p.publicacao_estado, 'agendada') in ('agendada','falhou','processando')
               and p.publicacao_tentativas < 3
               and (p.publicacao_proxima is null or p.publicacao_proxima <= now()))
       and not (p.publicacao_estado in ('publicando') and p.publicando_desde > now() - interval '10 minutes')
       and coalesce(p.publicacao_estado, '') <> 'publicada'
     order by p.data_publicacao nulls last
     limit least(greatest(coalesce(p_limite, 3), 1), 10)
     for update skip locked
  loop
    if public.studio_aprovacoes_validas(r.id) < v_min then continue; end if;
    update studio_publicacoes set publicacao_estado = case when publicacao_estado = 'processando' then 'processando' else 'publicando' end,
           publicando_desde = now() where id = r.id;
    v_out := v_out || jsonb_build_array(jsonb_build_object(
      'id', r.id, 'codigo', r.codigo, 'titulo', r.titulo, 'status', r.status, 'formato', r.formato, 'redes', r.redes,
      'legenda', r.legenda, 'primeiro_comentario', r.primeiro_comentario, 'texto_alt', r.texto_alt, 'colaboradores', r.colaboradores,
      'imagens', r.imagens, 'video', r.video, 'versao', r.versao, 'ig_container_id', r.ig_container_id,
      'tentativas', r.publicacao_tentativas, 'processando', r.publicacao_estado = 'processando'));
  end loop;
  return jsonb_build_object('status','ok','ensaio', coalesce(c.publicacao_ensaio, false), 'publicacoes', v_out);
end $$;

-- O resultado de uma: publicada (o id e o link do post), processando
-- (o Reels: o contêiner fica guardado para a próxima volta), ensaio,
-- ou falhou (com o motivo; definitivo quando é coisa que pede uma
-- pessoa, como a proporção da arte).
create or replace function public.studio_pub_resultado(p jsonb)
returns jsonb language plpgsql volatile security definer
set search_path = public as $$
declare
  v studio_publicacoes; v_res text := p->>'resultado'; v_t integer; v_para integer[];
begin
  select * into v from studio_publicacoes where id = (p->>'id')::uuid for update;
  if v.id is null then return jsonb_build_object('status','nao_encontrada'); end if;
  if v_res = 'publicada' then
    update studio_publicacoes set status = 'publicada', publicacao_estado = 'publicada', ig_media_id = p->>'media_id',
           link = coalesce(nullif(p->>'link', ''), link), publicado_em = now(), publicando_desde = null,
           publicacao_erro = null, publicacao_erro_em = null, ig_container_id = null
     where id = v.id returning * into v;
    insert into studio_historico (publicacao_id, registro, nome, acao, detalhe)
    values (v.id, null, 'Studio', 'publicou', 'No Instagram, sozinho, na hora marcada' || coalesce(': ' || nullif(p->>'link', ''), '')
            || coalesce('. ' || nullif(p->>'aviso', ''), ''));
    v_para := array_remove(array[v.responsavel, v.criado_por, v.enviado_por], null)
              || coalesce((select array_agg(distinct a.registro) from studio_aprovacoes a
                            where a.publicacao_id = v.id and a.versao = v.versao and a.decisao = 'aprovada'), '{}');
    perform public.notificar(v_para, 'studio_publicada', v.codigo || ' · ' || v.titulo || ' saiu no Instagram',
      'O Studio publicou na hora marcada.' || coalesce(' ' || nullif(p->>'aviso', ''), ''), '#/studio/' || v.codigo);
    if v.ig_media_id is not null and to_regclass('public.studio_ig_midias') is not null then
      insert into studio_ig_midias (media_id, publicacao_id, vinculo, link, legenda, publicado_em, produto)
      values (v.ig_media_id, v.id, 'studio', v.link, v.legenda, now(), case v.formato when 'reels' then 'REELS' when 'stories' then 'STORY' else 'FEED' end)
      on conflict (media_id) do update set publicacao_id = excluded.publicacao_id, vinculo = 'studio';
    end if;
    return jsonb_build_object('status','ok');
  elsif v_res = 'processando' then
    update studio_publicacoes set publicacao_estado = 'processando', ig_container_id = p->>'container', publicando_desde = null,
           publicacao_proxima = now() + interval '4 minutes'
     where id = v.id;
    return jsonb_build_object('status','ok');
  elsif v_res = 'ensaio' then
    update studio_publicacoes set publicacao_estado = 'agendada', publicando_desde = null, ig_container_id = null,
           publicacao_erro = null, publicacao_erro_em = null where id = v.id;
    insert into studio_historico (publicacao_id, registro, nome, acao, detalhe)
    values (v.id, null, 'Studio', 'ensaio', 'Ensaio: a Meta aceitou a arte e a legenda. Nada foi publicado.');
    return jsonb_build_object('status','ok');
  end if;
  -- falhou
  v_t := case when coalesce((p->>'definitivo')::boolean, false) then 3 else v.publicacao_tentativas + 1 end;
  update studio_publicacoes set publicacao_estado = 'falhou', publicacao_tentativas = v_t, publicando_desde = null,
         publicacao_erro = left(coalesce(p->>'erro', 'erro sem descrição'), 600), publicacao_erro_em = now(),
         publicacao_proxima = case v_t when 1 then now() + interval '5 minutes' when 2 then now() + interval '15 minutes' else null end,
         ig_container_id = case when coalesce((p->>'definitivo')::boolean, false) then null else ig_container_id end
   where id = v.id returning * into v;
  insert into studio_historico (publicacao_id, registro, nome, acao, detalhe)
  values (v.id, null, 'Studio', 'falhou', case when v_t >= 3 then 'Não publicou no Instagram: ' else 'Tentativa ' || v_t || ' não publicou: ' end || v.publicacao_erro);
  if v_t >= 3 then
    -- o mesmo tipo do lembrete da véspera: sai por e-mail mesmo para quem escolheu resumo
    v_para := array_remove(array[v.responsavel, v.criado_por], null) || public.studio_aprovadores();
    perform public.notificar(v_para, 'studio_lembrete', 'Não publicou: ' || v.codigo || ' · ' || v.titulo,
      'O Studio não conseguiu publicar no Instagram: ' || v.publicacao_erro || ' Abra a publicação para tentar de novo ou publicar à mão.',
      '#/studio/' || v.codigo);
  end if;
  return jsonb_build_object('status','ok','tentativas', v_t);
end $$;

-- "Publicar agora" e "Tentar de novo", da tela: a gestão do Studio.
-- Devolve as tentativas e põe a data em agora; a Edge Function vem em seguida.
create or replace function public.studio_pub_tentar_de_novo(p_id uuid)
returns jsonb language plpgsql volatile security definer
set search_path = public as $$
declare v studio_publicacoes;
begin
  if not public.studio_pode_aprovar() then return jsonb_build_object('status','sem_permissao'); end if;
  select * into v from studio_publicacoes where id = p_id for update;
  if v.id is null then return jsonb_build_object('status','nao_encontrada'); end if;
  if v.status <> 'pronta' then return jsonb_build_object('status','nao_pronta'); end if;
  update studio_publicacoes set publicacao_estado = 'agendada', publicacao_tentativas = 0, publicacao_erro = null,
         publicacao_proxima = null, publicar_auto = true, data_publicacao = least(coalesce(data_publicacao, now()), now())
   where id = p_id;
  return jsonb_build_object('status','ok');
end $$;

do $$
declare f text;
begin
  foreach f in array array['studio_publicacao_auto(uuid,boolean,jsonb,boolean)','studio_pub_tentar_de_novo(uuid)'] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated, service_role', f);
  end loop;
  foreach f in array array['studio_pub_pegar(uuid,integer)','studio_pub_resultado(jsonb)'] loop
    execute format('revoke execute on function public.%s from public, anon, authenticated', f);
    execute format('grant execute on function public.%s to service_role', f);
  end loop;
end $$;

-- as que já estão prontas, com o Instagram, entram na fila
update public.studio_publicacoes set publicacao_estado = 'agendada'
 where status = 'pronta' and publicar_auto and 'instagram' = any(redes) and publicacao_estado is null;

-- ============================================================
-- 5. O BUCKET: o vídeo do Reels é maior que as artes
--    (o limite real é o do plano do Supabase; ver PLANO.md, fase 0)
-- ------------------------------------------------------------
do $$ begin
  if to_regclass('storage.buckets') is not null then
    update storage.buckets set file_size_limit = greatest(coalesce(file_size_limit, 0), 200 * 1024 * 1024) where id = 'studio';
  end if;
end $$;

-- ============================================================
-- 6. O RELÓGIO: a cada 5 minutos
-- ------------------------------------------------------------
do $$
begin
  if to_regnamespace('cron') is not null then
    perform cron.schedule('studio-ig-publicar', '*/5 * * * *', $c$select public.studio_ig_chamar('publicar')$c$);
  else
    raise notice 'Sem o pg_cron: a publicação automática só sai pelo botão Publicar agora. Ligue o Cron e rode esta migração de novo.';
  end if;
end $$;

-- ============================================================
-- 7. REGISTRO
-- ------------------------------------------------------------
insert into public.migracoes (id, descricao) values
  ('studio-1.2.0_publicacao_auto', 'Studio 1.2.0: a publicação automática do que foi aprovado. studio_publicacoes ganha publicar_auto, video e o estado da publicação (agendada, publicando, processando, publicada, falhou, manual); studio_config ganha a chave geral (publicacao_auto) e o ensaio; studio_pub_pegar e studio_pub_resultado (service role), studio_publicacao_auto e studio_pub_tentar_de_novo (tela); a edição travada enquanto publica; o vídeo conta como arte; o bucket studio aceita 200 MB; o relógio studio-ig-publicar')
on conflict (id) do nothing;

-- ============================================================
-- FIM, STUDIO 1.2.0
-- Publique de novo a Edge Function studio-instagram. Antes da primeira
-- publicação real: o ensaio (Configurações › Integrações) e a conta de
-- teste (docs/meta-app.md, passo 5).
-- ============================================================
