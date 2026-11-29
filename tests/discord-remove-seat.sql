do $test$
declare r text; n integer;
begin
 insert into public.f7r_discord_check_ins(guild_id,message_id,driver_id,driver_name,placement,team,seat,checked_in_at,confirmed_at) values
 ('seat-removal-test','race','full','Full driver','Full-time','Williams',1,'2026-11-01',null),
 ('seat-removal-test','race','reserve','Confirmed driver','Reserve','Audi',2,'2026-11-02',now()),
 ('seat-removal-test','race','other','Other driver','Full-time','Williams',2,'2026-11-03',null);
 r:=public.f7r_remove_discord_seat('seat-removal-test','race','full','Audi');
 if r='Removed' then raise exception 'stale team was accepted'; end if;
 r:=public.f7r_remove_discord_seat('seat-removal-test','race','full','Williams');
 if r<>'Removed' then raise exception 'full-time removal failed'; end if;
 select count(*) into n from public.f7r_discord_check_ins where guild_id='seat-removal-test' and driver_id='full'
 and placement='Reserve' and team is null and seat is null and confirmed_at is null and checked_out_at is null and checked_in_at='2026-11-01';
 if n<>1 then raise exception 'removal changed participation or failed to free seat'; end if;
 if public.f7r_remove_discord_seat('seat-removal-test','race','full','Williams')<>'Removed' then raise exception 'retry failed'; end if;
 if public.f7r_remove_discord_seat('seat-removal-test','race','reserve','Audi')<>'Removed' then raise exception 'reserve removal failed'; end if;
 if public.f7r_confirm_discord_reserve('seat-removal-test','race','reserve','Williams',true)<>'Confirmed' then raise exception 'freed seat not reusable'; end if;
 select count(*) into n from public.f7r_discord_check_ins where guild_id='seat-removal-test' and driver_id='other' and seat=2 and team='Williams' and placement='Full-time';
 if n<>1 then raise exception 'other driver changed'; end if;
 if has_function_privilege('anon','public.f7r_remove_discord_seat(text,text,text,text)','EXECUTE') or has_function_privilege('authenticated','public.f7r_remove_discord_seat(text,text,text,text)','EXECUTE') then raise exception 'public function access'; end if;
end;
$test$;
