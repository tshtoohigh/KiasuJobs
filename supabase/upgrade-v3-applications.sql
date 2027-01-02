-- Phase 1.2: apply AFTER schema.sql and upgrade-v2.sql.
-- Existing external "applications" were bookmarks, not verified submissions.
-- Convert them to private saved records before removing the misleading rows.
begin;

create table if not exists public.saved_external_jobs (
  seeker_id uuid not null references public.users(id) on delete cascade,
  job_id uuid not null references public.job_postings(id) on delete cascade,
  created_at timestamptz not null default now(),
  self_reported_applied_at timestamptz,
  primary key (seeker_id, job_id)
);
alter table public.saved_external_jobs enable row level security;
revoke all on public.saved_external_jobs from public, anon, authenticated;
grant select on public.saved_external_jobs to authenticated;
grant all on public.saved_external_jobs to service_role;
drop policy if exists saved_external_jobs_select_self on public.saved_external_jobs;
create policy saved_external_jobs_select_self on public.saved_external_jobs
  for select to authenticated using (seeker_id = (select auth.uid()));

insert into public.saved_external_jobs (seeker_id, job_id, created_at)
select a.seeker_id, a.job_id, a.created_at
from public.applications a
join public.job_postings j on j.id = a.job_id
where j.employer_id is null
on conflict (seeker_id, job_id) do nothing;

insert into public.job_swipes (seeker_id, job_id, direction)
select s.seeker_id, s.job_id, 'right' from public.saved_external_jobs s
on conflict (seeker_id, job_id) do update set direction = 'right';

-- No employer received these records. Do not infer an external submission
-- or retain its resume snapshot in a private bookmark.
delete from public.applications a using public.job_postings j
where a.job_id = j.id and j.employer_id is null
  and exists (select 1 from public.saved_external_jobs s
    where s.seeker_id = a.seeker_id and s.job_id = a.job_id);

-- Keep closed postings readable to their own applicants/bookmarkers, without
-- exposing other users' saved jobs or causing circular RLS checks.
create or replace function public.has_job_history(p_job_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.applications a
    where a.job_id = p_job_id and a.seeker_id = (select auth.uid())
  ) or exists (
    select 1 from public.saved_external_jobs s
    where s.job_id = p_job_id and s.seeker_id = (select auth.uid())
  );
$$;
revoke all on function public.has_job_history(uuid) from public, anon;
grant execute on function public.has_job_history(uuid) to authenticated;

drop policy if exists "job_postings_select_published_or_own" on public.job_postings;
create policy "job_postings_select_published_or_own" on public.job_postings
  for select to authenticated using (
    status = 'published' or employer_id = (select auth.uid())
    or public.has_job_history(id)
  );
-- Closing a listing is allowed; deleting one from the client would cascade
-- and erase genuine application history. Administrative deletion is separate.
drop policy if exists "job_postings_delete_own" on public.job_postings;
revoke delete on public.job_postings from public, anon, authenticated;

-- Only the validated RPC may create an application. Employers retain the
-- ability to move the pipeline status, not edit candidate data or timestamps.
drop policy if exists "applications_insert_own" on public.applications;
revoke insert, update, delete on public.applications from public, anon, authenticated;
grant select, update(status) on public.applications to authenticated;

-- A client may skip; only validated RPCs can record a right-swipe. A repeated
-- skip is a no-op and cannot overwrite a real application or bookmark.
drop policy if exists "job_swipes_insert_own" on public.job_swipes;
create policy "job_swipes_insert_own" on public.job_swipes
  for insert to authenticated with check (
    seeker_id = (select auth.uid()) and direction = 'left'
    and public.job_is_published(job_id) and not public.owns_job(job_id)
  );
revoke update on public.job_swipes from public, anon, authenticated;
drop policy if exists "job_swipes_delete_own" on public.job_swipes;
create policy "job_swipes_delete_own" on public.job_swipes
  for delete to authenticated using (seeker_id = (select auth.uid()) and direction = 'left');

create or replace function public.apply_to_job(p_job_id uuid, p_cover_note text default null)
returns public.applications
language plpgsql security definer set search_path = ''
as $$
declare
  v_seeker uuid := auth.uid();
  v_job public.job_postings;
  v_application public.applications;
  v_resume text;
begin
  if v_seeker is null or not exists (
    select 1 from public.users u where u.id = v_seeker and u.role = 'seeker'
  ) then raise exception 'A seeker account is required' using errcode = '42501'; end if;

  -- Return the original submission unchanged, even if the job later closed.
  select * into v_application from public.applications a
    where a.job_id = p_job_id and a.seeker_id = v_seeker;
  if found then return v_application; end if;

  select * into v_job from public.job_postings j where j.id = p_job_id for share;
  if not found or v_job.employer_id is null or v_job.source <> 'employer'
     or v_job.employer_id = v_seeker or v_job.status <> 'published'
  then raise exception 'This job is not accepting internal applications' using errcode = '22023'; end if;

  select sp.resume_path into v_resume from public.seeker_profiles sp where sp.user_id = v_seeker;
  -- Do not attach a path outside this seeker's own folder.
  if v_resume is not null and split_part(v_resume, '/', 1) <> v_seeker::text
  then raise exception 'Invalid resume path' using errcode = '22023'; end if;

  insert into public.applications (job_id, seeker_id, cover_note, resume_path_snapshot)
  values (p_job_id, v_seeker, nullif(trim(coalesce(p_cover_note, '')), ''), v_resume)
  on conflict (job_id, seeker_id) do nothing
  returning * into v_application;
  if not found then
    select * into strict v_application from public.applications a
      where a.job_id = p_job_id and a.seeker_id = v_seeker;
  end if;

  insert into public.job_swipes (seeker_id, job_id, direction)
  values (v_seeker, p_job_id, 'right')
  on conflict (seeker_id, job_id) do update set direction = 'right';
  return v_application;
end;
$$;
revoke all on function public.apply_to_job(uuid, text) from public, anon;
grant execute on function public.apply_to_job(uuid, text) to authenticated;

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
     or v_job.status <> 'published'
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

-- This status is explicitly self-reported, not an employer confirmation.
create or replace function public.set_external_application_reported(p_job_id uuid, p_applied boolean)
returns public.saved_external_jobs
language plpgsql security definer set search_path = ''
as $$
declare v_saved public.saved_external_jobs;
begin
  if auth.uid() is null or p_applied is null then
    raise exception 'Invalid request' using errcode = '42501';
  end if;
  update public.saved_external_jobs
    set self_reported_applied_at = case when p_applied
      then coalesce(self_reported_applied_at, now()) else null end
    where seeker_id = auth.uid() and job_id = p_job_id
    returning * into v_saved;
  if not found then raise exception 'Saved job not found' using errcode = '22023'; end if;
  return v_saved;
end;
$$;
revoke all on function public.set_external_application_reported(uuid, boolean) from public, anon;
grant execute on function public.set_external_application_reported(uuid, boolean) to authenticated;

create or replace view public.saved_external_job_details with (security_invoker = true) as
select s.seeker_id, s.job_id, s.created_at, s.self_reported_applied_at,
  j.title as job_title, j.company_name, j.company_logo_url,
  j.salary_min, j.salary_max, j.salary_currency, j.status as job_status,
  j.source, j.external_url
from public.saved_external_jobs s join public.job_postings j on j.id = s.job_id;
revoke all on public.saved_external_job_details from public, anon;
grant select on public.saved_external_job_details to authenticated;

commit;
