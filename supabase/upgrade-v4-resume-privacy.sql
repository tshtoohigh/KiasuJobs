-- Protect private profiles and bind employer resume access to the submitted version.
begin;

drop policy if exists "users_select_self_or_applicant" on public.users;
create policy "users_select_self_or_applicant" on public.users
  for select to authenticated using (id = (select auth.uid()));
drop policy if exists "seeker_profiles_select_self_or_applied_employer" on public.seeker_profiles;
create policy "seeker_profiles_select_self_or_applied_employer" on public.seeker_profiles
  for select to authenticated using (user_id = (select auth.uid()));

-- Deliberately limited, owner-executed projection; explicitly filter by job owner.
create or replace view public.job_applicant_details
with (security_invoker = false, security_barrier = true) as
select a.id, a.job_id, a.seeker_id, a.status, a.cover_note, a.resume_path_snapshot,
  a.viewed_at, a.decided_at, a.created_at, a.updated_at,
  u.full_name as seeker_name, u.avatar_url as seeker_avatar_url,
  sp.headline as seeker_headline, sp.bio as seeker_bio,
  sp.years_experience as seeker_years_experience,
  a.resume_path_snapshot as seeker_resume_path,
  case when a.resume_path_snapshot is not null then 'Submitted resume'::text else null end as seeker_resume_filename
from public.applications a
join public.job_postings j on j.id = a.job_id
join public.users u on u.id = a.seeker_id
left join public.seeker_profiles sp on sp.user_id = a.seeker_id
where j.employer_id = (select auth.uid()) and j.source = 'employer';
revoke all on public.job_applicant_details from public, anon, authenticated;
grant select on public.job_applicant_details to authenticated;

create or replace function public.can_read_resume_snapshot(p_path text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.applications a
    join public.job_postings j on j.id = a.job_id
    where j.employer_id = (select auth.uid()) and j.source = 'employer'
      and a.resume_path_snapshot = p_path
      and split_part(p_path, '/', 1) = a.seeker_id::text
  );
$$;
revoke all on function public.can_read_resume_snapshot(text) from public, anon;
grant execute on function public.can_read_resume_snapshot(text) to authenticated;
drop policy if exists "resumes_select_applicants_for_owning_employer" on storage.objects;
create policy "resumes_select_applicants_for_owning_employer" on storage.objects
  for select to authenticated using (
    bucket_id = 'resumes' and public.can_read_resume_snapshot(name)
  );
-- Client uploads are immutable. Retention/deletion is an operator process until
-- a coordinated deletion workflow exists; clearing an attachment is not deletion.
drop policy if exists "resumes_update_own" on storage.objects;
drop policy if exists "resumes_delete_own" on storage.objects;

-- Raw text and free-form AI summaries must not be persisted by any client.
update public.seeker_profiles set resume_text = null, ai_summary = null
where resume_text is not null or ai_summary is not null;
alter table public.seeker_profiles drop constraint if exists seeker_no_raw_resume;
alter table public.seeker_profiles add constraint seeker_no_raw_resume
  check (resume_text is null and ai_summary is null);
commit;
