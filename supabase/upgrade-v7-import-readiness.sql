-- Phase 2.2: fail closed until the database review guard is installed.
begin;
create or replace function public.external_import_review_ready()
returns boolean
language sql stable
set search_path = ''
as $$
  select exists (
    select 1 from pg_catalog.pg_trigger
    where tgrelid = pg_catalog.to_regclass('public.job_postings')
      and tgname = 'guard_external_import_review'
      and tgfoid = pg_catalog.to_regprocedure('public.guard_external_import_review()')
      and tgenabled in ('O', 'A')
      and not tgisinternal
  );
$$;
revoke all on function public.external_import_review_ready() from public, anon, authenticated;
grant execute on function public.external_import_review_ready() to service_role;
commit;
