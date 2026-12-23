-- Apply after schema.sql. Video engagement is kept separate from playback counts.
create table if not exists public.video_likes (
  video_id uuid not null references public.videos(id) on delete cascade,
  profile_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (video_id, profile_id)
);
create index if not exists video_likes_profile_idx on public.video_likes(profile_id, created_at desc);

create table if not exists public.video_comments (
  id uuid primary key default gen_random_uuid(),
  video_id uuid not null references public.videos(id) on delete cascade,
  author_id uuid not null references public.profiles(id),
  body text not null check (char_length(body) between 1 and 2000),
  state text not null default 'visible' check (state in ('visible', 'removed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists video_comments_visible_idx on public.video_comments(video_id, created_at desc, id desc) where state = 'visible';
create index if not exists video_comments_author_idx on public.video_comments(author_id, created_at desc);

alter table public.video_likes enable row level security;
alter table public.video_comments enable row level security;
-- Metadata access is mediated by API routes with server-side authorization.
