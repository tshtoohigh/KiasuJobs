\set ON_ERROR_STOP on
begin;
insert into auth.users(id,email,raw_user_meta_data) values
 ('f9999999-9999-9999-9999-999999999971','catalogue-admin@example.invalid','{"role":"seeker"}'),
 ('f9999999-9999-9999-9999-999999999972','catalogue-ordinary@example.invalid','{"role":"seeker"}');
insert into public.job_admins(user_id) values ('f9999999-9999-9999-9999-999999999971');
set local role authenticated;
select set_config('request.jwt.claim.sub','f9999999-9999-9999-9999-999999999972',true);
do $$ begin
  begin
    perform public.admin_add_singapore_job('Catalogue QA role','QA employer','https://example.invalid/listing','A fictional role for testing.','internship','onsite','Singapore','Education');
    raise exception 'Ordinary user created curated job' using errcode='XX000';
  exception when insufficient_privilege then null;end;
end $$;
select set_config('request.jwt.claim.sub','f9999999-9999-9999-9999-999999999971',true);
do $$ declare added uuid; stamp timestamptz; begin
  added:=public.admin_add_singapore_job('Catalogue QA role','QA employer','https://example.invalid/listing','A fictional role for testing.','internship','onsite','Singapore','Education');
  if exists(select 1 from public.search_published_jobs('Catalogue QA role','','','singapore',0)) then raise exception 'Draft visible in catalogue'; end if;
  select updated_at into stamp from public.admin_list_jobs('draft','Catalogue QA role',0) where id=added;
  if stamp is null then raise exception 'Draft not visible to admin'; end if;
  perform public.admin_moderate_job(added,stamp,'approve',true,'');
  if not exists(select 1 from public.search_published_jobs('Catalogue QA role','internship','onsite','singapore',0) where id=added and is_external) then raise exception 'Approved job missing';end if;
  if exists(select 1 from public.search_published_jobs('Catalogue QA role','part_time','','singapore',0)) then raise exception 'Wrong employment filter';end if;
end $$;
reset role;
set local role anon;
do $$ begin
 if not exists(select 1 from public.search_published_jobs('Catalogue QA role','','','singapore',0)) then raise exception 'Public catalogue cannot read reviewed job';end if;
 if exists(select 1 from public.search_published_jobs('Catalogue QA role','','','regional',0)) then raise exception 'Wrong location filter';end if;
 if has_function_privilege('anon','public.admin_add_singapore_job(text,text,text,text,public.employment_type,public.job_type,text,text)','EXECUTE') then raise exception 'Anon may add jobs';end if;
end $$;
rollback;
