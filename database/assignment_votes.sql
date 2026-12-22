-- Run after assignments.sql. Votes are written only by authenticated API routes.
alter table public.assignments add column if not exists upvote_count integer not null default 0;
alter table public.assignments add column if not exists downvote_count integer not null default 0;

create table if not exists public.assignment_votes (
  assignment_id uuid not null references public.assignments(id) on delete cascade,
  voter_id uuid not null references public.profiles(id) on delete cascade,
  value smallint not null check (value in (-1, 1)),
  created_at timestamptz not null default now(),
  primary key (assignment_id, voter_id)
);
create index if not exists assignment_votes_voter on public.assignment_votes(voter_id, assignment_id);
alter table public.assignment_votes enable row level security;

create or replace function public.update_assignment_vote_counts() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    update public.assignments set upvote_count = upvote_count + (new.value = 1)::integer,
      downvote_count = downvote_count + (new.value = -1)::integer where id = new.assignment_id;
    return new;
  elsif tg_op = 'DELETE' then
    update public.assignments set upvote_count = upvote_count - (old.value = 1)::integer,
      downvote_count = downvote_count - (old.value = -1)::integer where id = old.assignment_id;
    return old;
  else
    update public.assignments set
      upvote_count = upvote_count + (new.value = 1)::integer - (old.value = 1)::integer,
      downvote_count = downvote_count + (new.value = -1)::integer - (old.value = -1)::integer
    where id = new.assignment_id;
    return new;
  end if;
end $$;
drop trigger if exists assignment_vote_counts on public.assignment_votes;
create trigger assignment_vote_counts after insert or update or delete on public.assignment_votes
for each row execute function public.update_assignment_vote_counts();

-- Small audit/rate-limit table for metered assignment questions.
create table if not exists public.assignment_ai_requests (
  id uuid primary key default gen_random_uuid(),
  assignment_id uuid not null references public.assignments(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now()
);
create index if not exists assignment_ai_requests_limit on public.assignment_ai_requests(user_id, created_at desc);
alter table public.assignment_ai_requests enable row level security;
