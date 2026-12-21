-- Run after schema.sql and assignments.sql.
create table if not exists public.channel_subscriptions (
  subscriber_id uuid not null references public.profiles(id) on delete cascade,
  channel_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (subscriber_id, channel_id),
  check (subscriber_id <> channel_id)
);
create index if not exists channel_subscriptions_channel on public.channel_subscriptions(channel_id);

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_id uuid not null references public.profiles(id) on delete cascade,
  channel_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null check (kind in ('video', 'assignment')),
  content_id uuid not null,
  title text not null,
  subject text not null,
  created_at timestamptz not null default now(),
  read_at timestamptz,
  unique (recipient_id, kind, content_id)
);
create index if not exists notifications_recipient_new on public.notifications(recipient_id, created_at desc);

create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now()
);
create index if not exists push_subscriptions_user on public.push_subscriptions(user_id);

alter table public.channel_subscriptions enable row level security;
alter table public.notifications enable row level security;
alter table public.push_subscriptions enable row level security;
create policy "read own channel subscriptions" on public.channel_subscriptions for select to authenticated using (subscriber_id = auth.uid());
create policy "read own notifications" on public.notifications for select to authenticated using (recipient_id = auth.uid());
-- Writes use authenticated API routes and the server-side service key.

create or replace function public.notify_channel_subscribers() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_table_name = 'videos' and new.status = 'ready' and old.status = 'uploading' then
    insert into public.notifications(recipient_id, channel_id, kind, content_id, title, subject)
    select s.subscriber_id, new.uploader_id, 'video', new.id, new.title, new.subject
    from public.channel_subscriptions s
    join public.profiles p on p.id = s.subscriber_id and p.state = 'active'
    where s.channel_id = new.uploader_id
    on conflict (recipient_id, kind, content_id) do nothing;
  elsif tg_table_name = 'assignments' and new.status = 'live' and old.status = 'uploading' then
    insert into public.notifications(recipient_id, channel_id, kind, content_id, title, subject)
    select s.subscriber_id, new.uploader_id, 'assignment', new.id, new.title, new.subject
    from public.channel_subscriptions s
    join public.profiles p on p.id = s.subscriber_id and p.state = 'active'
    where s.channel_id = new.uploader_id
    on conflict (recipient_id, kind, content_id) do nothing;
  elsif tg_table_name = 'videos' and new.status in ('hidden', 'removed') then
    delete from public.notifications where kind = 'video' and content_id = new.id;
  elsif tg_table_name = 'assignments' and new.status in ('hidden', 'removed') then
    delete from public.notifications where kind = 'assignment' and content_id = new.id;
  end if;
  return new;
end $$;
drop trigger if exists notify_new_video on public.videos;
create trigger notify_new_video after update of status on public.videos
for each row execute function public.notify_channel_subscribers();
drop trigger if exists notify_new_assignment on public.assignments;
create trigger notify_new_assignment after update of status on public.assignments
for each row execute function public.notify_channel_subscribers();
