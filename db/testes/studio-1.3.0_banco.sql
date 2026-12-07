\set ON_ERROR_STOP on
\pset pager off
-- ============================================================
-- Teste do Studio 1.3.0: o banco de imagens maior e mais visual.
-- Roda depois dos testes da 1.1.0 e da 1.2.0, no mesmo banco
-- (bash db/testes/rodar.sh).
-- Confere: as origens e os tipos novos, e as que já existiam intactas;
-- a orientação calculada; pôr itens dos bancos (só o admin, com os
-- tipos, o endereço de cada CDN); as fotos da equipe (quem entra no
-- Studio envia, com o caminho da pasta e o consentimento de quem
-- aparece); levar uma da equipe para fora (só a gestão, aprovada e com
-- consentimento); o contrato público, o mesmo; quem lê o quê (a galeria
-- da Marca só vê fotos); as coleções e as favoritas, com a RLS; em que
-- publicações cada item entrou; os buckets; e a migração de novo.
-- ============================================================
\ir ../studio-1.3.0_banco.sql

-- 1. as origens, os tipos e as medidas
do $$ declare n0 integer; begin
  raise notice 'As origens e os tipos';
  n0 := (select count(*) from fotos);
  perform ok(n0 > 0 and (select count(*) from fotos where tipo = 'foto') = n0, 'as que já existiam viram fotos, sem perder nenhuma');
  perform ok((select count(*) from fotos where publica) = 0, 'e nenhuma fica pública por engano');
  insert into fotos (banco, banco_id, descricao, tipo, largura, altura) values ('pixabay', 'px-1', 'Ondas cerebrais', 'ilustracao', 1080, 1350);
  perform ok((select orientacao from fotos where banco_id = 'px-1') = 'retrato', 'a orientação: retrato');
  update fotos set largura = 1920, altura = 1080 where banco_id = 'px-1';
  perform ok((select orientacao from fotos where banco_id = 'px-1') = 'paisagem', 'paisagem');
  update fotos set largura = 1000, altura = 1010 where banco_id = 'px-1';
  perform ok((select orientacao from fotos where banco_id = 'px-1') = 'quadrado', 'e quadrado, com folga');
  begin
    insert into fotos (banco, banco_id, descricao) values ('flickr', 'f-1', 'x');
    perform ok(false, 'uma origem que não existe não entra');
  exception when check_violation then perform ok(true, 'uma origem que não existe não entra'); end;
  begin
    insert into fotos (banco, banco_id, descricao, tipo) values ('link', 'l-9', 'x', 'gif');
    perform ok(false, 'um tipo que não existe não entra');
  exception when check_violation then perform ok(true, 'um tipo que não existe não entra'); end;
  delete from fotos where banco_id = 'px-1';
end $$;

-- 2. pôr itens dos bancos: só o admin, com os tipos novos
do $$ declare r jsonb; begin
  raise notice 'Pôr itens dos bancos';
  perform eu(23);
  r := fotos_adicionar('[{"banco":"pixabay","banco_id":"v-77","tipo":"video"}]');
  perform ok(r->>'status' = 'sem_permissao', 'quem entra no Studio, mas não é admin, não põe');
  perform eu(4);
  r := fotos_adicionar('[{"banco":"pixabay","banco_id":"v-77","tipo":"podcast"}]');
  perform ok(r->>'status' = 'invalido' and r->>'campo' = 'tipo', 'um tipo que não existe: inválido');
  r := fotos_adicionar(jsonb_build_array(
    jsonb_build_object('banco','pixabay','banco_id','v-77','tipo','video','tema','sinais','origem','busca',
      'imagem','https://cdn.pixabay.com/video/2026/01/01/77-poster.jpg','midia','https://cdn.pixabay.com/video/2026/01/01/77-large.mp4',
      'largura',1920,'altura',1080,'duracao',12.5,'cor','#1a2b3c','autor','Ana','descricao','EEG em tela','tags', jsonb_build_array('eeg','tela')),
    jsonb_build_object('banco','iconify','banco_id','tabler:brain','tipo','icone','imagem','https://api.iconify.design/tabler/brain.svg','licenca','MIT'),
    jsonb_build_object('banco','pexels','banco_id','pv-1','tipo','video','imagem','https://images.pexels.com/videos/1/p.jpg',
      'midia','https://example.com/roubado.mp4')));
  perform ok(r->>'status' = 'ok' and (r->>'novas')::int = 3, 'o admin põe vídeo, ícone e foto de uma vez');
  perform ok((select tipo = 'video' and status = 'fila' and midia like '%77-large.mp4' and duracao = 12.5 and cor = '#1A2B3C'
                     and orientacao = 'paisagem' and licenca like '%Pixabay%' from fotos where banco_id = 'v-77'),
             'o vídeo entra na avaliação, com a mídia, a duração, a cor e a licença do Pixabay');
  perform ok((select licenca = 'MIT' and imagem like 'https://api.iconify.design/%' from fotos where banco_id = 'tabler:brain'), 'o ícone, com a licença que veio');
  perform ok((select midia is null from fotos where banco_id = 'pv-1'), 'uma mídia fora do CDN do banco não entra');
end $$;

-- 3. as fotos da equipe
do $$ declare r jsonb; begin
  raise notice 'As da equipe';
  perform eu(11);
  r := fotos_enviar('[{"arquivo":"equipe/abc/x.jpg","consentimento":"sem_pessoas"}]');
  perform ok(r->>'status' = 'sem_permissao', 'quem não entra no Studio não envia');
  perform eu(23);
  r := fotos_enviar('[{"arquivo":"outra/abc/x.jpg","consentimento":"sem_pessoas"}]');
  perform ok(r->>'status' = 'invalido' and r->>'campo' = 'arquivo', 'o arquivo precisa estar na pasta equipe/<envio>/');
  r := fotos_enviar('[{"arquivo":"equipe/abc/x.jpg"}]');
  perform ok(r->>'status' = 'invalido' and r->>'campo' = 'consentimento', 'foto sem dizer se aparece gente: não entra');
  r := fotos_enviar('[{"arquivo":"equipe/abc/x.jpg","consentimento":"talvez"}]');
  perform ok(r->>'status' = 'invalido' and r->>'campo' = 'consentimento', 'nem com um consentimento que não existe');
  r := fotos_enviar('[{"arquivo":"equipe/abc/x.jpg","consentimento":"sem_pessoas","tema":"inexistente"}]');
  perform ok(r->>'status' = 'invalido' and r->>'campo' = 'tema', 'um tema que não existe: inválido');
  r := fotos_enviar(jsonb_build_array(
    jsonb_build_object('arquivo','equipe/k1/labbio.jpg','consentimento','autorizado','descricao','A bancada do LABBIO','tema','sinais',
                       'largura',4000,'altura',3000,'tags',jsonb_build_array('labbio')),
    jsonb_build_object('arquivo','equipe/k1/demo.jpg','consentimento','nao_sei','descricao','O Demo Day'),
    jsonb_build_object('arquivo','equipe/k1/logo-parceiro.svg','tipo','marca','descricao','Logo do parceiro')));
  perform ok(r->>'status' = 'ok' and (r->>'novas')::int = 3, 'quem entra no Studio envia três');
  perform ok((select banco = 'propria' and origem = 'equipe' and status = 'fila' and arquivo = 'equipe/k1/labbio.jpg' and imagem is null
                     and not publica and autor is not null and criado_por = 23 and orientacao = 'paisagem'
                from fotos where banco_id = 'equipe/k1/labbio.jpg'), 'vão para a avaliação, com o autor, sem endereço público, privadas');
  r := fotos_enviar('[{"arquivo":"equipe/k1/labbio.jpg","consentimento":"autorizado"}]');
  perform ok(r->>'status' = 'ok' and (r->>'novas')::int = 0, 'o mesmo arquivo duas vezes não repete');
end $$;

-- 4. levar uma da equipe para fora
do $$ declare r jsonb; v_lab uuid; v_demo uuid; begin
  raise notice 'Levar para fora';
  v_lab := (select id from fotos where banco_id = 'equipe/k1/labbio.jpg');
  v_demo := (select id from fotos where banco_id = 'equipe/k1/demo.jpg');
  perform eu(23);
  r := foto_publicar_fora(v_lab, 'https://rxzmkyjttzzpwtodqkve.supabase.co/storage/v1/object/public/banco-publico/labbio.jpg');
  perform ok(r->>'status' = 'sem_permissao', 'quem só entra não leva para fora');
  perform eu(4);
  r := foto_publicar_fora(v_lab, 'https://rxzmkyjttzzpwtodqkve.supabase.co/storage/v1/object/public/banco-publico/labbio.jpg');
  perform ok(r->>'status' = 'nao_aprovada', 'antes de aprovada, não sai');
  perform foto_decidir(v_lab, 'aprovada'); perform foto_decidir(v_demo, 'aprovada');
  r := foto_publicar_fora(v_demo, 'https://rxzmkyjttzzpwtodqkve.supabase.co/storage/v1/object/public/banco-publico/demo.jpg');
  perform ok(r->>'status' = 'sem_consentimento', 'sem saber se quem aparece autorizou, não sai');
  r := foto_publicar_fora(v_lab, 'https://outro.site/labbio.jpg');
  perform ok(r->>'status' = 'invalido' and r->>'campo' = 'imagem', 'só com o endereço do bucket público');
  r := foto_publicar_fora((select id from fotos where banco_id = 'v-77'), 'https://rxzmkyjttzzpwtodqkve.supabase.co/storage/v1/object/public/banco-publico/v.jpg');
  perform ok(r->>'status' = 'invalido' and r->>'campo' = 'banco', 'só as da equipe (as dos bancos já são públicas)');
  r := foto_publicar_fora(v_lab, 'https://rxzmkyjttzzpwtodqkve.supabase.co/storage/v1/object/public/banco-publico/labbio.jpg');
  perform ok(r->>'status' = 'ok' and (select publica and imagem like '%banco-publico/labbio.jpg' from fotos where id = v_lab), 'aprovada e autorizada: sai');
end $$;

-- 4b. o consentimento depois do envio
do $$ declare r jsonb; v_demo uuid; begin
  raise notice 'O consentimento';
  v_demo := (select id from fotos where banco_id = 'equipe/k1/demo.jpg');
  perform eu(23);
  perform ok((foto_consentimento_definir(v_demo, 'autorizado'))->>'status' = 'sem_permissao', 'quem só entra não muda o consentimento');
  perform eu(4);
  perform ok((foto_consentimento_definir(v_demo, 'sim'))->>'campo' = 'consentimento', 'só os três valores');
  perform ok((foto_consentimento_definir((select id from fotos where banco_id = 'v-77'), 'autorizado'))->>'status' = 'nao_encontrada',
             'só nas da equipe');
  perform ok((foto_consentimento_definir(v_demo, 'autorizado'))->>'status' = 'ok', 'a gestão confirma que quem aparece autorizou');
  r := foto_publicar_fora(v_demo, 'https://rxzmkyjttzzpwtodqkve.supabase.co/storage/v1/object/public/banco-publico/demo.jpg');
  perform ok(r->>'status' = 'ok', 'e aí a foto pode sair');
  r := foto_consentimento_definir(v_demo, 'nao_sei');
  perform ok(r->>'status' = 'ok' and not (r->>'publica')::boolean
             and (select not publica and imagem is null from fotos where id = v_demo), 'voltou para não sei: sai de fora na hora');
end $$;

-- 5. o contrato público, o mesmo
do $$ declare r jsonb; a jsonb; begin
  raise notice 'O contrato público';
  perform eu(4);
  perform foto_decidir((select id from fotos where banco_id = 'v-77'), 'aprovada');
  perform foto_decidir((select id from fotos where banco_id = 'tabler:brain'), 'aprovada');
  r := fotos_banco_publico();
  perform ok(r->>'status' = 'ok', 'responde como antes');
  perform ok(not exists (select 1 from jsonb_array_elements(r->'fotos') x where x->>'banco_id' in ('v-77', 'tabler:brain')), 'sem os vídeos e os ícones');
  perform ok(exists (select 1 from jsonb_array_elements(r->'fotos') x where x->>'banco_id' = 'equipe/k1/labbio.jpg'), 'com a da equipe que foi para fora');
  perform ok(not exists (select 1 from jsonb_array_elements(r->'fotos') x where x->>'banco_id' = 'equipe/k1/demo.jpg'), 'e sem a que não foi');
  a := (select x from jsonb_array_elements(r->'fotos') x limit 1);
  perform ok((select array_agg(k order by k) from jsonb_object_keys(a) k) =
             array['autor','banco','banco_id','descricao','enquadramento','familia','imagem','licenca','pagina','paleta','tags','tema','tema_nome'],
             'os mesmos campos de antes, nenhum a mais');
  perform ok(has_function_privilege('anon', 'public.fotos_banco_publico(text[],text)', 'execute'), 'e o anon continua lendo (o brand, a skill)');
  -- voltar para dentro
  r := foto_publicar_fora((select id from fotos where banco_id = 'equipe/k1/labbio.jpg'), null);
  perform ok(r->>'status' = 'ok' and not exists (select 1 from jsonb_array_elements((fotos_banco_publico())->'fotos') x where x->>'banco_id' = 'equipe/k1/labbio.jpg'),
             'tirar de fora: some do contrato público');
  perform foto_publicar_fora((select id from fotos where banco_id = 'equipe/k1/labbio.jpg'),
                             'https://rxzmkyjttzzpwtodqkve.supabase.co/storage/v1/object/public/banco-publico/labbio.jpg');
end $$;

-- 6. quem lê o quê: a galeria da Marca (quem não entra no Studio) só vê fotos
set role authenticated;
select set_config('teste.uid', (select id::text from perfis where registro = 11), false);
do $$ begin
  perform ok(not exists (select 1 from fotos where tipo <> 'foto'), 'quem não entra no Studio não vê vídeo, ícone, áudio nem marca');
  perform ok(not exists (select 1 from fotos where banco_id = 'equipe/k1/demo.jpg'), 'nem a da equipe que não foi para fora');
  perform ok(exists (select 1 from fotos where banco_id = 'equipe/k1/labbio.jpg'), 'mas vê a que foi');
  perform ok(not exists (select 1 from fotos where status <> 'aprovada'), 'e, como antes, só as aprovadas');
end $$;
select set_config('teste.uid', (select id::text from perfis where registro = 23), false);
do $$ begin
  perform ok(exists (select 1 from fotos where banco_id = 'v-77') and exists (select 1 from fotos where banco_id = 'equipe/k1/demo.jpg')
             and exists (select 1 from fotos where status = 'fila'), 'quem entra no Studio vê o banco inteiro, com a fila');
end $$;

-- 7. as coleções e as favoritas
do $$ declare c uuid; c2 uuid; f uuid; n integer; begin
  raise notice 'As coleções e as favoritas';
  f := (select id from fotos where banco_id = 'v-77');
  begin
    insert into foto_colecoes (nome, criado_por) values ('Do outro', 4);
    perform ok(false, 'ninguém cria coleção em nome de outro');
  exception when insufficient_privilege then perform ok(true, 'ninguém cria coleção em nome de outro'); end;
  insert into foto_colecoes (nome, criado_por) values ('Cybathlon 2026', 23) returning id into c;
  insert into foto_colecao_itens (colecao_id, foto_id, posto_por) values (c, f, 23);
  perform ok((select count(*) from foto_colecao_itens where colecao_id = c) = 1, 'quem entra no Studio cria a coleção e põe itens');
  insert into foto_favoritas (registro, foto_id) values (23, f);
  begin
    insert into foto_favoritas (registro, foto_id) values (4, f);
    perform ok(false, 'cada um marca só as suas favoritas');
  exception when insufficient_privilege then perform ok(true, 'cada um marca só as suas favoritas'); end;
end $$;
select set_config('teste.uid', (select id::text from perfis where registro = 11), false);
do $$ begin
  perform ok((select count(*) from foto_colecoes) = 0 and (select count(*) from foto_colecao_itens) = 0, 'quem não entra no Studio não vê as coleções');
  begin
    insert into foto_colecoes (nome, criado_por) values ('Minha', 11);
    perform ok(false, 'nem cria');
  exception when insufficient_privilege then perform ok(true, 'nem cria'); end;
end $$;
select set_config('teste.uid', (select id::text from perfis where registro = 4), false);
do $$ declare n integer; begin
  perform ok((select count(*) from foto_favoritas) = 0, 'as favoritas de um, os outros não veem');
  perform ok((select count(*) from foto_colecoes where nome = 'Cybathlon 2026') = 1, 'a coleção, todo o Studio vê');
  delete from foto_colecoes where nome = 'Cybathlon 2026';
  get diagnostics n = row_count;
  perform ok(n = 1, 'a gestão apaga a coleção de outro');
end $$;
reset role;
do $$ begin
  perform ok((select count(*) from foto_colecao_itens) = 0, 'e os itens vão junto (a foto fica)');
  perform ok(exists (select 1 from fotos where banco_id = 'v-77'), 'a foto continua no banco');
end $$;

-- 8. os usos
do $$ declare r jsonb; f uuid; g uuid; begin
  raise notice 'Os usos';
  f := (select id from fotos where banco_id = 'v-77');
  g := (select id from fotos where tipo = 'foto' and imagem is not null and banco <> 'propria' and status = 'aprovada' limit 1);
  insert into studio_publicacoes (id, titulo, status, redes, formato, peca) values
    ('cccccccc-0000-0000-0000-000000000001', 'Com o id do banco', 'producao', '{instagram}', 'imagem',
     jsonb_build_object('fotos', jsonb_build_object('l1', jsonb_build_object('foto_id', f, 'url', 'x')))),
    ('cccccccc-0000-0000-0000-000000000002', 'Com o endereço, de antes', 'producao', '{instagram}', 'imagem',
     jsonb_build_object('fotos', jsonb_build_object('l1', jsonb_build_object('url', (select imagem from fotos where id = g) || '?w=1080')))),
    ('cccccccc-0000-0000-0000-000000000003', 'Arquivada', 'producao', '{instagram}', 'imagem',
     jsonb_build_object('fotos', jsonb_build_object('l1', jsonb_build_object('foto_id', f))));
  update studio_publicacoes set status = 'arquivada' where id = 'cccccccc-0000-0000-0000-000000000003';
  perform eu(11);
  perform ok((fotos_usos())->>'status' = 'sem_permissao', 'quem não entra no Studio não vê os usos');
  perform eu(23);
  r := fotos_usos();
  perform ok(jsonb_array_length(r->'usos'->(f::text)) = 1 and r->'usos'->(f::text)->0->>'titulo' = 'Com o id do banco', 'pelo id do banco, sem as arquivadas');
  perform ok(r->'usos'->(g::text)->0->>'titulo' = 'Com o endereço, de antes', 'e pelo endereço, nas peças de antes (sem o ?w=)');
end $$;

-- 9. os buckets e as permissões
do $$ begin
  raise notice 'Os buckets';
  perform ok((select not public from storage.buckets where id = 'banco') and (select public from storage.buckets where id = 'banco-publico'),
             'banco é privado; banco-publico, público');
  perform ok(exists (select 1 from pg_policies where schemaname = 'storage' and policyname = 'banco_select')
             and exists (select 1 from pg_policies where schemaname = 'storage' and policyname = 'banco_publico_insert'), 'com as políticas');
  perform ok(not has_function_privilege('anon', 'public.fotos_enviar(jsonb)', 'execute')
             and not has_function_privilege('anon', 'public.fotos_usos()', 'execute')
             and not has_function_privilege('anon', 'public.foto_consentimento_definir(uuid,text)', 'execute')
             and has_function_privilege('authenticated', 'public.fotos_enviar(jsonb)', 'execute'), 'as funções novas são de quem entra, não do anon');
end $$;

-- 10. de novo, sem estragar
\ir ../studio-1.3.0_banco.sql
do $$ begin
  perform ok((select publica from fotos where banco_id = 'equipe/k1/labbio.jpg'), 'rodar de novo não mexe no que já foi para fora');
  perform ok((select count(*) from pg_constraint where conrelid = 'public.fotos'::regclass and conname = 'fotos_banco_ok') = 1
             and (select count(*) from pg_constraint where conrelid = 'public.fotos'::regclass and pg_get_constraintdef(oid) ~ 'unsplash') = 1,
             'um check das origens só');
  perform ok((select count(*) from migracoes where id = 'studio-1.3.0_banco') = 1, 'a migração registrada uma vez');
end $$;
