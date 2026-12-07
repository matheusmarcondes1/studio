\set ON_ERROR_STOP on
\pset pager off
-- ============================================================
-- Teste do Studio 1.2.0: a publicação automática, só do aprovado.
-- Roda depois do teste da 1.1.0, no mesmo banco (bash db/testes/rodar.sh).
-- Confere: aprovada e com o Instagram, fica agendada; sem o Instagram
-- ou com publicar_auto desligado, não; a vez só pega a hora vencida, e
-- uma vez; enquanto publica, a arte e a legenda não mudam; três
-- tentativas, com intervalo, e o aviso que sai por e-mail; o erro
-- definitivo para de vez; a chave geral; o "Publicar agora"; o ensaio;
-- o Reels que a Meta ainda prepara; publicada, o post, o link, o
-- histórico e o aviso; marcada à mão é manual; o vídeo conta como arte;
-- e a migração de novo.
-- ============================================================
\ir ../studio-1.2.0_publicacao_auto.sql

create or replace function aprovar(p_id uuid, p_reg integer default 4) returns void language plpgsql as $$
begin
  insert into studio_aprovacoes (publicacao_id, versao, registro, nome, decisao)
  select p_id, versao, p_reg, 'teste', 'aprovada' from studio_publicacoes where id = p_id;
  update studio_publicacoes set status = 'pronta' where id = p_id;
end $$;

insert into studio_publicacoes (id, titulo, status, redes, formato, legenda, imagens, data_publicacao, responsavel, criado_por)
values ('bbbbbbbb-0000-0000-0000-000000000001', 'Demo Day', 'producao', '{instagram}', 'imagem', 'Venha!',
        '[{"caminho":"bbbbbbbb-0000-0000-0000-000000000001/arte-01.jpg","largura":1440,"altura":1800}]', now() + interval '2 hours', 23, 23),
       ('bbbbbbbb-0000-0000-0000-000000000002', 'Artigo no LinkedIn', 'producao', '{linkedin}', 'documento', 'Publicamos.',
        '[]', now() - interval '1 hour', 23, 23),
       ('bbbbbbbb-0000-0000-0000-000000000003', 'Reels do LABBIO', 'producao', '{instagram}', 'reels', 'Um dia no LABBIO',
        '[]', now() - interval '1 hour', 23, 23);

-- 1. o estado acompanha a aprovação
do $$ begin
  raise notice 'O estado acompanha a aprovação';
  perform aprovar('bbbbbbbb-0000-0000-0000-000000000001');
  perform ok((select publicacao_estado from studio_publicacoes where codigo is not null and id = 'bbbbbbbb-0000-0000-0000-000000000001') = 'agendada',
             'aprovada e com o Instagram: agendada');
  perform aprovar('bbbbbbbb-0000-0000-0000-000000000002');
  perform ok((select publicacao_estado from studio_publicacoes where id = 'bbbbbbbb-0000-0000-0000-000000000002') is null,
             'sem o Instagram nas redes, a publicação automática não entra');
  perform eu(23);
  perform ok((studio_publicacao_auto('bbbbbbbb-0000-0000-0000-000000000001', false))->>'publicacao_estado' is null, 'desligar o publicar sozinho tira da fila');
  perform ok((studio_publicacao_auto('bbbbbbbb-0000-0000-0000-000000000001', true))->>'publicacao_estado' = 'agendada', 'e ligar de novo põe');
end $$;

-- 2. a vez
do $$ declare r jsonb; begin
  raise notice 'A vez';
  r := studio_pub_pegar();
  perform ok(jsonb_array_length(r->'publicacoes') = 0, 'a hora ainda não chegou: nada');
  update studio_publicacoes set data_publicacao = now() - interval '1 minute' where id = 'bbbbbbbb-0000-0000-0000-000000000001';
  perform ok((select publicacao_estado from studio_publicacoes where id = 'bbbbbbbb-0000-0000-0000-000000000001') = 'agendada', 'mudar a data não tira da fila');
  r := studio_pub_pegar();
  perform ok(jsonb_array_length(r->'publicacoes') = 1 and r->'publicacoes'->0->>'codigo' is not null, 'a hora chegou: a vez é dela');
  perform ok(r->'publicacoes'->0->'imagens'->0->>'caminho' like 'bbbbbbbb-0000-0000-0000-000000000001/%', 'com as artes');
  perform ok((select publicacao_estado from studio_publicacoes where id = 'bbbbbbbb-0000-0000-0000-000000000001') = 'publicando', 'e fica publicando');
  perform ok(jsonb_array_length((studio_pub_pegar())->'publicacoes') = 0, 'uma segunda volta não pega a mesma');
end $$;

-- 3. enquanto publica, a arte e a legenda não mudam
do $$ begin
  raise notice 'Enquanto publica';
  begin
    update studio_publicacoes set legenda = 'Outra' where id = 'bbbbbbbb-0000-0000-0000-000000000001';
    perform ok(false, 'a legenda não muda enquanto publica');
  exception when raise_exception then perform ok(sqlerrm = 'studio_publicando', 'a legenda não muda enquanto publica');
  end;
  update studio_publicacoes set notas = 'Marcar o LABBIO' where id = 'bbbbbbbb-0000-0000-0000-000000000001';
  perform ok((select notas from studio_publicacoes where id = 'bbbbbbbb-0000-0000-0000-000000000001') = 'Marcar o LABBIO', 'mas as notas mudam');
end $$;

-- 4. três tentativas, e o aviso
do $$ declare r jsonb; n0 integer; begin
  raise notice 'As tentativas';
  /* quem chama é a Edge Function, sem pessoa logada (o notificar não avisa quem agiu) */
  perform set_config('teste.uid', '', false);
  n0 := (select count(*) from notificacoes where tipo = 'studio_lembrete');
  r := studio_pub_resultado(jsonb_build_object('id', 'bbbbbbbb-0000-0000-0000-000000000001', 'resultado', 'falhou', 'erro', 'A Meta pediu uma pausa.'));
  perform ok((r->>'tentativas')::int = 1, 'a primeira falha conta uma');
  perform ok((select publicacao_proxima from studio_publicacoes where id = 'bbbbbbbb-0000-0000-0000-000000000001') > now() + interval '4 minutes',
             'e a próxima tentativa é daqui a 5 minutos');
  perform ok(jsonb_array_length((studio_pub_pegar())->'publicacoes') = 0, 'antes disso, não tenta');
  update studio_publicacoes set publicacao_proxima = now() - interval '1 second' where id = 'bbbbbbbb-0000-0000-0000-000000000001';
  perform ok(jsonb_array_length((studio_pub_pegar())->'publicacoes') = 1, 'na hora, tenta de novo');
  perform studio_pub_resultado(jsonb_build_object('id', 'bbbbbbbb-0000-0000-0000-000000000001', 'resultado', 'falhou', 'erro', 'Tempo esgotado.'));
  perform ok((select publicacao_proxima from studio_publicacoes where id = 'bbbbbbbb-0000-0000-0000-000000000001') > now() + interval '14 minutes', 'a segunda espera 15 minutos');
  perform ok((select count(*) from notificacoes where tipo = 'studio_lembrete') = n0, 'sem aviso ainda');
  update studio_publicacoes set publicacao_proxima = now() where id = 'bbbbbbbb-0000-0000-0000-000000000001';
  perform studio_pub_pegar();
  perform studio_pub_resultado(jsonb_build_object('id', 'bbbbbbbb-0000-0000-0000-000000000001', 'resultado', 'falhou', 'erro', 'Tempo esgotado de novo.'));
  perform ok((select publicacao_tentativas from studio_publicacoes where id = 'bbbbbbbb-0000-0000-0000-000000000001') = 3
             and (select publicacao_proxima from studio_publicacoes where id = 'bbbbbbbb-0000-0000-0000-000000000001') is null, 'na terceira, para');
  perform ok((select count(*) from notificacoes where tipo = 'studio_lembrete' and titulo like 'Não publicou:%') > n0
             and exists (select 1 from notificacoes where tipo = 'studio_lembrete' and registro = 23 and titulo like 'Não publicou:%'),
             'e avisa quem responde (o tipo do lembrete, que sai por e-mail)');
  update studio_publicacoes set publicacao_proxima = null where id = 'bbbbbbbb-0000-0000-0000-000000000001';
  perform ok(jsonb_array_length((studio_pub_pegar())->'publicacoes') = 0, 'e não tenta mais sozinho');
  perform ok(exists (select 1 from studio_historico where publicacao_id = 'bbbbbbbb-0000-0000-0000-000000000001' and acao = 'falhou'), 'cada falha vai para o histórico');
end $$;

-- 5. o "Publicar agora", e publicada
do $$ declare r jsonb; begin
  raise notice 'Publicar agora';
  perform eu(23);
  perform ok((studio_pub_tentar_de_novo('bbbbbbbb-0000-0000-0000-000000000001'))->>'status' = 'sem_permissao', 'quem só entra no Studio não publica agora');
  perform eu(4);
  perform ok((studio_pub_tentar_de_novo('bbbbbbbb-0000-0000-0000-000000000001'))->>'status' = 'ok', 'a gestão publica agora');
  perform ok((select publicacao_tentativas from studio_publicacoes where id = 'bbbbbbbb-0000-0000-0000-000000000001') = 0, 'as tentativas voltam a zero');
  r := studio_pub_pegar('bbbbbbbb-0000-0000-0000-000000000001');
  perform ok(jsonb_array_length(r->'publicacoes') = 1, 'e a Edge Function pega ela');
  r := studio_pub_resultado(jsonb_build_object('id', 'bbbbbbbb-0000-0000-0000-000000000001', 'resultado', 'publicada',
         'media_id', '17900000000000001', 'link', 'https://www.instagram.com/p/DEMO/'));
  perform ok((select status from studio_publicacoes where id = 'bbbbbbbb-0000-0000-0000-000000000001') = 'publicada'
             and (select publicacao_estado from studio_publicacoes where id = 'bbbbbbbb-0000-0000-0000-000000000001') = 'publicada', 'publicada');
  perform ok((select link from studio_publicacoes where id = 'bbbbbbbb-0000-0000-0000-000000000001') = 'https://www.instagram.com/p/DEMO/'
             and (select ig_media_id from studio_publicacoes where id = 'bbbbbbbb-0000-0000-0000-000000000001') = '17900000000000001', 'com o link e o id do post');
  perform ok(exists (select 1 from studio_historico where publicacao_id = 'bbbbbbbb-0000-0000-0000-000000000001' and acao = 'publicou'), 'no histórico');
  perform ok(exists (select 1 from notificacoes where tipo = 'studio_publicada' and registro = 23), 'e quem responde fica sabendo');
  perform ok((select publicacao_id from studio_ig_midias where media_id = '17900000000000001') = 'bbbbbbbb-0000-0000-0000-000000000001',
             'e o post já nasce ligado à publicação, para as métricas');
  perform ok(jsonb_array_length((studio_pub_pegar('bbbbbbbb-0000-0000-0000-000000000001'))->'publicacoes') = 0, 'publicada não sai de novo');
end $$;

-- 6. o erro definitivo, a chave geral, a versão aprovada
do $$ declare r jsonb; begin
  raise notice 'O definitivo, a chave geral, a versão';
  update studio_publicacoes set redes = '{instagram,linkedin}', data_publicacao = now() - interval '1 minute'
   where id = 'bbbbbbbb-0000-0000-0000-000000000002';
  perform ok((select publicacao_estado from studio_publicacoes where id = 'bbbbbbbb-0000-0000-0000-000000000002') = 'agendada', 'pôr o Instagram nas redes agenda');
  r := studio_pub_pegar();
  perform studio_pub_resultado(jsonb_build_object('id', 'bbbbbbbb-0000-0000-0000-000000000002', 'resultado', 'falhou', 'definitivo', true,
         'erro', 'A imagem 1 tem 1080 × 1920: no feed, o Instagram aceita de 4:5 a 1,91:1.'));
  perform ok((select publicacao_tentativas from studio_publicacoes where id = 'bbbbbbbb-0000-0000-0000-000000000002') = 3, 'o erro que pede uma pessoa para de vez');
  update studio_publicacoes set data_publicacao = now() + interval '1 day' where id = 'bbbbbbbb-0000-0000-0000-000000000002';
  perform ok((select publicacao_tentativas from studio_publicacoes where id = 'bbbbbbbb-0000-0000-0000-000000000002') = 0
             and (select publicacao_estado from studio_publicacoes where id = 'bbbbbbbb-0000-0000-0000-000000000002') = 'agendada',
             'mudar a data de uma que falhou devolve as tentativas');
  update studio_publicacoes set data_publicacao = now() - interval '1 minute' where id = 'bbbbbbbb-0000-0000-0000-000000000002';
  update studio_config set publicacao_auto = false;
  r := studio_pub_pegar();
  perform ok(r->>'status' = 'desligada' and jsonb_array_length(r->'publicacoes') = 0, 'a chave geral desligada: nada sai sozinho');
  perform ok(jsonb_array_length((studio_pub_pegar('bbbbbbbb-0000-0000-0000-000000000002'))->'publicacoes') = 1, 'mas o Publicar agora, sim');
  perform studio_pub_resultado(jsonb_build_object('id', 'bbbbbbbb-0000-0000-0000-000000000002', 'resultado', 'ensaio'));
  update studio_config set publicacao_auto = true, aprovacoes_minimas = 2;
  perform ok(jsonb_array_length((studio_pub_pegar())->'publicacoes') = 0, 'com duas aprovações exigidas e uma só, não sai');
  update studio_config set aprovacoes_minimas = 1, publicacao_ensaio = true;
  r := studio_pub_pegar();
  perform ok((r->>'ensaio')::boolean and jsonb_array_length(r->'publicacoes') = 1, 'no ensaio, a Edge Function fica sabendo');
  perform studio_pub_resultado(jsonb_build_object('id', 'bbbbbbbb-0000-0000-0000-000000000002', 'resultado', 'ensaio'));
  perform ok((select publicacao_estado from studio_publicacoes where id = 'bbbbbbbb-0000-0000-0000-000000000002') = 'agendada'
             and (select status from studio_publicacoes where id = 'bbbbbbbb-0000-0000-0000-000000000002') = 'pronta', 'o ensaio não publica: continua agendada');
  perform ok(exists (select 1 from studio_historico where publicacao_id = 'bbbbbbbb-0000-0000-0000-000000000002' and acao = 'ensaio'), 'e fica no histórico');
  update studio_config set publicacao_ensaio = false;
end $$;

-- 7. o Reels: o vídeo é arte, e a Meta prepara
do $$ declare r jsonb; v0 integer; begin
  raise notice 'O Reels';
  perform eu(23);
  perform ok((studio_publicacao_auto('bbbbbbbb-0000-0000-0000-000000000003', null, '{"caminho":"outra-pasta/v.mp4"}'))->>'status' = 'invalido',
             'o vídeo precisa estar na pasta da publicação');
  perform ok((studio_publicacao_auto('bbbbbbbb-0000-0000-0000-000000000003', null, '{"caminho":"bbbbbbbb-0000-0000-0000-000000000003/video-1.mp4","tamanho":48000000}'))->>'status' = 'ok',
             'subir o vídeo');
  perform aprovar('bbbbbbbb-0000-0000-0000-000000000003');
  v0 := (select versao from studio_publicacoes where id = 'bbbbbbbb-0000-0000-0000-000000000003');
  r := studio_pub_pegar();
  perform ok(r->'publicacoes'->0->'video'->>'caminho' like '%video-1.mp4', 'a vez leva o vídeo');
  perform studio_pub_resultado(jsonb_build_object('id', 'bbbbbbbb-0000-0000-0000-000000000003', 'resultado', 'processando', 'container', 'c-9'));
  perform ok((select publicacao_estado from studio_publicacoes where id = 'bbbbbbbb-0000-0000-0000-000000000003') = 'processando'
             and (select ig_container_id from studio_publicacoes where id = 'bbbbbbbb-0000-0000-0000-000000000003') = 'c-9', 'a Meta ainda prepara: o contêiner fica guardado');
  update studio_publicacoes set publicacao_proxima = now() where id = 'bbbbbbbb-0000-0000-0000-000000000003';
  r := studio_pub_pegar();
  perform ok((r->'publicacoes'->0->>'processando')::boolean and r->'publicacoes'->0->>'ig_container_id' = 'c-9', 'na próxima volta, volta com o contêiner');
  perform studio_pub_resultado(jsonb_build_object('id', 'bbbbbbbb-0000-0000-0000-000000000003', 'resultado', 'falhou', 'erro', 'x'));
  update studio_publicacoes set publicacao_proxima = null where id = 'bbbbbbbb-0000-0000-0000-000000000003';
  perform eu(23);
  perform ok((studio_publicacao_auto('bbbbbbbb-0000-0000-0000-000000000003', null, '{"caminho":"bbbbbbbb-0000-0000-0000-000000000003/video-2.mp4"}'))->>'status' = 'ok', 'trocar o vídeo');
  perform ok((select status from studio_publicacoes where id = 'bbbbbbbb-0000-0000-0000-000000000003') = 'aprovacao'
             and (select versao from studio_publicacoes where id = 'bbbbbbbb-0000-0000-0000-000000000003') = v0 + 1
             and (select publicacao_estado from studio_publicacoes where id = 'bbbbbbbb-0000-0000-0000-000000000003') is null,
             'trocar o vídeo de uma aprovada é versão nova, e volta para aprovação');
end $$;

-- 8. marcada à mão
do $$ begin
  raise notice 'À mão';
  perform eu(4);
  update studio_publicacoes set publicacao_estado = 'agendada' where id = 'bbbbbbbb-0000-0000-0000-000000000002';
  perform studio_mover('bbbbbbbb-0000-0000-0000-000000000002', 'publicada', 'https://www.linkedin.com/posts/x');
  perform ok((select publicacao_estado from studio_publicacoes where id = 'bbbbbbbb-0000-0000-0000-000000000002') = 'manual', 'marcada como publicada à mão: manual');
  perform ok(not has_function_privilege('authenticated', 'public.studio_pub_pegar(uuid,integer)', 'execute')
             and not has_function_privilege('authenticated', 'public.studio_pub_resultado(jsonb)', 'execute'), 'a vez e o resultado são só da Edge Function');
end $$;

-- 9. de novo, sem estragar
\ir ../studio-1.2.0_publicacao_auto.sql
do $$ begin
  perform ok((select publicacao_estado from studio_publicacoes where id = 'bbbbbbbb-0000-0000-0000-000000000001') = 'publicada', 'rodar de novo não mexe no que já saiu');
  perform ok((select count(*) from migracoes where id = 'studio-1.2.0_publicacao_auto') = 1, 'a migração registrada uma vez');
end $$;
