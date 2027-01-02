\set ON_ERROR_STOP on
begin;
insert into auth.users(id,email,raw_user_meta_data) values
('a9999999-9999-9999-9999-999999999991','beta-seeker@example.invalid','{"role":"seeker"}'),
('a9999999-9999-9999-9999-999999999992','beta-admin@example.invalid','{"role":"seeker"}');
insert into public.job_admins(user_id) values('a9999999-9999-9999-9999-999999999992');
do $$ begin
 if has_table_privilege('authenticated','public.beta_feedback','SELECT')
 or has_table_privilege('authenticated','public.beta_activity_daily','INSERT')
 or has_function_privilege('anon','public.record_beta_event(text)','EXECUTE')
 or has_function_privilege('authenticated','public.prune_beta_data()','EXECUTE')
 or has_function_privilege('anon','public.handle_new_user()','EXECUTE') then raise exception 'Unsafe beta grants'; end if;
end $$;
set local role authenticated;
select set_config('request.jwt.claim.sub','a9999999-9999-9999-9999-999999999991',true);
do $$ begin
 if public.get_beta_analytics_consent() is not null then raise exception 'Consent not initially unset'; end if;
 if public.record_beta_event('search') then raise exception 'Tracked before consent'; end if;
 perform public.set_beta_analytics_consent(true);
 if not public.record_beta_event('search') then raise exception 'Opt-in failed'; end if;
 perform public.submit_beta_feedback('feedback','Test feedback for beta',null);
 perform public.submit_beta_job_suggestion('Test internship','Test company','https://example.com/jobs/test-beta');
 begin
   perform public.submit_beta_job_suggestion('Test internship','Test company','http://example.com/jobs/test-beta');
   raise exception 'Unsafe URL accepted' using errcode='XX000';
 exception when raise_exception then null; end;
 begin
   perform public.admin_beta_metrics();
   raise exception 'Non-admin read analytics' using errcode='XX000';
 exception when insufficient_privilege then null; end;
 begin
   perform public.admin_list_beta_feedback();
   raise exception 'Non-admin read reports' using errcode='XX000';
 exception when insufficient_privilege then null; end;
 begin
   perform public.admin_resolve_beta_feedback(gen_random_uuid());
   raise exception 'Non-admin resolved report' using errcode='XX000';
 exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claim.sub','a9999999-9999-9999-9999-999999999992',true);
do $$ declare f uuid; s uuid; begin
 if (select searches_7d from public.admin_beta_metrics())<1 then raise exception 'Missing search metric'; end if;
 select id into f from public.admin_list_beta_feedback() where body='Test feedback for beta';
 select id into s from public.admin_list_beta_suggestions() where url='https://example.com/jobs/test-beta';
 if f is null or s is null then raise exception 'Review queue missing'; end if;
 perform public.admin_resolve_beta_feedback(f);
 perform public.admin_resolve_beta_suggestion(s,'dismissed');
end $$;
select set_config('request.jwt.claim.sub','a9999999-9999-9999-9999-999999999991',true);
select public.set_beta_analytics_consent(false);
reset role;
do $$ begin
 if exists(select 1 from public.beta_activity_daily where user_id='a9999999-9999-9999-9999-999999999991') then raise exception 'Opt-out did not delete counts'; end if;
 if exists(select 1 from public.beta_feedback where user_id='a9999999-9999-9999-9999-999999999991' and resolved_at is null) then raise exception 'Feedback remained pending'; end if;
end $$;
rollback;
