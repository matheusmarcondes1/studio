\set ON_ERROR_STOP on
\pset pager off
-- ============================================================
-- Teste do Studio 1.5.0: editar fora (o Figma).
-- Confere: o link do frame (os formatos do Figma, e o que não é link de
-- frame); quem liga; o token no Vault, que só a service role lê e
-- grava; e a migração de novo.
-- ============================================================
\ir ../studio-1.5.0_editar_fora.sql

insert into studio_publicacoes (id, titulo, status, redes, formato, responsavel, criado_por)
values ('eeeeeeee-0000-0000-0000-000000000001', 'Carrossel no Figma', 'producao', '{instagram}', 'carrossel', 23, 23);

do $$ declare r jsonb; begin
  raise notice 'O link do frame';
  perform ok(studio_figma_link_valido('https://www.figma.com/design/AbCdEfGhIjKlMn/Studio?node-id=12-345&t=x'), 'o link do design, com node-id 12-345');
  perform ok(studio_figma_link_valido('https://figma.com/file/AbCdEfGhIjKlMn/Studio?node-id=12%3A345'), 'o do file, com 12%3A345');
  perform ok(not studio_figma_link_valido('https://www.figma.com/design/AbCdEfGhIjKlMn/Studio'), 'sem node-id não serve (não diz qual frame)');
  perform ok(not studio_figma_link_valido('https://figma.com.golpe.io/design/AbCdEfGhIjKlMn/x?node-id=1-2'), 'nem outro endereço');
  perform eu(11);
  perform ok((studio_figma_vincular('eeeeeeee-0000-0000-0000-000000000001', 'https://www.figma.com/design/AbCdEfGhIjKlMn/S?node-id=1-2'))->>'status' = 'sem_permissao',
             'quem não entra no Studio não liga');
  perform eu(23);
  perform ok((studio_figma_vincular('eeeeeeee-0000-0000-0000-000000000001', 'https://www.figma.com/design/AbCdEfGhIjKlMn/S'))->>'campo' = 'link', 'link sem frame: inválido');
  r := studio_figma_vincular('eeeeeeee-0000-0000-0000-000000000001', ' https://www.figma.com/design/AbCdEfGhIjKlMn/S?node-id=1-2 ');
  perform ok(r->>'status' = 'ok', 'quem entra no Studio liga o frame');
  perform ok((select figma from studio_publicacoes where id = 'eeeeeeee-0000-0000-0000-000000000001') = 'https://www.figma.com/design/AbCdEfGhIjKlMn/S?node-id=1-2', 'guardado sem os espaços');
  perform ok((select versao from studio_publicacoes where id = 'eeeeeeee-0000-0000-0000-000000000001') = 1, 'ligar o frame não é versão nova');
  perform ok((studio_figma_vincular('eeeeeeee-0000-0000-0000-000000000001', ''))->>'status' = 'ok', 'desligar');
  perform ok((select figma is null from studio_publicacoes where id = 'eeeeeeee-0000-0000-0000-000000000001'), 'vazio desliga');
end $$;

do $$ begin
  raise notice 'O token';
  perform ok(not pode_executar('authenticated', 'public.studio_figma_token()') and not pode_executar('anon', 'public.studio_figma_token()')
             and not pode_executar('authenticated', 'public.studio_figma_token_definir(text)'), 'nem quem entra nem o anon leem ou gravam o token');
  perform ok(pode_executar('service_role', 'public.studio_figma_token()'), 'a Edge Function (service role) lê');
  perform studio_figma_token_definir('figd_um-token-de-teste');
  perform ok(studio_figma_token() = 'figd_um-token-de-teste', 'o token vai para o Vault');
  perform studio_figma_token_definir('figd_outro');
  perform ok(studio_figma_token() = 'figd_outro' and (select count(*) from vault.secrets where name = 'studio_figma_token') = 1, 'trocar não duplica');
  perform studio_figma_token_definir(null);
  perform ok(studio_figma_token() is null, 'desconectar apaga');
  perform ok(not exists (select 1 from information_schema.columns where table_name = 'studio_config' and column_name ~ 'token'), 'nenhuma coluna guarda token');
end $$;

\ir ../studio-1.5.0_editar_fora.sql
do $$ begin perform ok((select count(*) from migracoes where id = 'studio-1.5.0_editar_fora') = 1, 'a migração registrada uma vez'); end $$;
