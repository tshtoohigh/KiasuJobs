-- Imported jobs must be reviewed by an operator before going live.
begin;
create or replace function public.guard_external_import_review()
returns trigger language plpgsql set search_path = '' as $$
begin
  -- Supabase edge ingestion uses service_role. Dashboard SQL administrators
  -- can publish reviewed drafts, but the automated importer cannot.
  if current_user <> 'service_role' or new.employer_id is not null or new.source = 'employer' then
    return new;
  end if;
  if tg_op = 'INSERT' then
    new.status := 'draft';
  elsif old.status = 'closed' then
    new.status := 'closed';
  elsif old.status = 'published' and
    (new.title,new.description,new.requirements,new.salary_min,new.salary_max,new.salary_currency,
     new.location,new.job_type,new.employment_type,new.industry,new.company_name,new.company_logo_url,new.external_url)
      is not distinct from
    (old.title,old.description,old.requirements,old.salary_min,old.salary_max,old.salary_currency,
     old.location,old.job_type,old.employment_type,old.industry,old.company_name,old.company_logo_url,old.external_url)
  then
    new.status := 'published';
  else
    new.status := 'draft';
  end if;
  return new;
end $$;
-- Quarantine existing external published records only on the first upgrade.
do $$ begin
  if not exists (select 1 from pg_trigger where tgname='guard_external_import_review' and tgrelid='public.job_postings'::regclass) then
    update public.job_postings set status='draft' where employer_id is null and source <> 'employer' and status='published';
  end if;
end $$;
drop trigger if exists guard_external_import_review on public.job_postings;
create trigger guard_external_import_review before insert or update on public.job_postings
for each row execute function public.guard_external_import_review();
commit;
