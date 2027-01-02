-- Phase 3.8: enforce freshness at read time, with an optional queue-maintenance sweep.
-- Existing external rows without recorded review become drafts, never deleted.
begin;
alter table public.job_postings add column if not exists external_reviewed_at timestamptz;
create or replace function public.sync_job_published_at()
returns trigger language plpgsql as $$
begin
  if new.published_at is null and tg_op='UPDATE' then
    new.published_at := old.published_at;
  end if;
  -- For external jobs, an absent source posting date remains unknown.
  if new.status='published' and new.published_at is null and new.source='employer' then
    new.published_at := now();
  end if;
  return new;
end $$;

create or replace function public.external_listing_fresh(
  p_source text,p_reviewed timestamptz,p_provider_status text,p_checked timestamptz
) returns boolean language sql stable set search_path='' as $$
  select case when p_source='employer' then true
    when p_provider_status in ('closed','unknown') then false
    else coalesce(p_reviewed >= now()-interval '30 days' and p_reviewed <= now()
      and (p_reviewed >= now()-interval '48 hours'
        or (p_source='jobicy' and p_provider_status='active'
          and p_checked >= now()-interval '48 hours' and p_checked <= now())),false)
  end;
$$;
revoke all on function public.external_listing_fresh(text,timestamptz,text,timestamptz) from public;
grant execute on function public.external_listing_fresh(text,timestamptz,text,timestamptz) to anon,authenticated,service_role;

create or replace function public.job_is_published(p_job_id uuid)
returns boolean language sql stable security definer set search_path='' as $$
  select exists(select 1 from public.job_postings j where j.id=p_job_id
    and j.status='published' and public.external_listing_fresh(j.source,j.external_reviewed_at,j.external_provider_status,j.external_status_checked_at));
$$;

drop policy if exists "job_postings_select_published_or_own" on public.job_postings;
create policy "job_postings_select_published_or_own" on public.job_postings
for select to authenticated using (
  (status='published' and public.external_listing_fresh(source,external_reviewed_at,external_provider_status,external_status_checked_at))
  or employer_id=(select auth.uid()) or public.has_job_history(id)
);

create or replace function public.get_job_feed(
  p_limit int default 10,
  p_exclude uuid[] default array[]::uuid[]
)
returns table (
  id uuid,
  employer_id uuid,
  title text,
  description text,
  requirements text[],
  salary_min int,
  salary_max int,
  salary_currency text,
  location text,
  job_type public.job_type,
  employment_type public.employment_type,
  industry text,
  published_at timestamptz,
  company_name text,
  company_logo_path text,
  company_logo_url text,
  company_industry text,
  source text,
  external_url text,
  is_external boolean,
  match_score int,
  matched_keywords text[]
)
language sql
stable
security invoker
set search_path = public
as $$
  with prefs as (
    select *
    from public.seeker_profiles sp
    where sp.user_id = (select auth.uid())
  ),
  candidates as (
    select
      j.*,
      e.company_name as employer_company_name,
      e.company_logo_path as employer_logo_path,
      e.industry as employer_industry,
      p.ai_keywords,
      -- Everything worth searching, folded into one lowercased haystack.
      lower(
        coalesce(j.title, '') || ' ' ||
        coalesce(j.description, '') || ' ' ||
        coalesce(array_to_string(j.requirements, ' '), '') || ' ' ||
        coalesce(j.industry, '')
      ) as haystack
    from public.job_postings j
    left join public.employer_profiles e on e.user_id = j.employer_id
    left join prefs p on true
    where j.status = 'published' and public.external_listing_fresh(j.source,j.external_reviewed_at,j.external_provider_status,j.external_status_checked_at)
      and (j.employer_id is null or j.employer_id <> (select auth.uid()))
      and not (j.id = any(coalesce(p_exclude, array[]::uuid[])))
      and not exists (
        select 1 from public.job_swipes s
        where s.job_id = j.id and s.seeker_id = (select auth.uid())
      )
      and not exists (
        select 1 from public.applications a
        where a.job_id = j.id and a.seeker_id = (select auth.uid())
      )
      -- Preference filters. Each is skipped when the seeker left it blank.
      and (
        p.preferred_job_types is null
        or array_length(p.preferred_job_types, 1) is null
        or j.job_type = any(p.preferred_job_types)
      )
      and (
        p.industries is null
        or array_length(p.industries, 1) is null
        or j.industry = any(p.industries)
      )
      and (
        p.min_salary is null
        or j.salary_max is null
        or j.salary_max >= p.min_salary
      )
      and (
        p.preferred_locations is null
        or array_length(p.preferred_locations, 1) is null
        or j.job_type = 'remote'
        or j.location = any(p.preferred_locations)
      )
  ),
  matched as (
    select
      c.*,
      coalesce(
        (
          select array_agg(distinct k order by k)
          from unnest(c.ai_keywords) as k
          where length(k) > 1 and c.haystack like '%' || lower(k) || '%'
        ),
        array[]::text[]
      ) as hits
    from candidates c
  )
  select
    m.id,
    m.employer_id,
    m.title,
    m.description,
    m.requirements,
    m.salary_min,
    m.salary_max,
    m.salary_currency,
    m.location,
    m.job_type,
    m.employment_type,
    m.industry,
    m.published_at,
    -- An in-app posting gets its name from the employer profile; an ingested
    -- one carries its own.
    coalesce(m.employer_company_name, m.company_name, 'Unknown company') as company_name,
    m.employer_logo_path as company_logo_path,
    m.company_logo_url,
    coalesce(m.employer_industry, m.industry) as company_industry,
    m.source,
    m.external_url,
    (m.employer_id is null) as is_external,
    -- NULL when there's nothing to match against, so the UI can hide the badge
    -- rather than show a meaningless 0%.
    case
      when m.ai_keywords is null or array_length(m.ai_keywords, 1) is null then null
      else least(99, 35 + coalesce(array_length(m.hits, 1), 0) * 11)
    end as match_score,
    m.hits as matched_keywords
  from matched m
  order by
    coalesce(array_length(m.hits, 1), 0) desc,
    m.published_at desc nulls last,
    m.id
  limit least(greatest(coalesce(p_limit, 10), 1), 30);
$$;

revoke all on function public.get_job_feed(int, uuid[]) from public, anon;
grant execute on function public.get_job_feed(int, uuid[]) to authenticated;

create or replace function public.search_published_jobs(
  p_query text default '', p_employment text default '', p_workplace text default '',
  p_location text default 'singapore', p_offset integer default 0
)
returns table (
  id uuid, title text, description text, requirements text[], company_name text,
  location text, employment_type public.employment_type, job_type public.job_type,
  salary_min integer, salary_max integer, salary_currency text, industry text,
  source text, external_url text, published_at timestamptz, is_external boolean
)
language sql stable security definer set search_path = ''
as $$
  select j.id,j.title,j.description,j.requirements,coalesce(j.company_name,e.company_name,'Employer'),
    j.location,j.employment_type,j.job_type,j.salary_min,j.salary_max,j.salary_currency,
    j.industry,j.source,j.external_url,j.published_at,j.employer_id is null
  from public.job_postings j left join public.employer_profiles e on e.user_id=j.employer_id
  where j.status='published' and public.external_listing_fresh(j.source,j.external_reviewed_at,j.external_provider_status,j.external_status_checked_at)
    and coalesce(j.external_provider_status,'active')='active'
    and (coalesce(p_query,'')='' or position(lower(left(trim(p_query),120)) in
      lower(concat_ws(' ',j.title,j.company_name,e.company_name,j.industry,j.location)))>0)
    and (coalesce(p_employment,'')='' or j.employment_type::text=p_employment)
    and (coalesce(p_workplace,'')='' or j.job_type::text=p_workplace)
    and (coalesce(p_location,'')='' or
      (p_location='singapore' and lower(j.location) ~ '(^|[^a-z])singapore([^a-z]|$)') or
      (p_location='regional' and j.job_type='remote' and lower(trim(j.location)) in
        ('apac','asia pacific','asia-pacific','anywhere','worldwide','global')))
  order by case when j.employment_type in ('internship','part_time') then 0 else 1 end,
    j.published_at desc nulls last,j.id
  limit 25 offset least(greatest(coalesce(p_offset,0),0),10000);
$$;
revoke all on function public.search_published_jobs(text,text,text,text,integer) from public, anon, authenticated;
grant execute on function public.search_published_jobs(text,text,text,text,integer) to anon,authenticated;

create or replace function public.save_external_job(p_job_id uuid)
returns public.saved_external_jobs
language plpgsql security definer set search_path = ''
as $$
declare
  v_seeker uuid := auth.uid();
  v_job public.job_postings;
  v_saved public.saved_external_jobs;
begin
  if v_seeker is null or not exists (
    select 1 from public.users u where u.id = v_seeker and u.role = 'seeker'
  ) then raise exception 'A seeker account is required' using errcode = '42501'; end if;

  select * into v_saved from public.saved_external_jobs s
    where s.job_id = p_job_id and s.seeker_id = v_seeker;
  if found then return v_saved; end if;

  select * into v_job from public.job_postings j where j.id = p_job_id for share;
  if not found or v_job.employer_id is not null or v_job.source = 'employer'
     or v_job.status <> 'published' or not public.external_listing_fresh(v_job.source,v_job.external_reviewed_at,v_job.external_provider_status,v_job.external_status_checked_at)
  then raise exception 'This external job is no longer available' using errcode = '22023'; end if;

  insert into public.saved_external_jobs (seeker_id, job_id) values (v_seeker, p_job_id)
  on conflict (seeker_id, job_id) do nothing returning * into v_saved;
  if not found then
    select * into strict v_saved from public.saved_external_jobs s
      where s.job_id = p_job_id and s.seeker_id = v_seeker;
  end if;

  insert into public.job_swipes (seeker_id, job_id, direction)
  values (v_seeker, p_job_id, 'right')
  on conflict (seeker_id, job_id) do update set direction = 'right';
  return v_saved;
end;
$$;
revoke all on function public.save_external_job(uuid) from public, anon;
grant execute on function public.save_external_job(uuid) to authenticated;

create or replace view public.saved_external_job_details with (security_invoker = true) as
select s.seeker_id, s.job_id, s.created_at, s.self_reported_applied_at,
  j.title as job_title, j.company_name, j.company_logo_url,
  j.salary_min, j.salary_max, j.salary_currency, case when j.status='published' and not public.external_listing_fresh(j.source,j.external_reviewed_at,j.external_provider_status,j.external_status_checked_at) then 'draft'::public.job_status else j.status end as job_status,
  j.source, j.external_url
from public.saved_external_jobs s join public.job_postings j on j.id = s.job_id;
revoke all on public.saved_external_job_details from public, anon;
grant select on public.saved_external_job_details to authenticated;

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
  if (p_action='approve' and job.status='draft') or (p_action='recheck' and job.status='published' and job.source<>'employer') then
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
  update public.job_postings set status=target,
    external_reviewed_at=case when target='published' and source<>'employer' then now() else external_reviewed_at end
    where id=p_job_id;
  insert into public.job_moderation_log(job_id,moderator_id,previous_status,new_status,reason)
    values(p_job_id,auth.uid(),job.status,target,
      case when target='published' then 'Reviewed for availability, employer, eligibility and student suitability'
      else trim(p_reason) end);
  return target;
end $$;
revoke all on function public.admin_moderate_job(uuid,timestamptz,text,boolean,text) from public, anon, authenticated;
grant execute on function public.admin_moderate_job(uuid,timestamptz,text,boolean,text) to authenticated;

-- Keep stale listings hidden even if the periodic sweep fails (read guards above).
-- This moves them into the existing moderation queue and preserves all history.
create or replace function public.sweep_stale_external_jobs()
returns integer language plpgsql security invoker set search_path='' as $$
declare affected integer;
begin
  update public.job_postings j set status='draft'
  where j.status='published' and j.employer_id is null and j.source<>'employer'
    and not public.external_listing_fresh(j.source,j.external_reviewed_at,j.external_provider_status,j.external_status_checked_at);
  get diagnostics affected=row_count;
  return affected;
end $$;
revoke all on function public.sweep_stale_external_jobs() from public,anon,authenticated,service_role;
select public.sweep_stale_external_jobs();

-- Source inventory for staff. Zero-result providers are listed by the UI,
-- not presumed to be connected. No provider credentials or personal data.
create or replace function public.admin_source_inventory()
returns table(source text,draft bigint,live bigint,stale bigint,closed bigint,
  last_provider_check timestamptz)
language plpgsql stable security definer set search_path='' as $$
begin
  if not public.is_job_admin() then raise exception 'Administrator access required' using errcode='42501'; end if;
  return query select j.source,
    count(*) filter(where j.status='draft'),
    count(*) filter(where j.status='published' and public.external_listing_fresh(j.source,j.external_reviewed_at,j.external_provider_status,j.external_status_checked_at)),
    count(*) filter(where j.status='published' and not public.external_listing_fresh(j.source,j.external_reviewed_at,j.external_provider_status,j.external_status_checked_at)),
    count(*) filter(where j.status='closed'), max(j.external_status_checked_at)
    from public.job_postings j group by j.source order by j.source;
end $$;
revoke all on function public.admin_source_inventory() from public,anon,authenticated;
grant execute on function public.admin_source_inventory() to authenticated;

-- Potential duplicate candidates: conservative exact normalized metadata, only
-- across sources. No deletion, automatic rejection or assumption of equivalence.
create or replace function public.admin_possible_duplicates(p_job_id uuid)
returns table(id uuid,title text,source text,status public.job_status,company_name text)
language plpgsql stable security definer set search_path='' as $$
begin
  if not public.is_job_admin() then raise exception 'Administrator access required' using errcode='42501'; end if;
  return query
  with named as (
    select j.id,j.title,j.source,j.status,j.location,j.employment_type,
      coalesce(j.company_name,e.company_name) as company_name
    from public.job_postings j left join public.employer_profiles e on e.user_id=j.employer_id
  )
  select j.id,j.title,j.source,j.status,j.company_name
  from named j join named original on original.id=p_job_id
  where j.source<>original.source and j.status<>'closed'
    and nullif(trim(original.company_name),'') is not null
    and lower(trim(j.company_name))=lower(trim(original.company_name))
    and regexp_replace(lower(trim(j.title)),'[^a-z0-9]+',' ','g')
      =regexp_replace(lower(trim(original.title)),'[^a-z0-9]+',' ','g')
    and lower(trim(j.location))=lower(trim(original.location))
    and j.employment_type=original.employment_type
  order by j.id limit 20;
end $$;
revoke all on function public.admin_possible_duplicates(uuid) from public,anon,authenticated;
grant execute on function public.admin_possible_duplicates(uuid) to authenticated;
commit;
