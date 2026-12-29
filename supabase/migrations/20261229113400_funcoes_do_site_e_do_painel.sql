-- ---------------------------------------------------------------- o que o site público lê

create function public.versao_do_site() returns text
language sql stable security definer set search_path = '' as $$
  select versao::text from private.controle where id = 1
$$;
comment on function public.versao_do_site() is 'Muda a cada edição. O site pergunta só isto e busca o conteúdo inteiro apenas quando o número é outro.';

create function public.conteudo_do_site() returns jsonb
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
comment on function public.conteudo_do_site() is 'Tudo o que está publicado, em uma leitura só. É a única porta do site público para o conteúdo.';

create function public.estudo_publico(p_slug text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select (to_jsonb(x) - array['criado_em', 'atualizado_em']) || jsonb_build_object(
    'total_perguntas', (select count(*) from public.quiz_perguntas q where q.estudo_id = x.id),
    'perguntas', coalesce((
      select jsonb_agg(to_jsonb(q) - array['criado_em', 'atualizado_em', 'estudo_id'] order by q.numero, q.criado_em)
      from public.quiz_perguntas q where q.estudo_id = x.id), '[]'::jsonb)
  )
  from public.estudos x where x.slug = p_slug and x.publicado
$$;

-- ---------------------------------------------------------------- o que o site público envia

create function private.campo(d jsonb, p_nome text, p_max int) returns text
language sql immutable set search_path = '' as $$
  select left(btrim(replace(coalesce(d ->> p_nome, ''), E'\r', ''), E' \n\t'), p_max)
$$;

create function private.conter(p_tipo text, p_max int) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_cabecalhos jsonb := coalesce(nullif(current_setting('request.headers', true), ''), '{}')::jsonb;
  v_ip text := coalesce(nullif(v_cabecalhos ->> 'cf-connecting-ip', ''), split_part(coalesce(v_cabecalhos ->> 'x-forwarded-for', ''), ',', 1));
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

create function public.enviar(p_tipo text, p_dados jsonb) returns void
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

  elsif p_tipo = 'acesso' then
    if v_nome = '' or v_email = '' then raise exception 'Escreva o seu nome e o seu e-mail.'; end if;
    insert into public.solicitacoes_acesso (tipo, nome, email, telefone, congregacao_id, mensagem)
    values (
      case when exists (select 1 from public.perfis p where lower(p.email) = v_email and p.status <> 'pendente') then 'senha' else 'acesso' end,
      v_nome, v_email, private.campo(d, 'telefone', 40), v_congregacao, private.campo(d, 'mensagem', 1000)
    )
    on conflict (lower(email)) where situacao = 'pendente' do nothing;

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
comment on function public.enviar(text, jsonb) is 'Porta única dos formulários do site. Valida tudo de novo, limita a quantidade e grava na tabela certa.';

-- ---------------------------------------------------------------- o que o painel usa

create function public.meu_acesso() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'perfil', to_jsonb(p) - array['criado_em', 'atualizado_em'],
    'niveis', case when p.status = 'ativo' then coalesce((select jsonb_object_agg(m.modulo, m.nivel) from public.permissoes m where m.papel = p.papel), '{}'::jsonb) else '{}'::jsonb end,
    'departamentos', case when p.status = 'ativo' then coalesce((
      select jsonb_agg(jsonb_build_object('id', d.id, 'slug', d.slug, 'nome', d.nome, 'funcao', e.funcao, 'lider', e.lider) order by d.ordem)
      from public.departamento_equipe e join public.departamentos d on d.id = e.departamento_id
      where e.integrante_id = p.integrante_id), '[]'::jsonb) else '[]'::jsonb end
  )
  from public.perfis p where p.id = auth.uid()
$$;

create function public.pessoas() returns table (id uuid, nome text, papel text, integrante_id uuid, foto_id uuid)
language sql stable security definer set search_path = '' as $$
  select p.id, p.nome, p.papel, p.integrante_id, i.foto_id
  from public.perfis p left join public.integrantes i on i.id = p.integrante_id
  where p.status = 'ativo' and private.ativo()
  order by p.nome
$$;
comment on function public.pessoas() is 'Nome e foto de quem tem acesso ativo, sem e-mail nem telefone.';

create function public.ideias_publicas() returns table (id uuid, nome text, titulo text, texto text, situacao text, resposta text, criado_em timestamptz)
language sql stable security definer set search_path = '' as $$
  select x.id, x.nome, x.titulo, x.texto, x.situacao, x.resposta, x.criado_em
  from public.ideias x
  where x.publica and x.situacao <> 'arquivada' and private.nivel('ideias') >= 1
  order by x.criado_em desc
$$;

create function public.resumo_do_painel() returns jsonb
language sql stable set search_path = '' as $$
  -- Roda com o acesso de quem pede: cada pessoa conta só o que pode ver.
  select jsonb_build_object(
    'mensagens', (select count(*) from public.mensagens where situacao = 'nova'),
    'testemunhos', (select count(*) from public.testemunhos where situacao = 'pendente'),
    'ideias', (select count(*) from public.ideias where situacao = 'nova' and private.nivel('ideias') = 2),
    'solicitacoes', (select count(*) from public.solicitacoes_acesso where situacao = 'pendente'),
    'escalas', (
      select count(*) from public.escala_itens i join public.escalas e on e.id = i.escala_id
      where i.integrante_id = private.meu_integrante() and i.resposta = 'pendente' and e.publicado and e.inicio > now()
    )
  )
$$;

create function public.responder_escala(p_item uuid, p_resposta text, p_motivo text default '') returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_resposta not in ('confirmado', 'nao_posso') then raise exception 'Resposta desconhecida.'; end if;
  update public.escala_itens i
     set resposta = p_resposta, motivo = left(btrim(coalesce(p_motivo, '')), 300), respondido_em = now()
    from public.escalas e
   where i.id = p_item and e.id = i.escala_id and e.publicado and e.inicio > now() and i.integrante_id = private.meu_integrante();
  if not found then raise exception 'Esta escala já passou ou não é sua.'; end if;
end $$;

create function public.ordenar(p_tabela text, p_ids uuid[]) returns void
language plpgsql set search_path = '' as $$
declare v_coluna text := case when p_tabela = 'quiz_perguntas' then 'numero' else 'ordem' end;
begin
  -- Uma ação só, com o acesso de quem pede: as regras de cada tabela continuam valendo.
  if p_tabela not in ('menu_itens', 'versiculos', 'congregacoes', 'integrantes', 'departamentos', 'departamento_equipe', 'albuns', 'album_fotos',
    'videos', 'estudos', 'quiz_perguntas', 'grupos', 'materiais', 'escala_itens') then
    raise exception 'Esta lista não tem ordem.';
  end if;
  execute format('update public.%1$I t set %2$I = x.n from unnest($1) with ordinality as x (id, n) where t.id = x.id and t.%2$I is distinct from x.n', p_tabela, v_coluna) using p_ids;
end $$;

create function public.uso_da_midia(p_id uuid) returns table (tabela text, registro_id uuid, titulo text)
language sql stable security definer set search_path = '' as $$
  select u.* from (
    select 'paginas', x.id, x.titulo from public.paginas x where x.capa_id = p_id or (x.conteudo::text || x.blocos::text) like '%' || p_id::text || '%'
    union all select 'congregacoes', x.id, x.nome from public.congregacoes x where x.capa_id = p_id
    union all select 'integrantes', x.id, x.nome from public.integrantes x where x.foto_id = p_id
    union all select 'departamentos', x.id, x.nome from public.departamentos x where x.logo_id = p_id or x.capa_id = p_id
    union all select 'departamentos', x.departamento_id, coalesce(x.nome, 'Equipe') from public.departamento_equipe x where x.foto_id = p_id
    union all select 'eventos', x.id, x.titulo from public.eventos x where x.capa_id = p_id
    union all select 'albuns', x.id, x.titulo from public.albuns x where x.capa_id = p_id or exists (select 1 from public.album_fotos f where f.album_id = x.id and f.midia_id = p_id)
    union all select 'videos', x.id, x.titulo from public.videos x where x.capa_id = p_id
    union all select 'estudos', x.id, x.titulo from public.estudos x where x.capa_id = p_id or x.conteudo::text like '%' || p_id::text || '%'
    union all select 'testemunhos', x.id, x.nome from public.testemunhos x where x.foto_id = p_id
    union all select 'grupos', x.id, x.nome from public.grupos x where x.capa_id = p_id
  ) as u (tabela, registro_id, titulo)
  where private.nivel('midias') = 2
$$;

create function public.acessos() returns table (id uuid, ultimo_acesso timestamptz)
language sql stable security definer set search_path = '' as $$
  select u.id, u.last_sign_in_at from auth.users u where private.eh_admin()
$$;

create function public.desfazer(p_id bigint) returns int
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
      if a.acao = 'excluiu' then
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

grant execute on function public.versao_do_site(), public.conteudo_do_site(), public.estudo_publico(text), public.enviar(text, jsonb) to anon, authenticated, service_role;
grant execute on function public.meu_acesso(), public.pessoas(), public.ideias_publicas(), public.resumo_do_painel(),
  public.responder_escala(uuid, text, text), public.ordenar(text, uuid[]), public.uso_da_midia(uuid), public.acessos(), public.desfazer(bigint) to authenticated, service_role;

insert into public.configuracoes (id) values (1);

-- ---------------------------------------------------------------- arquivos

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('midia', 'midia', true, 52428800, array['image/webp', 'image/jpeg', 'image/png', 'image/avif', 'image/gif', 'audio/mpeg', 'audio/mp4', 'audio/ogg', 'video/mp4', 'video/webm', 'application/pdf']),
  ('materiais', 'materiais', false, 52428800, null);

create policy "midia ler" on storage.objects for select to authenticated using (bucket_id = 'midia' and (select private.ativo()));
create policy "midia enviar" on storage.objects for insert to authenticated with check (bucket_id = 'midia' and (select private.nivel('midias')) = 2);
create policy "midia excluir" on storage.objects for delete to authenticated using (bucket_id = 'midia' and (select private.nivel('midias')) = 2);

-- O arquivo segue a regra do material: quem não vê o material não baixa o arquivo.
create policy "materiais ler" on storage.objects for select to authenticated using (
  bucket_id = 'materiais' and (select private.ativo())
  and (owner_id = (select auth.uid())::text or exists (select 1 from public.materiais m where m.arquivo = storage.objects.name))
);
create policy "materiais enviar" on storage.objects for insert to authenticated with check (bucket_id = 'materiais' and (select private.nivel('materiais')) = 2);
create policy "materiais excluir" on storage.objects for delete to authenticated using (
  bucket_id = 'materiais' and (select private.nivel('materiais')) = 2
  and (owner_id = (select auth.uid())::text or exists (select 1 from public.materiais m where m.arquivo = storage.objects.name))
);
