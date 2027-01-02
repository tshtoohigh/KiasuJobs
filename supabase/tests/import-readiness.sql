\set ON_ERROR_STOP on
begin;
set local role service_role;
do $$ begin
  if not public.external_import_review_ready() then raise exception 'Review guard not detected'; end if;
end $$;
reset role;
do $$ begin
  if has_function_privilege('authenticated', 'public.external_import_review_ready()', 'EXECUTE')
    or has_function_privilege('anon', 'public.external_import_review_ready()', 'EXECUTE') then
    raise exception 'Readiness RPC exposed to client';
  end if;
end $$;
alter table public.job_postings disable trigger guard_external_import_review;
set local role service_role;
do $$ begin
  if public.external_import_review_ready() then raise exception 'Disabled guard reported ready'; end if;
end $$;
rollback;
