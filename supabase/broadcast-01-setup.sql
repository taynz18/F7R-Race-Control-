-- Additive F7R Broadcast Studio integration. Review before applying.
-- Does not modify any existing telemetry, flag state, flag RPC or role.
begin;
create table if not exists public.f7r_broadcast_program (
  id smallint primary key default 1 check (id=1),
  engine_id uuid,
  updated_at timestamptz not null default clock_timestamp(),
  payload jsonb not null default '{}'::jsonb check (
    jsonb_typeof(payload)='object' and octet_length(payload::text)<=250000
    and (payload='{}'::jsonb or coalesce(payload->>'mode','')='DEMO')
  ),
  last_command_id bigint not null default 0 check (last_command_id>=0),
  last_command_status text not null default '' check (last_command_status in ('','applied','rejected','expired'))
);
insert into public.f7r_broadcast_program(id) values(1) on conflict do nothing;
create table if not exists public.f7r_broadcast_commands (
  id bigint generated always as identity primary key,
  engine_id uuid not null,
  requested_by uuid not null default auth.uid(),
  created_at timestamptz not null default clock_timestamp(),
  payload jsonb not null check (jsonb_typeof(payload)='object'
    and octet_length(payload::text)<=1024
    and coalesce(payload->>'op','') in ('visibility','game','set','position','action','paused','reset_layout')
    and payload ? 'op')
);
create index if not exists f7r_broadcast_queue_engine_id_idx on public.f7r_broadcast_commands(engine_id,id);
create index if not exists f7r_broadcast_queue_created_idx on public.f7r_broadcast_commands(created_at);
alter table public.f7r_broadcast_program enable row level security;
alter table public.f7r_broadcast_commands enable row level security;
revoke all on public.f7r_broadcast_program,public.f7r_broadcast_commands from public,anon,authenticated;
revoke all on sequence public.f7r_broadcast_commands_id_seq from public,anon,authenticated;
grant select on public.f7r_broadcast_program to anon,authenticated;
grant update(engine_id,payload,last_command_id,last_command_status) on public.f7r_broadcast_program to authenticated;
grant select,delete on public.f7r_broadcast_commands to authenticated;
grant insert(engine_id,payload) on public.f7r_broadcast_commands to authenticated;
grant usage on sequence public.f7r_broadcast_commands_id_seq to authenticated;

drop policy if exists broadcast_public_view on public.f7r_broadcast_program;
create policy broadcast_public_view on public.f7r_broadcast_program for select to anon,authenticated using(true);
drop policy if exists broadcast_admin_publish on public.f7r_broadcast_program;
create policy broadcast_admin_publish on public.f7r_broadcast_program for update to authenticated
 using(exists(select 1 from public.flag_admins where user_id=(select auth.uid())))
 with check(exists(select 1 from public.flag_admins where user_id=(select auth.uid())));
drop policy if exists broadcast_admin_queue_read on public.f7r_broadcast_commands;
create policy broadcast_admin_queue_read on public.f7r_broadcast_commands for select to authenticated
 using(exists(select 1 from public.flag_admins where user_id=(select auth.uid())));
drop policy if exists broadcast_admin_enqueue on public.f7r_broadcast_commands;
create policy broadcast_admin_enqueue on public.f7r_broadcast_commands for insert to authenticated
 with check(requested_by=(select auth.uid()) and
 exists(select 1 from public.flag_admins where user_id=(select auth.uid())) and
 exists(select 1 from public.f7r_broadcast_program p where p.id=1 and p.engine_id=f7r_broadcast_commands.engine_id and p.updated_at>clock_timestamp()-interval '12 seconds'));
drop policy if exists broadcast_admin_queue_cleanup on public.f7r_broadcast_commands;
create policy broadcast_admin_queue_cleanup on public.f7r_broadcast_commands for delete to authenticated
 using(exists(select 1 from public.flag_admins where user_id=(select auth.uid()))
 and (created_at<clock_timestamp()-interval '1 day' or exists(
 select 1 from public.f7r_broadcast_program p where p.id=1
 and p.engine_id=f7r_broadcast_commands.engine_id and f7r_broadcast_commands.id<=p.last_command_id)));

create or replace function public.f7r_broadcast_timestamp()
returns trigger language plpgsql security invoker set search_path='' as $$
begin
  new.updated_at:=clock_timestamp();
  return new;
end;
$$;
revoke all on function public.f7r_broadcast_timestamp() from public,anon,authenticated;
drop trigger if exists f7r_broadcast_timestamp on public.f7r_broadcast_program;
create trigger f7r_broadcast_timestamp before update on public.f7r_broadcast_program
 for each row execute function public.f7r_broadcast_timestamp();
commit;
