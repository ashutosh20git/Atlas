-- Run in the Supabase SQL editor. Create a PRIVATE Storage bucket named videos
-- with a 2 GB file limit and video/mp4, video/webm allowed MIME types.
-- Also create a PUBLIC bucket named video-posters for small JPEG thumbnails.
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null check (char_length(display_name) between 2 and 40),
  role text not null default 'student' check (role in ('student','maintainer')),
  state text not null default 'active' check (state in ('active','suspended','banned')),
  suspended_until timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.videos (
  id uuid primary key,
  uploader_id uuid not null references public.profiles(id),
  uploader_name text not null,
  subject text not null check (char_length(subject) between 1 and 80),
  title text not null check (char_length(title) between 3 and 120),
  description text not null default '' check (char_length(description)<=5000),
  status text not null default 'uploading' check (status in ('uploading','ready','failed','hidden','removed')),
  source_key text not null unique,
  poster_key text,
  mime_type text not null,
  bytes bigint not null check (bytes > 0 and bytes <= 2147483648),
  duration_s integer check (duration_s between 1 and 3600),
  view_count bigint not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.videos add column if not exists poster_key text;
create index if not exists videos_ready_new on public.videos(created_at desc) where status='ready';
create index if not exists videos_subject_new on public.videos(subject,created_at desc) where status='ready';
create index if not exists videos_owner_new on public.videos(uploader_id,created_at desc);

create or replace function public.create_profile() returns trigger language plpgsql security definer set search_path=public as $$
begin
  insert into public.profiles(id,display_name)
  values(new.id, left(coalesce(nullif(split_part(new.email,'@',1),''),'Student') || '  ',40))
  on conflict (id) do nothing;
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users for each row execute procedure public.create_profile();

alter table public.profiles enable row level security;
alter table public.videos enable row level security;
create policy "profiles read self" on public.profiles for select to authenticated using (id=auth.uid());
create policy "ready videos are public" on public.videos for select to anon,authenticated using (status='ready' or uploader_id=auth.uid());

-- The browser only writes a video object after the server has created its row.
-- All metadata writes go through authenticated API routes using the service key.
create policy "students upload own source" on storage.objects for insert to authenticated
with check (
  bucket_id='videos' and
  (storage.foldername(name))[1]='uploads' and
  (storage.foldername(name))[2]=auth.uid()::text and
  exists (
    select 1 from public.videos v join public.profiles p on p.id=v.uploader_id
    where v.source_key=name and v.uploader_id=auth.uid() and v.status='uploading'
      and p.state='active'
  )
);
