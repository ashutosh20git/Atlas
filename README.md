# ATLAS

Practical preparation for Third Year E&TC students at PICT, Pune, Semester 6 (2026-27).
A student opens ATLAS the evening before a practical and is ready for it, including the viva.

Content is marked draft until a teacher checks it.

```bash
pnpm install
pnpm dev          # http://localhost:3000
pnpm test         # unit tests
pnpm test:e2e     # build, then Playwright and axe (run `pnpm exec playwright install chromium` once)
```

## Accounts (optional)

Without Supabase values the app works fully signed out, with progress kept in the browser.
To turn accounts on:

1. Create a Supabase project. Apply `supabase/migrations/*.sql` in order (SQL editor or `supabase db push`).
2. Copy `.env.example` to `.env.local` and fill the three Supabase values.
3. In Supabase Auth, turn on email sign-in and add `<site>/auth/callback` to the redirect URLs.
4. Schedule `public.purge_old_viva_text()` daily with pg_cron (see the migration).
5. Make the first admin in the SQL editor: `update public.user_roles set role = 'admin' where user_id = '<id>';`
   After that, admins set roles on `/admin`.

## Timetable and library (`/admin`)

With accounts on, admins edit the timetable on `/admin`: one practical at a time, or a CSV file
with the header `batch,subject,experiment_slug,starts_at,ends_at`. Times like `2027-01-11 10:15`
are India time; ISO times with an offset also work. Every row is checked before anything is saved,
and a row for the same batch and experiment replaces the old one. Without accounts the overview
uses `content/timetable.sample.ts`, labelled "Sample timetable".

Reviewers and admins approve students' suggested resources and add their own. Each resource needs
a source and a permission note. Files (PDF, PPTX or PNG, at most 20 MB) go straight from the browser
to the private `resources` storage bucket with a one-time upload URL; the server checks the bytes
before attaching a file, and downloads use 60-second signed links.

## AI viva (`/viva`)

Students answer three questions (basic, working, application), each with one AI follow-up,
and get feedback against the experiment's expected points. It needs accounts plus the viva
values in `.env.example`; until then the section is hidden and the Viva tab shows the question
list for self-practice.

- Limits: 5 attempts per student per day and a monthly limit for the whole site, both checked
  in one database transaction (`start_viva_attempt`). Answers are at most 1,500 characters.
- Token counts and errors are logged per month in `viva_usage`; answer text is never logged.
- "Report a wrong mark" stores the turn id in `viva_reports` for a reviewer.
- Scores stay hidden (feedback only) until the guide 10.5 evaluation passes:
  1. A teacher or TA marks the 30 answers in `tests/viva-eval/samples.ts` (fill `human`).
  2. Run it against the real model. This makes one paid model call per sample:
     `VIVA_PROVIDER=anthropic ANTHROPIC_API_KEY=... pnpm eval:viva`
  3. If `docs/viva-eval-ai.md` says PASS, set `VIVA_SHOW_SCORES=1`.

Rate limits (sign-in emails, searches, suggestions) are kept in memory per server instance. A
deployment with several instances should move them to a shared store.

Tests for the database rules run on any local Postgres:

```bash
DATABASE_URL_TEST=postgres://postgres@localhost:5432/postgres pnpm test:db
```

See `CLAUDE.md` for the folder map and the content and design rules.

## PEGE Lab

Eight experiments in `content/pege/`, with simulators in `src/lib/sim/pege/` (maths, tested
against the guide 8.2 table) and `src/components/sim/pege/` (screens). All values are ideal, for
an R load and a 24 V RMS supply unless the page says otherwise. Device curves (Expts 1 and 2)
and the PV model (Expt 8) use assumed parameters listed on the page, not datasheets.

The Expt 4 virtual bench is a 3D scene (React Three Fiber, `src/components/sim/pege/Bench3D.tsx`) that
loads only when a student opens it. Students can turn the bench, click the next cable to connect it, and see the
load voltage on the CRO screen. Without WebGL, or by choice, the same steps use a 2D drawing. Both views draw the
state from `src/lib/sim/pege/bench.ts` and `bench-view.ts`, so all rules are unit-tested once. Before release, a PEGE teacher must confirm the
connection order and the CRO probing in `src/lib/sim/pege/bench.ts` for the lab's kit.
