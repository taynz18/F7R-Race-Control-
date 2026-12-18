insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('f7r-driver-avatars','f7r-driver-avatars',false,400000,array['image/jpeg'])
on conflict(id) do nothing;
create table public.f7r_career_avatars (
 user_id uuid primary key references auth.users(id) on delete cascade,
 object_path text not null check(object_path=user_id::text||'/avatar.jpg'),
 updated_at timestamptz not null default now()
);
alter table public.f7r_career_avatars enable row level security;
revoke all on public.f7r_career_avatars from anon,authenticated;
grant all on public.f7r_career_avatars to service_role;
-- No client storage policies: all uploads require a verified profile link in the API.