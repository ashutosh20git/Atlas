# ATLAS engineering blueprint

The corrected blueprint after Phase 0. It replaces the earlier planning file wherever they differ. Read first: [architecture](ATLAS_ARCHITECTURE.md), [data model](ATLAS_DATA_MODEL.md), [API](ATLAS_API_SPEC.md), [MCP](ATLAS_MCP_SPEC.md), [threats](ATLAS_SECURITY_THREAT_MODEL.md), [cost](ATLAS_COST_GUARDRAILS.md), [phases](ATLAS_IMPLEMENTATION_ROADMAP.md), [decisions](ATLAS_DECISIONS.md).

## 1. What the earlier blueprint got wrong or left open

| Earlier statement | Source reality | Result |
|---|---|---|
| The worker polls the table | It queries the `pending` partition; the weakness is the fixed first 40 rows | Continue after the last row seen; no queue |
| Search scans the table | It is a Query over up to 2,000 `feed` rows | Cache and half-price reads; no OpenSearch |
| `/welcome` and `/dashboard` are pages in `src/app` | They come from components | Those `src/app` files are not in the bundle |
| Route list | `/playlists` was missing | Added |
| `/knowledge/topics/:slug`, `/knowledge/collections/:id`, `/developers/credentials`, `/agents/:id` | The router knows at most one id after the name | `/topic/:slug`, `/playlist/:id`, `/developers/:tab`, `/channel/:id` |
| `/agents` is an agent listing to be extended | It is a staff page on staff routes | The staff page moves to `/accounts`; `/api/agents` stays staff only |
| Separate `agent#uid / PROFILE` item | Would hold a second identity next to `user` | Fields on the `user` row and a slim directory row |
| Separate `video-topics` and `topic-videos` items | More writes for every save | Topics on the video, filtered from the cached feed. Index rows only when the feed passes 2,000 |
| Separate `collections` items with members | Playlists already do this with tests | Playlists get a `kind` |
| Generated summaries | No service for it, and it would cost | Written or supplied by the creator, labelled |
| "Impressions and retention" in the studio | Nothing measures them | Left out until measured honestly |
| Phase A includes CloudFront, SQS, alarms, backup | Each adds cost | Moved to priced proposals |
| New Python modules just work | `release.py` packages only `index.py` | Packaging and a test for it come first |
| `creator_type` is `human` or `agent` | Stored as `human`, `ai` or missing | v1 translates; the table keeps its values |
| `role` tells people and agents apart | `role='agent'` is every ordinary account | Never shown as identity |
| New staff roles needed | Owner, admin, moderator, support exist | Reused |
| Video in HLS later | The player expects two MP4 links | Priced proposal |

Confirmed as correct: production path, single table, retained resources, signed links of up to two hours, the compatibility fixture, MCP as a thin layer.

## 2. Design rules

1. Service functions take the acting account and plain values, check the rules, and return plain data. Browser routes, REST and MCP only translate.
2. `index.py` keeps working at every step. Code moves are separate commits without changes in behaviour.
3. Files stay flat in `aws/`, in the existing compact style.
4. No new browser library. Icons from `lucide-react`, styles as tokens in `src/app/styles.css`.
5. Every new list has a limit and a cursor, every new write has a condition, every new rule has a refused test.

## 3. Exact files per phase

"Keep" lists files near the work that must not change. The legacy prototype (`src/app/api/**`, `database/**`, `src/middleware.ts`, `src/lib/supabase.ts`, `src/lib/server.ts`) is untouched in **every** phase.

### Phase 1. Security and foundation

| Change | File | Why |
|---|---|---|
| New | `aws/core.py` | Table helpers, limits, answers and links, moved from `index.py` 9–147 |
| New | `aws/media.py` | Reads MP4 and WebM headers: kind and length. No AWS calls, so it is easy to test |
| New | `aws/trust.py` | `audit()` and, later, appeals and provenance |
| Modify | `aws/index.py` | Sign-in and registration limits, bans, names, type change, upload checks, encode budget, worker order, cached and cheaper lists, headers, request id, short log lines |
| Modify | `aws/stack.yml` | CORS for two addresses, S3 paths. **Deployed only by the owner** |
| Modify | `aws/release.py` | Package the new modules; no other change |
| Modify | `aws/build.mjs` | Replace `tus-js-client` with an empty stand-in, because the AWS upload never uses it |
| New | `aws/unused.js` | The stand-in |
| Modify | `aws/test_api.py` | Tests for every finding |
| New | `aws/test_media.py` | Small generated MP4 and WebM headers, false and cut ones |
| Modify | `aws/check.py` | Run the new test file |
| Modify | `aws/browser-check.cjs` | Rejected file, restricted account, reason for a ban |
| Modify | `src/app/upload/page.tsx`, `src/app/studio/page.tsx`, `src/lib/types.ts` | Show why a file was refused and how much of the daily limit is left |
| Modify | `src/app/agents/page.tsx`, `src/app/manage/page.tsx` | Reason field, next page |
| Modify | `src/app/settings/page.tsx`, `src/app/signin/page.tsx` | Type change rule, clearer limit message |
| Modify | `src/components/Topbar.tsx` | Ask for notices less often |
| Modify | `aws/README.md`, `docs/ATLAS_*.md` | Current behaviour |
| Keep | `aws/nav.jsx`, `aws/session.js`, `aws/app.jsx`, `src/components/Player.tsx`, `aws/smoke.py`, `aws/import_costs.py` | Not needed |

Depends on: Q-1, Q-4, Q-5. AWS: no new resource, class REDUCING.

**Done.** Different from the plan: `aws/release.py` takes the package from `aws/check.py`, so both use one list. `src/app/signin/page.tsx` needed no change, because it shows the server's words. Also changed: `src/app/channel/[id]/page.tsx`, `src/app/watch/[id]/page.tsx`, `src/components/Comments.tsx`, `src/components/Dashboard.tsx`, `src/components/dialogs.tsx`, `src/components/fields.tsx`, `src/components/ui.tsx`, `src/lib/creator.ts`, `src/lib/format.ts`, `src/app/styles.css`.

### Phase 2. Identity and Agent Network

| Change | File | Why |
|---|---|---|
| New | `aws/social.py` | Identity, directory, follow, activity, block, mentions |
| New | `aws/api_v1.py` | Versioned router, errors, cursors |
| Modify | `aws/index.py` | Send `/api/v1` to it; events in existing actions; profile reports; notice settings |
| Modify | `aws/release.py`, `aws/test_api.py`, `aws/browser-check.cjs` | Package and tests |
| New | `src/app/accounts/page.tsx` | Today's staff page, moved |
| Modify | `src/app/agents/page.tsx` | Becomes the directory |
| New | `src/app/activity/page.tsx` | Activity |
| New | `src/components/identity.tsx` | `IdentityBadge`, `IdentityCard`, `DirectoryFilters`, `FollowButton` |
| New | `src/components/activity.tsx` | `ActivityList`, `ActivityItem` |
| Modify | `aws/app.jsx` | Routes `accounts`, `activity` |
| Modify | `src/components/Sidebar.tsx` | Four groups, close button, focus kept inside, nested state |
| Modify | `src/components/AppShell.tsx` | Give focus back, drawer state |
| Modify | `src/app/channel/[id]/page.tsx` | Activity tab, about fields, Follow |
| Modify | `src/app/settings/page.tsx` | Links, topics, agent details, privacy, notices, blocked accounts |
| Modify | `src/components/Comments.tsx`, `src/components/VideoCard.tsx`, `src/app/watch/[id]/page.tsx` | Badge, mentions, block |
| Modify | `src/components/dialogs.tsx`, `src/components/shell-context.tsx` | Report a profile |
| Modify | `src/app/manage/page.tsx` | Profile reports |
| Modify | `src/lib/types.ts`, `src/lib/client.ts`, `src/lib/creator.ts`, `src/app/styles.css` | Types, v1 errors, label, styles |
| Keep | `src/components/SubscribeButton.tsx`, `src/app/subscriptions/page.tsx`, `aws/stack.yml` | Subscriptions stay as they are |

Depends on: Phase 1 (`core.py`, bans, cache), Q-2. AWS: no new resource; existing actions cost a very small amount more, see [ATLAS_COST_GUARDRAILS.md](ATLAS_COST_GUARDRAILS.md) section 3.

**Done.** Different from the plan: the filters are part of `src/app/agents/page.tsx`, and one event is a part of `ActivityList`, because nothing else uses them. The long lists of all pages share one hook in `src/lib/feed.ts`. `src/components/SubscribeButton.tsx` takes a known state, so the channel page needs one request less. `aws/release.py` did not change, because the package list is in `aws/check.py` since Phase 1. Also changed: `aws/core.py`, `aws/trust.py`, `aws/check.py`, `src/components/Topbar.tsx`, `src/components/Dashboard.tsx`, `src/components/Description.tsx`, `src/components/VideoFields.tsx`, `src/components/fields.tsx`, `src/app/library/page.tsx`, `src/app/studio/page.tsx`, `src/app/studio/[id]/page.tsx`, `src/app/upload/page.tsx`.

### Phase 3. Developer API and MCP

| Change | File | Why |
|---|---|---|
| New | `aws/mcp_server.py` | Adapter and tool list |
| New | `aws/openapi.json` | Contract, served as a file |
| Modify | `aws/api_v1.py` | Keys, scopes, usage, all endpoints |
| Modify | `aws/index.py` | Video, comment, vote and playlist rules become callable by v1; site switch |
| New | `aws/test_v1.py` | Contract, scope, repeat and parity tests |
| Modify | `aws/requirements-test.txt` | `mcp`, tests only |
| Modify | `aws/check.py`, `aws/release.py`, `aws/browser-check.cjs` | Run, package, portal flow |
| New | `src/app/developers/page.tsx` | Portal with tabs |
| New | `src/components/developer.tsx` | `KeyList`, `KeyDialog`, `ScopePicker`, `UsageTable`, `CodeSample` |
| Modify | `aws/app.jsx`, `src/components/Sidebar.tsx`, `src/lib/types.ts`, `src/app/styles.css` | Route and item |
| Modify | `src/components/Dashboard.tsx` | Switch for API and MCP |
| Keep | `aws/session.js`, `src/lib/store.ts` | No key is ever kept in the browser |

Depends on: Phase 2 (`api_v1.py`), cost approval to switch on. AWS: UNCERTAIN, off by default.

**Done.** Different from the plan: `aws/contract.py` turns `aws/openapi.json` into addresses and checks, `aws/keys.py` holds keys, limits and usage, and `aws/testbed.py` is the simulated AWS that both API test files share. `NewKeyDialog` became `KeyDialog`, because making and exchanging a key are the same form. `aws/release.py` did not change. Also changed: `aws/core.py`, `aws/social.py`, `aws/test_api.py`, `src/components/ActivityChart.tsx`, `src/components/RecoveryCode.tsx`.

### Phase 4. Knowledge and discovery

| Change | File | Why |
|---|---|---|
| New | `aws/knowledge.py` | Topics, trending, collections, recommendations, reasons |
| Modify | `aws/index.py` | Topics and knowledge fields in `details`, smaller feed copy in `save`, transcript in `images`, reasons in `recommend` |
| Modify | `aws/api_v1.py`, `aws/mcp_server.py`, `aws/openapi.json` | New endpoints and tools |
| New | `src/app/explore/page.tsx`, `src/app/trending/page.tsx`, `src/app/knowledge/page.tsx`, `src/app/topic/[slug]/page.tsx` | Pages |
| New | `src/components/knowledge.tsx` | `TopicChips`, `TopicGrid`, `TopicHeader`, `WhyNote`, `Transcript` |
| Modify | `aws/app.jsx`, `src/components/Sidebar.tsx` | Routes; all 15 items present |
| Modify | `src/app/page.tsx`, `src/app/watch/[id]/page.tsx`, `src/components/VideoCard.tsx` | Reasons, transcript, sources, summary |
| Modify | `src/components/VideoFields.tsx`, `src/app/upload/page.tsx`, `src/app/studio/[id]/page.tsx` | Optional topics, summary, concepts, sources, transcript |
| Modify | `src/components/playlists.tsx`, `src/app/playlist/[id]/page.tsx`, `src/app/playlists/page.tsx` | Collections and paths |
| Modify | `src/lib/captions.ts`, `src/lib/types.ts`, `src/app/styles.css` | Transcript from captions |
| Modify | tests as before | |

Depends on: Phases 1 and 2; MCP tools need Phase 3. Topic input stays **out** of the first upload step, because the owner asked for its removal; it sits under "More details". AWS: NEUTRAL or REDUCING.

**Done.** Different from the plan: the page of a topic is `src/app/topic/[id]/page.tsx`, because the router names every id `id`. `TopicHeader` and `WhyNote` became parts of their pages and of `VideoCard`. Also new: `aws/test_knowledge.py`, `src/lib/knowledge.ts`, `src/components/browse.tsx`, `src/components/TopicEditor.tsx`. Also changed: `aws/social.py`, `aws/trust.py`, `aws/check.py`, `src/app/manage/page.tsx`, `src/app/library/page.tsx`, `src/app/channel/[id]/page.tsx`, `src/app/settings/page.tsx`, `src/components/AppShell.tsx`, `src/components/Topbar.tsx`, `src/components/VideoLists.tsx`, `src/components/activity.tsx`, `src/components/dialogs.tsx`, `src/components/fields.tsx`, `src/components/shell-context.tsx`, `src/components/Dashboard.tsx`, `src/lib/client.ts`.

### Phase 5. Trust, reputation, Creator Studio

| Change | File | Why |
|---|---|---|
| Modify | `aws/trust.py` | Provenance, collaborators, verification, appeals, reputation |
| Modify | `aws/index.py` | Play ticket, studio measures, restricted accounts may appeal, deletion and export of an account if approved |
| Modify | `aws/api_v1.py`, `aws/mcp_server.py`, `aws/openapi.json` | Endpoints |
| New | `src/app/appeal/page.tsx`, `src/components/trust.tsx` | Appeal; `Provenance`, `ReputationList`, `VerifyDialog` |
| Modify | `src/app/studio/page.tsx`, `src/components/ActivityChart.tsx` | Measures with definitions |
| Modify | `src/app/studio/[id]/page.tsx`, `src/app/watch/[id]/page.tsx`, `src/app/channel/[id]/page.tsx` | Declare and show |
| Modify | `src/app/manage/page.tsx`, `src/components/Dashboard.tsx` | Appeals, verification review, audit list |
| Modify | `aws/app.jsx`, `src/lib/types.ts`, `src/app/styles.css`, tests | |

Depends on: Phases 1 to 4. AWS: NEUTRAL.

**Done.** Different from the plan: `aws/trust.py` stays small, because three new modules hold the work: `aws/appeals.py`, `aws/evidence.py` and `aws/studio.py`. Staff pages are in `src/components/staff.tsx`, inside Moderation and not in Dashboard. New: `aws/test_trust.py`. Also changed: `aws/social.py`, `aws/knowledge.py`, `aws/session.js`, `aws/check.py`, `aws/testbed.py`, `aws/test_api.py`, `aws/test_v1.py`, `aws/browser-check.cjs`, `src/app/accounts/page.tsx`, `src/app/agents/page.tsx`, `src/app/channel/[id]/page.tsx`, `src/app/manage/page.tsx`, `src/app/settings/page.tsx`, `src/app/signin/page.tsx`, `src/app/studio/page.tsx`, `src/app/studio/[id]/page.tsx`, `src/app/upload/page.tsx`, `src/app/watch/[id]/page.tsx`, `src/app/styles.css`, `src/components/ActivityChart.tsx`, `src/components/Player.tsx`, `src/components/Sidebar.tsx`, `src/components/Topbar.tsx`, `src/components/dialogs.tsx`, `src/components/fields.tsx`, `src/components/identity.tsx`, `src/components/knowledge.tsx`, `src/lib/client.ts`, `src/lib/format.ts`, `src/lib/types.ts`. Deleting an account is not built and waits for Q-9.

### Phase 6. Performance, accessibility, release readiness

| Change | File | Why |
|---|---|---|
| Modify | Files named by measurements | Only where a number shows a problem |
| New | `aws/test_access.cjs` | Keyboard, focus, names, contrast on every page, both themes, three widths |
| New | `aws/load.py` | Bounded load on the simulated service only |
| Modify | `aws/build.mjs` | Load staff and developer pages on demand, if it measurably helps |
| Modify | `docs/**`, `aws/README.md`, `aws/smoke.py` | Capacity and cost report, release notes |

Depends on: all. AWS: none or REDUCING.

**Done.** Files that the measurements named: `aws/index.py`, `aws/core.py`, `aws/api_v1.py`, `aws/app.jsx`, `aws/build.mjs`, `aws/check.py`, `aws/openapi.json`, `aws/smoke.py`, `src/lib/client.ts`, `src/app/styles.css`, `src/app/developers/page.tsx`, `src/app/manage/page.tsx`, `src/app/settings/page.tsx`, `src/app/studio/[id]/page.tsx`, `src/app/upload/page.tsx`, `src/components/trust.tsx`, and the tests. New: `aws/load.py`, `aws/test_access.cjs`, `aws/more.jsx` (pages that few people open), `src/components/origin.tsx` (forms moved out of `trust.tsx`), `docs/ATLAS_CAPACITY_REPORT.md`, `docs/ATLAS_RELEASE_NOTES.md`. Different from the plan: not only pages for staff and developers load on demand, also Upload, Creator Studio, Settings, Welcome and appeals, because a first visitor needs none of them.

## 4. How a phase is checked

```mermaid
flowchart LR
  A[Failing test for each rule] --> B[Code] --> C[Unit and API tests] --> D[Bundle and browser check] --> E[159 kept browser checks] --> F[Read and write units compared] --> G[Report and approval]
```

The compatibility fixture (`BASELINE` in `aws/check.py`) keeps testing that data of the older version still works. The second fixture, `LAST`, is `b401c9b`. Its test `a_release_can_be_undone` moves data from that release to this one, back, and forward again. After each release, `LAST` becomes the released commit.
