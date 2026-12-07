\set ON_ERROR_STOP on
\pset pager off
-- ============================================================
-- Teste do Studio 1.4.0: as versões navegáveis e o comentário no ponto.
-- Roda depois dos testes da 1.1.0 à 1.3.0, no mesmo banco
-- (bash db/testes/rodar.sh).
-- Confere: a versão que sai de cena fica guardada (a arte, a peça, a
-- legenda, o vídeo), e só quando a versão sobe; voltar a uma anterior
-- é versão nova, volta para aprovação e avisa; não volta numa
-- publicada nem enquanto publica; a versão igual à atual não faz nada;
-- quem lê; os comentários (a lâmina, o ponto, quem pode resolver,
-- apagar e marcar na devolução); e a migração de novo.
-- ============================================================
\ir ../studio-1.4.0_revisao.sql

insert into studio_publicacoes (id, titulo, status, redes, formato, legenda, imagens, peca, responsavel, criado_por)
values ('dddddddd-0000-0000-0000-000000000001', 'Carrossel do Órion', 'producao', '{instagram}', 'carrossel', 'Legenda 1',
        '[{"caminho":"dddddddd-0000-0000-0000-000000000001/arte-a-01.png"},{"caminho":"dddddddd-0000-0000-0000-000000000001/arte-a-02.png"}]',
        '{"modelo":"projeto","laminas":[]}', 23, 23);

-- 1. as versões
do $$ declare n0 integer; begin
  raise notice 'As versões';
  perform eu(23);
  update studio_publicacoes set notas = 'Marcar o LABBIO' where id = 'dddddddd-0000-0000-0000-000000000001';
  perform ok((select count(*) from studio_versoes where publicacao_id = 'dddddddd-0000-0000-0000-000000000001') = 0,
             'mudar só as notas não é versão nova: nada guardado');
  perform ok((studio_publicacao_salvar(jsonb_build_object('id', 'dddddddd-0000-0000-0000-000000000001', 'legenda', 'Legenda 2',
             'imagens', '[{"caminho":"dddddddd-0000-0000-0000-000000000001/arte-b-01.png"},{"caminho":"dddddddd-0000-0000-0000-000000000001/arte-b-02.png"}]'::jsonb)))->>'versao' = '2',
             'a arte e a legenda novas: versão 2');
  perform ok((select versao = 1 and legenda = 'Legenda 1' and imagens->0->>'caminho' like '%arte-a-01.png' and peca->>'modelo' = 'projeto'
                from studio_versoes where publicacao_id = 'dddddddd-0000-0000-0000-000000000001'),
             'a versão 1 fica guardada, com a arte de antes (que não sai do bucket), a peça e a legenda');
  perform studio_publicacao_auto('dddddddd-0000-0000-0000-000000000001', null, '{"caminho":"dddddddd-0000-0000-0000-000000000001/video-1.mp4"}');
  perform ok((select count(*) from studio_versoes where publicacao_id = 'dddddddd-0000-0000-0000-000000000001') = 2
             and (select video is null and legenda = 'Legenda 2' from studio_versoes where publicacao_id = 'dddddddd-0000-0000-0000-000000000001' and versao = 2),
             'o vídeo novo também: a versão 2, sem vídeo, fica guardada');
end $$;

-- 2. quem lê
set role authenticated;
select set_config('teste.uid', (select id::text from perfis where registro = 11), false);
do $$ begin perform ok((select count(*) from studio_versoes) = 0, 'quem não entra no Studio não vê as versões'); end $$;
select set_config('teste.uid', (select id::text from perfis where registro = 23), false);
do $$ begin
  perform ok((select count(*) from studio_versoes where publicacao_id = 'dddddddd-0000-0000-0000-000000000001') = 2, 'quem entra vê');
  begin
    insert into studio_versoes (publicacao_id, versao) values ('dddddddd-0000-0000-0000-000000000001', 9);
    perform ok(false, 'ninguém escreve nas versões à mão');
  exception when insufficient_privilege then perform ok(true, 'ninguém escreve nas versões à mão (só o gatilho)'); end;
end $$;
reset role;

-- 3. voltar a uma versão anterior
do $$ declare r jsonb; n0 integer; begin
  raise notice 'Voltar a uma versão';
  -- aprovada (a versão 3), alguém volta para a 1
  insert into studio_aprovacoes (publicacao_id, versao, registro, nome, decisao)
  select id, versao, 4, 'Ana', 'aprovada' from studio_publicacoes where id = 'dddddddd-0000-0000-0000-000000000001';
  update studio_publicacoes set status = 'pronta' where id = 'dddddddd-0000-0000-0000-000000000001';
  perform eu(11);
  perform ok((studio_versao_restaurar('dddddddd-0000-0000-0000-000000000001', 1))->>'status' = 'sem_permissao', 'quem não entra no Studio não volta');
  perform eu(23);
  perform ok((studio_versao_restaurar('dddddddd-0000-0000-0000-000000000001', 7))->>'campo' = 'versao', 'uma versão que não existe: inválida');
  perform set_config('teste.uid', '', false);
  n0 := (select count(*) from notificacoes where tipo = 'studio_aprovacao');
  perform eu(23);
  r := studio_versao_restaurar('dddddddd-0000-0000-0000-000000000001', 1);
  perform ok(r->>'status' = 'ok' and (r->>'versao')::int = 4 and r->>'situacao' = 'aprovacao', 'voltar à 1 vira a versão 4, e volta para aprovação');
  perform ok((select legenda = 'Legenda 1' and imagens->0->>'caminho' like '%arte-a-01.png' and video is null and enviado_por = 23
                from studio_publicacoes where id = 'dddddddd-0000-0000-0000-000000000001'),
             'com a arte, a legenda e o vídeo da 1; e quem voltou passa a ser quem mandou');
  perform ok((select count(*) from studio_versoes where publicacao_id = 'dddddddd-0000-0000-0000-000000000001') = 3
             and (select video->>'caminho' like '%video-1.mp4' from studio_versoes where publicacao_id = 'dddddddd-0000-0000-0000-000000000001' and versao = 3),
             'a 3, que estava aprovada, fica guardada também');
  perform ok(exists (select 1 from studio_historico where publicacao_id = 'dddddddd-0000-0000-0000-000000000001' and acao = 'restaurou'
             and detalhe = 'a versão 1, que agora é a 4'), 'o histórico conta');
  r := studio_versao_restaurar('dddddddd-0000-0000-0000-000000000001', 1);
  perform ok(r->>'status' = 'igual' and (select versao from studio_publicacoes where id = 'dddddddd-0000-0000-0000-000000000001') = 4,
             'voltar a uma versão igual à atual não faz nada');
  /* o estado "publicando" posto à mão, sem os gatilhos (como a Edge Function o deixaria) */
  perform set_config('session_replication_role', 'replica', true);
  update studio_publicacoes set publicacao_estado = 'publicando' where id = 'dddddddd-0000-0000-0000-000000000001';
  perform set_config('session_replication_role', 'origin', true);
  perform ok((studio_versao_restaurar('dddddddd-0000-0000-0000-000000000001', 2))->>'status' = 'publicando', 'enquanto publica, não volta');
  perform set_config('session_replication_role', 'replica', true);
  update studio_publicacoes set publicacao_estado = null where id = 'dddddddd-0000-0000-0000-000000000001';
  perform set_config('session_replication_role', 'origin', true);
end $$;

-- 4. os comentários no ponto
do $$ declare r jsonb; c1 uuid; c2 uuid; begin
  raise notice 'Os comentários';
  perform eu(11);
  perform ok((studio_comentar('{"publicacao_id":"dddddddd-0000-0000-0000-000000000001","texto":"oi"}'))->>'status' = 'sem_permissao',
             'quem não entra no Studio não comenta');
  perform eu(4);
  perform ok((studio_comentar('{"publicacao_id":"dddddddd-0000-0000-0000-000000000001","texto":"  "}'))->>'campo' = 'texto', 'comentário vazio: não');
  perform ok((studio_comentar('{"publicacao_id":"dddddddd-0000-0000-0000-000000000001","texto":"x","lamina":2}'))->>'campo' = 'lamina',
             'só nas lâminas que existem (são 2)');
  perform ok((studio_comentar('{"publicacao_id":"dddddddd-0000-0000-0000-000000000001","texto":"x","x":0.5}'))->>'campo' = 'ponto',
             'o ponto precisa do x e do y');
  perform ok((studio_comentar('{"publicacao_id":"dddddddd-0000-0000-0000-000000000001","texto":"x","x":1.4,"y":0.2}'))->>'campo' = 'ponto',
             'e dentro da arte (de 0 a 1)');
  r := studio_comentar('{"publicacao_id":"dddddddd-0000-0000-0000-000000000001","texto":"Trocar órtese por exoesqueleto","lamina":1,"x":0.31,"y":0.62}');
  perform ok(r->>'status' = 'ok' and (r->>'versao')::int = 4, 'comentar no ponto: fica na versão atual');
  c1 := (r->>'id')::uuid;
  perform ok((select lamina = 1 and x = 0.31 and y = 0.62 and registro = 4 and nome is not null and resolvido_em is null from studio_comentarios where id = c1),
             'com a lâmina, o ponto e quem disse');
  c2 := ((studio_comentar('{"publicacao_id":"dddddddd-0000-0000-0000-000000000001","texto":"Falta o crédito da foto"}'))->>'id')::uuid;
  perform ok((select x is null and lamina = 0 from studio_comentarios where id = c2), 'sem ponto, sobre a lâmina inteira');
  perform ok(exists (select 1 from studio_historico where publicacao_id = 'dddddddd-0000-0000-0000-000000000001' and acao = 'comentou'),
             'o histórico conta');
  -- a devolução leva os marcados
  perform eu(23);
  perform ok((studio_comentarios_devolver(array[c1]))->>'status' = 'sem_permissao', 'quem não aprova não marca a devolução');
  perform eu(4);
  r := studio_comentarios_devolver(array[c1, c2]);
  perform ok((r->>'marcados')::int = 2, 'quem aprova marca os que vão na devolução');
  perform ok((select count(*) from studio_comentarios where devolvido_em is not null) = 2, 'e eles ficam marcados');
  -- quem faz resolve um por um
  perform eu(23);
  perform ok((studio_comentario_resolver(c1))->>'status' = 'ok', 'quem faz resolve');
  perform ok((select resolvido_em is not null and resolvido_por = 'Diego Prado' from studio_comentarios where id = c1), 'com quem e quando');
  perform ok((studio_comentario_resolver(c1, false))->>'status' = 'ok', 'e reabre');
  perform ok((select resolvido_em is null from studio_comentarios where id = c1), 'reaberto, volta a valer');
  perform ok((studio_comentario_apagar(c1))->>'status' = 'sem_permissao', 'não apaga o comentário de outro');
  r := studio_comentar('{"publicacao_id":"dddddddd-0000-0000-0000-000000000001","texto":"Meu, apago"}');
  perform ok((studio_comentario_apagar((r->>'id')::uuid))->>'status' = 'ok', 'mas apaga o seu');
  perform eu(4);
  perform ok((studio_comentario_apagar(c2))->>'status' = 'ok', 'a gestão apaga qualquer um');
end $$;
set role authenticated;
select set_config('teste.uid', (select id::text from perfis where registro = 11), false);
do $$ begin perform ok((select count(*) from studio_comentarios) = 0, 'quem não entra no Studio não lê os comentários'); end $$;
select set_config('teste.uid', (select id::text from perfis where registro = 23), false);
do $$ begin
  perform ok((select count(*) from studio_comentarios) = 1, 'quem entra lê');
  begin
    update studio_comentarios set texto = 'mudei';
    perform ok(false, 'ninguém muda o texto à mão');
  exception when insufficient_privilege then perform ok(true, 'ninguém muda o texto à mão (só pelas funções)'); end;
end $$;
reset role;

-- 5. apagar a publicação leva as versões e os comentários
do $$ begin
  delete from studio_publicacoes where id = 'dddddddd-0000-0000-0000-000000000001';
  perform ok((select count(*) from studio_versoes where publicacao_id = 'dddddddd-0000-0000-0000-000000000001') = 0
             and (select count(*) from studio_comentarios where publicacao_id = 'dddddddd-0000-0000-0000-000000000001') = 0,
             'apagar a publicação leva as versões e os comentários');
  perform ok(not has_function_privilege('anon', 'public.studio_comentar(jsonb)', 'execute')
             and not has_function_privilege('authenticated', 'public.studio_pub_versao_guardar()', 'execute'), 'as permissões');
end $$;

-- 6. de novo, sem estragar
\ir ../studio-1.4.0_revisao.sql
do $$ begin
  perform ok((select count(*) from pg_trigger where tgname = 'tg_studio_pub_versoes') = 1, 'um gatilho só');
  perform ok((select count(*) from migracoes where id = 'studio-1.4.0_revisao') = 1, 'a migração registrada uma vez');
end $$;
