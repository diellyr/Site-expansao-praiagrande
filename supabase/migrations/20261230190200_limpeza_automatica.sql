-- Limpeza automática: o que é antigo se apaga sozinho, para o banco nunca encher.
-- Fica numa migração separada porque apagar pede a confirmação de quem administra. Sem ela tudo funciona, só não limpa.

-- ---------------------------------------------------------------- visitas ao site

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

-- ---------------------------------------------------------------- medições do banco

create function db_health.cleanup() returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from db_health.measurements where measurement_date < (now() at time zone 'America/Sao_Paulo')::date - 30;
  delete from db_health.run_log where started_at < now() - interval '30 days';
  -- O agendador guarda para sempre o registro de cada execução. Aqui ficam só os últimos 30 dias.
  delete from cron.job_run_details where start_time < now() - interval '30 days';
end $$;
