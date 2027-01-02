\set ON_ERROR_STOP on
begin;
insert into auth.users(id,email,raw_user_meta_data)
values ('f9999999-9999-9999-9999-999999999991','admin-test@example.invalid','{"role":"seeker"}'),
 ('f9999999-9999-9999-9999-999999999992','nonadmin-test@example.invalid','{"role":"employer"}');
insert into public.employer_profiles(user_id,company_name)
values ('f9999999-9999-9999-9999-999999999992','Moderation Test Employer');
insert into public.job_postings(id,employer_id,title,description,job_type,status)
values ('f9999999-9999-9999-9999-999999999995','f9999999-9999-9999-9999-999999999992','Test direct employer','Test','onsite','draft');
insert into public.job_admins(user_id) values ('f9999999-9999-9999-9999-999999999991');
insert into public.job_postings(id,source,external_id,external_url,title,description,job_type,external_provider_status)
values ('f9999999-9999-9999-9999-999999999993','jobicy','990000001','https://jobicy.com/jobs/test1','Test review','Test','remote','active'),
 ('f9999999-9999-9999-9999-999999999994','jobicy','990000002','https://jobicy.com/jobs/test2','Test reject','Test','remote','unknown');
do $$ begin
  if has_function_privilege('anon','public.admin_list_jobs(public.job_status,text,integer)','EXECUTE')
     or has_function_privilege('anon','public.admin_moderate_job(uuid,timestamptz,text,boolean,text)','EXECUTE')
     or has_table_privilege('authenticated','public.job_admins','INSERT')
     or has_table_privilege('authenticated','public.job_moderation_log','INSERT') then
    raise exception 'Unsafe admin grants';
  end if;
end $$;
set local role authenticated;
select set_config('request.jwt.claim.sub','f9999999-9999-9999-9999-999999999992',true);
do $$ begin
  if public.is_job_admin() then raise exception 'Non-admin elevated'; end if;
  begin
    perform public.admin_list_jobs('draft','',0);
    raise exception 'Non-admin read queue' using errcode='XX000';
  exception when insufficient_privilege then null; end;
  begin
    perform public.admin_moderate_job('f9999999-9999-9999-9999-999999999993',now(),'approve',true,'');
    raise exception 'Non-admin published' using errcode='XX000';
  exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claim.sub','f9999999-9999-9999-9999-999999999991',true);
do $$ declare stamp timestamptz; unknown_stamp timestamptz; employer_stamp timestamptz; begin
  if not public.is_job_admin() then raise exception 'Admin denied'; end if;
  select updated_at into stamp from public.admin_list_jobs('draft','Test review',0) where id='f9999999-9999-9999-9999-999999999993';
  select updated_at into unknown_stamp from public.admin_list_jobs('draft','Test reject',0) where id='f9999999-9999-9999-9999-999999999994';
  select updated_at into employer_stamp from public.admin_list_jobs('draft','Test direct employer',0) where id='f9999999-9999-9999-9999-999999999995' and company_name='Moderation Test Employer';
  if stamp is null or unknown_stamp is null or employer_stamp is null then raise exception 'Admin cannot read drafts'; end if;
  begin
    perform public.admin_moderate_job('f9999999-9999-9999-9999-999999999993',stamp-interval '1 second','approve',true,'');
    raise exception 'Stale review accepted' using errcode='XX000';
  exception when serialization_failure then null; end;
  begin
    perform public.admin_moderate_job('f9999999-9999-9999-9999-999999999993',stamp,'approve',false,'');
    raise exception 'Unconfirmed review approved' using errcode='XX000';
  exception when raise_exception then null; end;
  begin
    perform public.admin_moderate_job('f9999999-9999-9999-9999-999999999994',unknown_stamp,'approve',true,'');
    raise exception 'Unknown availability approved' using errcode='XX000';
  exception when raise_exception then null; end;
  if public.admin_moderate_job('f9999999-9999-9999-9999-999999999993',stamp,'approve',true,'') <> 'published' then
    raise exception 'Failed to approve';
  end if;
  begin
    perform public.admin_moderate_job('f9999999-9999-9999-9999-999999999994',unknown_stamp,'reject',false,'');
    raise exception 'Rejected without reason' using errcode='XX000';
  exception when raise_exception then null; end;
  if public.admin_moderate_job('f9999999-9999-9999-9999-999999999995',employer_stamp,'approve',true,'') <> 'published' then
    raise exception 'Failed employer approval';
  end if;
  if public.admin_moderate_job('f9999999-9999-9999-9999-999999999994',unknown_stamp,'reject',false,'Unsuitable') <> 'closed' then
    raise exception 'Failed to reject';
  end if;
end $$;
reset role;
do $$ begin
  if (select count(*) from public.job_moderation_log where moderator_id='f9999999-9999-9999-9999-999999999991')<>3 then
    raise exception 'Audit records missing';
  end if;
  if (select status from public.job_postings where id='f9999999-9999-9999-9999-999999999993')<>'published' or
     (select status from public.job_postings where id='f9999999-9999-9999-9999-999999999994')<>'closed' then
    raise exception 'Unexpected moderation status';
  end if;
end $$;
delete from public.job_admins where user_id='f9999999-9999-9999-9999-999999999991';
set local role authenticated;
do $$ begin
  if public.is_job_admin() then raise exception 'Revoked admin remains authorized'; end if;
end $$;
rollback;
