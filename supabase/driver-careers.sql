create table public.f7r_career_seasons (
 source_id integer primary key references public.f7r_league_archive(source_id) on delete cascade,
 imported_at timestamptz not null,
 payload jsonb not null,
 updated_at timestamptz not null default now()
);
alter table public.f7r_career_seasons enable row level security;
revoke all on public.f7r_career_seasons from anon,authenticated;
grant all on public.f7r_career_seasons to service_role;

create function public.f7r_career_records(keys text[]) returns jsonb language sql stable security invoker set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('source_id',s.source_id,'name',a.name,'archived',a.archived,'imported_at',s.imported_at,'drivers',d.records)),'[]'::jsonb)
 from public.f7r_career_seasons s join public.f7r_league_archive a using(source_id)
 cross join lateral (select jsonb_agg(value) records from jsonb_array_elements(s.payload->'drivers') where value->>'key'=any(keys)) d
 where d.records is not null
$$;
revoke all on function public.f7r_career_records(text[]) from public,anon,authenticated;
grant execute on function public.f7r_career_records(text[]) to service_role;

create table public.f7r_career_owner (
 user_id uuid primary key references auth.users(id) on delete cascade
);
insert into public.f7r_career_owner(user_id) select id from auth.users where lower(email)='formula7racing@gmail.com';
alter table public.f7r_career_owner enable row level security;
revoke all on public.f7r_career_owner from anon,authenticated;
grant select on public.f7r_career_owner to service_role;

create table public.f7r_career_links (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id) on delete cascade,
 driver_key text not null check(length(driver_key) between 1 and 180),
 driver_name text not null,
 account_email text not null,
 note text not null default '' check(length(note)<=500),
 status text not null default 'pending' check(status in ('pending','approved','rejected','cancelled','revoked')),
 created_at timestamptz not null default now(),
 reviewed_at timestamptz,
 reviewed_by uuid references auth.users(id),
 review_note text not null default '' check(length(review_note)<=500)
);
create unique index f7r_career_one_pending on public.f7r_career_links(user_id) where status='pending';
create unique index f7r_career_one_account on public.f7r_career_links(user_id) where status='approved';
create unique index f7r_career_one_driver on public.f7r_career_links(driver_key) where status='approved';
alter table public.f7r_career_links enable row level security;
revoke all on public.f7r_career_links from anon,authenticated;
grant all on public.f7r_career_links to service_role;

-- Called only by the authenticated Edge Function, with an independently validated account ID.
create function public.f7r_career_link_action(actor uuid,action text,driver text default null,request_id uuid default null,email text default '',message text default '') returns jsonb
language plpgsql security invoker set search_path='' as $$
declare ticket public.f7r_career_links; selected_name text;
begin
 if actor is null or length(message)>500 then raise exception 'Invalid request.'; end if;
 perform pg_advisory_xact_lock(hashtextextended(actor::text,0));
 if action='request' then
  if exists(select 1 from public.f7r_career_links where user_id=actor and status in ('pending','approved')) then raise exception 'You already have a pending or approved driver link.'; end if;
  if (select count(*) from public.f7r_career_links where user_id=actor and created_at>now()-interval '1 day')>=5 then raise exception 'Please wait before sending another request.'; end if;
  select d->>'name' into selected_name from public.f7r_career_seasons s join public.f7r_league_archive a using(source_id),jsonb_array_elements(s.payload->'drivers') d where not a.archived and d->>'key'=driver and d->>'active'='true' and d->>'identity'='rlt' limit 1;
  if selected_name is null then raise exception 'Choose a current RLT driver.'; end if;
  if exists(select 1 from public.f7r_career_links where driver_key=driver and status='approved') then raise exception 'This driver profile is already linked. Contact F7R to resolve it.'; end if;
  insert into public.f7r_career_links(user_id,driver_key,driver_name,account_email,note) values(actor,driver,selected_name,email,message) returning * into ticket;
 else
  select * into ticket from public.f7r_career_links where id=request_id for update;
  if not found then raise exception 'Request not found.'; end if;
  if action='cancel' then
   if ticket.user_id<>actor or ticket.status<>'pending' then raise exception 'Only your pending request can be cancelled.'; end if;
   update public.f7r_career_links set status='cancelled' where id=ticket.id returning * into ticket;
  else
   if not exists(select 1 from public.f7r_career_owner where user_id=actor) then raise exception 'Only the profile owner can review links.'; end if;
   if action not in ('approve','reject','revoke') or (action='revoke' and ticket.status<>'approved') or (action<>'revoke' and ticket.status<>'pending') then raise exception 'This request has already changed. Refresh the list.'; end if;
   update public.f7r_career_links set status=case action when 'approve' then 'approved' when 'reject' then 'rejected' else 'revoked' end,reviewed_by=actor,reviewed_at=now(),review_note=message where id=ticket.id returning * into ticket;
  end if;
 end if;
 return to_jsonb(ticket);
end $$;
revoke all on function public.f7r_career_link_action(uuid,text,text,uuid,text,text) from public,anon,authenticated;
grant execute on function public.f7r_career_link_action(uuid,text,text,uuid,text,text) to service_role;