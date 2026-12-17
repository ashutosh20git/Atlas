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

Tests for the database rules run on any local Postgres:

```bash
DATABASE_URL_TEST=postgres://postgres@localhost:5432/postgres pnpm test:db
```

See `CLAUDE.md` for the folder map and the content and design rules.
