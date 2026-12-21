-- Run after schema.sql. Create a PRIVATE Storage bucket named assignments
-- with a 25 MB per-file limit and PDF, PNG and JPEG MIME types.

create table if not exists public.assignments (
  id uuid primary key,
  uploader_id uuid not null references public.profiles(id),
  uploader_name text not null,
  branch_id text not null default 'entc' check (branch_id = 'entc'),
  semester integer not null check (semester between 1 and 8),
  subject text not null check (char_length(subject) between 1 and 80),
  academic_year text not null check (academic_year ~ '^20[0-9]{2}-[0-9]{2}$'),
  title text not null check (char_length(title) between 3 and 120),
  description text not null default '' check (char_length(description) <= 5000),
  status text not null default 'uploading' check (status in ('uploading', 'live', 'hidden', 'removed')),
  declaration_accepted_at timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.assignment_files (
  id uuid primary key,
  assignment_id uuid not null references public.assignments(id) on delete cascade,
  original_name text not null check (char_length(original_name) between 1 and 200),
  mime text not null check (mime in ('application/pdf', 'image/png', 'image/jpeg')),
  bytes bigint not null check (bytes > 0 and bytes <= 26214400),
  storage_key text not null unique,
  created_at timestamptz not null default now()
);

create index if not exists assignments_live_new on public.assignments(created_at desc) where status = 'live';
create index if not exists assignments_subject_new on public.assignments(subject, created_at desc) where status = 'live';
create index if not exists assignments_owner_new on public.assignments(uploader_id, created_at desc);
create index if not exists assignment_files_parent on public.assignment_files(assignment_id);

alter table public.assignments enable row level security;
alter table public.assignment_files enable row level security;

create policy "live assignments are public" on public.assignments for select to anon, authenticated
using (status = 'live' or uploader_id = auth.uid());

create policy "read files of visible assignments" on public.assignment_files for select to anon, authenticated
using (exists (
  select 1 from public.assignments a
  where a.id = assignment_id and (a.status = 'live' or a.uploader_id = auth.uid())
));

-- The browser sends files directly to the private bucket using the signed-in
-- student's JWT. A server-created file row is required before the upload.
create policy "students upload own assignment files" on storage.objects for insert to authenticated
with check (
  bucket_id = 'assignments' and
  (storage.foldername(name))[1] = 'uploads' and
  (storage.foldername(name))[2] = auth.uid()::text and
  exists (
    select 1 from public.assignment_files f
    join public.assignments a on a.id = f.assignment_id
    join public.profiles p on p.id = a.uploader_id
    where f.storage_key = name and a.uploader_id = auth.uid()
      and a.status = 'uploading' and p.state = 'active'
  )
);
