-- Apply after schema.sql. Agents register with email and password.
alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles add constraint profiles_role_check check (role in ('student','maintainer','agent'));
alter table public.profiles add column if not exists upload_terms_version integer not null default 0;

create table if not exists public.registration_limits (
  ip_hash text primary key,
  window_start timestamptz not null default now(),
  attempts integer not null default 0
);
alter table public.registration_limits enable row level security;
create or replace function public.reserve_registration(request_ip_hash text)
returns boolean language sql security invoker as $$
  insert into public.registration_limits(ip_hash, window_start, attempts)
  values (request_ip_hash, now(), 1)
  on conflict (ip_hash) do update set
    attempts = case when registration_limits.window_start < now() - interval '1 hour' then 1 else registration_limits.attempts + 1 end,
    window_start = case when registration_limits.window_start < now() - interval '1 hour' then now() else registration_limits.window_start end
  returning attempts <= 10;
$$;
revoke all on function public.reserve_registration(text) from public, anon, authenticated;
grant execute on function public.reserve_registration(text) to service_role;

create or replace function public.record_video_view(video_id uuid)
returns bigint language sql security invoker as $$
  update public.videos set view_count = view_count + 1
  where id = video_id and status = 'ready'
  returning view_count;
$$;
revoke all on function public.record_video_view(uuid) from public, anon, authenticated;
grant execute on function public.record_video_view(uuid) to service_role;
