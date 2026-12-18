# ATLAS

Practical preparation for PICT TY E&TC Semester 6 (2026-27). Full spec: `ATLAS_BUILD_GUIDE.md`
(kept outside the repo; ask the team for it). Where the guide and the design disagree, the
guide wins on behaviour and the design wins on appearance.

## Commands

- `pnpm dev`: dev server
- `pnpm lint`, `pnpm typecheck` (runs `next typegen` first)
- `pnpm test`: Vitest unit tests (simulators, schemas, schedule, progress)
- `pnpm test:e2e`: production build, then Playwright (phone + desktop) and axe
- `pnpm build`: production build. Content is validated here: a broken file fails the build.
- `pnpm eval:viva`: guide 10.5 marking evaluation (`VIVA_PROVIDER=anthropic` makes paid calls)
- `pnpm test:db`: RLS tests on a throwaway Postgres (`DATABASE_URL_TEST`); `pnpm test:e2e:accounts` needs a test Supabase project

Before using a Next.js API, read `node_modules/next/dist/docs/` (Next 16.5, Cache Components on).

## Folders

- `content/`: syllabus data (`subjects.ts`; every library course in `library.ts`), sample timetable, one folder per experiment:
  `meta.ts`, `manual.mdx` (exports `aim`, `commonErrors`), `program.m`, `quiz.ts`, `viva.ts`
- `src/lib/sim/`: simulator maths as pure functions. No React. Tests first. PEGE maths in `sim/pege/` (Practice lab benches: the engine in `bench.ts`, one setup per experiment in `benches.ts`, view helpers in `bench-view.ts`; they drive both the 3D and 2D views)
- `src/lib/content/`: Zod schemas, loader (register new experiments in `index.ts`), program blanks
- `src/components/`: AppShell, SideNav, BottomNav, Tabs, DataTable, Button, ReviewStatus,
  NextPractical, Quiz, SimFrame, Formula, CodeBlanks, EmptyState, panels/, sim/ (shared simulator controls)
- `src/config/site.ts`: values the team must supply, and feature flags for unbuilt sections
- `supabase/migrations`: schema, RLS, storage bucket. Server writes go through `src/app/actions/` (validate, verify the user and role)
- `src/lib/viva/`: AI viva. `core` (rules, prompts), `engine` (one question's steps), providers behind `VivaModel`; tests use `fake`
- `src/lib/data/`: cached public reads (`'use cache'` + `cacheTag`); admin actions call `updateTag`
- `tests/unit`, `tests/e2e`, `tests/db`

## Content rules

- Program blanks: end a line in `program.m` with `%[blank: text]`. `% Main program` splits
  helper functions from the visible part. Run every program in Octave before committing.
- 5 quiz questions; viva bank of at least 4 basic, 5 working, 3 application.
- New content starts as `review: { status: "draft" }`.
- Write original explanations. Do not copy textbooks, other sites or faculty slides.

## Never invent

A reviewer, a review date, a past-paper citation, a usage number, a testimonial, a time
estimate or a 3GPP figure. Show "Not yet reviewed" or an empty state instead.

## Design rules (guide 5)

- Tokens only (globals.css): ink, muted, line, control, side, selected, accent, ok, error, page.
- Source Sans 3 and Source Code Pro, 14px minimum, weights 400 and 600, radius 4px, no shadows.
- Do not use: hero banners, slogans, gradients, coloured panels, card grids, decorative icons,
  emoji, badges, confetti, leaderboards, a colour per subject, or more than one filled button
  per screen. No all-caps labels.
- Controls at least 44px. Works at 360px with no sideways page scroll.
- Never use colour alone for right or wrong. Simulators work by keyboard and have a text summary.
- Hide a subject or section until it has a finished page. No dead links, no "coming soon".

## Working rules

One phase at a time; stop and report. Do not deploy, change a live database or start the next
phase unless asked. Do not weaken a check or skip a test to finish.
