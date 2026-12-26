begin;
-- Role choice is permanent for self-service users; administrators may correct it.
create or replace function public.guard_beta_role()
returns trigger language plpgsql set search_path = '' as $$
begin
  if current_user = 'authenticated' and old.role is not null
      and new.role is distinct from old.role then
    raise exception 'Account role cannot be changed by the client' using errcode = '42501';
  end if;
  return new;
end;
$$;
drop trigger if exists guard_beta_role on public.users;
create trigger guard_beta_role before update of role on public.users
for each row execute function public.guard_beta_role();

-- Beta employers create drafts; a trusted operator reviews and publishes them.
drop policy if exists "job_postings_insert_own" on public.job_postings;
create policy "job_postings_insert_own" on public.job_postings
for insert to authenticated with check (
  employer_id = (select auth.uid()) and public.is_employer() and status = 'draft'
);
drop policy if exists "job_postings_update_own" on public.job_postings;
create policy "job_postings_update_own" on public.job_postings
for update to authenticated using (employer_id = (select auth.uid()) and public.is_employer())
with check (employer_id = (select auth.uid()) and public.is_employer() and status in ('draft','closed'));
commit;
