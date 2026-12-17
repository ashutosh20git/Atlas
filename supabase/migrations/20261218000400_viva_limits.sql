-- AI viva limits, usage log and wrong-mark reports (guide 10.3, 10.4).

alter table public.viva_turns
  add column follow_up_source text check (follow_up_source in ('ai', 'bank'));

-- Token counts and errors per month. Never answer text.
create table public.viva_usage (
  month date primary key,
  calls integer not null default 0,
  errors integer not null default 0,
  input_tokens bigint not null default 0,
  output_tokens bigint not null default 0
);
alter table public.viva_usage enable row level security;
revoke all on public.viva_usage from anon, authenticated;

-- "Report a wrong mark" stores the turn id for a reviewer to look at.
create table public.viva_reports (
  id uuid primary key default gen_random_uuid(),
  turn_id uuid not null references public.viva_turns on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  created_at timestamptz not null default now(),
  unique (turn_id)
);
alter table public.viva_reports enable row level security;
revoke all on public.viva_reports from anon, authenticated;
grant select on public.viva_reports to authenticated;
create policy "viva reports: own or staff read" on public.viva_reports for select to authenticated
  using (user_id = auth.uid() or public.is_staff());

-- Starts an attempt if the student is under the daily limit and the site under the monthly
-- limit. The checks and the insert happen under one lock, so two clicks cannot both pass.
-- Days are India days.
create function public.start_viva_attempt(
  p_user uuid, p_subject text, p_slug text, p_questions text[], p_daily integer, p_monthly integer
)
returns table (attempt_id uuid, reason text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  today_start timestamptz := date_trunc('day', now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata';
  month_start timestamptz := date_trunc('month', now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata';
  new_id uuid;
begin
  if array_length(p_questions, 1) is distinct from 3 then
    raise exception 'need three questions';
  end if;
  perform pg_advisory_xact_lock(hashtext('atlas_viva_start'));
  if (select count(*) from public.viva_attempts a where a.user_id = p_user and a.created_at >= today_start) >= p_daily then
    return query select null::uuid, 'daily_limit'::text;
    return;
  end if;
  if (select count(*) from public.viva_attempts a where a.created_at >= month_start) >= p_monthly then
    return query select null::uuid, 'monthly_limit'::text;
    return;
  end if;
  insert into public.viva_attempts (user_id, subject, experiment_slug) values (p_user, p_subject, p_slug) returning id into new_id;
  insert into public.viva_turns (attempt_id, position, question_id)
    select new_id, i, p_questions[i] from generate_series(1, 3) as i;
  return query select new_id, null::text;
end;
$$;

create function public.record_viva_usage(p_calls integer, p_errors integer, p_input bigint, p_output bigint)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.viva_usage as u (month, calls, errors, input_tokens, output_tokens)
  values (date_trunc('month', now() at time zone 'Asia/Kolkata')::date, p_calls, p_errors, p_input, p_output)
  on conflict (month) do update set
    calls = u.calls + excluded.calls,
    errors = u.errors + excluded.errors,
    input_tokens = u.input_tokens + excluded.input_tokens,
    output_tokens = u.output_tokens + excluded.output_tokens;
$$;

revoke execute on function public.start_viva_attempt(uuid, text, text, text[], integer, integer) from public, anon, authenticated;
revoke execute on function public.record_viva_usage(integer, integer, bigint, bigint) from public, anon, authenticated;
grant execute on function public.start_viva_attempt(uuid, text, text, text[], integer, integer) to service_role;
grant execute on function public.record_viva_usage(integer, integer, bigint, bigint) to service_role;
