-- Estrutura do banco da Expansão Praia Grande.
-- "public" guarda o que o painel enxerga, sempre atrás de regras de acesso.
-- "private" guarda o que ninguém acessa de fora.

create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated, service_role;

-- Nada nasce liberado: cada tabela e cada função recebe a sua permissão de propósito.
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
alter default privileges in schema public revoke execute on functions from anon, authenticated;
alter default privileges revoke execute on functions from public;

-- ---------------------------------------------------------------- controle interno

create table private.controle (
  id smallint primary key default 1 check (id = 1),
  versao bigint not null default 1,
  sal text not null default gen_random_uuid()::text || gen_random_uuid()::text
);
comment on table private.controle is 'Versão do conteúdo (muda a cada edição, para o site saber quando buscar de novo) e sal usado para embaralhar IPs.';
insert into private.controle default values;

create table private.tentativas (
  id bigint generated always as identity primary key,
  origem text not null,
  tipo text not null,
  em timestamptz not null default now()
);
create index on private.tentativas (origem, em);
create index on private.tentativas (em);
comment on table private.tentativas is 'Contagem de envios dos formulários públicos, sem guardar o IP (só um código embaralhado).';

-- ---------------------------------------------------------------- conteúdo do site

create table public.midias (
  id uuid primary key default gen_random_uuid(),
  caminho text not null check (caminho <> ''),
  origem text not null default 'storage' check (origem in ('site', 'storage', 'externo')),
  tipo text not null default 'imagem' check (tipo in ('imagem', 'audio', 'video', 'arquivo')),
  ext text not null default '',
  larguras int[] not null default '{}',
  w int not null default 0,
  h int not null default 0,
  alt text not null default '',
  foco smallint[] not null default '{50,50}' check (array_length(foco, 1) = 2),
  cor text not null default '#d9d9d4',
  titulo text not null default '',
  bytes bigint not null default 0,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  unique (origem, caminho)
);

create table public.configuracoes (
  id smallint primary key default 1 check (id = 1),
  dados jsonb not null default '{}' check (jsonb_typeof(dados) = 'object'),
  atualizado_em timestamptz not null default now()
);

create table public.paginas (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(slug) <= 80),
  titulo text not null check (titulo <> ''),
  descricao text not null default '',
  tipo text not null default 'livre' check (tipo in ('sistema', 'livre')),
  conteudo jsonb not null default '{}' check (jsonb_typeof(conteudo) = 'object'),
  blocos jsonb not null default '[]' check (jsonb_typeof(blocos) = 'array'),
  capa_id uuid references public.midias (id) on delete set null,
  publicado boolean not null default false,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

create table public.menu_itens (
  id uuid primary key default gen_random_uuid(),
  rotulo text not null check (rotulo <> ''),
  url text not null check (url ~* '^(/|https?://|mailto:|tel:|#)'),
  pai_id uuid references public.menu_itens (id) on delete cascade check (pai_id <> id),
  ordem int not null default 0,
  visivel boolean not null default true,
  nova_aba boolean not null default false,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

create table public.versiculos (
  id uuid primary key default gen_random_uuid(),
  texto text not null check (texto <> ''),
  referencia text not null check (referencia <> ''),
  versao text not null default 'ARC',
  palavras_de_jesus boolean not null default false,
  tema text not null default 'geral',
  ordem int not null default 0,
  ativo boolean not null default true,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

create table public.congregacoes (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(slug) <= 80),
  nome text not null check (nome <> ''),
  endereco text not null default '',
  bairro text not null default '',
  cidade text not null default 'Praia Grande',
  uf text not null default 'SP',
  cep text not null default '',
  dia_mocidade text not null default '',
  horarios text not null default '',
  descricao text not null default '',
  lat double precision check (lat between -90 and 90),
  lng double precision check (lng between -180 and 180),
  capa_id uuid references public.midias (id) on delete set null,
  ordem int not null default 0,
  publicado boolean not null default true,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

create table public.integrantes (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(slug) <= 80),
  nome text not null check (nome <> ''),
  funcao text not null default 'Integrante',
  foto_id uuid references public.midias (id) on delete set null,
  congregacao_id uuid references public.congregacoes (id) on delete set null,
  ordem int not null default 0,
  publicado boolean not null default true,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

create table public.departamentos (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(slug) <= 80),
  nome text not null check (nome <> ''),
  pai_id uuid references public.departamentos (id) on delete set null check (pai_id <> id),
  lema text not null default '',
  descricao text not null default '',
  versiculo_ref text not null default '',
  versiculo_texto text not null default '',
  palavras_de_jesus boolean not null default false,
  logo text not null default '',
  logo_id uuid references public.midias (id) on delete set null,
  capa_id uuid references public.midias (id) on delete set null,
  ordem int not null default 0,
  publicado boolean not null default true,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

create table public.departamento_equipe (
  id uuid primary key default gen_random_uuid(),
  departamento_id uuid not null references public.departamentos (id) on delete cascade,
  integrante_id uuid references public.integrantes (id) on delete cascade,
  nome text,
  foto_id uuid references public.midias (id) on delete set null,
  funcao text not null default '',
  lider boolean not null default false,
  ordem int not null default 0,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
comment on table public.departamento_equipe is 'Quem serve em cada departamento. Também diz, dentro do painel, de quais departamentos cada pessoa participa ou é líder.';

create table public.eventos (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(slug) <= 80),
  titulo text not null check (titulo <> ''),
  tipo text not null default 'culto' check (tipo in ('culto', 'ignicao', 'imersao', 'vigilia', 'flow', 'especial')),
  descricao text not null default '',
  preletor text not null default '',
  inicio timestamptz not null,
  fim timestamptz,
  congregacao_id uuid references public.congregacoes (id) on delete set null,
  local_nome text not null default '',
  endereco text not null default '',
  cidade text not null default '',
  lat double precision check (lat between -90 and 90),
  lng double precision check (lng between -180 and 180),
  online boolean not null default false,
  link text not null default '',
  capa_id uuid references public.midias (id) on delete set null,
  destaque boolean not null default false,
  cancelado boolean not null default false,
  publicado boolean not null default true,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  constraint fim_depois_do_inicio check (fim is null or fim > inicio)
);
create index on public.eventos (inicio);

create table public.evento_presencas (
  id uuid primary key default gen_random_uuid(),
  evento_id uuid not null references public.eventos (id) on delete cascade,
  nome text not null check (nome <> ''),
  congregacao_id uuid references public.congregacoes (id) on delete set null,
  pessoas smallint not null default 1 check (pessoas between 1 and 50),
  criado_em timestamptz not null default now()
);

create table public.albuns (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(slug) <= 80),
  titulo text not null check (titulo <> ''),
  descricao text not null default '',
  data date,
  capa_id uuid references public.midias (id) on delete set null,
  ordem int not null default 0,
  publicado boolean not null default true,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

create table public.album_fotos (
  id uuid primary key default gen_random_uuid(),
  album_id uuid not null references public.albuns (id) on delete cascade,
  midia_id uuid not null references public.midias (id) on delete cascade,
  legenda text not null default '',
  ordem int not null default 0,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

create table public.videos (
  id uuid primary key default gen_random_uuid(),
  youtube_id text not null check (youtube_id ~ '^[A-Za-z0-9_-]{11}$'),
  titulo text not null check (titulo <> ''),
  canal text not null default '',
  descricao text not null default '',
  categoria text not null default 'mensagem' check (categoria in ('mensagem', 'repertorio')),
  grupo text not null default '',
  departamento_id uuid references public.departamentos (id) on delete set null,
  vertical boolean not null default false,
  capa_id uuid references public.midias (id) on delete set null,
  ordem int not null default 0,
  publicado boolean not null default true,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

create table public.estudos (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(slug) <= 80),
  titulo text not null check (titulo <> ''),
  resumo text not null default '',
  tipo text not null default 'texto' check (tipo in ('quiz', 'slides', 'avaliacao', 'texto')),
  versiculo_texto text not null default '',
  versiculo_ref text not null default '',
  capa_id uuid references public.midias (id) on delete set null,
  conteudo jsonb not null default '{}' check (jsonb_typeof(conteudo) = 'object'),
  ordem int not null default 0,
  publicado boolean not null default false,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

create table public.quiz_perguntas (
  id uuid primary key default gen_random_uuid(),
  estudo_id uuid not null references public.estudos (id) on delete cascade,
  numero int not null default 1,
  nivel text not null default 'facil' check (nivel in ('facil', 'dificil')),
  contexto text not null default '',
  pergunta text not null check (pergunta <> ''),
  opcoes text[] not null check (array_length(opcoes, 1) between 2 and 6),
  correta smallint not null default 0 check (correta >= 0),
  referencia text not null default '',
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  constraint correta_existe check (correta < array_length(opcoes, 1))
);

-- ---------------------------------------------------------------- pessoas com acesso

create table public.perfis (
  id uuid primary key references auth.users (id) on delete cascade,
  nome text not null default '',
  email text not null default '',
  telefone text not null default '',
  papel text not null default 'integrante' check (papel in ('admin', 'lider', 'integrante')),
  status text not null default 'pendente' check (status in ('pendente', 'ativo', 'bloqueado')),
  integrante_id uuid unique references public.integrantes (id) on delete set null,
  congregacao_id uuid references public.congregacoes (id) on delete set null,
  precisa_trocar_senha boolean not null default false,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

create table public.permissoes (
  id text generated always as (papel || ':' || modulo) stored,
  papel text not null check (papel in ('lider', 'integrante')),
  modulo text not null,
  nivel smallint not null default 0 check (nivel between 0 and 2),
  atualizado_em timestamptz not null default now(),
  primary key (papel, modulo)
);
comment on column public.permissoes.nivel is '0 = não acessa, 1 = vê, 2 = edita. Administradores não entram aqui: sempre podem tudo.';

insert into public.permissoes (papel, modulo, nivel)
select p.papel, m.modulo, case p.papel when 'lider' then m.lider else m.integrante end
from (values ('lider'), ('integrante')) as p (papel)
cross join (values
  ('paginas', 0, 0), ('menu', 0, 0), ('eventos', 2, 1), ('congregacoes', 0, 0), ('departamentos', 1, 0),
  ('integrantes', 0, 0), ('galeria', 2, 0), ('videos', 2, 0), ('versiculos', 2, 0), ('aprendizado', 0, 0),
  ('testemunhos', 2, 0), ('avisos', 2, 1), ('escalas', 2, 1), ('grupos', 2, 1), ('ideias', 2, 1),
  ('mensagens', 1, 0), ('materiais', 2, 1), ('midias', 2, 0)
) as m (modulo, lider, integrante);

create table public.solicitacoes_acesso (
  id uuid primary key default gen_random_uuid(),
  tipo text not null default 'acesso' check (tipo in ('acesso', 'senha')),
  nome text not null default '',
  email text not null check (email <> ''),
  telefone text not null default '',
  congregacao_id uuid references public.congregacoes (id) on delete set null,
  mensagem text not null default '',
  situacao text not null default 'pendente' check (situacao in ('pendente', 'aprovada', 'recusada')),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create unique index solicitacao_pendente on public.solicitacoes_acesso (lower(email)) where situacao = 'pendente';

-- ---------------------------------------------------------------- vida da mocidade

create table public.testemunhos (
  id uuid primary key default gen_random_uuid(),
  nome text not null check (nome <> ''),
  titulo text not null default '',
  texto text not null check (texto <> ''),
  congregacao_id uuid references public.congregacoes (id) on delete set null,
  foto_id uuid references public.midias (id) on delete set null,
  contato text not null default '',
  situacao text not null default 'pendente' check (situacao in ('pendente', 'publicado', 'rascunho', 'recusado')),
  publicado_em timestamptz,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

create table public.ideias (
  id uuid primary key default gen_random_uuid(),
  nome text not null default '',
  contato text not null default '',
  titulo text not null check (titulo <> ''),
  texto text not null default '',
  situacao text not null default 'nova' check (situacao in ('nova', 'em_analise', 'aprovada', 'realizada', 'arquivada')),
  publica boolean not null default false,
  resposta text not null default '',
  perfil_id uuid references public.perfis (id) on delete set null,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

create table public.mensagens (
  id uuid primary key default gen_random_uuid(),
  assunto text not null default 'geral' check (assunto in ('geral', 'oracao', 'conselheiros', 'participar', 'eventos', 'site', 'pergunta')),
  nome text not null default '',
  email text not null default '',
  telefone text not null default '',
  mensagem text not null check (mensagem <> ''),
  origem text not null default '',
  situacao text not null default 'nova' check (situacao in ('nova', 'lida', 'respondida', 'arquivada')),
  anotacoes text not null default '',
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create index on public.mensagens (criado_em desc);

create table public.avisos (
  id uuid primary key default gen_random_uuid(),
  titulo text not null check (titulo <> ''),
  texto text not null default '',
  visibilidade text not null default 'integrantes' check (visibilidade in ('site', 'integrantes', 'lideres')),
  departamento_id uuid references public.departamentos (id) on delete set null,
  fixado boolean not null default false,
  publicado boolean not null default true,
  expira_em timestamptz,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

create table public.escalas (
  id uuid primary key default gen_random_uuid(),
  titulo text not null check (titulo <> ''),
  inicio timestamptz not null,
  departamento_id uuid references public.departamentos (id) on delete set null,
  evento_id uuid references public.eventos (id) on delete set null,
  observacoes text not null default '',
  publicado boolean not null default true,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create index on public.escalas (inicio);

create table public.escala_itens (
  id uuid primary key default gen_random_uuid(),
  escala_id uuid not null references public.escalas (id) on delete cascade,
  integrante_id uuid references public.integrantes (id) on delete cascade,
  nome text not null default '',
  funcao text not null default '',
  ordem int not null default 0,
  resposta text not null default 'pendente' check (resposta in ('pendente', 'confirmado', 'nao_posso')),
  motivo text not null default '',
  respondido_em timestamptz,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  constraint alguem_escalado check (integrante_id is not null or nome <> '')
);

create table public.grupos (
  id uuid primary key default gen_random_uuid(),
  nome text not null check (nome <> ''),
  descricao text not null default '',
  capa_id uuid references public.midias (id) on delete set null,
  aberto boolean not null default true,
  ordem int not null default 0,
  publicado boolean not null default true,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

create table public.grupo_membros (
  grupo_id uuid not null references public.grupos (id) on delete cascade,
  perfil_id uuid not null references public.perfis (id) on delete cascade,
  moderador boolean not null default false,
  criado_em timestamptz not null default now(),
  primary key (grupo_id, perfil_id)
);

create table public.grupo_posts (
  id uuid primary key default gen_random_uuid(),
  grupo_id uuid not null references public.grupos (id) on delete cascade,
  resposta_a uuid references public.grupo_posts (id) on delete cascade,
  autor_id uuid references public.perfis (id) on delete set null,
  autor_nome text not null default '',
  texto text not null check (length(texto) between 1 and 5000),
  midia_id uuid references public.midias (id) on delete set null,
  fixado boolean not null default false,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create index on public.grupo_posts (grupo_id, criado_em desc);

create table public.materiais (
  id uuid primary key default gen_random_uuid(),
  titulo text not null check (titulo <> ''),
  descricao text not null default '',
  categoria text not null default '',
  nivel_minimo text not null default 'integrante' check (nivel_minimo in ('integrante', 'lider', 'admin')),
  departamento_id uuid references public.departamentos (id) on delete set null,
  url text not null default '' check (url = '' or url ~* '^https?://'),
  arquivo text not null default '',
  arquivo_nome text not null default '',
  bytes bigint not null default 0,
  ordem int not null default 0,
  publicado boolean not null default true,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

-- ---------------------------------------------------------------- histórico

create table public.auditoria (
  id bigint generated always as identity primary key,
  lote bigint not null,
  quando timestamptz not null default now(),
  quem uuid,
  quem_nome text not null default '',
  tabela text not null,
  registro_id text not null,
  acao text not null check (acao in ('criou', 'alterou', 'excluiu')),
  resumo text not null default '',
  antes jsonb,
  depois jsonb,
  desfeito_em timestamptz
);
create index on public.auditoria (quando desc);
create index on public.auditoria (lote);
comment on column public.auditoria.lote is 'Tudo o que mudou na mesma ação tem o mesmo lote: desfazer traz de volta o conjunto inteiro.';

-- ---------------------------------------------------------------- gatilhos

create function private.tocar() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.atualizado_em := now();
  return new;
end $$;

create function private.mudou() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update private.controle set versao = versao + 1 where id = 1;
  return null;
end $$;

create function private.auditar() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_antes jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) end;
  v_depois jsonb := case when tg_op = 'UPDATE' then to_jsonb(new) end;
  v_linha jsonb := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end;
  v_quem uuid := auth.uid();
  v_resumo text;
begin
  if tg_op = 'UPDATE' then
    select jsonb_object_agg(k, v_antes -> k), jsonb_object_agg(k, v_depois -> k)
      into v_antes, v_depois
      from jsonb_object_keys(v_linha) k
     where k <> 'atualizado_em' and v_antes -> k is distinct from v_depois -> k;
    if v_antes is null then return null; end if;
  end if;

  v_resumo := coalesce(
    nullif(v_linha ->> 'titulo', ''), nullif(v_linha ->> 'nome', ''), nullif(v_linha ->> 'rotulo', ''),
    nullif(v_linha ->> 'referencia', ''), nullif(v_linha ->> 'pergunta', ''), nullif(v_linha ->> 'modulo', ''),
    (select i.nome from public.integrantes i where i.id::text = v_linha ->> 'integrante_id'),
    ''
  );

  insert into public.auditoria (lote, quem, quem_nome, tabela, registro_id, acao, resumo, antes, depois)
  values (
    pg_current_xact_id()::text::bigint, v_quem,
    coalesce((select p.nome from public.perfis p where p.id = v_quem), ''),
    tg_table_name, coalesce(v_linha ->> 'id', ''),
    case tg_op when 'INSERT' then 'criou' when 'UPDATE' then 'alterou' else 'excluiu' end,
    left(v_resumo, 160), v_antes, v_depois
  );

  -- O histórico guarda seis meses.
  if random() < 0.005 then
    delete from public.auditoria where quando < now() - interval '180 days';
  end if;
  return null;
end $$;

create function private.guardar_pagina() returns trigger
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
  elsif new.slug in ('painel', 'entrar', 'api', 'midia', 'fontes', 'agenda', '404', '500') then
    raise exception 'Este endereço já é usado pelo site. Escolha outro.';
  end if;
  return new;
end $$;
create trigger guardar_pagina before insert or update or delete on public.paginas
  for each row execute function private.guardar_pagina();

create function private.guardar_menu() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.pai_id is not null and (
    exists (select 1 from public.menu_itens m where m.id = new.pai_id and m.pai_id is not null)
    or exists (select 1 from public.menu_itens m where m.pai_id = new.id)
  ) then
    raise exception 'O menu tem só dois níveis: um item dentro de outro.';
  end if;
  return new;
end $$;
create trigger guardar_menu before insert or update of pai_id on public.menu_itens
  for each row execute function private.guardar_menu();

create function private.guardar_testemunho() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.situacao = 'publicado' and new.publicado_em is null then
    new.publicado_em := now();
  end if;
  return new;
end $$;
create trigger guardar_testemunho before insert or update on public.testemunhos
  for each row execute function private.guardar_testemunho();

do $$
declare t text;
begin
  -- Tudo o que aparece no site avisa quando muda.
  foreach t in array array['configuracoes', 'paginas', 'menu_itens', 'versiculos', 'midias', 'congregacoes', 'integrantes',
    'departamentos', 'departamento_equipe', 'eventos', 'albuns', 'album_fotos', 'videos', 'testemunhos', 'ideias', 'avisos',
    'estudos', 'quiz_perguntas'] loop
    execute format('create trigger mudou after insert or update or delete or truncate on public.%I for each statement execute function private.mudou()', t);
  end loop;

  foreach t in array array['configuracoes', 'paginas', 'menu_itens', 'versiculos', 'midias', 'congregacoes', 'integrantes',
    'departamentos', 'departamento_equipe', 'eventos', 'albuns', 'album_fotos', 'videos', 'testemunhos', 'ideias', 'avisos',
    'estudos', 'quiz_perguntas', 'perfis', 'permissoes', 'solicitacoes_acesso', 'mensagens', 'escalas', 'escala_itens',
    'grupos', 'grupo_posts', 'materiais'] loop
    execute format('create trigger tocar before update on public.%I for each row execute function private.tocar()', t);
  end loop;

  -- Mensagens, presenças e conversas dos grupos ficam de fora do histórico: são da pessoa, não do site.
  foreach t in array array['configuracoes', 'paginas', 'menu_itens', 'versiculos', 'midias', 'congregacoes', 'integrantes',
    'departamentos', 'departamento_equipe', 'eventos', 'albuns', 'album_fotos', 'videos', 'testemunhos', 'ideias', 'avisos',
    'estudos', 'quiz_perguntas', 'perfis', 'permissoes', 'escalas', 'escala_itens', 'grupos', 'materiais'] loop
    execute format('create trigger auditar after insert or update or delete on public.%I for each row execute function private.auditar()', t);
  end loop;
end $$;

-- Um índice para cada ligação entre tabelas.
do $$
declare r record;
begin
  for r in
    select c.conrelid::regclass as tabela, t.relname, a.attname
    from pg_constraint c
    join pg_class t on t.oid = c.conrelid
    join pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
    where c.contype = 'f' and c.connamespace = 'public'::regnamespace and array_length(c.conkey, 1) = 1
      and not exists (select 1 from pg_index i where i.indrelid = c.conrelid and i.indkey[0] = c.conkey[1])
  loop
    execute format('create index %I on %s (%I)', 'idx_' || r.relname || '_' || r.attname, r.tabela, r.attname);
  end loop;
end $$;
