-- Apply after v12. Runs every day at 19:25 UTC (03:25 Singapore).
begin;
create extension if not exists pg_cron;
do $$ begin
 if to_regprocedure('public.prune_beta_data()') is null then raise exception 'Apply v12 first'; end if;
end $$;
select cron.schedule('kiasujobs-beta-retention','25 19 * * *','select public.prune_beta_data();');
commit;
