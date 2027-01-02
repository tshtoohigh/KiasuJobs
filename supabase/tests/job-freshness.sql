\set ON_ERROR_STOP on
begin;
insert into auth.users(id,email,raw_user_meta_data) values
 ('f9999999-9999-9999-9999-999999999961','fresh-admin@example.invalid','{"role":"seeker"}'),
 ('f9999999-9999-9999-9999-999999999962','fresh-seeker@example.invalid','{"role":"seeker"}');
insert into public.job_admins(user_id) values ('f9999999-9999-9999-9999-999999999961');
insert into public.job_postings(id,source,external_id,external_url,title,company_name,description,location,job_type,employment_type,status,external_reviewed_at,external_provider_status,external_status_checked_at)
values
 ('f9999999-9999-9999-9999-999999999963','jobicy','9990001','https://jobicy.com/jobs/9990001','Freshness QA Intern','QA Company','Fixture','Singapore','remote','internship','published',now()-interval '4 days','active',now()-interval '1 hour'),
 ('f9999999-9999-9999-9999-999999999964','lever','qa:1','https://jobs.lever.co/qa/1','Freshness QA Intern','QA Company','Fixture','Singapore','remote','internship','published',now()-interval '3 days',null,null),
 ('f9999999-9999-9999-9999-999999999965','jobicy','9990002','https://jobicy.com/jobs/9990002','Freshness QA Old','QA Company','Fixture','Singapore','remote','internship','published',now()-interval '31 days','active',now()),
 ('f9999999-9999-9999-9999-999999999966','curated','qa:3','https://example.invalid/3','Freshness QA New','QA Company','Fixture','Singapore','onsite','internship','draft',null,null,null);

do $$ begin
 if not public.external_listing_fresh('jobicy',now()-interval '4 days','active',now()-interval '1 hour')
 or public.external_listing_fresh('jobicy',now()-interval '31 days','active',now())
 or public.external_listing_fresh('jobicy',now(),'unknown',now())
 or public.external_listing_fresh('lever',now()-interval '49 hours',null,null)
 or public.external_listing_fresh('curated',null,null,null)
 then raise exception 'Freshness rules incorrect';end if;
 if has_function_privilege('authenticated','public.sweep_stale_external_jobs()','EXECUTE')
 or has_function_privilege('anon','public.admin_source_inventory()','EXECUTE') then raise exception 'Unsafe grants';end if;
end $$;
set local role anon;
do $$ begin
 if (select count(*) from public.search_published_jobs('Freshness QA','','','singapore',0))<>1 then raise exception 'Public catalogue leaked stale job';end if;
end $$;
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub','f9999999-9999-9999-9999-999999999962',true);
do $$ begin
 if exists(select 1 from public.get_job_feed(30,array[]::uuid[]) j where j.title like 'Freshness QA%' and j.id<>'f9999999-9999-9999-9999-999999999963') then raise exception 'Swipe deck leaked stale job';end if;
 if exists(select 1 from public.job_postings where id='f9999999-9999-9999-9999-999999999964') then raise exception 'RLS leaked stale job';end if;
 begin
  perform public.save_external_job('f9999999-9999-9999-9999-999999999964');
  raise exception 'Stale save succeeded' using errcode='XX000';
 exception when invalid_parameter_value then null;end;
 begin
  perform public.admin_source_inventory();
  raise exception 'Ordinary user read source inventory' using errcode='XX000';
 exception when insufficient_privilege then null;end;
end $$;
select set_config('request.jwt.claim.sub','f9999999-9999-9999-9999-999999999961',true);
do $$ declare stamp timestamptz; begin
 if not exists(select 1 from public.admin_possible_duplicates('f9999999-9999-9999-9999-999999999963') where id='f9999999-9999-9999-9999-999999999964') then raise exception 'Duplicate missing';end if;
 if not exists(select 1 from public.admin_source_inventory() where source='lever' and stale>=1) then raise exception 'Stale inventory missing';end if;
 select updated_at into stamp from public.admin_list_jobs('draft','Freshness QA New',0) where id='f9999999-9999-9999-9999-999999999966';
 perform public.admin_moderate_job('f9999999-9999-9999-9999-999999999966',stamp,'approve',true,'');
 if not exists(select 1 from public.search_published_jobs('Freshness QA New','','','singapore',0)) then raise exception 'Approval not fresh';end if;
end $$;
reset role;
select public.sweep_stale_external_jobs();
do $$ begin
 if (select status from public.job_postings where id='f9999999-9999-9999-9999-999999999964')<>'draft' or
 (select status from public.job_postings where id='f9999999-9999-9999-9999-999999999965')<>'draft' then raise exception 'Sweep failed';end if;
 if (select status from public.job_postings where id='f9999999-9999-9999-9999-999999999963')<>'published' then raise exception 'Sweep hid a fresh listing';end if;
end $$;
rollback;
