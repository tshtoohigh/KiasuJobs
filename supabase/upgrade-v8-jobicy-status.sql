-- Record confirmed Jobicy availability without granting publication rights.
begin;
alter table public.job_postings
  add column if not exists external_status_checked_at timestamptz,
  add column if not exists external_provider_status text
    check (external_provider_status in ('active', 'closed', 'unknown'));

-- Only the server-side service role can record provider status. This function
-- intentionally bypasses the v6 automated-import review guard for one narrow
-- operation: close confirmed expired jobs, or hide unknown jobs as drafts.
-- An active result never publishes or reopens a listing.
create or replace function public.record_jobicy_statuses(p_statuses jsonb)
returns integer
language plpgsql security definer
set search_path = ''
as $$
declare
  affected integer;
begin
  if p_statuses is null or jsonb_typeof(p_statuses) <> 'array' then
    raise exception 'Expected status array';
  end if;
  if jsonb_array_length(p_statuses) not between 1 and 100 then
    raise exception 'Expected 1 to 100 statuses';
  end if;
  if exists (
    select 1 from jsonb_array_elements(p_statuses) as item
    where jsonb_typeof(item) <> 'object'
       or coalesce(item->>'id','') !~ '^[1-9][0-9]*$'
       or coalesce(item->>'status','') not in ('active','closed','unknown')
  ) or (select count(distinct item->>'id') from jsonb_array_elements(p_statuses) as item) <> jsonb_array_length(p_statuses) then
    raise exception 'Invalid or duplicate status record';
  end if;

  update public.job_postings j
  set external_status_checked_at = now(),
      external_provider_status = item->>'status',
      status = case
        when item->>'status' = 'closed' then 'closed'::public.job_status
        when item->>'status' = 'unknown' then 'draft'::public.job_status
        else j.status
      end
  from jsonb_array_elements(p_statuses) as item
  where j.source = 'jobicy'
    and j.employer_id is null
    and j.external_id = item->>'id'
    and j.status in ('draft', 'published');
  get diagnostics affected = row_count;
  return affected;
end;
$$;
revoke all on function public.record_jobicy_statuses(jsonb) from public, anon, authenticated;
grant execute on function public.record_jobicy_statuses(jsonb) to service_role;
commit;
