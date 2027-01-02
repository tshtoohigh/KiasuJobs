-- Disposable CI only: simulate a v2 user whose external save was incorrectly
-- stored as an application. This fixture is created before the v3 upgrade.
\set ON_ERROR_STOP on
insert into auth.users(id,email,raw_user_meta_data) values
 ('f1111111-1111-1111-1111-111111111111','legacy-seeker@example.invalid','{"role":"seeker"}'),
 ('f2222222-2222-2222-2222-222222222222','other-seeker@example.invalid','{"role":"seeker"}'),
 ('f3333333-3333-3333-3333-333333333333','test-employer@example.invalid','{"role":"employer"}');
insert into public.employer_profiles(user_id,company_name) values
 ('f3333333-3333-3333-3333-333333333333','Test employer');
insert into public.seeker_profiles(user_id,resume_path) values
 ('f1111111-1111-1111-1111-111111111111','f1111111-1111-1111-1111-111111111111/version-one.pdf');
insert into public.job_postings(id,source,external_id,external_url,title,description,job_type,status) values
 ('f4444444-4444-4444-4444-444444444444','smoke-test','legacy','https://example.com/job/legacy','Legacy external','Test','onsite','published'),
 ('f5555555-5555-5555-5555-555555555555','smoke-test','new','https://example.com/job/new','Another external','Test','onsite','published');
insert into public.job_postings(id,employer_id,title,description,job_type,status) values
 ('f6666666-6666-6666-6666-666666666666','f3333333-3333-3333-3333-333333333333','Direct role','Test','onsite','published');
insert into public.applications(job_id,seeker_id,resume_path_snapshot) values
 ('f4444444-4444-4444-4444-444444444444','f1111111-1111-1111-1111-111111111111','f1111111-1111-1111-1111-111111111111/version-one.pdf');
