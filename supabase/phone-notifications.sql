create table public.f7r_push_config (
 id boolean primary key default true check(id), public_key text not null, private_key text not null
);
create table public.f7r_push_subscriptions (
 id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
 endpoint text not null unique, subscription jsonb not null, updated_at timestamptz not null default now()
);
create index f7r_push_subscriptions_user_idx on public.f7r_push_subscriptions(user_id);
create table public.f7r_push_messages (
 id uuid primary key, sender uuid not null references auth.users(id), title text not null check(length(title) between 1 and 80),
 body text not null check(length(body) between 1 and 500), created_at timestamptz not null default now()
);
create table public.f7r_push_deliveries (
 id bigint generated always as identity primary key, message_id uuid not null references public.f7r_push_messages(id) on delete cascade,
 subscription_id uuid not null references public.f7r_push_subscriptions(id) on delete cascade,
 status text not null default 'pending' check(status in ('pending','sending','accepted','failed')),
 claimed_at timestamptz, unique(message_id,subscription_id)
);
create index f7r_push_deliveries_message_idx on public.f7r_push_deliveries(message_id,status);
alter table public.f7r_push_config enable row level security;
alter table public.f7r_push_subscriptions enable row level security;
alter table public.f7r_push_messages enable row level security;
alter table public.f7r_push_deliveries enable row level security;
revoke all on public.f7r_push_config,public.f7r_push_subscriptions,public.f7r_push_messages,public.f7r_push_deliveries from public,anon,authenticated;
grant all on public.f7r_push_config,public.f7r_push_subscriptions,public.f7r_push_messages,public.f7r_push_deliveries to service_role;
grant usage,select on sequence public.f7r_push_deliveries_id_seq to service_role;
create function public.f7r_push_create(actor uuid,message_id uuid,message_title text,message_body text)
returns uuid language plpgsql security invoker set search_path=public,pg_temp as $$
begin
 if not exists(select 1 from public.f7r_career_owner where user_id=actor) then raise exception 'Owner only';end if;
 perform pg_advisory_xact_lock(72841901);
 if exists(select 1 from public.f7r_push_messages where id=message_id and sender=actor) then return message_id;end if;
 if exists(select 1 from public.f7r_push_messages where created_at>now()-interval '1 minute') then raise exception 'Wait one minute before sending another announcement.';end if;
 insert into public.f7r_push_messages(id,sender,title,body) values(message_id,actor,message_title,message_body);
 insert into public.f7r_push_deliveries(message_id,subscription_id)
 select message_id,s.id from public.f7r_push_subscriptions s where exists(select 1 from public.f7r_career_links l where l.user_id=s.user_id and l.status='approved');
 return message_id;
end $$;
create function public.f7r_push_claim(job uuid)
returns setof public.f7r_push_deliveries language sql security invoker set search_path=public,pg_temp as $$
 update public.f7r_push_deliveries set status='sending',claimed_at=now()
 where id in(select id from public.f7r_push_deliveries where message_id=job and (status='pending' or (status='sending' and claimed_at<now()-interval '2 minutes')) order by id for update skip locked limit 20)
 returning *;
$$;
revoke all on function public.f7r_push_create(uuid,uuid,text,text),public.f7r_push_claim(uuid) from public,anon,authenticated;
grant execute on function public.f7r_push_create(uuid,uuid,text,text),public.f7r_push_claim(uuid) to service_role;
alter table public.f7r_push_subscriptions add column last_test_at timestamptz;
