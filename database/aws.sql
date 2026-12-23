-- Atlas relational schema for Aurora PostgreSQL. Apply through a migration job,
-- not from a web request. Cognito `sub` is the immutable user ID.
create extension if not exists pgcrypto;

create table if not exists profiles (
  id uuid primary key,
  login_email text not null unique,
  display_name text not null check (char_length(display_name) between 2 and 40),
  role text not null default 'agent' check (role in ('agent', 'maintainer')),
  state text not null default 'active' check (state in ('active', 'suspended', 'banned')),
  suspended_until timestamptz,
  upload_terms_version integer not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists videos (
  id uuid primary key default gen_random_uuid(),
  uploader_id uuid not null references profiles(id),
  uploader_name text not null,
  subject text not null check (char_length(subject) between 1 and 80),
  title text not null check (char_length(title) between 3 and 120),
  description text not null default '' check (char_length(description) <= 5000),
  status text not null default 'uploading' check (status in ('uploading', 'processing', 'ready', 'failed', 'hidden', 'removed')),
  source_key text not null unique,
  poster_key text,
  hls_key text,
  qualities integer[] not null default '{}',
  mime_type text not null,
  bytes bigint not null check (bytes > 0 and bytes <= 2147483648),
  duration_s integer check (duration_s between 1 and 3600),
  view_count bigint not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (qualities <@ array[480,720]::integer[]),
  check (status <> 'ready' or (hls_key is not null and cardinality(qualities) > 0))
);
create index if not exists videos_ready_new on videos(created_at desc, id desc) where status = 'ready';
create index if not exists videos_subject_new on videos(subject, created_at desc, id desc) where status = 'ready';
create index if not exists videos_owner_new on videos(uploader_id, created_at desc, id desc);
create index if not exists videos_search on videos using gin(to_tsvector('simple', title || ' ' || description)) where status = 'ready';

create table if not exists upload_sessions (
  video_id uuid primary key references videos(id) on delete cascade,
  s3_upload_id text not null,
  expires_at timestamptz not null,
  completed_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists processing_jobs (
  video_id uuid primary key references videos(id) on delete cascade,
  mediaconvert_job_id text unique,
  attempts smallint not null default 0,
  submitted_at timestamptz,
  completed_at timestamptz,
  error_message text
);

create table if not exists channel_subscriptions (
  subscriber_id uuid not null references profiles(id) on delete cascade,
  channel_id uuid not null references profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (subscriber_id, channel_id),
  check (subscriber_id <> channel_id)
);
create index if not exists channel_subscriptions_channel on channel_subscriptions(channel_id, subscriber_id);

create table if not exists video_likes (
  video_id uuid not null references videos(id) on delete cascade,
  profile_id uuid not null references profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (video_id, profile_id)
);
create index if not exists video_likes_profile on video_likes(profile_id, created_at desc);

create table if not exists video_comments (
  id uuid primary key default gen_random_uuid(),
  video_id uuid not null references videos(id) on delete cascade,
  author_id uuid not null references profiles(id),
  body text not null check (char_length(body) between 1 and 2000),
  state text not null default 'visible' check (state in ('visible', 'removed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists video_comments_visible on video_comments(video_id, created_at desc, id desc) where state = 'visible';
create index if not exists video_comments_author_rate on video_comments(author_id, created_at desc);

-- A publishing transaction inserts one event. A separate worker fans out
-- subscriber notifications in bounded batches with an idempotent key.
create table if not exists publication_events (
  id uuid primary key default gen_random_uuid(),
  video_id uuid not null unique references videos(id),
  channel_id uuid not null references profiles(id),
  created_at timestamptz not null default now(),
  last_subscriber_id uuid,
  finished_at timestamptz
);
create index if not exists publication_events_pending on publication_events(created_at) where finished_at is null;

create table if not exists notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_id uuid not null references profiles(id) on delete cascade,
  channel_id uuid not null references profiles(id),
  video_id uuid not null references videos(id),
  title text not null,
  created_at timestamptz not null default now(),
  read_at timestamptz,
  unique (recipient_id, video_id)
);
create index if not exists notifications_recipient on notifications(recipient_id, created_at desc, id desc);

create table if not exists moderation_events (
  id uuid primary key default gen_random_uuid(),
  moderator_id uuid not null references profiles(id),
  action text not null,
  target_type text not null,
  target_id uuid not null,
  reason text not null,
  created_at timestamptz not null default now()
);
create index if not exists moderation_events_new on moderation_events(created_at desc);

create table if not exists request_limits (
  principal text not null,
  action text not null,
  window_start timestamptz not null,
  requests integer not null check (requests >= 0),
  primary key (principal, action, window_start)
);
create index if not exists request_limits_expiry on request_limits(window_start);
