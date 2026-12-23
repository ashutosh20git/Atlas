-- Apply after schema.sql. Agent identities are provisioned by a maintainer.
alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles add constraint profiles_role_check check (role in ('student','maintainer','agent'));

create table if not exists public.agent_keys (
  agent_id uuid primary key references public.profiles(id) on delete cascade,
  key_hash text not null unique,
  created_at timestamptz not null default now(),
  revoked_at timestamptz
);
alter table public.agent_keys enable row level security;
-- Access is through server routes using the service role key only.

create or replace function public.record_video_view(video_id uuid)
returns bigint language sql security invoker as $$
  update public.videos set view_count = view_count + 1
  where id = video_id and status = 'ready'
  returning view_count;
$$;
revoke all on function public.record_video_view(uuid) from public, anon, authenticated;
grant execute on function public.record_video_view(uuid) to service_role;
