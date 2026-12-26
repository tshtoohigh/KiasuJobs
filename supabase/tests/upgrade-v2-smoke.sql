-- Run AFTER schema.sql and upgrade-v2.sql (twice) on a disposable Supabase
-- staging database. Test fixtures and modifications are always rolled back.
\set ON_ERROR_STOP on
begin;

-- Create a test employer (no login credentials) and ensure the ordinary
-- owner-made listings still allow NULL external IDs.
insert into auth.users (id, email, raw_user_meta_data)
values ('eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee', 'smoke@example.invalid', '{"role":"employer"}');
insert into public.job_postings (employer_id, title, description, job_type)
values
  ('eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee', 'First direct role', 'Test', 'onsite'),
  ('eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee', 'Second direct role', 'Test', 'onsite');

-- Real Postgres ON CONFLICT inference, including duplicate update.
insert into public.job_postings
  (source, external_id, external_url, title, description, job_type, status)
values ('smoke-test', 'duplicate-id', 'https://example.com/jobs/1',
        'Test role', 'Test listing', 'onsite', 'draft')
on conflict (source, external_id) do update set title = excluded.title;

insert into public.job_postings
  (source, external_id, external_url, title, description, job_type, status)
values ('smoke-test', 'duplicate-id', 'https://example.com/jobs/1',
        'Updated test role', 'Test listing', 'onsite', 'draft')
on conflict (source, external_id) do update set title = excluded.title;

do $$
declare
  matching_rows integer;
  matching_title text;
  result_columns text[];
begin
  select count(*), max(title) into matching_rows, matching_title
  from public.job_postings where source = 'smoke-test' and external_id = 'duplicate-id';
  if matching_rows <> 1 or matching_title <> 'Updated test role' then
    raise exception 'Provider upsert did not update the same listing';
  end if;

  select array_agg(column_name::text order by ordinal_position)
    into result_columns
    from information_schema.columns
    where table_schema = 'public' and table_name = 'seeker_application_details';
  if result_columns[19:24] is distinct from array['company_name','company_logo_path','source','external_url','is_external','company_logo_url']
     or array_length(result_columns, 1) is distinct from 24 then
    raise exception 'Unexpected application detail columns: %', result_columns;
  end if;

  if not has_function_privilege('authenticated', 'public.get_job_feed(integer,uuid[])', 'EXECUTE')
     or has_function_privilege('anon', 'public.get_job_feed(integer,uuid[])', 'EXECUTE') then
    raise exception 'Incorrect job-feed execution privileges';
  end if;

  if not has_function_privilege('service_role', 'public.close_stale_external_jobs()', 'EXECUTE')
     or has_function_privilege('authenticated', 'public.close_stale_external_jobs()', 'EXECUTE') then
    raise exception 'Incorrect cleanup execution privileges';
  end if;

  if (select count(*) from public.job_postings
      where employer_id = 'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee') <> 2 then
    raise exception 'Direct employer jobs with null external IDs were not preserved';
  end if;

  begin
    update public.job_postings set source = 'smoke-test',
      external_id = 'spoofed', external_url = 'https://example.com/jobs/2'
    where employer_id = 'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee'
      and title = 'First direct role';
    raise exception 'Employer source impersonation was accepted';
  exception when check_violation then
    null;
  end;

  begin
    insert into public.job_postings
      (source, external_id, external_url, title, description, job_type)
    values ('smoke-test', 'bad-link', 'not-an-https-url', 'Invalid role', 'Test', 'onsite');
    raise exception 'Invalid source URL was accepted';
  exception when check_violation then
    null;
  end;
end;
$$;

-- Ensure the recreated RPC's query and newly appended columns resolve.
select id, source, is_external, match_score, matched_keywords
from public.get_job_feed(1, array[]::uuid[]);
select source, external_url, is_external, company_logo_url
from public.seeker_application_details limit 1;

rollback;
