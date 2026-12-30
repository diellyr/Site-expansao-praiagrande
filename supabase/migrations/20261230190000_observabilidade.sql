-- Observabilidade: quantas visitas o site recebe, de onde elas vêm e o que as pessoas procuram.
-- Sem cookies, sem endereço de internet (IP) e sem nada que diga quem é a pessoa: só um código aleatório por navegador e outro por visita.
-- Ninguém lê nem escreve direto nas tabelas. Entra por analytics_track, que confere tudo, e sai por analytics_summary, para quem tem a permissão.

create extension if not exists pg_cron;

create table private.analytics_sessions (
  id uuid primary key,
  visitor_id uuid not null,
  started_at timestamptz not null default now(),
  seen_at timestamptz not null default now(),
  visible_ms int not null default 0,
  events smallint not null default 0,
  screen_w smallint,
  device text not null,
  browser text not null,
  os text not null,
  tz text,
  referrer text,
  utm_source text
) with (fillfactor = 85);
create index on private.analytics_sessions (started_at);
create index on private.analytics_sessions (visitor_id, started_at);
comment on table private.analytics_sessions is 'Uma linha por visita ao site. visitor_id é um código aleatório guardado no navegador; não há nome, e-mail nem IP.';
comment on column private.analytics_sessions.seen_at is 'Último sinal da visita. É o que diz quem está no site agora.';
comment on column private.analytics_sessions.visible_ms is 'Tempo com o site à vista. Com a aba escondida, não conta.';

create table private.analytics_events (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  session_id uuid not null references private.analytics_sessions (id) on delete cascade,
  event text not null check (event in ('pageview', 'section', 'click', 'form_submit')),
  path text not null,
  target text
);
create index on private.analytics_events (created_at);
create index on private.analytics_events (session_id);
comment on table private.analytics_events is 'O que aconteceu em cada visita: página aberta, parte da página inicial alcançada, toque e formulário enviado (só o tipo, nunca o que foi escrito).';

-- ---------------------------------------------------------------- entrada

create function private.analytics_full() returns boolean
language sql stable security definer set search_path = '' as $$
  -- Os números de registro são seguidos: a diferença entre o último e o primeiro das últimas 24 horas é a quantidade, sem contar linha por linha.
  select coalesce(
    (select max(e.id) from private.analytics_events e)
    - (select e.id from private.analytics_events e where e.created_at > now() - interval '1 day' order by e.created_at limit 1) >= 50000, false)
$$;
comment on function private.analytics_full() is 'Mais de 50 mil registros em 24 horas é robô, não visita. A contagem para e volta sozinha, para nunca encher o banco do site.';

create function public.analytics_track(p jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  c_uuid constant text := '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$';
  v_visitante uuid;
  v_visita uuid;
  v_tempo int := 0;
  v_registros jsonb;
  v_quantos int;
begin
  -- Qualquer pessoa pode chamar esta função. O que não estiver certo é deixado de lado em silêncio: medir nunca atrapalha a visita.
  if jsonb_typeof(p) is distinct from 'object' or octet_length(p::text) > 8000 then return; end if;
  if coalesce(p ->> 'visitor', '') !~ c_uuid or coalesce(p ->> 'session', '') !~ c_uuid then return; end if;
  v_visitante := p ->> 'visitor';
  if p ->> 'visible_ms' ~ '^\d{1,8}$' then v_tempo := least((p ->> 'visible_ms')::int, 86400000); end if;

  select coalesce(jsonb_agg(x.e order by x.n), '[]') into v_registros
  from jsonb_array_elements(case when jsonb_typeof(p -> 'events') = 'array' then p -> 'events' else '[]' end) with ordinality x (e, n)
  where x.n <= 30 and coalesce(x.e ->> 'path', '') ~ '^/[^\s?#]{0,199}$'
    and (x.e ->> 'event' = 'pageview' or (x.e ->> 'event' in ('section', 'click', 'form_submit') and coalesce(x.e ->> 'target', '') ~ '^[a-z0-9-]{1,40}$'));
  v_quantos := jsonb_array_length(v_registros);

  if v_quantos > 0 and private.analytics_full() then return; end if;

  -- A visita só nasce quando uma página é aberta. O resto só vale para uma visita que já existe.
  if v_registros @? '$[*] ? (@.event == "pageview")' then
    insert into private.analytics_sessions as s (id, visitor_id, visible_ms, events, screen_w, device, browser, os, tz, referrer, utm_source)
    values (
      (p ->> 'session')::uuid, v_visitante, v_tempo, v_quantos,
      case when p ->> 'screen_w' ~ '^\d{1,5}$' then least((p ->> 'screen_w')::int, 10000) end,
      case when p ->> 'device' in ('mobile', 'tablet') then p ->> 'device' else 'desktop' end,
      case when p ->> 'browser' ~ '^[A-Za-z ]{1,30}$' then p ->> 'browser' else 'Outro' end,
      case when p ->> 'os' ~ '^[A-Za-z ]{1,30}$' then p ->> 'os' else 'Outro' end,
      case when p ->> 'tz' ~ '^[A-Za-z0-9_+/-]{1,60}$' then p ->> 'tz' end,
      case when lower(p ->> 'referrer') ~ '^[a-z0-9.-]{1,120}$' then lower(p ->> 'referrer') end,
      case when lower(p ->> 'utm_source') ~ '^[a-z0-9à-öø-ÿ ._-]{1,60}$' then lower(p ->> 'utm_source') end
    )
    on conflict (id) do update
      set seen_at = now(), visible_ms = greatest(s.visible_ms, excluded.visible_ms), events = s.events + excluded.events
      where s.visitor_id = excluded.visitor_id and s.events + excluded.events <= 400
    returning s.id into v_visita;
  else
    update private.analytics_sessions s
       set seen_at = now(), visible_ms = greatest(s.visible_ms, v_tempo), events = s.events + v_quantos
     where s.id = (p ->> 'session')::uuid and s.visitor_id = v_visitante and s.events + v_quantos <= 400 and s.started_at > now() - interval '2 days'
    returning s.id into v_visita;
  end if;
  if v_visita is null then return; end if;

  insert into private.analytics_events (session_id, event, path, target)
  select v_visita, x.e ->> 'event', x.e ->> 'path', case when x.e ->> 'event' <> 'pageview' then x.e ->> 'target' end
  from jsonb_array_elements(v_registros) with ordinality x (e, n) order by x.n;
end $$;
comment on function public.analytics_track(jsonb) is 'Porta de entrada das visitas. O script do site chama a cada página aberta e a cada minuto com o site à vista.';

-- ---------------------------------------------------------------- saída

create function private.analytics_kpis(p_from timestamptz, p_to timestamptz) returns jsonb
language sql stable security definer set search_path = '' as $$
  with ev as (
    select e.session_id, e.event, e.target from private.analytics_events e where e.created_at >= p_from and e.created_at < p_to
  ), visitas as (
    select s.visitor_id, s.visible_ms,
      count(*) filter (where ev.event = 'pageview') as paginas,
      count(*) filter (where ev.event in ('click', 'form_submit')) as acoes,
      bool_or(ev.event = 'form_submit') as enviou
    from ev join private.analytics_sessions s on s.id = ev.session_id
    group by s.id
  )
  select jsonb_build_object(
    'pageviews', (select count(*) from ev where event = 'pageview'),
    'visitors', count(distinct visitor_id),
    'sessions', count(*),
    'avg_duration_s', round(avg(visible_ms) filter (where visible_ms > 0) / 1000.0),
    -- Saiu logo: abriu uma página só, não tocou em nada e ficou menos de 10 segundos.
    'bounce_rate', round(100.0 * count(*) filter (where paginas <= 1 and acoes = 0 and visible_ms < 10000) / nullif(count(*), 0), 1),
    'cta_clicks', (select count(*) from ev where event = 'click' and target = 'cta'),
    'form_submits', (select count(*) from ev where event = 'form_submit'),
    'conversion', round(100.0 * count(*) filter (where enviou) / nullif(count(*), 0), 1),
    'new_visitors', (select count(*) from (select distinct visitor_id from visitas) n
      where not exists (select 1 from private.analytics_sessions a where a.visitor_id = n.visitor_id and a.started_at < p_from))
  ) from visitas
$$;

create function public.analytics_summary(p_from timestamptz, p_to timestamptz) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  c_fuso constant text := 'America/Sao_Paulo';
  v_passo text := case when p_to - p_from <= interval '2 days' then 'hour' else 'day' end;
  -- Compara com os mesmos dias da semana e as mesmas horas do período anterior. Assim o dia de hoje, que ainda não acabou, não parece uma queda.
  v_salto interval := make_interval(days => ceil(extract(epoch from p_to - p_from) / 86400)::int);
begin
  if private.nivel('observabilidade') < 1 then
    raise exception 'O seu acesso não permite ver a observabilidade.' using errcode = '42501';
  end if;
  if p_from is null or p_to is null or p_from >= p_to or p_to - p_from > interval '400 days' then
    raise exception 'Escolha um período de até 400 dias.';
  end if;

  return (
    with ev as materialized (
      select e.id, e.created_at, e.session_id, e.event, e.path, e.target from private.analytics_events e where e.created_at >= p_from and e.created_at < p_to
    ), visitas as materialized (
      select s.* from private.analytics_sessions s where s.id in (select ev.session_id from ev)
    ), agora as (
      select s.id, s.device from private.analytics_sessions s where s.started_at > now() - interval '2 days' and s.seen_at > now() - interval '5 minutes'
    )
    select jsonb_build_object(
      'bucket', v_passo,
      'since', (select min(s.started_at) from private.analytics_sessions s),
      'full', private.analytics_full(),
      'prev_from', p_from - v_salto,
      'kpis', private.analytics_kpis(p_from, p_to),
      'prev', private.analytics_kpis(p_from - v_salto, p_to - v_salto),
      'timeline', (
        select coalesce(jsonb_agg(jsonb_build_object('t', to_char(g.t, 'YYYY-MM-DD"T"HH24:MI'), 'pageviews', coalesce(x.paginas, 0), 'visitors', coalesce(x.pessoas, 0)) order by g.t), '[]')
        from generate_series(date_trunc(v_passo, p_from at time zone c_fuso), date_trunc(v_passo, (p_to - interval '1 second') at time zone c_fuso), ('1 ' || v_passo)::interval) g (t)
        left join (
          select date_trunc(v_passo, ev.created_at at time zone c_fuso) as t, count(*) filter (where ev.event = 'pageview') as paginas, count(distinct v.visitor_id) as pessoas
          from ev join visitas v on v.id = ev.session_id group by 1
        ) x on x.t = g.t
      ),
      'heatmap', (
        select coalesce(jsonb_agg(jsonb_build_object('d', d, 'h', h, 'n', n) order by d, h), '[]')
        from (select extract(isodow from created_at at time zone c_fuso)::int as d, extract(hour from created_at at time zone c_fuso)::int as h, count(*) as n
              from ev where event = 'pageview' group by 1, 2) x
      ),
      'pages', (
        select coalesce(jsonb_agg(jsonb_build_object('k', k, 'n', n) order by n desc, k), '[]')
        from (select path as k, count(*) as n from ev where event = 'pageview' group by 1 order by 2 desc, 1 limit 12) x
      ),
      'home_sessions', (select count(distinct session_id) from ev where event = 'pageview' and path = '/'),
      'sections', (
        select coalesce(jsonb_agg(jsonb_build_object('k', k, 'n', n) order by n desc, k), '[]')
        from (select target as k, count(distinct session_id) as n from ev where event = 'section' group by 1 order by 2 desc limit 30) x
      ),
      'clicks', (
        select coalesce(jsonb_agg(jsonb_build_object('k', k, 'n', n) order by n desc, k), '[]')
        from (select target as k, count(*) as n from ev where event = 'click' group by 1 order by 2 desc, 1 limit 12) x
      ),
      'forms', (
        select coalesce(jsonb_agg(jsonb_build_object('k', k, 'n', n) order by n desc, k), '[]')
        from (select target as k, count(*) as n from ev where event = 'form_submit' group by 1 order by 2 desc, 1 limit 12) x
      ),
      'referrers', (
        select coalesce(jsonb_agg(jsonb_build_object('k', k, 'n', n) order by n desc, k), '[]')
        from (select coalesce(utm_source, referrer, 'direto') as k, count(*) as n from visitas group by 1 order by 2 desc, 1 limit 10) x
      ),
      'devices', (select coalesce(jsonb_agg(jsonb_build_object('k', k, 'n', n) order by n desc, k), '[]') from (select device as k, count(*) as n from visitas group by 1) x),
      'browsers', (select coalesce(jsonb_agg(jsonb_build_object('k', k, 'n', n) order by n desc, k), '[]') from (select browser as k, count(*) as n from visitas group by 1 order by 2 desc, 1 limit 8) x),
      'os', (select coalesce(jsonb_agg(jsonb_build_object('k', k, 'n', n) order by n desc, k), '[]') from (select os as k, count(*) as n from visitas group by 1 order by 2 desc, 1 limit 8) x),
      'screens', (
        select coalesce(jsonb_agg(jsonb_build_object('k', k, 'n', n) order by k), '[]')
        from (select width_bucket(screen_w, array[480, 768, 1024, 1440]) as k, count(*) as n from visitas where screen_w > 0 group by 1) x
      ),
      'regions', (
        select coalesce(jsonb_agg(jsonb_build_object('k', k, 'n', n) order by n desc, k), '[]')
        from (select coalesce(tz, '') as k, count(distinct visitor_id) as n from visitas group by 1 order by 2 desc, 1 limit 10) x
      ),
      'live', (select count(*) from agora),
      'live_devices', (select coalesce(jsonb_agg(jsonb_build_object('k', k, 'n', n) order by n desc, k), '[]') from (select device as k, count(*) as n from agora group by 1) x),
      'recent', (
        select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'at', x.created_at, 'event', x.event, 'path', x.path, 'target', x.target, 'device', s.device) order by x.id desc), '[]')
        from (select * from private.analytics_events e where e.event <> 'section' order by e.id desc limit 25) x join private.analytics_sessions s on s.id = x.session_id
      )
    )
  );
end $$;
comment on function public.analytics_summary(timestamptz, timestamptz) is 'Tudo o que a tela Observabilidade mostra, numa chamada só. Horas e dias no fuso de Brasília.';

-- ---------------------------------------------------------------- limpeza

create function private.analytics_cleanup() returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_antes timestamptz := now() - interval '13 months';
  v_teto timestamptz;
begin
  -- Guarda 13 meses, para dar para comparar com o ano anterior, e no máximo 600 mil registros (uns 100 MB).
  select e.created_at into v_teto from private.analytics_events e order by e.id desc offset 600000 limit 1;
  delete from private.analytics_sessions s where s.started_at < greatest(v_antes, v_teto);
end $$;

-- Todo dia às 3h17 de Brasília.
select cron.schedule('analytics-retencao', '17 6 * * *', 'select private.analytics_cleanup()');

-- ---------------------------------------------------------------- quem pode

grant execute on function public.analytics_track(jsonb) to anon, authenticated, service_role;
grant execute on function public.analytics_summary(timestamptz, timestamptz) to authenticated, service_role;

-- Começa fechado para todas as funções. O administrador, que sempre vê tudo, abre em Permissões para quem precisar.
insert into public.permissoes (papel, modulo, nivel) select f.id, 'observabilidade', 0 from private.papeis f where f.id <> 'admin';
