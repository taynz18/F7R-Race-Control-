-- Run only after broadcast-01-setup.sql, outside an active race.
-- Rolls back all test changes. Requires at least one existing flag admin.
begin;
select set_config('f7r.test.admin',coalesce((select user_id::text from public.flag_admins limit 1),''),true);
do $$ begin
 if current_setting('f7r.test.admin')='' then raise exception 'No flag admin configured'; end if;
end $$;
update public.f7r_broadcast_program set engine_id='11111111-1111-4111-8111-111111111111',
 payload='{"mode":"DEMO"}',last_command_id=0,last_command_status='' where id=1;
set local role anon;
do $$ begin
 if (select count(*) from public.f7r_broadcast_program)<>1 then raise exception 'Anon cannot read program'; end if;
 begin
  insert into public.f7r_broadcast_commands(engine_id,payload) values('11111111-1111-4111-8111-111111111111','{"op":"game","game":"F1"}');
  raise exception 'Anon unexpectedly inserted command';
 exception when insufficient_privilege then null; end;
 begin
  update public.f7r_broadcast_program set payload='{"mode":"DEMO"}' where id=1;
  raise exception 'Anon unexpectedly updated program';
 exception when insufficient_privilege then null; end;
end $$;
reset role;
select set_config('request.jwt.claim.sub','22222222-2222-4222-8222-222222222222',true);
set local role authenticated;
do $$ declare n bigint; begin
 if (select count(*) from public.f7r_broadcast_program)<>1 then raise exception 'Member cannot view preview'; end if;
 update public.f7r_broadcast_program set payload='{"mode":"DEMO"}' where id=1;
 get diagnostics n=row_count; if n<>0 then raise exception 'Non-admin unexpectedly updated program'; end if;
 begin
  insert into public.f7r_broadcast_commands(engine_id,payload) values('11111111-1111-4111-8111-111111111111','{"op":"game","game":"F1"}');
  raise exception 'Non-admin unexpectedly inserted command';
 exception when insufficient_privilege then null; end;
end $$;
reset role;
select set_config('request.jwt.claim.sub',current_setting('f7r.test.admin'),true);
set local role authenticated;
do $$ declare cid bigint; n bigint; begin
 insert into public.f7r_broadcast_commands(engine_id,payload) values('11111111-1111-4111-8111-111111111111','{"op":"game","game":"F1"}') returning id into cid;
 if cid is null then raise exception 'Admin command not inserted'; end if;
 update public.f7r_broadcast_program set last_command_id=cid,last_command_status='applied' where id=1;
 get diagnostics n=row_count; if n<>1 then raise exception 'Admin cannot acknowledge command'; end if;
 begin
  insert into public.f7r_broadcast_commands(engine_id,payload) values('11111111-1111-4111-8111-111111111111','{"op":"flag"}');
  raise exception 'Unexpected operation accepted';
 exception when check_violation then null; end;
 begin
  insert into public.f7r_broadcast_commands(engine_id,payload) values('33333333-3333-4333-8333-333333333333','{"op":"game","game":"F1"}');
  raise exception 'Command accepted for an unconnected engine';
 exception when insufficient_privilege then null; end;
end $$;
reset role;
rollback;
