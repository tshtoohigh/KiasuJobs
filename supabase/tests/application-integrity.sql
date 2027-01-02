-- Disposable CI only. Apply legacy fixture then v3 twice before running this.
\set ON_ERROR_STOP on
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub','f1111111-1111-1111-1111-111111111111',true);
do $$
declare
  first_submission public.applications;
  retry_submission public.applications;
  bookmark public.saved_external_jobs;
begin
  if exists (select 1 from public.applications where job_id = 'f4444444-4444-4444-4444-444444444444') then
    raise exception 'Legacy external application still exists';
  end if;
  if not exists (select 1 from public.saved_external_job_details where job_id='f4444444-4444-4444-4444-444444444444' and self_reported_applied_at is null) then
    raise exception 'Legacy save not migrated accurately';
  end if;

  begin
    perform public.apply_to_job('f5555555-5555-5555-5555-555555555555');
    raise exception 'External application accepted';
  exception when invalid_parameter_value then null; end;

  begin
    insert into public.applications(job_id,seeker_id,status) values
      ('f6666666-6666-6666-6666-666666666666','f1111111-1111-1111-1111-111111111111','hired');
    raise exception 'Direct application write accepted';
  exception when insufficient_privilege then null; end;

  bookmark := public.save_external_job('f5555555-5555-5555-5555-555555555555');
  if bookmark.self_reported_applied_at is not null then raise exception 'Save marked applied'; end if;
  bookmark := public.set_external_application_reported('f5555555-5555-5555-5555-555555555555', true);
  if bookmark.self_reported_applied_at is null then raise exception 'Self-report not recorded'; end if;
  bookmark := public.save_external_job('f5555555-5555-5555-5555-555555555555');
  if bookmark.self_reported_applied_at is null then raise exception 'Retry erased self-report'; end if;
  if exists (select 1 from public.applications where job_id='f5555555-5555-5555-5555-555555555555') then
    raise exception 'Bookmark created employer application';
  end if;

  first_submission := public.apply_to_job('f6666666-6666-6666-6666-666666666666','First note');
  retry_submission := public.apply_to_job('f6666666-6666-6666-6666-666666666666','Changed note');
  if first_submission.id is distinct from retry_submission.id or retry_submission.cover_note <> 'First note'
    or retry_submission.resume_path_snapshot <> 'f1111111-1111-1111-1111-111111111111/version-one.pdf'
    or retry_submission.updated_at is distinct from first_submission.updated_at then
    raise exception 'Internal application retry changed original submission';
  end if;
end;
$$;

-- Close the job as its employer and update only the workflow status.
select set_config('request.jwt.claim.sub','f3333333-3333-3333-3333-333333333333',true);
update public.applications set status='viewed' where job_id='f6666666-6666-6666-6666-666666666666';
update public.job_postings set status='closed' where id='f6666666-6666-6666-6666-666666666666';

-- An unrelated seeker cannot read others' history, or apply to closed jobs.
select set_config('request.jwt.claim.sub','f2222222-2222-2222-2222-222222222222',true);
do $$
begin
  if exists (select 1 from public.saved_external_job_details)
     or exists (select 1 from public.seeker_application_details)
     or exists (select 1 from public.job_postings where id='f6666666-6666-6666-6666-666666666666') then
    raise exception 'Unrelated account can read private history';
  end if;
  begin
    perform public.apply_to_job('f6666666-6666-6666-6666-666666666666');
    raise exception 'Closed job accepted a new application';
  exception when invalid_parameter_value then null; end;
  begin
    perform public.set_external_application_reported('f5555555-5555-5555-5555-555555555555',false);
    raise exception 'Changed another users saved record';
  exception when invalid_parameter_value then null; end;
end;
$$;

select set_config('request.jwt.claim.sub','f1111111-1111-1111-1111-111111111111',true);
do $$
declare result public.applications;
begin
  if not exists (select 1 from public.seeker_application_details where job_id='f6666666-6666-6666-6666-666666666666' and job_status='closed' and status='viewed') then
    raise exception 'Closed job missing from original applicant history';
  end if;
  result := public.apply_to_job('f6666666-6666-6666-6666-666666666666');
  if result.status <> 'viewed' then raise exception 'Retry changed employer status'; end if;
end;
$$;
rollback;
