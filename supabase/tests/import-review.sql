\set ON_ERROR_STOP on
begin;
set local role service_role;
insert into public.job_postings (id,source,external_id,external_url,title,description,job_type,status)
values ('f7777777-7777-7777-7777-777777777777','jobicy','review-test','https://example.invalid/job','Example internship','Test','remote','published');
do $$ begin
 if (select status from public.job_postings where id='f7777777-7777-7777-7777-777777777777') <> 'draft' then raise exception 'Importer auto-published'; end if;
end $$;
reset role;
update public.job_postings set status='published' where id='f7777777-7777-7777-7777-777777777777';
set local role service_role;
update public.job_postings set status='draft' where id='f7777777-7777-7777-7777-777777777777';
do $$ begin
 if (select status from public.job_postings where id='f7777777-7777-7777-7777-777777777777') <> 'published' then raise exception 'Unchanged reviewed job lost approval'; end if;
end $$;
update public.job_postings set description='Changed by source',status='published' where id='f7777777-7777-7777-7777-777777777777';
do $$ begin
 if (select status from public.job_postings where id='f7777777-7777-7777-7777-777777777777') <> 'draft' then raise exception 'Changed job bypassed review'; end if;
end $$;
rollback;
