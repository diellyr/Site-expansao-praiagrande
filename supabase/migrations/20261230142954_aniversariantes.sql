-- Aniversariantes: o site anuncia no dia e lista por mês, todos os anos.

create table public.aniversariantes (
  id uuid primary key default gen_random_uuid(),
  nome text not null check (btrim(nome) <> ''),
  dia smallint not null,
  mes smallint not null,
  congregacao_id uuid references public.congregacoes (id) on delete set null,
  outra_congregacao text not null default '',
  publicado boolean not null default true,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  constraint dia_do_mes check (mes between 1 and 12 and dia between 1 and case when mes = 2 then 29 when mes in (4, 6, 9, 11) then 30 else 31 end)
);
create index on public.aniversariantes (congregacao_id);
comment on table public.aniversariantes is 'Só dia e mês. Sem o ano de nascimento, de propósito: o site não mostra a idade de ninguém.';
comment on column public.aniversariantes.outra_congregacao is 'Nome da congregação quando ela não está na lista do site.';

create trigger mudou after insert or update or delete or truncate on public.aniversariantes for each statement execute function private.mudou();
create trigger tocar before update on public.aniversariantes for each row execute function private.tocar();
create trigger auditar after insert or update or delete on public.aniversariantes for each row execute function private.auditar();

-- ---------------------------------------------------------------- quem pode ver e mudar

alter table public.aniversariantes enable row level security;
grant select, insert, update, delete on public.aniversariantes to authenticated;
create policy ler on public.aniversariantes for select to authenticated using ((select private.ativo()) and (publicado or (select private.nivel('aniversariantes')) = 2));
create policy criar on public.aniversariantes for insert to authenticated with check ((select private.nivel('aniversariantes')) = 2);
create policy alterar on public.aniversariantes for update to authenticated using ((select private.nivel('aniversariantes')) = 2) with check ((select private.nivel('aniversariantes')) = 2);
create policy excluir on public.aniversariantes for delete to authenticated using ((select private.nivel('aniversariantes')) = 2);

-- Começa só com os administradores, como a lista de integrantes. Muda na tela Permissões.
insert into public.permissoes (papel, modulo, nivel) values ('lider', 'aniversariantes', 0), ('integrante', 'aniversariantes', 0);

-- ---------------------------------------------------------------- o que o site lê

create or replace function public.conteudo_do_site() returns jsonb
language sql stable security definer set search_path = '' as $$
with
  usadas as (
    -- Só saem as imagens que aparecem em algo publicado.
    select capa_id as id from public.paginas where publicado
    union select m[1]::uuid from public.paginas p, regexp_matches(p.conteudo::text || p.blocos::text, '"([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})"', 'g') m where p.publicado
    union select capa_id from public.congregacoes where publicado
    union select foto_id from public.integrantes where publicado
    union select logo_id from public.departamentos where publicado
    union select capa_id from public.departamentos where publicado
    union select foto_id from public.departamento_equipe
    union select capa_id from public.eventos where publicado
    union select capa_id from public.albuns where publicado
    union select f.midia_id from public.album_fotos f join public.albuns a on a.id = f.album_id where a.publicado
    union select capa_id from public.videos where publicado
    union select foto_id from public.testemunhos where situacao = 'publicado'
    union select capa_id from public.estudos where publicado
  )
select jsonb_build_object(
  'versao', (select versao::text from private.controle where id = 1),
  'config', coalesce((select dados from public.configuracoes where id = 1), '{}'::jsonb),
  'menu', coalesce((select jsonb_agg(to_jsonb(x) - array['criado_em', 'atualizado_em'] order by x.ordem) from public.menu_itens x where x.visivel), '[]'::jsonb),
  'paginas', coalesce((select jsonb_agg(to_jsonb(x) - array['criado_em', 'atualizado_em'] order by x.criado_em) from public.paginas x where x.publicado), '[]'::jsonb),
  'versiculos', coalesce((select jsonb_agg(to_jsonb(x) - array['criado_em', 'atualizado_em'] order by x.ordem) from public.versiculos x where x.ativo), '[]'::jsonb),
  'midias', coalesce((select jsonb_agg(to_jsonb(x) - array['criado_em', 'atualizado_em', 'titulo', 'bytes']) from public.midias x where x.id in (select id from usadas)), '[]'::jsonb),
  'congregacoes', coalesce((select jsonb_agg(to_jsonb(x) - array['criado_em', 'atualizado_em'] order by x.ordem) from public.congregacoes x where x.publicado), '[]'::jsonb),
  'integrantes', coalesce((select jsonb_agg(to_jsonb(x) - array['criado_em', 'atualizado_em'] order by x.ordem) from public.integrantes x where x.publicado), '[]'::jsonb),
  'aniversariantes', coalesce((select jsonb_agg(to_jsonb(x) - array['criado_em', 'atualizado_em'] order by x.mes, x.dia, x.nome) from public.aniversariantes x where x.publicado), '[]'::jsonb),
  'departamentos', coalesce((select jsonb_agg(to_jsonb(x) - array['criado_em', 'atualizado_em'] order by x.ordem) from public.departamentos x where x.publicado), '[]'::jsonb),
  'equipe', coalesce((
    select jsonb_agg(to_jsonb(x) - array['criado_em', 'atualizado_em'] order by x.ordem)
    from public.departamento_equipe x
    join public.departamentos d on d.id = x.departamento_id and d.publicado
    left join public.integrantes i on i.id = x.integrante_id
    where x.integrante_id is null or i.publicado
  ), '[]'::jsonb),
  'eventos', coalesce((select jsonb_agg(to_jsonb(x) - array['criado_em', 'atualizado_em'] order by x.inicio) from public.eventos x where x.publicado), '[]'::jsonb),
  'albuns', coalesce((
    select jsonb_agg((to_jsonb(x) - array['criado_em', 'atualizado_em']) || jsonb_build_object('fotos', coalesce((
      select jsonb_agg(jsonb_build_object('id', f.id, 'midia_id', f.midia_id, 'legenda', f.legenda, 'ordem', f.ordem) order by f.ordem)
      from public.album_fotos f where f.album_id = x.id), '[]'::jsonb)) order by x.ordem)
    from public.albuns x where x.publicado
  ), '[]'::jsonb),
  'videos', coalesce((select jsonb_agg(to_jsonb(x) - array['criado_em', 'atualizado_em'] order by x.ordem) from public.videos x where x.publicado), '[]'::jsonb),
  'testemunhos', coalesce((
    select jsonb_agg(jsonb_build_object('id', x.id, 'nome', x.nome, 'titulo', x.titulo, 'texto', x.texto, 'congregacao_id', x.congregacao_id, 'foto_id', x.foto_id, 'publicado_em', x.publicado_em) order by x.publicado_em desc)
    from public.testemunhos x where x.situacao = 'publicado'
  ), '[]'::jsonb),
  'ideias', coalesce((
    select jsonb_agg(jsonb_build_object('id', x.id, 'nome', x.nome, 'titulo', x.titulo, 'texto', x.texto, 'situacao', x.situacao, 'resposta', x.resposta, 'criado_em', x.criado_em) order by x.criado_em desc)
    from public.ideias x where x.publica and x.situacao <> 'arquivada'
  ), '[]'::jsonb),
  'avisos', coalesce((
    select jsonb_agg(jsonb_build_object('id', x.id, 'titulo', x.titulo, 'texto', x.texto, 'fixado', x.fixado, 'expira_em', x.expira_em, 'criado_em', x.criado_em) order by x.fixado desc, x.criado_em desc)
    from public.avisos x where x.visibilidade = 'site' and x.publicado and (x.expira_em is null or x.expira_em > now())
  ), '[]'::jsonb),
  'estudos', coalesce((
    select jsonb_agg((to_jsonb(x) - array['criado_em', 'atualizado_em', 'conteudo']) || jsonb_build_object('total_perguntas', (select count(*) from public.quiz_perguntas q where q.estudo_id = x.id)) order by x.ordem)
    from public.estudos x where x.publicado
  ), '[]'::jsonb)
)
$$;

-- O endereço /aniversariantes passa a ser do site.
create or replace function private.guardar_pagina() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    if old.tipo = 'sistema' then
      raise exception 'Esta página faz parte do site e não pode ser excluída. Se quiser escondê-la, tire do menu.';
    end if;
    return old;
  end if;
  if tg_op = 'UPDATE' and old.tipo = 'sistema' and (new.tipo <> old.tipo or new.slug <> old.slug) then
    raise exception 'O endereço desta página é fixo.';
  end if;
  if new.tipo = 'sistema' then
    new.publicado := true;
  elsif new.slug in ('painel', 'entrar', 'api', 'midia', 'fontes', 'agenda', 'aniversariantes', '404', '500') then
    raise exception 'Este endereço já é usado pelo site. Escolha outro.';
  end if;
  return new;
end $$;
