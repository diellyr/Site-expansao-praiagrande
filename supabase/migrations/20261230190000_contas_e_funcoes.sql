-- Funções: administrador, integrante e uma para cada departamento. O administrador escolhe o que cada uma acessa.
-- Contas: qualquer pessoa cria a sua pelo site, e ela só entra depois que um administrador aprova e dá uma função.

-- ---------------------------------------------------------------- funções

create table private.papeis (
  id text primary key,
  departamento_id uuid unique references public.departamentos (id) on delete cascade,
  constraint papel_do_departamento check (case when departamento_id is null then id in ('admin', 'integrante') else id = departamento_id::text end)
);
comment on table private.papeis is 'Funções que existem. A de cada departamento tem o mesmo id do departamento e nasce e some junto com ele.';
insert into private.papeis (id) values ('admin'), ('integrante');

drop trigger auditar on public.permissoes;
alter table public.permissoes drop constraint permissoes_papel_check;
delete from public.permissoes where papel = 'lider';
alter table public.permissoes
  add constraint permissoes_papel_check check (papel <> 'admin'),
  add constraint permissoes_papel_fkey foreign key (papel) references private.papeis (id) on delete cascade;
-- As permissões iniciais de um departamento novo não são uma escolha de ninguém: o histórico guarda só o que muda depois.
create trigger auditar after update or delete on public.permissoes for each row execute function private.auditar();

alter table public.perfis drop constraint perfis_papel_check;
update public.perfis set papel = 'integrante' where papel = 'lider';
alter table public.perfis
  add constraint perfis_papel_fkey foreign key (papel) references private.papeis (id),
  add column departamento_informado uuid references public.departamentos (id) on delete set null;
create index on public.perfis (papel);
create index on public.perfis (departamento_informado);
comment on column public.perfis.papel is 'admin, integrante ou o id do departamento.';
comment on column public.perfis.departamento_informado is 'Departamento que a pessoa disse servir ao criar a conta. É só uma sugestão para quem aprova: não dá acesso a nada.';

create function private.criar_papeis() returns void
language sql security definer set search_path = '' as $$
  insert into private.papeis (id, departamento_id)
  select d.id::text, d.id from public.departamentos d
  on conflict do nothing;

  -- Começa com o que todo integrante acessa e cuidando da própria página. Os Conselheiros também leem as conversas reservadas a eles.
  insert into public.permissoes (papel, modulo, nivel)
  select f.id, p.modulo, case when p.modulo = 'departamentos' or (p.modulo = 'mensagens' and d.slug = 'conselheiros') then greatest(p.nivel, 1) else p.nivel end
  from private.papeis f
  join public.departamentos d on d.id = f.departamento_id
  join public.permissoes p on p.papel = 'integrante'
  on conflict do nothing;
$$;
select private.criar_papeis();

create function private.departamento_criado() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform private.criar_papeis();
  return null;
end $$;
create trigger criar_papel after insert on public.departamentos
  for each statement execute function private.departamento_criado();

create function private.guardar_departamento() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.perfis p where p.papel = old.id::text) then
    raise exception 'Ainda há contas com a função deste departamento. Antes de excluir, um administrador escolhe outra função para elas em Usuários.';
  end if;
  return old;
end $$;
create trigger guardar_departamento before delete on public.departamentos
  for each row execute function private.guardar_departamento();

create function public.copiar_permissoes(p_de text, p_para text) returns void
language plpgsql set search_path = '' as $$
begin
  -- Com o acesso de quem pede: a regra da tabela só deixa um administrador mudar.
  update public.permissoes p set nivel = o.nivel
    from public.permissoes o
   where p.papel = p_para and o.papel = p_de and o.modulo = p.modulo and p.nivel <> o.nivel;
end $$;
grant execute on function public.copiar_permissoes(text, text) to authenticated, service_role;

-- ---------------------------------------------------------------- quem é do departamento

create or replace function private.meus_departamentos(p_so_lidero boolean default false) returns setof uuid
language sql stable security definer set search_path = '' as $$
  select f.departamento_id from private.papeis f where f.id = private.papel() and f.departamento_id is not null
  union
  select e.departamento_id from public.departamento_equipe e
  where e.integrante_id = private.meu_integrante() and (e.lider or not p_so_lidero)
$$;
comment on function private.meus_departamentos(boolean) is 'O departamento da função da pessoa e aqueles em que a ficha dela está na equipe. Com true, só os que ela pode cuidar.';

create function private.alcanca(p_nivel text, p_departamento uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select case private.papel()
    when 'admin' then true
    when 'integrante' then p_nivel = 'integrante'
    else private.ativo() and p_nivel in ('integrante', 'departamento')
  end and (p_departamento is null or private.eh_admin() or p_departamento in (select private.meus_departamentos()))
$$;
comment on function private.alcanca(text, uuid) is 'O material é para a função desta pessoa e, quando tem departamento, para o departamento dela.';
grant execute on function private.alcanca(text, uuid) to authenticated, service_role;

-- Quem cuida de um departamento continua vendo a página enquanto ela está fora do site.
alter policy ler on public.departamentos using (
  (select private.ativo()) and (publicado or (select private.nivel('departamentos')) = 2 or id in (select private.meus_departamentos()))
);

alter table public.avisos drop constraint avisos_visibilidade_check;
update public.avisos set visibilidade = 'departamentos' where visibilidade = 'lideres';
alter table public.avisos add constraint avisos_visibilidade_check check (visibilidade in ('site', 'integrantes', 'departamentos'));
alter policy ler on public.avisos using (
  (select private.nivel('avisos')) = 2
  or (
    (select private.nivel('avisos')) = 1 and publicado and (expira_em is null or expira_em > now())
    and (visibilidade <> 'departamentos' or (select private.papel()) <> 'integrante')
    and (departamento_id is null or departamento_id in (select private.meus_departamentos()))
  )
);

alter table public.materiais drop constraint materiais_nivel_minimo_check;
-- O que já era de um departamento passa a ser só dele.
update public.materiais set nivel_minimo = case when departamento_id is null then 'departamento' else 'integrante' end where nivel_minimo = 'lider';
alter table public.materiais add constraint materiais_nivel_minimo_check check (nivel_minimo in ('integrante', 'departamento', 'admin'));
alter policy ler on public.materiais using (
  (select private.nivel('materiais')) >= 1 and private.alcanca(nivel_minimo, departamento_id) and (publicado or (select private.nivel('materiais')) = 2)
);
alter policy criar on public.materiais with check ((select private.nivel('materiais')) = 2 and private.alcanca(nivel_minimo, departamento_id));
alter policy alterar on public.materiais
  using ((select private.nivel('materiais')) = 2 and private.alcanca(nivel_minimo, departamento_id))
  with check ((select private.nivel('materiais')) = 2 and private.alcanca(nivel_minimo, departamento_id));
alter policy excluir on public.materiais using ((select private.nivel('materiais')) = 2 and private.alcanca(nivel_minimo, departamento_id));
drop function private.alcanca(text);

-- ---------------------------------------------------------------- o que o painel usa

create or replace function public.meu_acesso() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'perfil', to_jsonb(p) - array['criado_em', 'atualizado_em'],
    'niveis', case when p.status = 'ativo' then coalesce((select jsonb_object_agg(m.modulo, m.nivel) from public.permissoes m where m.papel = p.papel), '{}'::jsonb) else '{}'::jsonb end,
    'departamentos', case when p.status = 'ativo' then coalesce((
      select jsonb_agg(jsonb_build_object('id', d.id, 'slug', d.slug, 'nome', d.nome, 'funcao', coalesce(e.funcao, ''), 'cuida', d.id::text = p.papel or coalesce(e.lider, false)) order by d.ordem)
      from public.departamentos d
      left join public.departamento_equipe e on e.departamento_id = d.id and e.integrante_id = p.integrante_id
      where d.id::text = p.papel or e.id is not null), '[]'::jsonb) else '[]'::jsonb end
  )
  from public.perfis p where p.id = auth.uid()
$$;

create or replace function public.resumo_do_painel() returns jsonb
language sql stable set search_path = '' as $$
  -- Roda com o acesso de quem pede: cada pessoa conta só o que pode ver.
  select jsonb_build_object(
    'mensagens', (select count(*) from public.mensagens where situacao = 'nova'),
    'testemunhos', (select count(*) from public.testemunhos where situacao = 'pendente'),
    'ideias', (select count(*) from public.ideias where situacao = 'nova' and private.nivel('ideias') = 2),
    'contas', (select count(*) from public.perfis where status = 'pendente'),
    'solicitacoes', (select count(*) from public.solicitacoes_acesso where situacao = 'pendente'),
    'escalas', (
      select count(*) from public.escala_itens i join public.escalas e on e.id = i.escala_id
      where i.integrante_id = private.meu_integrante() and i.resposta = 'pendente' and e.publicado and e.inicio > now()
    )
  )
$$;

create or replace function public.desfazer(p_id bigint) returns int
language plpgsql security definer set search_path = '' as $$
declare
  v_lote bigint;
  v_total int := 0;
  v_colunas text;
  a public.auditoria;
begin
  if not private.eh_admin() then raise exception 'Só um administrador pode desfazer alterações.'; end if;
  select x.lote into v_lote from public.auditoria x where x.id = p_id and x.desfeito_em is null;
  if v_lote is null then raise exception 'Esta alteração já foi desfeita.'; end if;

  -- Primeiro volta o que foi excluído (o item principal é registrado antes do que estava ligado a ele),
  -- depois o que mudou e por último sai o que foi criado, de trás para a frente.
  for a in
    select * from public.auditoria x where x.lote = v_lote and x.desfeito_em is null
    order by case x.acao when 'excluiu' then 0 when 'alterou' then 1 else 2 end, case when x.acao = 'excluiu' then x.id else -x.id end
  loop
    if a.tabela = 'perfis' and a.acao <> 'alterou' then
      raise exception 'A criação e a exclusão de acessos não podem ser desfeitas por aqui.';
    end if;
    if a.acao = 'criou' then
      execute format('delete from public.%I where id::text = $1', a.tabela) using a.registro_id;
    else
      select string_agg(format('%I', c.column_name), ', ' order by c.ordinal_position) into v_colunas
        from information_schema.columns c
       where c.table_schema = 'public' and c.table_name = a.tabela and c.is_generated = 'NEVER'
         and c.column_name <> 'atualizado_em' and a.antes ? c.column_name;
      -- O departamento que volta já ganhou a função de novo, com as permissões iniciais: aqui elas voltam a ser as de antes.
      if a.acao = 'excluiu' and a.tabela <> 'permissoes' then
        execute format('insert into public.%1$I (%2$s) select %2$s from jsonb_populate_record(null::public.%1$I, $1)', a.tabela, v_colunas) using a.antes;
      else
        execute format('update public.%1$I t set (%2$s) = (select %2$s from jsonb_populate_record(t, $1)) where t.id::text = $2', a.tabela, v_colunas) using a.antes, a.registro_id;
      end if;
    end if;
    update public.auditoria set desfeito_em = now() where id = a.id;
    v_total := v_total + 1;
  end loop;
  return v_total;
exception
  when foreign_key_violation then
    raise exception 'Não dá para desfazer: algo ligado a este item já não existe mais.';
  when unique_violation then
    raise exception 'Não dá para desfazer: já existe outro item com o mesmo endereço.';
end $$;

-- ---------------------------------------------------------------- contas criadas pelo site

create or replace function private.guardar_perfil() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and auth.uid() is not null and not private.eh_admin()
     and (new.id, new.papel, new.status, new.email, new.integrante_id, new.departamento_informado, new.precisa_trocar_senha)
         is distinct from (old.id, old.papel, old.status, old.email, old.integrante_id, old.departamento_informado, old.precisa_trocar_senha) then
    raise exception 'Só um administrador pode mudar o tipo de acesso.';
  end if;
  if old.papel = 'admin' and old.status = 'ativo'
     and (tg_op = 'DELETE' or new.papel <> 'admin' or new.status <> 'ativo')
     and not exists (select 1 from public.perfis p where p.id <> old.id and p.papel = 'admin' and p.status = 'ativo') then
    raise exception 'O site precisa de pelo menos um administrador ativo.';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;

-- A função que cria contas informa o endereço de quem está do outro lado; nos formulários ele vem no próprio pedido.
drop function private.conter(text, int);
create function private.conter(p_tipo text, p_max int, p_ip text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_cabecalhos jsonb := coalesce(nullif(current_setting('request.headers', true), ''), '{}')::jsonb;
  v_ip text := coalesce(p_ip, nullif(v_cabecalhos ->> 'cf-connecting-ip', ''), split_part(coalesce(v_cabecalhos ->> 'x-forwarded-for', ''), ',', 1));
  v_origem text;
begin
  select encode(sha256(convert_to(v_ip || c.sal, 'UTF8')), 'hex') into v_origem from private.controle c where c.id = 1;
  delete from private.tentativas where em < now() - interval '1 day';
  if (select count(*) from private.tentativas t where t.origem = v_origem and t.tipo = p_tipo and t.em > now() - interval '10 minutes') >= p_max then
    raise exception 'Você já enviou várias vezes seguidas. Espere alguns minutos e tente de novo.';
  end if;
  if (select count(*) from private.tentativas t where t.em > now() - interval '1 hour') >= 600 then
    raise exception 'Estamos recebendo muitos envios agora. Tente de novo mais tarde.';
  end if;
  insert into private.tentativas (origem, tipo) values (v_origem, p_tipo);
end $$;

create function public.conter_cadastro(p_ip text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  -- Numa reunião, muita gente cria a conta pelo mesmo Wi-Fi.
  perform private.conter('conta', 40, p_ip);
  if (select count(*) from public.perfis p where p.status = 'pendente') >= 300 then
    raise exception 'Há muitas contas esperando aprovação. Tente de novo mais tarde.';
  end if;
end $$;
grant execute on function public.conter_cadastro(text) to service_role;
comment on function public.conter_cadastro(text) is 'Limite de contas criadas pelo site. Só a função "usuarios" chama.';

create or replace function public.enviar(p_tipo text, p_dados jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  d jsonb := coalesce(p_dados, '{}'::jsonb);
  v_nome text;
  v_email text;
  v_texto text;
  v_congregacao uuid;
  v_evento public.eventos;
begin
  -- Campo invisível para pessoas: quem preenche é robô. Responde como se tivesse dado certo.
  if coalesce(d ->> 'site', '') <> '' then return; end if;
  if jsonb_typeof(d) <> 'object' or octet_length(d::text) > 40000 then
    raise exception 'O texto ficou grande demais. Diminua um pouco e tente de novo.';
  end if;

  -- Numa reunião, muita gente usa o mesmo Wi-Fi: perguntas e presenças têm um limite maior.
  perform private.conter(p_tipo, case when p_tipo in ('pergunta', 'presenca') then 120 else 10 end);

  v_nome := private.campo(d, 'nome', 120);
  v_email := lower(private.campo(d, 'email', 160));
  select c.id into v_congregacao from public.congregacoes c where c.id::text = d ->> 'congregacao_id';
  if v_email <> '' and v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]{2,}$' then
    raise exception 'Confira o e-mail: parece que falta alguma parte.';
  end if;

  if p_tipo = 'mensagem' then
    v_texto := private.campo(d, 'mensagem', 4000);
    if v_nome = '' or v_texto = '' then raise exception 'Escreva o seu nome e a mensagem.'; end if;
    if v_email = '' and private.campo(d, 'telefone', 40) = '' then raise exception 'Deixe um e-mail ou telefone para a gente responder.'; end if;
    insert into public.mensagens (assunto, nome, email, telefone, mensagem)
    values (
      case when d ->> 'assunto' in ('geral', 'oracao', 'conselheiros', 'participar', 'eventos', 'site') then d ->> 'assunto' else 'geral' end,
      v_nome, v_email, private.campo(d, 'telefone', 40), v_texto
    );

  elsif p_tipo = 'pergunta' then
    v_texto := private.campo(d, 'mensagem', 2000);
    if v_texto = '' then raise exception 'Escreva a sua pergunta.'; end if;
    insert into public.mensagens (assunto, mensagem, origem) values ('pergunta', v_texto, private.campo(d, 'estudo', 160));

  elsif p_tipo = 'testemunho' then
    v_texto := private.campo(d, 'texto', 8000);
    if v_nome = '' or v_texto = '' then raise exception 'Escreva o seu nome e o seu testemunho.'; end if;
    if d -> 'autorizo' is distinct from 'true'::jsonb then raise exception 'Marque a autorização para podermos publicar o seu testemunho.'; end if;
    insert into public.testemunhos (nome, titulo, texto, congregacao_id, contato, situacao)
    values (v_nome, private.campo(d, 'titulo', 160), v_texto, v_congregacao, private.campo(d, 'contato', 160), 'pendente');

  elsif p_tipo = 'ideia' then
    if private.campo(d, 'titulo', 160) = '' then raise exception 'Escreva a sua ideia em uma frase.'; end if;
    insert into public.ideias (nome, contato, titulo, texto, perfil_id)
    values (v_nome, private.campo(d, 'contato', 160), private.campo(d, 'titulo', 160), private.campo(d, 'texto', 4000),
      (select p.id from public.perfis p where p.id = auth.uid()));

  elsif p_tipo = 'presenca' then
    select * into v_evento from public.eventos e where e.id::text = d ->> 'evento_id' and e.publicado;
    if v_evento.id is null then raise exception 'Este evento não está mais na agenda.'; end if;
    if v_evento.cancelado then raise exception 'Este evento foi cancelado.'; end if;
    if coalesce(v_evento.fim, v_evento.inicio + interval '3 hours') < now() then raise exception 'Este evento já aconteceu.'; end if;
    if v_nome = '' then raise exception 'Escreva o seu nome.'; end if;
    insert into public.evento_presencas (evento_id, nome, congregacao_id, pessoas)
    values (v_evento.id, v_nome, v_congregacao,
      least(greatest(coalesce(nullif(left(regexp_replace(coalesce(d ->> 'pessoas', ''), '\D', '', 'g'), 3), '')::int, 1), 1), 50));

  elsif p_tipo = 'senha' then
    if v_email = '' then raise exception 'Escreva o e-mail do seu acesso.'; end if;
    -- A resposta é sempre a mesma, exista ou não a conta.
    insert into public.solicitacoes_acesso (tipo, nome, email, telefone)
    select 'senha', p.nome, v_email, p.telefone from public.perfis p where lower(p.email) = v_email
    on conflict (lower(email)) where situacao = 'pendente' do nothing;

  else
    raise exception 'Formulário desconhecido.';
  end if;
end $$;
