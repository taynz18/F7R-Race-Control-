-- Run inside a rollback-only verification transaction after deploying driver-careers.sql.
begin;
do $$ begin
 if has_table_privilege('authenticated','public.f7r_career_links','SELECT') or has_table_privilege('anon','public.f7r_career_links','SELECT') then raise exception 'Private links exposed'; end if;
 if has_function_privilege('authenticated','public.f7r_career_link_action(uuid,text,text,uuid,text,text)','EXECUTE') then raise exception 'Client can bypass approval API'; end if;
 if (select count(*) from public.f7r_career_owner)<>1 then raise exception 'Expected exactly one owner'; end if;
 if not exists(select 1 from public.f7r_career_owner o join auth.users u on u.id=o.user_id where lower(u.email)='formula7racing@gmail.com') then raise exception 'Wrong owner'; end if;
end $$;
rollback;