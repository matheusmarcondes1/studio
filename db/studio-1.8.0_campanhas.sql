begin;
create table public.studio_campanhas (
 id uuid primary key default gen_random_uuid(), nome text not null check(trim(nome) <> ''),
 objetivo text not null, prazo date, responsavel integer not null,
 colecao_id uuid references public.foto_colecoes on delete set null, conclusao text
);
create table public.studio_campanha_pecas (
 publicacao_id uuid primary key references public.studio_publicacoes on delete cascade,
 campanha_id uuid not null references public.studio_campanhas on delete cascade
);
alter table public.studio_campanhas enable row level security;
alter table public.studio_campanha_pecas enable row level security;
create policy campanhas_equipe on public.studio_campanhas for all to authenticated
 using(public.studio_pode_acessar()) with check(public.studio_pode_acessar());
create policy campanha_pecas_equipe on public.studio_campanha_pecas for all to authenticated
 using(public.studio_pode_acessar()) with check(public.studio_pode_acessar());
grant select,insert,update on public.studio_campanhas to authenticated;
grant select,insert,update,delete on public.studio_campanha_pecas to authenticated;
create table public.studio_destino_registros (
 publicacao_id uuid references public.studio_publicacoes on delete cascade, rede text not null,
 versao integer not null, estado text not null check(estado in ('pendente','agendada','publicada')),
 data_destino timestamptz, link text, registro integer not null, atualizado_em timestamptz not null default now(),
 primary key(publicacao_id,rede,versao)
);
alter table public.studio_destino_registros enable row level security;
create policy destinos_ler on public.studio_destino_registros for select to authenticated using(public.studio_pode_acessar());
revoke insert,update,delete on public.studio_destino_registros from authenticated,anon;
grant select on public.studio_destino_registros to authenticated;

create function public.studio_destino_registrar(p_id uuid,p_rede text,p_versao integer,p_estado text,p_data timestamptz,p_link text)
returns void language plpgsql security definer set search_path='' as $$
declare p public.studio_publicacoes;
begin
 if not coalesce(public.studio_pode_aprovar(),false) then raise exception 'Permissão insuficiente'; end if;
 select * into strict p from public.studio_publicacoes where id=p_id for update;
 if p.versao <> p_versao or not (p_rede=any(coalesce(p.redes,'{}'))) or p.status='arquivada' then raise exception 'Atualize a ficha'; end if;
 if p_estado <> 'pendente' and p.status not in ('pronta','publicada') then raise exception 'A peça precisa de aprovação'; end if;
 if p_rede='instagram' and (p.ig_media_id is not null or (coalesce(p.publicar_auto,true) and p.status='pronta')) then raise exception 'Use os controles de publicação do Instagram'; end if;
 if p_estado='agendada' and p_data is null then raise exception 'Informe a data do agendamento'; end if;
 if nullif(p_link,'') is not null and p_link !~ '^https://' then raise exception 'Informe um link HTTPS'; end if;
 insert into public.studio_destino_registros values(p_id,p_rede,p_versao,p_estado,p_data,nullif(p_link,''),public.portal_registro_atual(),now())
 on conflict(publicacao_id,rede,versao) do update set estado=excluded.estado,data_destino=excluded.data_destino,link=excluded.link,registro=excluded.registro,atualizado_em=now();
end $$;
revoke all on function public.studio_destino_registrar(uuid,text,integer,text,timestamptz,text) from public,anon;
grant execute on function public.studio_destino_registrar(uuid,text,integer,text,timestamptz,text) to authenticated;

create view public.studio_destinos with(security_invoker=true) as
select p.id as publicacao_id,r.rede,p.versao,
 case when r.rede='instagram' and p.ig_media_id is not null then 'publicada'
      when r.rede='instagram' and p.publicacao_estado='agendada' then 'agendada'
      else coalesce(d.estado,'pendente') end as estado,
 case when r.rede='instagram' and p.ig_media_id is not null then p.publicado_em
      when r.rede='instagram' and p.publicacao_estado='agendada' then p.data_publicacao
      else coalesce(d.data_destino,p.data_publicacao) end as data_destino,
 case when r.rede='instagram' and p.ig_media_id is not null then p.link else d.link end as link,d.registro
from public.studio_publicacoes p cross join lateral unnest(p.redes) r(rede)
left join public.studio_destino_registros d on d.publicacao_id=p.id and d.rede=r.rede and d.versao=p.versao;
grant select on public.studio_destinos to authenticated;
create function public.studio_adaptar(p_id uuid,p_rede text) returns jsonb
language plpgsql security invoker set search_path=public as $$
declare p studio_publicacoes; resultado jsonb;
begin
 select * into strict p from studio_publicacoes where id=p_id;
 if p_rede not in ('instagram','facebook','linkedin') then raise exception 'Canal inválido'; end if;
 resultado := studio_publicacao_salvar(jsonb_build_object('titulo',p.titulo || ' · ' || p_rede,
 'status','producao','redes',jsonb_build_array(p_rede),'modelo',p.modelo,'categoria',p.categoria,
 'pilar',p.pilar,'formato',p.formato,'legenda',p.legenda,'peca',p.peca,'texto_alt',p.texto_alt,
 'notas',concat_ws(E'\n',p.notas,'Adaptada de ' || p.codigo || ', versão ' || p.versao)));
 if resultado->>'status'='ok' then
 insert into studio_campanha_pecas select (resultado->>'id')::uuid,campanha_id from studio_campanha_pecas where publicacao_id=p_id;
 end if;
 return resultado;
end $$;
revoke all on function public.studio_adaptar(uuid,text) from public,anon;
grant execute on function public.studio_adaptar(uuid,text) to authenticated;
commit;
