-- Run on a dedicated FORZA project. Only synthetic IDs, always rolled back.
begin;
select set_config('forza.a',gen_random_uuid()::text,true),set_config('forza.b',gen_random_uuid()::text,true);
insert into auth.users(id) values(current_setting('forza.a')::uuid),(current_setting('forza.b')::uuid);
set local role authenticated;
do $$
declare a uuid := current_setting('forza.a')::uuid; b uuid := current_setting('forza.b')::uuid;
sample jsonb := '{"app":"training-engine","events":[]}';
begin
perform set_config('request.jwt.claim.sub',a::text,true);
insert into public.backups(app_version,schema_version,events_count,sets_count,payload) values ('test',1,0,0,sample);
if (select count(*) from public.backups where user_id=a)<>1 then raise exception 'own read failed'; end if;
perform set_config('request.jwt.claim.sub',b::text,true);
if exists(select from public.backups) then raise exception 'cross read'; end if;
delete from public.backups where user_id=a;
if found then raise exception 'cross delete'; end if;
begin
insert into public.backups(user_id,app_version,schema_version,events_count,sets_count,payload) values (a,'test',1,0,0,sample);
raise exception 'cross insert';
exception when insufficient_privilege then null;
end;
if has_table_privilege('authenticated','public.backups','UPDATE,TRUNCATE') or has_table_privilege('anon','public.backups','SELECT,INSERT,UPDATE,DELETE,TRUNCATE') then raise exception 'excess grants'; end if;
perform set_config('request.jwt.claim.sub',a::text,true);
delete from public.backups where user_id=a;
if not found then raise exception 'own delete failed'; end if;
end $$;
select 'isolation passed' as result;
rollback;
