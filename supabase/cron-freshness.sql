-- Run AFTER upgrade-v11-job-freshness.sql in the owner's SQL Editor.
-- Does not send HTTP or require secrets. Re-running updates the same schedule.
begin;
do $$ begin
  if to_regprocedure('public.sweep_stale_external_jobs()') is null then
    raise exception 'Apply upgrade-v11-job-freshness.sql first';
  end if;
end $$;
select cron.schedule('kiasujobs-freshness-sweep','47 * * * *',
  $$select public.sweep_stale_external_jobs();$$);
commit;
