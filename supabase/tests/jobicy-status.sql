\set ON_ERROR_STOP on
begin;
insert into public.job_postings (id,source,external_id,external_url,title,description,job_type,status)
values
 ('f8888888-8888-8888-8888-888888888881','jobicy','900000001','https://jobicy.com/jobs/test-a','Example active','Test','remote','draft'),
 ('f8888888-8888-8888-8888-888888888882','jobicy','900000002','https://jobicy.com/jobs/test-b','Example closed','Test','remote','published'),
 ('f8888888-8888-8888-8888-888888888883','jobicy','900000003','https://jobicy.com/jobs/test-c','Example unknown','Test','remote','published'),
 ('f8888888-8888-8888-8888-888888888884','jobicy','900000004','https://jobicy.com/jobs/test-d','Example active published','Test','remote','published'),
 ('f8888888-8888-8888-8888-888888888885','jobicy','900000005','https://jobicy.com/jobs/test-e','Example closed preserved','Test','remote','closed'),
 ('f8888888-8888-8888-8888-888888888886','remotive','900000002','https://example.invalid/test','Other source','Test','remote','published');
do $$ begin
  if has_function_privilege('authenticated','public.record_jobicy_statuses(jsonb)','EXECUTE') or
     has_function_privilege('anon','public.record_jobicy_statuses(jsonb)','EXECUTE') then
    raise exception 'Status RPC exposed to users';
  end if;
end $$;
set local role service_role;
do $$ begin
  if public.record_jobicy_statuses('[{"id":"900000001","status":"active"},{"id":"900000002","status":"closed"},{"id":"900000003","status":"unknown"},{"id":"900000004","status":"active"},{"id":"900000005","status":"active"}]'::jsonb) <> 4 then
    raise exception 'Unexpected status update count';
  end if;
  if exists (select 1 from public.job_postings where source='jobicy' and (
    (external_id='900000001' and (status<>'draft' or external_provider_status is distinct from 'active')) or
    (external_id='900000002' and (status<>'closed' or external_provider_status is distinct from 'closed')) or
    (external_id='900000003' and (status<>'draft' or external_provider_status is distinct from 'unknown')) or
    (external_id='900000004' and (status<>'published' or external_provider_status is distinct from 'active')) or
    (external_id='900000005' and status<>'closed')
  )) then raise exception 'Invalid status transition'; end if;
  if (select status from public.job_postings where source='remotive' and external_id='900000002') <> 'published' then raise exception 'Other source changed'; end if;
  begin
    perform public.record_jobicy_statuses('[{"id":"900000004","status":"closed"},{"id":"900000004","status":"active"}]'::jsonb);
    raise exception 'Duplicate input accepted' using errcode='XX000';
  exception when raise_exception then
    null; -- validation deliberately rejects duplicate IDs before any update
  end;
  if (select status from public.job_postings where source='jobicy' and external_id='900000004') <> 'published' then raise exception 'Malformed request changed row'; end if;
end $$;
rollback;
