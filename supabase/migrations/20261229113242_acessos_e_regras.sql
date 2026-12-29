-- Quem pode ver e mudar o quê. Tudo é decidido aqui no banco: o painel só esconde os botões.

-- ---------------------------------------------------------------- quem está pedindo

create function private.papel() returns text
language sql stable security definer set search_path = '' as $$
  select p.papel from public.perfis p
  where p.id = auth.uid() and p.status = 'ativo' and not p.precisa_trocar_senha
$$;
comment on function private.papel() is 'Tipo de acesso de quem está conectado. Vazio para conta pendente, bloqueada ou que ainda usa a senha provisória.';

create function private.ativo() returns boolean
language sql stable security definer set search_path = '' as $$
  select private.papel() is not null
$$;

create function private.eh_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(private.papel() = 'admin', false)
$$;

create function private.nivel(p_modulo text) returns int
language sql stable security definer set search_path = '' as $$
  select coalesce((
    select case when p.papel = 'admin' then 2 else coalesce(m.nivel, 0) end
    from public.perfis p
    left join public.permissoes m on m.papel = p.papel and m.modulo = p_modulo
    where p.id = auth.uid() and p.status = 'ativo' and not p.precisa_trocar_senha
  ), 0)::int
$$;
comment on function private.nivel(text) is '0 = não acessa, 1 = vê, 2 = edita. Administradores sempre têm 2.';

create function private.meu_integrante() returns uuid
language sql stable security definer set search_path = '' as $$
  select p.integrante_id from public.perfis p
  where p.id = auth.uid() and p.status = 'ativo' and not p.precisa_trocar_senha
$$;

create function private.meus_departamentos(p_so_lidero boolean default false) returns setof uuid
language sql stable security definer set search_path = '' as $$
  select e.departamento_id from public.departamento_equipe e
  where e.integrante_id = private.meu_integrante() and (e.lider or not p_so_lidero)
$$;

create function private.sou_do_departamento(p_slug text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.departamentos d
    where d.slug = p_slug and d.id in (select private.meus_departamentos())
  )
$$;

create function private.alcanca(p_nivel text) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(case private.papel()
    when 'admin' then true
    when 'lider' then p_nivel in ('integrante', 'lider')
    when 'integrante' then p_nivel = 'integrante'
  end, false)
$$;

create function private.sou_do_grupo(p_grupo uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.ativo() and exists (select 1 from public.grupo_membros m where m.grupo_id = p_grupo and m.perfil_id = auth.uid())
$$;

create function private.modero_grupo(p_grupo uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.nivel('grupos') = 2
    or (private.ativo() and exists (select 1 from public.grupo_membros m where m.grupo_id = p_grupo and m.perfil_id = auth.uid() and m.moderador))
$$;

grant execute on function
  private.papel(), private.ativo(), private.eh_admin(), private.nivel(text), private.meu_integrante(),
  private.meus_departamentos(boolean), private.sou_do_departamento(text), private.alcanca(text),
  private.sou_do_grupo(uuid), private.modero_grupo(uuid)
to authenticated, service_role;

-- ---------------------------------------------------------------- contas

create function private.novo_usuario() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  -- Toda conta nasce pendente e sem acesso a nada. O que vem do cadastro não é confiável, só o nome é aproveitado.
  insert into public.perfis (id, nome, email)
  values (new.id, left(coalesce(nullif(btrim(new.raw_user_meta_data ->> 'nome'), ''), split_part(coalesce(new.email, ''), '@', 1)), 120), coalesce(new.email, ''))
  on conflict (id) do nothing;
  return new;
end $$;
create trigger ao_criar_usuario after insert on auth.users
  for each row execute function private.novo_usuario();

create function private.usuario_mudou() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.email is distinct from old.email then
    update public.perfis set email = coalesce(new.email, '') where id = new.id;
  end if;
  if new.encrypted_password is distinct from old.encrypted_password then
    update public.perfis set precisa_trocar_senha = false where id = new.id and precisa_trocar_senha;
  end if;
  return new;
end $$;
create trigger ao_mudar_usuario after update of email, encrypted_password on auth.users
  for each row execute function private.usuario_mudou();

create function private.guardar_perfil() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and auth.uid() is not null and not private.eh_admin()
     and (new.id, new.papel, new.status, new.email, new.integrante_id, new.precisa_trocar_senha)
         is distinct from (old.id, old.papel, old.status, old.email, old.integrante_id, old.precisa_trocar_senha) then
    raise exception 'Só um administrador pode mudar o tipo de acesso.';
  end if;
  if old.papel = 'admin' and old.status = 'ativo'
     and (tg_op = 'DELETE' or new.papel <> 'admin' or new.status <> 'ativo')
     and not exists (select 1 from public.perfis p where p.id <> old.id and p.papel = 'admin' and p.status = 'ativo') then
    raise exception 'O site precisa de pelo menos um administrador ativo.';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;
create trigger guardar_perfil before update or delete on public.perfis
  for each row execute function private.guardar_perfil();

create function private.guardar_post() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then return new; end if;
  if tg_op = 'INSERT' then
    new.autor_id := auth.uid();
    new.autor_nome := coalesce((select p.nome from public.perfis p where p.id = auth.uid()), '');
    if new.resposta_a is not null then
      -- Resposta de resposta vira resposta do recado principal.
      select coalesce(g.resposta_a, g.id), g.grupo_id into new.resposta_a, new.grupo_id
      from public.grupo_posts g where g.id = new.resposta_a;
    end if;
  else
    new.grupo_id := old.grupo_id;
    new.resposta_a := old.resposta_a;
    new.autor_id := old.autor_id;
    new.autor_nome := old.autor_nome;
  end if;
  if not private.modero_grupo(new.grupo_id) then
    new.fixado := case when tg_op = 'INSERT' then false else old.fixado end;
  end if;
  return new;
end $$;
create trigger guardar_post before insert or update on public.grupo_posts
  for each row execute function private.guardar_post();

-- ---------------------------------------------------------------- regras do conteúdo do site

do $$
declare r record;
begin
  for r in
    select * from (values
      -- tabela, módulo da permissão, o que qualquer pessoa com acesso pode ver
      ('midias',              'midias',        'true'),
      ('paginas',             'paginas',       'publicado'),
      ('menu_itens',          'menu',          'visivel'),
      ('versiculos',          'versiculos',    'ativo'),
      ('congregacoes',        'congregacoes',  'publicado'),
      ('integrantes',         'integrantes',   'true'),
      ('departamentos',       'departamentos', 'publicado'),
      ('departamento_equipe', 'departamentos', 'true'),
      ('eventos',             'eventos',       'publicado'),
      ('albuns',              'galeria',       'publicado'),
      ('album_fotos',         'galeria',       'true'),
      ('videos',              'videos',        'publicado'),
      ('estudos',             'aprendizado',   'publicado'),
      ('quiz_perguntas',      'aprendizado',   'true')
    ) as t (tabela, modulo, visivel)
  loop
    execute format('alter table public.%I enable row level security', r.tabela);
    execute format('grant select, insert, update, delete on public.%I to authenticated', r.tabela);
    execute format('create policy ler on public.%I for select to authenticated using ((select private.ativo()) and (%s or (select private.nivel(%L)) = 2))', r.tabela, r.visivel, r.modulo);
    execute format('create policy criar on public.%I for insert to authenticated with check ((select private.nivel(%L)) = 2)', r.tabela, r.modulo);
    execute format('create policy alterar on public.%I for update to authenticated using ((select private.nivel(%L)) = 2) with check ((select private.nivel(%L)) = 2)', r.tabela, r.modulo, r.modulo);
    execute format('create policy excluir on public.%I for delete to authenticated using ((select private.nivel(%L)) = 2)', r.tabela, r.modulo);
  end loop;
end $$;

-- Quem lidera um departamento cuida da página e da equipe dele, mesmo sem poder mexer nos outros.
alter policy alterar on public.departamentos
  using ((select private.nivel('departamentos')) = 2 or ((select private.nivel('departamentos')) = 1 and id in (select private.meus_departamentos(true))))
  with check ((select private.nivel('departamentos')) = 2 or ((select private.nivel('departamentos')) = 1 and id in (select private.meus_departamentos(true))));
alter policy criar on public.departamento_equipe
  with check ((select private.nivel('departamentos')) = 2 or ((select private.nivel('departamentos')) = 1 and departamento_id in (select private.meus_departamentos(true))));
alter policy alterar on public.departamento_equipe
  using ((select private.nivel('departamentos')) = 2 or ((select private.nivel('departamentos')) = 1 and departamento_id in (select private.meus_departamentos(true))))
  with check ((select private.nivel('departamentos')) = 2 or ((select private.nivel('departamentos')) = 1 and departamento_id in (select private.meus_departamentos(true))));
alter policy excluir on public.departamento_equipe
  using ((select private.nivel('departamentos')) = 2 or ((select private.nivel('departamentos')) = 1 and departamento_id in (select private.meus_departamentos(true))));

-- ---------------------------------------------------------------- administração

alter table public.configuracoes enable row level security;
grant select, update on public.configuracoes to authenticated;
create policy ler on public.configuracoes for select to authenticated using ((select private.ativo()));
create policy alterar on public.configuracoes for update to authenticated using ((select private.eh_admin())) with check ((select private.eh_admin()));

alter table public.permissoes enable row level security;
grant select, update on public.permissoes to authenticated;
create policy ler on public.permissoes for select to authenticated using (papel = (select private.papel()) or (select private.eh_admin()));
create policy alterar on public.permissoes for update to authenticated using ((select private.eh_admin())) with check ((select private.eh_admin()));

alter table public.perfis enable row level security;
grant select, update on public.perfis to authenticated;
create policy ler on public.perfis for select to authenticated using (id = (select auth.uid()) or (select private.eh_admin()));
create policy alterar on public.perfis for update to authenticated
  using ((id = (select auth.uid()) and (select private.ativo())) or (select private.eh_admin()))
  with check ((id = (select auth.uid()) and (select private.ativo())) or (select private.eh_admin()));

alter table public.solicitacoes_acesso enable row level security;
grant select, update, delete on public.solicitacoes_acesso to authenticated;
create policy ler on public.solicitacoes_acesso for select to authenticated using ((select private.eh_admin()));
create policy alterar on public.solicitacoes_acesso for update to authenticated using ((select private.eh_admin())) with check ((select private.eh_admin()));
create policy excluir on public.solicitacoes_acesso for delete to authenticated using ((select private.eh_admin()));

alter table public.auditoria enable row level security;
grant select on public.auditoria to authenticated;
create policy ler on public.auditoria for select to authenticated using ((select private.eh_admin()));

-- ---------------------------------------------------------------- vida da mocidade

alter table public.evento_presencas enable row level security;
grant select, delete on public.evento_presencas to authenticated;
create policy ler on public.evento_presencas for select to authenticated using ((select private.nivel('eventos')) = 2);
create policy excluir on public.evento_presencas for delete to authenticated using ((select private.nivel('eventos')) = 2);

alter table public.testemunhos enable row level security;
grant select, insert, update, delete on public.testemunhos to authenticated;
create policy ler on public.testemunhos for select to authenticated using ((select private.nivel('testemunhos')) >= 1);
create policy criar on public.testemunhos for insert to authenticated with check ((select private.nivel('testemunhos')) = 2);
create policy alterar on public.testemunhos for update to authenticated using ((select private.nivel('testemunhos')) = 2) with check ((select private.nivel('testemunhos')) = 2);
create policy excluir on public.testemunhos for delete to authenticated using ((select private.nivel('testemunhos')) = 2);

-- Quem só vê recebe as ideias publicadas (sem o contato) pela função ideias_publicas; aqui ficam as próprias.
alter table public.ideias enable row level security;
grant select, insert, update, delete on public.ideias to authenticated;
create policy ler on public.ideias for select to authenticated using ((select private.nivel('ideias')) = 2 or (perfil_id = (select auth.uid()) and (select private.ativo())));
create policy criar on public.ideias for insert to authenticated with check ((select private.nivel('ideias')) = 2);
create policy alterar on public.ideias for update to authenticated using ((select private.nivel('ideias')) = 2) with check ((select private.nivel('ideias')) = 2);
create policy excluir on public.ideias for delete to authenticated using ((select private.nivel('ideias')) = 2);

-- Conversa com conselheiros é assunto reservado: só a administração e a equipe de Conselheiros leem.
alter table public.mensagens enable row level security;
grant select, update, delete on public.mensagens to authenticated;
create policy ler on public.mensagens for select to authenticated using (
  (select private.nivel('mensagens')) >= 1
  and (assunto <> 'conselheiros' or (select private.eh_admin()) or (select private.sou_do_departamento('conselheiros')))
);
create policy alterar on public.mensagens for update to authenticated using (
  (select private.nivel('mensagens')) = 2
  and (assunto <> 'conselheiros' or (select private.eh_admin()) or (select private.sou_do_departamento('conselheiros')))
) with check ((select private.nivel('mensagens')) = 2);
create policy excluir on public.mensagens for delete to authenticated using (
  (select private.nivel('mensagens')) = 2
  and (assunto <> 'conselheiros' or (select private.eh_admin()) or (select private.sou_do_departamento('conselheiros')))
);

alter table public.avisos enable row level security;
grant select, insert, update, delete on public.avisos to authenticated;
create policy ler on public.avisos for select to authenticated using (
  (select private.nivel('avisos')) = 2
  or (
    (select private.nivel('avisos')) = 1 and publicado and (expira_em is null or expira_em > now())
    and (visibilidade <> 'lideres' or (select private.papel()) = 'lider')
    and (departamento_id is null or (select private.papel()) = 'lider' or departamento_id in (select private.meus_departamentos()))
  )
);
create policy criar on public.avisos for insert to authenticated with check ((select private.nivel('avisos')) = 2);
create policy alterar on public.avisos for update to authenticated using ((select private.nivel('avisos')) = 2) with check ((select private.nivel('avisos')) = 2);
create policy excluir on public.avisos for delete to authenticated using ((select private.nivel('avisos')) = 2);

alter table public.escalas enable row level security;
grant select, insert, update, delete on public.escalas to authenticated;
create policy ler on public.escalas for select to authenticated using ((select private.nivel('escalas')) = 2 or ((select private.nivel('escalas')) = 1 and publicado));
create policy criar on public.escalas for insert to authenticated with check ((select private.nivel('escalas')) = 2);
create policy alterar on public.escalas for update to authenticated using ((select private.nivel('escalas')) = 2) with check ((select private.nivel('escalas')) = 2);
create policy excluir on public.escalas for delete to authenticated using ((select private.nivel('escalas')) = 2);

alter table public.escala_itens enable row level security;
grant select, insert, update, delete on public.escala_itens to authenticated;
create policy ler on public.escala_itens for select to authenticated using (exists (select 1 from public.escalas e where e.id = escala_id));
create policy criar on public.escala_itens for insert to authenticated with check ((select private.nivel('escalas')) = 2);
create policy alterar on public.escala_itens for update to authenticated using ((select private.nivel('escalas')) = 2) with check ((select private.nivel('escalas')) = 2);
create policy excluir on public.escala_itens for delete to authenticated using ((select private.nivel('escalas')) = 2);

alter table public.grupos enable row level security;
grant select, insert, update, delete on public.grupos to authenticated;
create policy ler on public.grupos for select to authenticated using (
  (select private.nivel('grupos')) = 2
  or ((select private.nivel('grupos')) = 1 and publicado and (aberto or private.sou_do_grupo(id)))
);
create policy criar on public.grupos for insert to authenticated with check ((select private.nivel('grupos')) = 2);
create policy alterar on public.grupos for update to authenticated using ((select private.nivel('grupos')) = 2) with check ((select private.nivel('grupos')) = 2);
create policy excluir on public.grupos for delete to authenticated using ((select private.nivel('grupos')) = 2);

alter table public.grupo_membros enable row level security;
grant select, insert, update, delete on public.grupo_membros to authenticated;
create policy ler on public.grupo_membros for select to authenticated using (
  (select private.nivel('grupos')) = 2 or (perfil_id = (select auth.uid()) and (select private.ativo())) or private.sou_do_grupo(grupo_id)
);
create policy criar on public.grupo_membros for insert to authenticated with check (
  (select private.nivel('grupos')) = 2
  or (perfil_id = (select auth.uid()) and not moderador and exists (select 1 from public.grupos g where g.id = grupo_id and g.aberto and g.publicado))
);
create policy alterar on public.grupo_membros for update to authenticated using ((select private.nivel('grupos')) = 2) with check ((select private.nivel('grupos')) = 2);
create policy excluir on public.grupo_membros for delete to authenticated using (
  (select private.nivel('grupos')) = 2 or (perfil_id = (select auth.uid()) and (select private.ativo()))
);

alter table public.grupo_posts enable row level security;
grant select, insert, update, delete on public.grupo_posts to authenticated;
create policy ler on public.grupo_posts for select to authenticated using (exists (select 1 from public.grupos g where g.id = grupo_id));
create policy criar on public.grupo_posts for insert to authenticated with check (
  autor_id = (select auth.uid()) and ((select private.nivel('grupos')) = 2 or ((select private.nivel('grupos')) = 1 and private.sou_do_grupo(grupo_id)))
);
create policy alterar on public.grupo_posts for update to authenticated
  using ((autor_id = (select auth.uid()) and (select private.nivel('grupos')) >= 1) or private.modero_grupo(grupo_id))
  with check ((autor_id = (select auth.uid()) and (select private.nivel('grupos')) >= 1) or private.modero_grupo(grupo_id));
create policy excluir on public.grupo_posts for delete to authenticated
  using ((autor_id = (select auth.uid()) and (select private.nivel('grupos')) >= 1) or private.modero_grupo(grupo_id));

alter table public.materiais enable row level security;
grant select, insert, update, delete on public.materiais to authenticated;
create policy ler on public.materiais for select to authenticated using (
  (select private.nivel('materiais')) >= 1
  and private.alcanca(nivel_minimo)
  and (publicado or (select private.nivel('materiais')) = 2)
  and (departamento_id is null or (select private.papel()) in ('admin', 'lider') or departamento_id in (select private.meus_departamentos()))
);
create policy criar on public.materiais for insert to authenticated with check ((select private.nivel('materiais')) = 2 and private.alcanca(nivel_minimo));
create policy alterar on public.materiais for update to authenticated
  using ((select private.nivel('materiais')) = 2 and private.alcanca(nivel_minimo))
  with check ((select private.nivel('materiais')) = 2 and private.alcanca(nivel_minimo));
create policy excluir on public.materiais for delete to authenticated using ((select private.nivel('materiais')) = 2 and private.alcanca(nivel_minimo));
