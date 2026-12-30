-- Saúde do banco: quanto espaço o Supabase está usando, quanto cresce e se alguma tabela ficou aberta sem regra de acesso.
-- O próprio banco se mede todo dia (pg_cron), mesmo com o painel fechado. Só administradores veem.

create extension if not exists pg_cron;

create schema db_health;
revoke all on schema db_health from public, anon, authenticated;

create table db_health.measurements (
  measurement_date date primary key,
  collected_at timestamptz not null default now(),
  db_size_bytes bigint not null,
  tables_bytes bigint not null,
  storage_bytes bigint not null,
  storage_files int not null,
  top_tables jsonb not null,
  security_findings jsonb not null
);
comment on table db_health.measurements is 'Uma medição por dia de Brasília. Medir de novo no mesmo dia atualiza a do dia. Guarda 30 dias.';

create table db_health.run_log (
  id bigint generated always as identity primary key,
  started_at timestamptz not null,
  finished_at timestamptz not null,
  origin text not null check (origin in ('scheduled', 'manual')),
  status text not null check (status in ('success', 'error')),
  error_code text,
  error_message text
);
create index on db_health.run_log (started_at);
comment on table db_health.run_log is 'Uma linha por tentativa de medir, com o erro quando houver. Guarda 30 dias.';

-- ---------------------------------------------------------------- medir

create function db_health.measure() returns jsonb
language sql stable security definer set search_path = '' as $$
  with tabelas as (
    -- Em tabela pequena a contagem de linhas pode ainda estar zerada: vale a maior das duas estimativas que o Postgres guarda.
    select n.nspname as schema, c.relname as name, pg_total_relation_size(c.oid) as total_bytes,
      greatest(coalesce(s.n_live_tup, 0), greatest(c.reltuples, 0)::bigint) as row_estimate
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    left join pg_stat_user_tables s on s.relid = c.oid
    where c.relkind in ('r', 'm') and n.nspname <> 'information_schema' and n.nspname !~ '^pg_'
  ), abertas as (
    -- Só o esquema public chega à internet pela API do Supabase. Se um dia outro for exposto, ele entra aqui e em exposedSchemasChecked.
    select n.nspname as schema, c.relname as name,
      case when has_table_privilege('anon', c.oid, 'select, insert, update, delete') then 'anon' when has_table_privilege('authenticated', c.oid, 'select, insert, update, delete') then 'authenticated' end as open_to
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and case
      when c.relkind in ('r', 'p') then not c.relrowsecurity
      when c.relkind = 'v' then not coalesce(c.reloptions && array['security_invoker=true', 'security_invoker=on'], false)
      else c.relkind in ('m', 'f') end
  )
  select jsonb_build_object(
    'dbSizeBytes', pg_database_size(current_database()),
    'tablesBytes', (select coalesce(sum(t.total_bytes), 0) from tabelas t),
    'storageBytes', (select coalesce(sum((o.metadata ->> 'size')::bigint), 0) from storage.objects o),
    'storageFiles', (select count(*) from storage.objects o where o.metadata is not null),
    'topTables', (select coalesce(jsonb_agg(x order by x.total_bytes desc, x.schema, x.name), '[]') from (select * from tabelas t order by t.total_bytes desc, t.schema, t.name limit 8) x),
    'securityFindings', (select coalesce(jsonb_agg(jsonb_build_object('schema', a.schema, 'name', a.name, 'openTo', a.open_to) order by a.name), '[]') from abertas a where a.open_to is not null)
  )
$$;
comment on function db_health.measure() is 'Só lê: tamanho do banco e dos arquivos, as maiores tabelas e o que está aberto na API sem regra de acesso (RLS).';

create function db_health.cleanup() returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from db_health.measurements where measurement_date < (now() at time zone 'America/Sao_Paulo')::date - 30;
  delete from db_health.run_log where started_at < now() - interval '30 days';
  -- O agendador guarda para sempre o registro de cada execução. Aqui ficam só os últimos 30 dias.
  delete from cron.job_run_details where start_time < now() - interval '30 days';
end $$;

create function db_health.collect(p_origin text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_inicio timestamptz := clock_timestamp();
  v_dia date := (now() at time zone 'America/Sao_Paulo')::date;
  v_codigo text;
  v_erro text;
  m jsonb;
begin
  if not pg_try_advisory_xact_lock(hashtext('db_health_collect')) then
    return jsonb_build_object('ok', false, 'alreadyRunning', true);
  end if;

  -- Uma falha é desfeita, fica registrada e volta como resposta. Nunca derruba quem chamou.
  begin
    m := db_health.measure();
    insert into db_health.measurements (measurement_date, db_size_bytes, tables_bytes, storage_bytes, storage_files, top_tables, security_findings)
    values (v_dia, (m ->> 'dbSizeBytes')::bigint, (m ->> 'tablesBytes')::bigint, (m ->> 'storageBytes')::bigint, (m ->> 'storageFiles')::int, m -> 'topTables', m -> 'securityFindings')
    on conflict (measurement_date) do update set collected_at = now(), db_size_bytes = excluded.db_size_bytes, tables_bytes = excluded.tables_bytes,
      storage_bytes = excluded.storage_bytes, storage_files = excluded.storage_files, top_tables = excluded.top_tables, security_findings = excluded.security_findings;
  exception when others then
    v_codigo := sqlstate;
    v_erro := sqlerrm;
  end;

  insert into db_health.run_log (started_at, finished_at, origin, status, error_code, error_message)
  values (v_inicio, clock_timestamp(), p_origin, case when v_erro is null then 'success' else 'error' end, v_codigo, v_erro);

  begin
    perform db_health.cleanup();
  exception when others then
    null; -- Não limpar hoje não estraga a medição: a de amanhã tenta de novo.
  end;

  return jsonb_build_object('ok', v_erro is null, 'errorMessage', v_erro);
end $$;
comment on function db_health.collect(text) is 'Mede, guarda e registra a tentativa. O agendador e o botão "Medir agora" chamam a mesma função.';

-- ---------------------------------------------------------------- horários

-- Cada horário é um agendamento com o nome db_health_collect_HHMM, na hora de Brasília. A lista de horários é a própria lista de agendamentos.
create function db_health.job_name(p_hour smallint, p_minute smallint) returns text
language sql immutable set search_path = '' as $$
  select format('db_health_collect_%s%s', lpad(p_hour::text, 2, '0'), lpad(p_minute::text, 2, '0'))
$$;

create function db_health.add_job(p_hour smallint, p_minute smallint) returns void
language sql security definer set search_path = '' as $$
  -- O agendador trabalha no horário universal. Brasília está sempre 3 horas atrás, sem horário de verão desde 2019.
  select cron.schedule(db_health.job_name(p_hour, p_minute), format('%s %s * * *', p_minute, (p_hour + 3) % 24), 'select db_health.collect(''scheduled'')')
$$;

create function db_health.schedules() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'hour', substr(j.jobname, 19, 2)::int, 'minute', substr(j.jobname, 21, 2)::int, 'active', j.active, 'lastRunStatus', d.status, 'lastRunAt', d.start_time
  ) order by j.jobname), '[]')
  from cron.job j
  left join lateral (select r.status, r.start_time from cron.job_run_details r where r.jobid = j.jobid order by r.runid desc limit 1) d on true
  where j.jobname ~ '^db_health_collect_\d{4}$'
$$;

-- ---------------------------------------------------------------- o que a tela chama

create function private.exigir_admin() returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.eh_admin() then
    raise exception 'Só administradores têm acesso a isto.' using errcode = '42501';
  end if;
end $$;

create function public.db_health_run_now() returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  perform private.exigir_admin();
  return db_health.collect('manual');
end $$;

create function public.db_health_add_schedule(p_hour smallint, p_minute smallint) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  perform private.exigir_admin();
  if p_hour is null or p_minute is null or p_hour not between 0 and 23 or p_minute not between 0 and 59 then
    raise exception 'Escolha um horário entre 00:00 e 23:59.';
  end if;
  if not exists (select 1 from cron.job j where j.jobname = db_health.job_name(p_hour, p_minute)) then
    if jsonb_array_length(db_health.schedules()) >= 12 then
      raise exception 'O máximo é de 12 horários por dia. Tire um antes de colocar outro.';
    end if;
    perform db_health.add_job(p_hour, p_minute);
  end if;
  return db_health.schedules();
end $$;

create function public.db_health_remove_schedule(p_hour smallint, p_minute smallint) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  perform private.exigir_admin();
  if exists (select 1 from cron.job j where j.jobname = db_health.job_name(p_hour, p_minute)) then
    if jsonb_array_length(db_health.schedules()) <= 1 then
      raise exception 'Fica sempre pelo menos um horário. Coloque outro antes de tirar este.';
    end if;
    perform cron.unschedule(db_health.job_name(p_hour, p_minute));
  end if;
  return db_health.schedules();
end $$;

create function public.db_health_get_report() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  m db_health.measurements;
begin
  perform private.exigir_admin();
  select * into m from db_health.measurements x order by x.measurement_date desc limit 1;
  return jsonb_build_object(
    'latest', case when m.measurement_date is not null then jsonb_build_object(
      'measurementDate', m.measurement_date, 'collectedAt', m.collected_at, 'dbSizeBytes', m.db_size_bytes, 'tablesBytes', m.tables_bytes,
      'storageBytes', m.storage_bytes, 'storageFiles', m.storage_files, 'topTables', m.top_tables, 'securityFindings', m.security_findings) end,
    -- Só compara com medições de verdade. Sem a medição daquele dia, a tela diz que ainda falta histórico.
    'growth24h', (select jsonb_build_object('deltaBytes', m.db_size_bytes - x.db_size_bytes, 'compareDate', x.measurement_date) from db_health.measurements x where x.measurement_date = m.measurement_date - 1),
    'growth7d', (select jsonb_build_object('deltaBytes', m.db_size_bytes - x.db_size_bytes, 'compareDate', x.measurement_date) from db_health.measurements x where x.measurement_date = m.measurement_date - 7),
    'history', (select coalesce(jsonb_agg(jsonb_build_object('date', x.measurement_date, 'dbSizeBytes', x.db_size_bytes) order by x.measurement_date), '[]') from db_health.measurements x),
    'lastSuccess', (select max(r.finished_at) from db_health.run_log r where r.status = 'success'),
    'lastAttempt', (select jsonb_build_object('startedAt', r.started_at, 'origin', r.origin, 'status', r.status) from db_health.run_log r order by r.started_at desc limit 1),
    'errors', (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'startedAt', x.started_at, 'origin', x.origin, 'code', x.error_code, 'message', x.error_message) order by x.started_at desc), '[]')
               from (select * from db_health.run_log r where r.status = 'error' order by r.started_at desc limit 30) x),
    'schedules', db_health.schedules(),
    'exposedSchemasChecked', jsonb_build_array('public')
  );
end $$;
comment on function public.db_health_get_report() is 'Tudo o que a tela Saúde do banco mostra, numa chamada só.';

grant execute on function public.db_health_get_report(), public.db_health_run_now(), public.db_health_add_schedule(smallint, smallint), public.db_health_remove_schedule(smallint, smallint) to authenticated, service_role;

-- ---------------------------------------------------------------- começo

select db_health.add_job(3::smallint, 0::smallint);
select db_health.collect('manual');
