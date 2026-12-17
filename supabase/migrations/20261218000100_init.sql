-- ATLAS schema, Phase 2 (ATLAS_BUILD_GUIDE.md section 9).
-- Content lives in the repo. The database stores people, progress, timetable,
-- uploaded resources and viva records only. RLS is on for every table.

create type public.app_role as enum ('student', 'contributor', 'reviewer', 'admin');
create type public.resource_kind as enum ('notes', 'slides', 'past_paper', 'assignment', 'lab_manual');
create type public.resource_status as enum ('pending', 'approved', 'rejected');
create type public.prep_step as enum ('manual', 'video', 'quiz', 'viva');

create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  display_name text check (char_length(display_name) <= 80),
  batch text check (batch is null or batch ~ '^[A-Za-z0-9-]{1,12}$'),
  email_reminders boolean not null default false,
  created_at timestamptz not null default now()
);

-- Separate table so a student can never edit their own role.
create table public.user_roles (
  user_id uuid primary key references auth.users on delete cascade,
  role public.app_role not null default 'student'
);

create table public.practical_slots (
  id uuid primary key default gen_random_uuid(),
  batch text not null,
  subject text not null,
  experiment_slug text not null,
  starts_at timestamptz not null,
  ends_at timestamptz not null check (ends_at > starts_at),
  is_sample boolean not null default false,
  unique (batch, subject, experiment_slug)
);

create table public.step_progress (
  user_id uuid references auth.users on delete cascade,
  subject text not null check (subject ~ '^[a-z0-9-]{2,40}$'),
  experiment_slug text not null check (experiment_slug ~ '^[a-z0-9-]{2,60}$'),
  step public.prep_step not null,
  best_score numeric(3,1) check (best_score between 0 and 10),
  completed_at timestamptz not null default now(),
  primary key (user_id, subject, experiment_slug, step),
  check (best_score is null or step in ('quiz', 'viva'))
);

create table public.resources (
  id uuid primary key default gen_random_uuid(),
  course text not null,
  module smallint not null check (module between 1 and 4),
  kind public.resource_kind not null,
  title text not null check (char_length(title) between 3 and 160),
  source_label text not null,
  external_url text check (external_url ~ '^https://'),
  storage_key text,
  permission_note text not null,
  status public.resource_status not null default 'pending',
  submitted_by uuid references auth.users on delete set null,
  checked_by text,
  checked_on date,
  created_at timestamptz not null default now(),
  check ((external_url is null) <> (storage_key is null))
);

create table public.viva_attempts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  subject text not null,
  experiment_slug text not null,
  status text not null default 'active' check (status in ('active', 'finished', 'abandoned')),
  score numeric(3,1) check (score between 0 and 10),
  created_at timestamptz not null default now(),
  finished_at timestamptz
);

create table public.viva_turns (
  id uuid primary key default gen_random_uuid(),
  attempt_id uuid not null references public.viva_attempts on delete cascade,
  position smallint not null check (position between 1 and 3),
  question_id text not null,
  answer text check (char_length(answer) <= 1500),
  follow_up text,
  follow_up_answer text check (char_length(follow_up_answer) <= 1500),
  grade jsonb,
  unique (attempt_id, position)
);

create index practical_slots_batch_starts on public.practical_slots (batch, starts_at);
create index resources_course_module_status on public.resources (course, module, status);
create index viva_attempts_user_created on public.viva_attempts (user_id, created_at);

-- Role checks. security definer with an empty search_path; never reads user-editable metadata.
create function public.current_role_is(r public.app_role)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.user_roles ur where ur.user_id = auth.uid() and ur.role = r);
$$;

create function public.is_staff()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.user_roles ur
    where ur.user_id = auth.uid() and ur.role in ('reviewer'::public.app_role, 'admin'::public.app_role)
  );
$$;

-- Profile and student role on sign-up.
create function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id) values (new.id);
  insert into public.user_roles (user_id, role) values (new.id, 'student');
  return new;
end;
$$;

create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_user();

-- Privileges: start from nothing, grant only what the policies below need.
revoke all on all tables in schema public from anon, authenticated;
revoke execute on function public.handle_new_user() from public, anon, authenticated;
grant usage on schema public to anon, authenticated;
grant execute on function public.current_role_is(public.app_role), public.is_staff() to anon, authenticated;

grant select, update (display_name, batch, email_reminders) on public.profiles to authenticated;
grant select on public.user_roles to authenticated;
grant select on public.practical_slots to anon, authenticated;
grant insert, update, delete on public.practical_slots to authenticated;
grant select, insert, update, delete on public.step_progress to authenticated;
grant select on public.resources to anon, authenticated;
grant insert (course, module, kind, title, source_label, external_url, storage_key, permission_note, submitted_by)
  on public.resources to authenticated;
grant update (status, checked_by, checked_on, title, module, kind, source_label, permission_note), delete
  on public.resources to authenticated;
grant select on public.viva_attempts, public.viva_turns to authenticated;

alter table public.profiles enable row level security;
alter table public.user_roles enable row level security;
alter table public.practical_slots enable row level security;
alter table public.step_progress enable row level security;
alter table public.resources enable row level security;
alter table public.viva_attempts enable row level security;
alter table public.viva_turns enable row level security;

create policy "own profile: read" on public.profiles for select to authenticated using (id = auth.uid());
create policy "own profile: update" on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

create policy "own role: read" on public.user_roles for select to authenticated
  using (user_id = auth.uid() or public.current_role_is('admin'));

create policy "slots: everyone reads" on public.practical_slots for select to anon, authenticated using (true);
create policy "slots: admin inserts" on public.practical_slots for insert to authenticated with check (public.current_role_is('admin'));
create policy "slots: admin updates" on public.practical_slots for update to authenticated
  using (public.current_role_is('admin')) with check (public.current_role_is('admin'));
create policy "slots: admin deletes" on public.practical_slots for delete to authenticated using (public.current_role_is('admin'));

create policy "progress: own read" on public.step_progress for select to authenticated using (user_id = auth.uid());
create policy "progress: own insert, not viva" on public.step_progress for insert to authenticated
  with check (user_id = auth.uid() and step <> 'viva');
create policy "progress: own update, not viva" on public.step_progress for update to authenticated
  using (user_id = auth.uid() and step <> 'viva') with check (user_id = auth.uid() and step <> 'viva');
create policy "progress: own delete, not viva" on public.step_progress for delete to authenticated
  using (user_id = auth.uid() and step <> 'viva');

create policy "resources: approved for everyone" on public.resources for select to anon, authenticated using (status = 'approved');
create policy "resources: submitter reads own" on public.resources for select to authenticated using (submitted_by = auth.uid());
create policy "resources: staff read all" on public.resources for select to authenticated using (public.is_staff());
create policy "resources: submit pending as self" on public.resources for insert to authenticated
  with check (submitted_by = auth.uid() and status = 'pending' and checked_by is null and checked_on is null);
create policy "resources: staff decide" on public.resources for update to authenticated
  using (public.is_staff()) with check (public.is_staff());
create policy "resources: staff delete" on public.resources for delete to authenticated using (public.is_staff());

create policy "viva attempts: own read" on public.viva_attempts for select to authenticated using (user_id = auth.uid());
create policy "viva turns: own read" on public.viva_turns for select to authenticated
  using (exists (select 1 from public.viva_attempts a where a.id = attempt_id and a.user_id = auth.uid()));
