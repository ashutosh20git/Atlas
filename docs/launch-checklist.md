# Launch checklist (Phase 7)

Run `pnpm launch:check` with the production environment. It writes `docs/launch-status.md`
and fails while any blocker remains. This page explains each area.

## Security (guide 12)

- **Content security policy**: `src/config/security-headers.ts`, sent on every route by `next.config.ts`.
  Allows only the app, the Supabase project (`NEXT_PUBLIC_SUPABASE_URL`), R2 if `R2_PUBLIC_URL` is set,
  and the `youtube-nocookie.com` embed. Frames of ATLAS on other sites are refused.
  Inline scripts are allowed (`'unsafe-inline'`) because Cache Components / partial prerendering rule out
  nonces; no other script source is allowed, and `unsafe-eval` is dev-only.
  Also sent: `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`; `X-Powered-By` is off.
- **Server actions** (reviewed for Phase 7): every action in `src/app/actions/` checks the user (and role for
  admin and reviewer actions) and validates its input with Zod before touching the database. Database
  rules are enforced again by RLS (`pnpm test:db`).
- **Rate limits**: sign-in, search, submissions/uploads, viva answers. They are kept in memory per server
  instance. Phase 7 fixed a bug where flooding the limiter with 10,000 new keys cleared it and unblocked
  everyone. On a host with many instances, move the limiter to a shared store.
- **Secrets**: only in env vars; `.env.example` holds names only. No `.env` file is tracked.

## Error monitoring

`src/instrumentation.ts` logs every server error as one JSON line: route, method, path without the query
string, error name, message with email addresses removed, digest. No headers, cookies or search text.
Set `ERROR_WEBHOOK_URL` (and `ERROR_WEBHOOK_TOKEN`) to also post the report to an error tracker; the team
chooses the tracker. `src/app/error.tsx` and `global-error.tsx` show a plain retry page to students.

## Performance

`node scripts/measure-load.mjs` against a production build (`pnpm build && pnpm start -p 3200`), with
mobile throttling (4x CPU, 150 ms round trip, 1.6 Mbit/s). "Usable" = a simulator control responds to a tap.
Measured on 2026-12-18 against a local server (so real hosting adds its own server time):

| Page | First paint | Usable | Transferred |
| --- | --- | --- | --- |
| itct/huffman | 628 ms | 2218 ms | 410 KB |
| itct/dmc | 636 ms | 2216 ms | 407 KB |
| itct/text-file-chain | 644 ms | 2159 ms | 397 KB |
| pege/scr-vi | 628 ms | 2146 ms | 394 KB |
| pege/semi-converter | 624 ms | 2290 ms | 426 KB |
| pege/full-converter | 620 ms | 2287 ms | 425 KB |
| pege/pwm-inverter | 652 ms | 2344 ms | 444 KB |
| pege/pv-array | 620 ms | 2233 ms | 413 KB |

The 3D bench is not part of these numbers: it loads only when a student opens the Practice lab tab.
From the tap on "Practice lab" to a drawn 3D scene: 2233 ms, 251 KB more (same throttling). Without WebGL the
2D drawing is shown instead.

All within the 3 s target. Re-run on the real host before launch.

## Backups

Nothing was bought or set up. The team chooses one:

- Supabase's daily backups (paid plans) or point-in-time recovery, or
- a scheduled `pg_dump` of the production database to storage the college controls, kept for a set time
  and restored once as a test.

Backups contain student data: keep them as private as the database, and note that a deleted account stays
in backups until they expire (say so on the privacy page once the retention period is known).

## Privacy

The privacy page covers what is stored, no trackers or rankings, export and delete, and the 180-day viva
text deletion (`supabase/migrations/20261218000200_viva_retention.sql`). Some students may be under 18:
**the college must check the privacy page and consent flow**, then set `site.privacyReviewed` and
`site.privacyContact` in `src/config/site.ts`.

## Samples and placeholders

- `content/timetable.sample.ts` is shown only when accounts are off. Sample rows in the database
  (`practical_slots.is_sample`) are removed with "Delete sample rows" on `/admin`; the launch check counts them.
- `src/config/site.ts`: `privacyContact`, `privacyReviewed`, `batches`, `allowedEmailDomains`, `syllabusUrl`.
- `src/lib/sim/pege/bench.ts`: `BENCH_CONFIRMED_BY` stays `null` until a PEGE teacher confirms all eight Practice lab setups in `benches.ts`.
- All 16 experiment pages are `draft` and show "Not yet reviewed" (listed in `docs/launch-status.md`).
