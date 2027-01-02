-- Admin moderation is a separate, operator-granted permission, not a signup role.
begin;
create table if not exists public.job_admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  granted_at timestamptz not null default now()
);
alter table public.job_admins enable row level security;
revoke all on public.job_admins from public, anon, authenticated;

create table if not exists public.job_moderation_log (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null,
  moderator_id uuid references auth.users(id) on delete set null,
  previous_status public.job_status not null,
  new_status public.job_status not null,
  reason text not null,
  created_at timestamptz not null default now()
);
alter table public.job_moderation_log enable row level security;
revoke all on public.job_moderation_log from public, anon, authenticated;

create or replace function public.is_job_admin()
returns boolean language sql stable security definer set search_path = ''
as $$ select exists(select 1 from public.job_admins where user_id = auth.uid()); $$;
revoke all on function public.is_job_admin() from public, anon, authenticated;
grant execute on function public.is_job_admin() to authenticated;

create or replace function public.admin_list_jobs(
  p_status public.job_status default 'draft', p_search text default '', p_offset integer default 0
)
returns table (
  id uuid, title text, description text, requirements text[], company_name text,
  employer_website text, location text, employment_type public.employment_type,
  job_type public.job_type, salary_min integer, salary_max integer, salary_currency text,
  source text, external_url text, external_provider_status text,
  external_status_checked_at timestamptz, status public.job_status, updated_at timestamptz
)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_job_admin() then
    raise exception 'Administrator access required' using errcode = '42501';
  end if;
  return query
    select j.id, j.title, j.description, j.requirements, coalesce(j.company_name,e.company_name),
      e.website, j.location, j.employment_type, j.job_type, j.salary_min, j.salary_max,
      j.salary_currency, j.source, j.external_url, j.external_provider_status,
      j.external_status_checked_at, j.status, j.updated_at
    from public.job_postings j left join public.employer_profiles e on e.user_id=j.employer_id
    where j.status=p_status and (
      coalesce(p_search,'')='' or
      position(lower(left(p_search,120)) in lower(concat_ws(' ',j.title,j.location,j.source,j.company_name,e.company_name)))>0
    )
    order by j.updated_at desc, j.id
    limit 51 offset greatest(coalesce(p_offset,0),0);
end $$;
revoke all on function public.admin_list_jobs(public.job_status,text,integer) from public, anon, authenticated;
grant execute on function public.admin_list_jobs(public.job_status,text,integer) to authenticated;

create or replace function public.admin_job_counts()
returns table (draft bigint, published bigint, closed bigint)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_job_admin() then
    raise exception 'Administrator access required' using errcode = '42501';
  end if;
  return query select count(*) filter(where j.status='draft'),
    count(*) filter(where j.status='published'), count(*) filter(where j.status='closed')
    from public.job_postings j;
end $$;
revoke all on function public.admin_job_counts() from public, anon, authenticated;
grant execute on function public.admin_job_counts() to authenticated;

create or replace function public.admin_moderate_job(
  p_job_id uuid, p_expected_updated_at timestamptz, p_action text,
  p_confirmed boolean default false, p_reason text default ''
)
returns public.job_status
language plpgsql security definer set search_path = '' as $$
declare
  job public.job_postings%rowtype;
  target public.job_status;
begin
  if not public.is_job_admin() then
    raise exception 'Administrator access required' using errcode = '42501';
  end if;
  select * into job from public.job_postings where id=p_job_id for update;
  if not found then raise exception 'Listing not found'; end if;
  if job.updated_at is distinct from p_expected_updated_at then
    raise exception 'Listing changed since review. Refresh and review again.' using errcode='40001';
  end if;
  if p_action='approve' and job.status='draft' then
    if p_confirmed is distinct from true then
      raise exception 'Confirm eligibility, employer, suitability and availability before approving';
    end if;
    if job.external_provider_status in ('closed','unknown') then
      raise exception 'Provider availability is closed or unknown. Recheck before approving.';
    end if;
    target := 'published';
  elsif p_action='reject' and job.status='draft' then target := 'closed';
  elsif p_action='close' and job.status='published' then target := 'closed';
  else raise exception 'Invalid action for this listing status';
  end if;
  if target='closed' and char_length(trim(coalesce(p_reason,''))) not between 1 and 500 then
    raise exception 'Enter a reason (1–500 characters)';
  end if;
  update public.job_postings set status=target where id=p_job_id;
  insert into public.job_moderation_log(job_id,moderator_id,previous_status,new_status,reason)
    values(p_job_id,auth.uid(),job.status,target,
      case when target='published' then 'Reviewed for availability, employer, eligibility and student suitability'
      else trim(p_reason) end);
  return target;
end $$;
revoke all on function public.admin_moderate_job(uuid,timestamptz,text,boolean,text) from public, anon, authenticated;
grant execute on function public.admin_moderate_job(uuid,timestamptz,text,boolean,text) to authenticated;
commit;
