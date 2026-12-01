\set ON_ERROR_STOP on
\pset pager off
-- ============================================================
-- Teste do Studio 1.6.0: o kit de vídeo.
-- Confere: quem salva; o roteiro, as pessoas e os itens do banco
-- (só os aprovados); a orientação; mexer no kit não é versão nova;
-- apagar o kit; e a migração de novo.
-- ============================================================
\ir ../studio-1.6.0_kit_video.sql

insert into studio_publicacoes (id, titulo, status, redes, formato, responsavel, criado_por)
values ('ffffffff-0000-0000-0000-000000000001', 'Reels do LABBIO', 'producao', '{instagram}', 'reels', 23, 23);

do $$ declare r jsonb; v uuid; fila uuid; begin
  raise notice 'O kit';
  v := (select id from fotos where status = 'aprovada' limit 1);
  fila := (select id from fotos where status = 'fila' limit 1);
  perform eu(11);
  perform ok((studio_kit_salvar('ffffffff-0000-0000-0000-000000000001', '{}'))->>'status' = 'sem_permissao', 'quem não entra no Studio não mexe no kit');
  perform eu(23);
  perform ok((studio_kit_salvar('ffffffff-0000-0000-0000-000000000001', '{"orientacao":"4x3"}'))->>'campo' = 'orientacao', 'só 9x16 ou 16x9');
  perform ok((studio_kit_salvar('ffffffff-0000-0000-0000-000000000001', jsonb_build_object('banco', jsonb_build_array(fila))))->>'campo' = 'banco',
             'um item que ainda está na avaliação não entra');
  perform ok((studio_kit_salvar('ffffffff-0000-0000-0000-000000000001', '{"banco":["x"]}'))->>'campo' = 'banco', 'nem um id qualquer');
  perform ok((studio_kit_salvar('ffffffff-0000-0000-0000-000000000001', jsonb_build_object('roteiro', repeat('a', 20001))))->>'campo' = 'roteiro', 'nem um roteiro sem fim');
  r := studio_kit_salvar('ffffffff-0000-0000-0000-000000000001', jsonb_build_object('roteiro', 'A bancada — Aqui tudo começa', 'pessoas', 'Ana Figueiredo — Gerente de projeto',
         'banco', jsonb_build_array(v), 'orientacao', '9x16', 'tema', 'cortex', 'lixo', 'x'));
  perform ok(r->>'status' = 'ok', 'quem entra no Studio salva o kit');
end $$;
do $$ begin
  perform ok((select kit->>'roteiro' = 'A bancada — Aqui tudo começa' and kit->>'orientacao' = '9x16' and jsonb_array_length(kit->'banco') = 1
                     and not (kit ? 'lixo') from studio_publicacoes where id = 'ffffffff-0000-0000-0000-000000000001'), 'guardado, só com os campos do kit');
  perform ok((select versao from studio_publicacoes where id = 'ffffffff-0000-0000-0000-000000000001') = 1, 'mexer no kit não é versão nova');
  perform ok((studio_kit_salvar('ffffffff-0000-0000-0000-000000000001', null))->>'status' = 'ok', 'apagar o kit');
end $$;
do $$ begin
  perform ok((select kit is null from studio_publicacoes where id = 'ffffffff-0000-0000-0000-000000000001'), 'o kit sai');
  perform ok((studio_kit_salvar('ffffffff-0000-0000-0000-00000000000f', '{}'))->>'status' = 'nao_encontrada', 'numa publicação que não existe: não encontrada');
  perform ok(not has_function_privilege('anon', 'public.studio_kit_salvar(uuid,jsonb)', 'execute'), 'o anon não chama');
end $$;
\ir ../studio-1.6.0_kit_video.sql
do $$ begin perform ok((select count(*) from migracoes where id = 'studio-1.6.0_kit_video') = 1, 'a migração registrada uma vez'); end $$;
