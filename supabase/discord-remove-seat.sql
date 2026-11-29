create or replace function public.f7r_remove_discord_seat(p_guild text,p_message text,p_driver text,p_team text)
returns text language plpgsql security invoker set search_path='' as $$
declare current_row public.f7r_discord_check_ins%rowtype;
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_guild || ':' || p_message,0));
  select * into current_row from public.f7r_discord_check_ins
    where guild_id=p_guild and message_id=p_message and driver_id=p_driver for update;
  if current_row.driver_id is null or current_row.checked_out_at is not null then
    return 'This driver is not occupying an active seat.';
  end if;
  if current_row.placement='Reserve' and current_row.confirmed_at is null and current_row.seat is null and current_row.team is null then
    return 'Removed';
  end if;
  if p_team is null or current_row.team is distinct from p_team then
    return 'This driver changed teams. Reload the roster before removing the seat.';
  end if;
  if current_row.placement<>'Full-time' and current_row.confirmed_at is null then
    return 'This driver is already waiting as a reserve.';
  end if;
  update public.f7r_discord_check_ins set placement='Reserve',team=null,seat=null,confirmed_at=null
    where guild_id=p_guild and message_id=p_message and driver_id=p_driver;
  return 'Removed';
end;
$$;
revoke all on function public.f7r_remove_discord_seat(text,text,text,text) from public,anon,authenticated;
grant execute on function public.f7r_remove_discord_seat(text,text,text,text) to service_role;
