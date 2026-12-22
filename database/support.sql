-- Run after schema.sql. Support records are accessed only through authenticated API routes.
create table if not exists public.support_tickets (
  id uuid primary key default gen_random_uuid(),
  requester_id uuid not null references public.profiles(id) on delete cascade,
  requester_email text not null,
  subject text not null check (char_length(subject) between 3 and 120),
  description text not null check (char_length(description) between 10 and 5000),
  jira_key text not null unique,
  status text not null default 'open' check (status in ('open','in_review','assigned','resolved')),
  assigned_team text,
  reply text,
  reply_sent_at timestamptz,
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create index if not exists support_tickets_requester on public.support_tickets(requester_id,created_at desc);
create index if not exists support_tickets_queue on public.support_tickets(status,created_at desc);
alter table public.support_tickets enable row level security;
