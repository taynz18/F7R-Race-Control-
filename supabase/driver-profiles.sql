create table public.f7r_driver_profiles (
 guild_id text not null, driver_id text not null,
 full_name text not null, gamertag text not null, country text not null,
 country_code text not null, flag text not null, series text not null check(series in ('F1','ACC','LMU')),
 nickname text not null, updated_at timestamptz not null default now(),
 primary key(guild_id,driver_id)
);
alter table public.f7r_driver_profiles enable row level security;
revoke all on public.f7r_driver_profiles from public,anon,authenticated;
grant all on public.f7r_driver_profiles to service_role;
create function public.f7r_save_driver_profile(p_guild text,p_driver text,p_full_name text,p_gamertag text,p_country text,p_country_code text,p_flag text,p_series text,p_nickname text)
returns void language sql security invoker set search_path=public,pg_temp as $$
 insert into f7r_driver_profiles(guild_id,driver_id,full_name,gamertag,country,country_code,flag,series,nickname)
 values(p_guild,p_driver,p_full_name,p_gamertag,p_country,p_country_code,p_flag,p_series,p_nickname)
 on conflict(guild_id,driver_id) do update set full_name=excluded.full_name,gamertag=excluded.gamertag,
 country=excluded.country,country_code=excluded.country_code,flag=excluded.flag,series=excluded.series,
 nickname=excluded.nickname,updated_at=now();
$$;
revoke all on function public.f7r_save_driver_profile(text,text,text,text,text,text,text,text,text) from public,anon,authenticated;
grant execute on function public.f7r_save_driver_profile(text,text,text,text,text,text,text,text,text) to service_role;
