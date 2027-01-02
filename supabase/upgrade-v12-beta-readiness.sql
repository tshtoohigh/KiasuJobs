-- Phase 3.9: opt-in aggregate analytics, private feedback and suggested jobs.
-- Apply after v11. Repeatable; no existing jobs or accounts are changed.
begin;
create table if not exists public.beta_analytics_preferences (
  user_id uuid primary key references public.users(id) on delete cascade,
  enabled boolean not null
);
create table if not exists public.beta_activity_daily (
  user_id uuid references public.users(id) on delete cascade,
  day date not null,
  event text not null check(event in ('active','search','zero_results','job_view','external_click')),
  count integer not null check(count between 1 and 100),
  primary key(user_id,day,event)
);
create table if not exists public.beta_feedback (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  kind text not null check(kind in ('feedback','bug','report')),
  job_id uuid references public.job_postings(id) on delete set null,
  body text not null check(char_length(body) between 10 and 1000),
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);
create table if not exists public.beta_job_suggestions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  title text not null check(char_length(title) between 2 and 160),
  company text not null check(char_length(company) between 2 and 120),
  url text not null check(char_length(url) between 12 and 500),
  created_at timestamptz not null default now(),
  resolution text check(resolution in ('processed','dismissed')),
  resolved_at timestamptz
);
create unique index if not exists beta_suggestion_pending_url on public.beta_job_suggestions(url) where resolved_at is null;
create index if not exists beta_feedback_user_day on public.beta_feedback(user_id,created_at);
create index if not exists beta_suggestions_user_day on public.beta_job_suggestions(user_id,created_at);
create index if not exists beta_activity_day on public.beta_activity_daily(day,event);
alter table public.beta_analytics_preferences enable row level security;
alter table public.beta_activity_daily enable row level security;
alter table public.beta_feedback enable row level security;
alter table public.beta_job_suggestions enable row level security;
revoke all on public.beta_analytics_preferences,public.beta_activity_daily,public.beta_feedback,public.beta_job_suggestions from public,anon,authenticated,service_role;

create or replace function public.get_beta_analytics_consent() returns boolean
language sql stable security definer set search_path='' as $$
  select enabled from public.beta_analytics_preferences where user_id=auth.uid()
$$;
create or replace function public.set_beta_analytics_consent(p_enabled boolean) returns void
language plpgsql security definer set search_path='' as $$
begin
  if auth.uid() is null or p_enabled is null then raise exception 'Sign in first' using errcode='42501'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('beta-analytics:'||auth.uid()::text,0));
  insert into public.beta_analytics_preferences(user_id,enabled) values(auth.uid(),p_enabled)
  on conflict(user_id) do update set enabled=excluded.enabled;
  if not p_enabled then delete from public.beta_activity_daily where user_id=auth.uid(); end if;
end $$;
create or replace function public.record_beta_event(p_event text) returns boolean
language plpgsql security definer set search_path='' as $$
begin
  if auth.uid() is null then return false; end if;
  if p_event is null or p_event not in ('active','search','zero_results','job_view','external_click') then raise exception 'Unknown event'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('beta-analytics:'||auth.uid()::text,0));
  if not coalesce((select enabled from public.beta_analytics_preferences where user_id=auth.uid()),false) then return false; end if;
  insert into public.beta_activity_daily(user_id,day,event,count)
  values(auth.uid(),(now() at time zone 'UTC')::date,p_event,1)
  on conflict(user_id,day,event) do update set count=least(public.beta_activity_daily.count+1,100);
  return true;
end $$;
create or replace function public.submit_beta_feedback(p_kind text,p_body text,p_job_id uuid default null) returns void
language plpgsql security definer set search_path='' as $$
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode='42501'; end if;
  if p_kind is null or p_kind not in ('feedback','bug','report') or p_body is null or char_length(btrim(p_body)) not between 10 and 1000 then raise exception 'Enter 10–1000 characters'; end if;
  if p_job_id is not null and (p_kind<>'report' or not (public.job_is_published(p_job_id) or public.has_job_history(p_job_id))) then raise exception 'Listing unavailable; submit a general report instead'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('beta-feedback:'||auth.uid()::text,0));
  if (select count(*) from public.beta_feedback where user_id=auth.uid() and created_at>now()-interval '1 day')>=5 then raise exception 'Daily feedback limit reached'; end if;
  insert into public.beta_feedback(user_id,kind,body,job_id) values(auth.uid(),p_kind,btrim(p_body),p_job_id);
end $$;
create or replace function public.submit_beta_job_suggestion(p_title text,p_company text,p_url text) returns void
language plpgsql security definer set search_path='' as $$
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode='42501'; end if;
  if p_title is null or p_company is null or p_url is null or char_length(btrim(p_title)) not between 2 and 160 or char_length(btrim(p_company)) not between 2 and 120 or char_length(btrim(p_url)) not between 12 and 500 or btrim(p_url) !~ '^https://[A-Za-z0-9]([A-Za-z0-9.-]*[A-Za-z0-9])?[.][A-Za-z]{2,}(/[^[:space:]<>#]*)?$' then raise exception 'Provide the job title, company and a public HTTPS listing URL'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('beta-suggestion:'||auth.uid()::text,0));
  if (select count(*) from public.beta_job_suggestions where user_id=auth.uid() and created_at>now()-interval '1 day')>=5 then raise exception 'Daily suggestion limit reached'; end if;
  if exists(select 1 from public.job_postings where external_url=btrim(p_url)) then raise exception 'This listing is already in the catalogue'; end if;
  insert into public.beta_job_suggestions(user_id,title,company,url) values(auth.uid(),btrim(p_title),btrim(p_company),btrim(p_url));
exception when unique_violation then raise exception 'This suggestion is already awaiting review';
end $$;
create or replace function public.admin_beta_metrics() returns table(accounts bigint,opt_in_accounts bigint,active_7d bigint,searches_7d bigint,zero_7d bigint,views_7d bigint,external_clicks_7d bigint,saves_7d bigint,applications_7d bigint,open_feedback bigint,pending_suggestions bigint)
language plpgsql stable security definer set search_path='' as $$
begin
  if not public.is_job_admin() then raise exception 'Admin access required' using errcode='42501'; end if;
  return query select
    (select count(*) from public.users),
    (select count(*) from public.beta_analytics_preferences where enabled),
    (select count(distinct user_id) from public.beta_activity_daily where day>=(now() at time zone 'UTC')::date-6),
    coalesce(sum(a.count) filter(where event='search'),0),
    coalesce(sum(a.count) filter(where event='zero_results'),0),
    coalesce(sum(a.count) filter(where event='job_view'),0),
    coalesce(sum(a.count) filter(where event='external_click'),0),
    (select count(*) from public.saved_external_jobs where created_at>=(date_trunc('day',now() at time zone 'UTC') at time zone 'UTC')-interval '6 days'),
    (select count(*) from public.applications where created_at>=(date_trunc('day',now() at time zone 'UTC') at time zone 'UTC')-interval '6 days'),
    (select count(*) from public.beta_feedback where resolved_at is null),
    (select count(*) from public.beta_job_suggestions where resolved_at is null)
  from public.beta_activity_daily a where day>=(now() at time zone 'UTC')::date-6;
end $$;
create or replace function public.admin_list_beta_feedback() returns table(id uuid,kind text,job_id uuid,body text,created_at timestamptz)
language plpgsql stable security definer set search_path='' as $$
begin
  if not public.is_job_admin() then raise exception 'Admin access required' using errcode='42501'; end if;
  return query select f.id,f.kind,f.job_id,f.body,f.created_at from public.beta_feedback f where f.resolved_at is null order by (f.kind='report') desc,f.created_at limit 25;
end $$;
create or replace function public.admin_list_beta_suggestions() returns table(id uuid,title text,company text,url text,created_at timestamptz)
language plpgsql stable security definer set search_path='' as $$
begin
  if not public.is_job_admin() then raise exception 'Admin access required' using errcode='42501'; end if;
  return query select s.id,s.title,s.company,s.url,s.created_at from public.beta_job_suggestions s where s.resolved_at is null order by s.created_at limit 25;
end $$;
create or replace function public.admin_resolve_beta_feedback(p_id uuid) returns void
language plpgsql security definer set search_path='' as $$
begin
  if not public.is_job_admin() then raise exception 'Admin access required' using errcode='42501'; end if;
  update public.beta_feedback set resolved_at=now() where id=p_id and resolved_at is null;
end $$;
create or replace function public.admin_resolve_beta_suggestion(p_id uuid,p_resolution text) returns void
language plpgsql security definer set search_path='' as $$
begin
  if not public.is_job_admin() then raise exception 'Admin access required' using errcode='42501'; end if;
  if p_resolution is null or p_resolution not in ('processed','dismissed') then raise exception 'Invalid resolution'; end if;
  update public.beta_job_suggestions set resolved_at=now(),resolution=p_resolution where id=p_id and resolved_at is null;
end $$;
create or replace function public.prune_beta_data() returns void
language sql security definer set search_path='' as $$
 delete from public.beta_activity_daily where day < (now() at time zone 'UTC')::date-29;
 delete from public.beta_feedback where resolved_at < now()-interval '90 days';
 delete from public.beta_job_suggestions where resolved_at < now()-interval '90 days';
$$;
do $$ declare fn regprocedure; begin
  foreach fn in array array[
    'public.get_beta_analytics_consent()'::regprocedure,'public.set_beta_analytics_consent(boolean)'::regprocedure,
    'public.record_beta_event(text)'::regprocedure,'public.submit_beta_feedback(text,text,uuid)'::regprocedure,
    'public.submit_beta_job_suggestion(text,text,text)'::regprocedure,'public.admin_beta_metrics()'::regprocedure,
    'public.admin_list_beta_feedback()'::regprocedure,'public.admin_list_beta_suggestions()'::regprocedure,
    'public.admin_resolve_beta_feedback(uuid)'::regprocedure,'public.admin_resolve_beta_suggestion(uuid,text)'::regprocedure
  ] loop
    execute format('revoke all on function %s from public,anon,authenticated,service_role',fn);
    execute format('grant execute on function %s to authenticated',fn);
  end loop;
end $$;
revoke all on function public.prune_beta_data() from public,anon,authenticated,service_role;
-- Auth trigger is not a client API.
revoke execute on function public.handle_new_user() from public,anon,authenticated,service_role;
commit;
