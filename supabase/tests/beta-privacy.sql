\set ON_ERROR_STOP on
begin;
-- Use the existing disposable fixture; create an application and replace its attachment.
set local role authenticated;
select set_config('request.jwt.claim.sub','f1111111-1111-1111-1111-111111111111',true);
select public.apply_to_job('f6666666-6666-6666-6666-666666666666');
update public.seeker_profiles set resume_path='f1111111-1111-1111-1111-111111111111/version-two.pdf' where user_id=auth.uid();
do $$ begin
  begin
    update public.seeker_profiles set resume_text='must be rejected' where user_id=auth.uid();
    raise exception 'Accepted raw resume';
  exception when check_violation then null; end;
  begin
    update public.users set role='employer' where id=auth.uid();
    raise exception 'Accepted role switch';
  exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claim.sub','f3333333-3333-3333-3333-333333333333',true);
do $$ begin
  if exists(select 1 from public.users where id='f1111111-1111-1111-1111-111111111111')
     or exists(select 1 from public.seeker_profiles where user_id='f1111111-1111-1111-1111-111111111111') then
    raise exception 'Employer accessed full private profile'; end if;
  if not exists(select 1 from public.job_applicant_details where job_id='f6666666-6666-6666-6666-666666666666'
    and seeker_resume_path='f1111111-1111-1111-1111-111111111111/version-one.pdf') then
    raise exception 'Employer lacks submitted snapshot'; end if;
  if not public.can_read_resume_snapshot('f1111111-1111-1111-1111-111111111111/version-one.pdf')
    or public.can_read_resume_snapshot('f1111111-1111-1111-1111-111111111111/version-two.pdf') then
    raise exception 'Snapshot authorization failed'; end if;
  begin
    insert into public.job_postings(employer_id,title,description,job_type,status)
      values(auth.uid(),'Unreviewed','Test','onsite','published');
    raise exception 'Employer self-published';
  exception when insufficient_privilege then null; end;
  insert into public.job_postings(employer_id,title,description,job_type,status)
    values(auth.uid(),'Review draft','Test','onsite','draft');
  begin
    update public.job_postings set status='published' where title='Review draft' and employer_id=auth.uid();
    raise exception 'Employer self-published draft';
  exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claim.sub','f2222222-2222-2222-2222-222222222222',true);
do $$ begin
  if exists(select 1 from public.job_applicant_details) or
    public.can_read_resume_snapshot('f1111111-1111-1111-1111-111111111111/version-one.pdf') then
    raise exception 'Unrelated account accessed snapshot'; end if;
  if exists(select 1 from public.job_postings where title='Review draft') then
    raise exception 'Unreviewed draft visible'; end if;
end $$;
rollback;
