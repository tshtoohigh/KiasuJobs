-- Public read-only search of moderated vacancies + operator-curated employer links.
begin;
create or replace function public.search_published_jobs(
  p_query text default '', p_employment text default '', p_workplace text default '',
  p_location text default 'singapore', p_offset integer default 0
)
returns table (
  id uuid, title text, description text, requirements text[], company_name text,
  location text, employment_type public.employment_type, job_type public.job_type,
  salary_min integer, salary_max integer, salary_currency text, industry text,
  source text, external_url text, published_at timestamptz, is_external boolean
)
language sql stable security definer set search_path = ''
as $$
  select j.id,j.title,j.description,j.requirements,coalesce(j.company_name,e.company_name,'Employer'),
    j.location,j.employment_type,j.job_type,j.salary_min,j.salary_max,j.salary_currency,
    j.industry,j.source,j.external_url,j.published_at,j.employer_id is null
  from public.job_postings j left join public.employer_profiles e on e.user_id=j.employer_id
  where j.status='published'
    and coalesce(j.external_provider_status,'active')='active'
    and (coalesce(p_query,'')='' or position(lower(left(trim(p_query),120)) in
      lower(concat_ws(' ',j.title,j.company_name,e.company_name,j.industry,j.location)))>0)
    and (coalesce(p_employment,'')='' or j.employment_type::text=p_employment)
    and (coalesce(p_workplace,'')='' or j.job_type::text=p_workplace)
    and (coalesce(p_location,'')='' or
      (p_location='singapore' and lower(j.location) ~ '(^|[^a-z])singapore([^a-z]|$)') or
      (p_location='regional' and j.job_type='remote' and lower(trim(j.location)) in
        ('apac','asia pacific','asia-pacific','anywhere','worldwide','global')))
  order by case when j.employment_type in ('internship','part_time') then 0 else 1 end,
    j.published_at desc nulls last,j.id
  limit 25 offset least(greatest(coalesce(p_offset,0),0),10000);
$$;
revoke all on function public.search_published_jobs(text,text,text,text,integer) from public, anon, authenticated;
grant execute on function public.search_published_jobs(text,text,text,text,integer) to anon,authenticated;

create or replace function public.admin_add_singapore_job(
  p_title text,p_company text,p_url text,p_description text,p_employment public.employment_type,
  p_workplace public.job_type,p_location text,p_industry text default ''
)
returns uuid language plpgsql security definer set search_path=''
as $$
declare result uuid;
begin
  if not public.is_job_admin() then raise exception 'Administrator access required' using errcode='42501'; end if;
  if coalesce(char_length(trim(p_title)),0) not between 2 and 160
     or coalesce(char_length(trim(p_company)),0) not between 2 and 120
     or coalesce(char_length(trim(p_description)),0) not between 20 and 1800
     or coalesce(char_length(trim(p_location)),0) not between 9 and 120
     or lower(trim(p_location)) !~ '(^|[^a-z])singapore([^a-z]|$)'
     or coalesce(char_length(p_url),0) not between 12 and 1000
     or p_url !~ '^https://[A-Za-z0-9.-]+(/[^[:space:]<>]*)?$'
     or p_url ~ '[#]'
     or p_employment is null or p_workplace is null
  then raise exception 'Enter valid Singapore job details and an HTTPS employer listing link'; end if;
  insert into public.job_postings(employer_id,title,description,requirements,location,
    employment_type,job_type,industry,source,external_id,external_url,company_name,status,
    salary_currency)
  values(null,trim(p_title),trim(p_description),'{}',trim(p_location),p_employment,p_workplace,
    nullif(left(trim(p_industry),100),''),'curated',p_url,p_url,trim(p_company),'draft','SGD')
  on conflict(source,external_id) do nothing returning id into result;
  if result is null then raise exception 'This employer link is already in the catalogue'; end if;
  return result;
end;
$$;
revoke all on function public.admin_add_singapore_job(text,text,text,text,public.employment_type,public.job_type,text,text) from public,anon,authenticated;
grant execute on function public.admin_add_singapore_job(text,text,text,text,public.employment_type,public.job_type,text,text) to authenticated;
commit;
