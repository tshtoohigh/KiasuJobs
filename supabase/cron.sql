-- Phase 3.7 — install only after the Edge Function and v6/v7/v8 are deployed.
-- Create two secrets in Supabase Vault first:
-- kiasujobs_project_url = https://<project-ref>.supabase.co
-- kiasujobs_ingest_secret = exact existing INGEST_SECRET value (at least 32 chars).
-- No secret values are stored in this file, cron commands, or HTTP request headers.
-- Existing schedules are replaced transactionally after validation.
begin;
create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;
create extension if not exists pgcrypto with schema extensions;

do $$
begin
  if (select count(*) from vault.decrypted_secrets where name='kiasujobs_project_url'
      and decrypted_secret ~ '^https://[a-z0-9]+[.]supabase[.]co$') <> 1
    or (select count(*) from vault.decrypted_secrets where name='kiasujobs_ingest_secret'
      and length(decrypted_secret) >= 32) <> 1 then
    raise exception 'Set both KiasuJobs Vault secrets before installing the schedule';
  end if;
  if public.external_import_review_ready() is distinct from true
      or to_regprocedure('public.record_jobicy_statuses(jsonb)') is null then
    raise exception 'Apply v6, v7 and v8 migrations first';
  end if;
end $$;

create or replace function public.schedule_kiasujobs_ingest(p_source text, p_action text, p_dry_run boolean default false)
returns bigint
language plpgsql security invoker set search_path = ''
as $$
declare
  project_url text;
  secret_value text;
  request_ts text := floor(extract(epoch from clock_timestamp()))::bigint::text;
  payload jsonb;
  signature text;
begin
  if p_source is null or p_action is null or p_dry_run is null or not (
    (p_source = 'jobicy' and p_action in ('import','check-status'))
    or (p_source in ('smartrecruiters','lever','greenhouse') and p_action = 'import')
  ) then raise exception 'Unsupported scheduled source or action'; end if;
  select decrypted_secret into strict project_url from vault.decrypted_secrets where name='kiasujobs_project_url';
  select decrypted_secret into strict secret_value from vault.decrypted_secrets where name='kiasujobs_ingest_secret';
  if project_url !~ '^https://[a-z0-9]+[.]supabase[.]co$' or length(secret_value) < 32 then
    raise exception 'Invalid scheduler configuration';
  end if;
  payload := jsonb_build_object('source',p_source,'action',p_action,'dryRun',p_dry_run);
  signature := encode(extensions.hmac(
    convert_to(request_ts || '.' || p_source || '.' || p_action || '.' || p_dry_run::text,'UTF8'),
    convert_to(secret_value,'UTF8'),'sha256'),'hex');
  return net.http_post(
    url := project_url || '/functions/v1/ingest-jobs',
    headers := jsonb_build_object('Content-Type','application/json',
      'x-ingest-timestamp',request_ts,'x-ingest-signature',signature),
    body := payload,
    timeout_milliseconds := 55000
  );
end $$;
revoke all on function public.schedule_kiasujobs_ingest(text,text,boolean) from public, anon, authenticated, service_role;

-- Remove legacy schedule (which stored the raw secret in cron.command).
do $$ begin
  if exists(select 1 from cron.job where jobname='kiasujobs-ingest') then
    perform cron.unschedule('kiasujobs-ingest');
  end if;
end $$;
select cron.schedule('kiasujobs-jobicy-import','7 */6 * * *',
  $$select public.schedule_kiasujobs_ingest('jobicy','import',false);$$);
select cron.schedule('kiasujobs-jobicy-status','37 */6 * * *',
  $$select public.schedule_kiasujobs_ingest('jobicy','check-status',false);$$);
commit;

-- Optional, ONLY after employer/provider permission, source configuration and a successful dry run:
-- select cron.schedule('kiasujobs-smartrecruiters-import','17 */6 * * *',
--   $$select public.schedule_kiasujobs_ingest('smartrecruiters','import',false);$$);

-- After v11, run the separate freshness schedule (supabase/cron-freshness.sql).
-- Optional additional authorised employer feeds (preview BEFORE enabling):
-- select cron.schedule('kiasujobs-lever-import','19 */6 * * *',
--   $$select public.schedule_kiasujobs_ingest('lever','import',false);$$);
-- select cron.schedule('kiasujobs-greenhouse-import','23 */6 * * *',
--   $$select public.schedule_kiasujobs_ingest('greenhouse','import',false);$$);

-- Inspect schedules:
-- select jobid, jobname, schedule, active from cron.job where jobname like 'kiasujobs-%';
-- The cron run proves the HTTP request was queued, not that the importer succeeded:
-- select j.jobname, r.status, r.start_time, r.return_message
-- from cron.job_run_details r join cron.job j on j.jobid=r.jobid
-- where j.jobname like 'kiasujobs-%' order by r.start_time desc limit 10;
-- Preview first and compare request ID to the response once it appears:
-- select public.schedule_kiasujobs_ingest('jobicy','import',true) as request_id;
-- select id, status_code, timed_out, error_msg, content from net._http_response
-- order by created desc limit 10;
-- To stop a schedule:
-- select cron.unschedule('kiasujobs-jobicy-import');
-- select cron.unschedule('kiasujobs-jobicy-status');
