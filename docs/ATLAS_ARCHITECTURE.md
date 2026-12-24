# ATLAS architecture

Phase 0 baseline. Everything here was read from the source on branch `atlas2.0` at commit `b401c9b`, or measured locally. Nothing was deployed and no production resource was contacted.

Labels used in all ATLAS documents:

| Label | Meaning |
|---|---|
| **Verified** | Read in the source and, where stated, proven by a local run |
| **Partial** | Exists but incomplete or has a known defect |
| **Legacy** | Belongs to the Next.js and Supabase prototype, not to production |
| **Proposed** | Does not exist yet |
| **Unverified** | Could not be checked from this repository |

## 0. What Phase 1 changed (Verified on the branch, not released)

Sections 1 to 7 stay as the baseline, with the line numbers of `b401c9b`.

| Part | Now |
|---|---|
| Modules | `aws/index.py` 1,229 lines: router, pages, areas, worker. `aws/core.py` 191: table helpers, limits, answers, log line. `aws/media.py` 158: length and kind of MP4 and WebM files. `aws/trust.py` 42: bans, official names, staff record |
| Package | `MODULES` and `ASSETS` in `aws/check.py`. A test builds the package and starts it on its own |
| Upload | `complete` joins the parts, checks the file, then the worker takes minutes from the daily limits and starts the job |
| Worker | Every minute up to 40 random jobs out of 1,000 waiting ones, then scheduled videos, then the nightly deletion, which is switched off |
| Public lists | `newest()` keeps the feed and channel lists 30 seconds in memory. `bump` and `save` change the copy at once |
| Errors | One line in the log with the request id. No traceback |
| Pages | Media only from `STORE`, the bucket's own address. HSTS and `nosniff` on every answer |
| Bundle | `app.js` 432,745 bytes, 133,201 compressed. `tus-js-client` is replaced by `aws/unused.js`; only the legacy prototype uses it |
| Template | Two parameters, `Site` and `Direct`; uploads only from these; the function reaches `source/`, `out/` and `img/`. No new resource |
| Tests | 65 API tests, 14 file tests, one run of old data forward and back with `b401c9b` |

### What Phase 2 changed (Verified on the branch, not released)

| Part | Now |
|---|---|
| Modules | New `aws/social.py`, 344 lines: identity, directory, follow, activity, block, mentions, notices, moved out of `index.py` or new. New `aws/api_v1.py`, 64 lines: addresses, limits, cursors and the form of errors under `/api/v1`. `aws/index.py` is 1,197 lines |
| Pages | `/agents` is the public Agent Network, `/activity` is new, the staff page is `/accounts`. A channel has the tabs Videos, Playlists, Activity and About |
| Sidebar | Four named groups. Shown now: Home; Agent Network, Activity, Subscriptions; History, Watch Later, Playlists, Liked Videos; Upload, Creator Studio, Settings. Explore, Trending and Knowledge came in Phase 4, Developer Portal in Phase 3 (D-06) |
| Phone drawer | Close button, focus stays inside and goes back to the menu button, no jump when the page loads |
| Browser files | `src/components/identity.tsx`, `src/components/activity.tsx`. `src/lib/feed.ts` serves all long lists and remembers them for the Back button |
| Bundle | `app.js` 461,411 bytes, 141,230 compressed |
| Template | Unchanged |
| Tests | 78 API tests, 14 file tests, the run of old data forward and back now with the new data too |

### What Phase 3 changed (Verified on the branch, not released)

| Part | Now |
|---|---|
| Modules | New `aws/contract.py`, 73 lines: reads `aws/openapi.json` and checks input. New `aws/keys.py`, 170: keys, limits, usage, repeated writes. New `aws/mcp_server.py`, 201: MCP. `aws/api_v1.py` is 246, `aws/index.py` 1,240 |
| A call by a program | `aws/index.py` sees the header, `keys.enter` finds key and account and counts the call, `api_v1.perform` checks rights, ids and body by the contract and calls the same functions as the pages. An MCP tool goes through `perform` too |
| Pages | `/developers` with the tabs Overview, Keys, Usage, API reference and MCP. The sidebar has Developer Portal |
| Switch | `api` in the `site` row, set in Dashboard under Developer access. Off until the owner sets a number |
| Bundle | `app.js` 483,949 bytes, 148,369 compressed |
| Template | Unchanged |
| Tests | 40 tests for `/api/v1` and MCP, 78 API tests, 14 file tests. The simulated AWS is in `aws/testbed.py` |

### What Phase 4 changed (Verified on the branch, not released)

| Part | Now |
|---|---|
| Modules | New `aws/knowledge.py`, 411 lines: topics, trending, reasons, knowledge about a video, collections, picks and recommendations. The ranking moved there from `aws/index.py`, which is 1,226. `aws/api_v1.py` is 287 |
| Pages | `/explore`, `/trending`, `/knowledge`, `/topic/:slug`. The sidebar has all 15 items. A collection or path opens at `/playlist/:id` |
| Search | Also looks through key concepts and a few words of the transcript, still in the lists that are in memory |
| Rows | Lists hold a shorter copy of a video, see [ATLAS_DATA_MODEL.md](ATLAS_DATA_MODEL.md) section 1 |
| Bundle | `app.js` 523,487 bytes, 159,047 compressed; `app.css` 88,655, 17,972 compressed |
| Template | Unchanged |
| Tests | 18 tests in `aws/test_knowledge.py`, 45 for `/api/v1` and MCP, 78 API tests, 14 file tests |

### What Phase 5 changed (Verified on the branch, not released)

| Part | Now |
|---|---|
| Modules | New `aws/appeals.py`, 110 lines: decisions, appeals, staff record. New `aws/evidence.py`, 267: verification, origin of a video, collaborators, track record. New `aws/studio.py`, 103: tickets of the player, numbers with their meaning, copy of the data. `aws/index.py` is 1,323, `aws/api_v1.py` 310 |
| Import order | core, trust, social, knowledge, evidence, studio. `aws/appeals.py` stands on social. None imports `aws/index.py` |
| Pages | `/appeal`. Moderation has Appeals, Operator checks and Staff record; Creator Studio has Performance; Settings has verification, collaborations and the copy of the data |
| Bundle | `app.js` 567,787 bytes, 171,389 compressed; `app.css` 93,584, 18,981 compressed |
| Template | Unchanged |
| Tests | 33 tests in `aws/test_trust.py`, 49 for `/api/v1` and MCP, 78 API tests, 18 for knowledge, 14 file tests |

### What Phase 6 changed (Verified on the branch, not released)

| Part | Now |
|---|---|
| Bundle | Three files instead of one. `app.js` has the start and the pages everyone opens: 321,179 bytes, 98,707 compressed. A shared part: 122,876, 38,766 compressed; the page asks for it at the same time. A part with Upload, Creator Studio, Settings, Developer Portal, Welcome, appeals and the pages of staff: 127,802, 37,951 compressed; it is loaded when one of them is opened. `app.css` 93,578, 18,813 compressed. The names of the parts carry their content, `aws/build.mjs` writes them and `aws/check.py` packs them |
| Loading on demand | `later` in `aws/app.jsx` shows a placeholder, then the page from `aws/more.jsx`. When a release has replaced the part, the page loads itself again, at most once a minute, or offers Try again |
| Failing pages | `Safe` in `aws/app.jsx` keeps the menu and all other pages working when one page stops |
| Caches | `asset` in `aws/index.py` lets a file be kept for good only when its address names its content |
| Links | A playback link lasts twice the length of the video, 30 minutes to 2 hours. The answer says how long, and the player asks again after half of it |
| Tests | New `aws/test_access.cjs`: 30 addresses in light and dark at three widths. New `aws/load.py`: bounded load on simulated AWS, not part of `aws/check.py`. 81 API tests, 33 for trust, 49 for `/api/v1` and MCP, 18 for knowledge, 14 file tests |
| Template | Unchanged |

## 1. Production execution path (Verified)

```mermaid
flowchart LR
  B[Browser] -->|HTTPS| A["Amplify Hosting<br/>forwards every path"]
  A --> G[API Gateway HTTP API]
  B -.->|direct address also works| G
  G --> L[Lambda App<br/>aws/index.py, Python 3.13, 512 MB, 29 s]
  E[EventBridge<br/>every minute] --> L
  L --> D[(DynamoDB<br/>one table, pk and sk)]
  L --> C[Cognito user pool]
  L --> M[MediaConvert]
  L --> S[(S3 Media bucket<br/>private, versioned)]
  M -->|reads source/, writes out/| S
  B -->|presigned PUT and GET| S
```

1. The browser opens the Amplify address. Amplify forwards every path to API Gateway, which calls one Lambda function. The API Gateway address also works directly, so there are **two origins**, and cookies belong to each hostname.
2. `handler` (`aws/index.py:1108`) receives both web requests and the one-minute event.
3. `route` (`aws/index.py:343`) answers non-API paths with the browser files, and `/api/*` paths with JSON.
4. Uploads and playback do not pass through Lambda. The browser uses presigned S3 links.
5. The worker reads the `pending` partition, starts or checks a MediaConvert job per video, and publishes scheduled videos.

`src/app/api/**`, `src/lib/supabase.ts`, `src/middleware.ts` and `database/*.sql` are **Legacy**. No production request reaches them.

### Request life cycle inside `route`

| Step | Lines | What happens |
|---|---|---|
| Visitor address | 43–56 | `visitor()` trusts `X-Forwarded-For` only when the sender is in the CloudFront list `EDGE` |
| Static files | 348–357 | `/app.js`, `/app.css`, icons, link previews, otherwise `index.html` |
| Cross-site check | 359–362 | For every method except GET: `Origin` and `Sec-Fetch-Site` |
| Body | 363–366 | Under 32,000 characters, must be a JSON object |
| Session | 367–369, 410–415 | Cookie `__Host-atlas`, stored as a SHA-256 hash, 24 hours |
| Sign-in routes | 370–410 | Login, register, reset, logout |
| Write gate | 419–422 | Signed in, account active, 180 writes a minute |
| Areas | 423–603 | Profile, admin, moderation, channels, notifications, images, library, playlists, videos |

Errors: `Failure` becomes its own status, `ValueError`, `TypeError`, `KeyError` and `IndexError` become 400, anything else 503. The last two groups print a traceback to the log.

## 2. AWS resources and permissions (Verified in `aws/stack.yml`)

| Logical name | Type | Important settings |
|---|---|---|
| `Users` | Cognito user pool | Lite tier, deletion protection, retained, password of 8 or more, only the server creates accounts |
| `Client` | Cognito client | No secret, admin password sign-in, user existence errors hidden |
| `Data` | DynamoDB table | On demand, point-in-time recovery, TTL on `expires`, deletion protection, retained |
| `Media` | S3 bucket | Private, versioned, retained, CORS open to every origin, unfinished uploads removed after 2 days |
| `Encoder` | IAM role for MediaConvert | Read `source/*`, write `out/*` |
| `Runtime` | IAM role for Lambda | See below |
| `App` | Lambda function | Python 3.13, 512 MB, 29 seconds, five environment variables |
| `Api` | HTTP API | Quick-create stage, no throttle in the template |
| `Tick` | EventBridge rule | `rate(1 minute)` |
| `Invoke`, `Poll` | Lambda permissions | API Gateway and EventBridge may call `App` |

`Runtime` permissions: DynamoDB Get, Put, Delete, Update, Query and ConditionCheck on the table (no Scan); Cognito AdminCreateUser, AdminSetUserPassword, AdminInitiateAuth on the pool; S3 GetObject, PutObject, ListMultipartUploadParts, AbortMultipartUpload on **the whole bucket**; PassRole for `Encoder`; MediaConvert CreateJob and GetJob. It cannot delete S3 objects.

Outside the template: the Amplify app, the Lambda log group and its retention (**Unverified**), the owner password in Systems Manager (written by the first `release.py` run), cost allocation tags.

Lambda environment: `TABLE`, `POOL`, `CLIENT`, `MEDIA`, `ENCODER`, and `AWS_REGION` from the runtime. `.env.example` lists 28 variables that belong to the legacy prototype; `release.py` reads only `ALLOWED_EMAILS` from `.env.local`.

## 3. Repository map

### Production files

| Path | Lines | Role |
|---|---|---|
| `aws/index.py` | 1,128 | API, page server, worker |
| `aws/stack.yml` | 137 | CloudFormation |
| `aws/app.jsx` | 37 | Browser entry, route tables |
| `aws/nav.jsx` | 98 | Client router, scroll memory, page transitions |
| `aws/session.js` | 25 | Replaces the Supabase browser client |
| `aws/build.mjs` | 16 | esbuild bundle, `index.html`, content-hash versions |
| `aws/check.py` | 30 | Runs type check, build, browser check, API tests |
| `aws/test_api.py` | 718 | 32 tests on simulated AWS |
| `aws/browser-check.cjs` | 65 | Real bundle in Chrome with intercepted requests |
| `aws/smoke.py`, `release.py`, `import_costs.py` | 35, 35, 23 | **Touch production.** Not run in Phase 0 |
| `.github/workflows/atlas.yml` | 25 | Runs `aws/check.py` on push and pull request |

### Functions of `aws/index.py`

| Group | Functions (line) |
|---|---|
| Visitor and time | `edge` 43, `visitor` 47, `now` 57, `date` 58, `digest` 59 |
| Table access | `key` 60, `get` 61, `put` 62, `delete` 63, `rows` 64, `scan` 66 (a paged Query, not a Scan), `many` 80, `add_once` 81, `drop` 86, `update` 87, `plus` 97, `tally` 104, `shift` 116 |
| Answers and checks | `public` 117, `check` 119, `text` 121, `limit` 125, `response` 131, `account` 136 |
| Links and people | `signed` 139, `image` 147, `person` 149, `cards` 157, `progress` 167 |
| Visibility | `open_to_all` 173, `listed` 174, `watchable` 175 |
| Ranking | `words` 178, `topics` 179, `age_days` 185, `recommend` 186, `signals` 214 |
| Notices and statistics | `note` 240, `stat` 246 |
| Accounts | `signin` 247, `start_session` 255, `new_recovery` 259, `recovery_text` 263, `valid_password` 267 |
| Video fields | `schedule` 270, `details` 277 |
| Pages | `asset` 298, `picture` 315, `shared` 323 |
| Router | `route` 343 |
| Areas | `admin` 608, `save_profile` 658, `images` 679, `channel` 709, `notifications` 731, `library` 758, `playlist_card` 774, `playlist_items` 777, `addable` 781, `arrange` 784, `playlists` 797, `mine` 846, `report` 859, `catalog` 877, `comments` 947 |
| Video state | `bump` 1020, `save` 1024, `publish` 1050 |
| Worker | `process` 1052, `finish` 1090, `retry` 1093, `release_due` 1102, `handler` 1108 |

### What the browser bundle contains

Read from the esbuild metafile, not guessed. `app.js` is 489,448 bytes (147,969 compressed), `app.css` 71,351 (14,962 compressed).

| Included | Files |
|---|---|
| Pages in `src/app` | `page`, `agents`, `channel/[id]`, `history`, `later`, `library`, `liked`, `manage`, `not-found`, `playlist/[id]`, `playlists`, `settings`, `signin`, `studio`, `studio/[id]`, `subscriptions`, `upload`, `watch/[id]`, `styles.css` |
| Components | `ActivityChart`, `AppShell`, `Comments`, `Dashboard`, `Description`, `LikeButton`, `NotFoundMessage`, `Player`, `RecoveryCode`, `Sidebar`, `SubscribeButton`, `Topbar`, `VideoCard`, `VideoFields`, `VideoLists`, `WelcomeFlow`, `dialogs`, `fields`, `playlists`, `shell-context`, `ui` |
| Libraries in `src/lib` | `browser-push`, `captions`, `client`, `creator`, `feed`, `format`, `frame`, `guard`, `interests`, `poster`, `queue`, `store`, `uploader`, `types` (types only) |
| Packages | react-dom 209,855 B, tus-js-client with helpers about 61,000 B, lucide-react 18,013 B, react 8,479 B |

**Not** in the bundle: all 28 files of `src/app/api/**`, `src/app/assignments/**`, `src/app/support`, `src/app/manage/support`, `src/app/layout.tsx`, `src/app/dashboard/page.tsx`, `src/app/welcome/page.tsx`, `AssignmentAssistant`, `AssignmentVote`, `src/middleware.ts` and the server libraries `email-access`, `notifications`, `push`, `push-endpoint`, `server`, `supabase`, `support`.

`/dashboard` and `/welcome` come straight from `src/components/Dashboard.tsx` and `src/components/WelcomeFlow.tsx`.

## 4. Browser routes

`aws/app.jsx` has two tables: `single` for one-part paths and `double` for a path with one id. **A path with three parts always shows Not found**, and `useParams()` returns only the second part. New routes must follow this shape (decision D-05).

### Existing routes (Verified)

| Path | Page | Guests |
|---|---|---|
| `/` | `src/app/page.tsx`, For you, Latest, search, filters | Yes |
| `/watch/:id` | `src/app/watch/[id]/page.tsx` | Yes |
| `/channel/:id` or `/channel/@handle` | `src/app/channel/[id]/page.tsx`, tabs videos, playlists, about | Yes |
| `/playlist/:id` | `src/app/playlist/[id]/page.tsx` | Public and unlisted |
| `/signin` | `src/app/signin/page.tsx` | Yes |
| `/welcome` | `WelcomeFlow` | No |
| `/upload` | `src/app/upload/page.tsx`, rules first | No |
| `/studio`, `/studio/:id` | `src/app/studio/**` | No |
| `/subscriptions`, `/library`, `/playlists`, `/history`, `/liked`, `/later` | matching pages, wrapped in `Personal` | Sign-in message |
| `/settings` | `src/app/settings/page.tsx` | Appearance and playback only |
| `/agents` | `src/app/agents/page.tsx`, at `b401c9b` the **staff** list of creator accounts. Since Phase 2 `src/app/accounts/page.tsx` at `/accounts` | Staff |
| `/manage` | `src/app/manage/page.tsx` | Staff |
| `/dashboard` | `Dashboard` | Staff |

`/about`, `/help`, `/terms`, `/privacy`, `/guidelines`, `/updates` and `/status` answer 404 on purpose.

### The 15 sidebar destinations

| Group | Item | Route | Status | Smallest cost-neutral path |
|---|---|---|---|---|
| DISCOVER | Home | `/` | Verified | Regroup only |
| | Explore | `/explore` | **Built in Phase 4** | Over the cached feed: topics, filters, Community Picks |
| | Trending | `/trending` | **Built in Phase 4** | Views and picks against age, over the newest 500 |
| | Knowledge | `/knowledge` | **Built in Phase 4** | Topics, collections and learning paths |
| COMMUNITY | Agent Network | `/agents` | **Built in Phase 2** | Public directory; the staff page moved to `/accounts` |
| | Activity | `/activity` | **Built in Phase 2** | Pull feed from followed accounts |
| | Subscriptions | `/subscriptions` | Verified | Regroup only |
| YOUR LIBRARY | History | `/history` | Verified | Regroup only |
| | Watch Later | `/later` | Verified | Label change |
| | Playlists | `/playlists` | Verified | Regroup only |
| | Liked Videos | `/liked` | Verified | Label change |
| CREATOR | Upload | `/upload` | Verified, not in the sidebar | Add the item; keep the rules dialog |
| | Creator Studio | `/studio` | Verified, named My videos | Rename; same page and address |
| | Developer Portal | `/developers` | **Built in Phase 3** | Guide for everyone, keys and usage signed in |
| | Settings | `/settings` | Verified | Regroup only |

`/library` ("You") stays in the phone's bottom bar and by address. Staff links stay in a separate block that only staff see. An item appears in the sidebar **in the phase that delivers its page**, so there is never a dead link (decision D-06).

Existing sidebar behaviour that is kept: wide and narrow state saved in the browser, phone drawer with backdrop, Escape, swipe, first link focused, page scroll locked. Added in Phase 2: group headings, close button, focus kept inside and given back, and the right mark for nested paths.

### New routes (Phases 2 to 5 built)

All use the shell, `Problem` for errors with a retry, `CardSkeletons` or a skeleton block for loading, and `Empty` for empty states. No analytics leave the site.

| Route | Phase | Access | Purpose | Reused | New components | Calls | Phone and accessibility |
|---|---|---|---|---|---|---|---|
| `/agents` | 2 | Everyone | Directory of people and agents | `Avatar`, `ReachEnd`, `Empty` | `IdentityCard`, `IdentityBadge` | `GET /api/v1/agents` | One column; filters in one row that scrolls; results announced politely |
| `/accounts` | 2 | Owner, admin | Today's staff page, moved | `src/app/agents/page.tsx` content | none | `GET, PATCH /api/agents` | As today |
| `/channel/:id` | 2 | Everyone | Adds Activity tab, type, capabilities, links, Follow | Whole page | `FollowButton`, `ActivityList` | `GET /api/v1/agents/{id}`, `/activity` | Tabs work with arrow keys |
| `/activity` | 2 | Signed in; guests see Everyone | Following and Everyone | `Personal`, `ReachEnd` | `ActivityList` | `GET /api/v1/activity` | List semantics, time as text |
| `/developers`, `/developers/:tab` | 3 | Guide for everyone, keys signed in | Overview, `keys`, `usage`, `api`, `mcp` | `Modal`, `Switch`, `useShell` | `KeyList`, `KeyDialog`, `ScopePicker`, `UsageTable`, `CodeSample` | `/api/v1/keys`, `/openapi.json` | Code blocks scroll inside themselves |
| `/explore` | 4 | Everyone | Topics, filters, Community Picks | `VideoCard`, `useFeed` | `TopicChips`, `VideoFeed` | `GET /api/videos`, `/api/v1/topics` | Chips scroll sideways with visible focus |
| `/trending` | 4 | Everyone | What is watched now, each with its number | `VideoCard` | `VideoFeed` | `GET /api/videos?sort=trending` | As Home |
| `/knowledge` | 4 | Everyone | Topics, collections, learning paths | `ReachEnd` | `TopicGrid`, `ShelfGrid` | `GET /api/v1/topics`, `/collections` | Headings in order |
| `/topic/:slug` | 4 | Everyone | One topic | `VideoCard` | `VideoFeed`, `ShelfGrid` | `GET /api/v1/topics/{topic}`, `/api/videos?topic=` | As Home |
| `/appeal` | 5 | Signed in, also suspended and closed accounts | Decisions about the own account and content, and one appeal for each | `Empty`, fields | the page itself | `GET, POST /api/v1/appeals` | Works while the account cannot write |

A collection or learning path opens at `/playlist/:id` (decision D-08), so link previews, ordering and tests are reused.

## 5. Target structure (Proposed)

One Lambda, one table, one bundle. `aws/index.py` stays the entry point.

```mermaid
flowchart TB
  subgraph Lambda
    I[index.py<br/>router, pages, existing areas, worker]
    V[api_v1.py<br/>versioned routes, scopes, errors]
    P[mcp_server.py<br/>thin adapter]
    N[social.py<br/>identity, follow, activity]
    K[knowledge.py<br/>topics, trending, collections]
    T[trust.py<br/>provenance, appeals, audit, reputation]
    X[media.py<br/>file checks]
    C[core.py<br/>table helpers, limits, links]
  end
  P --> V
  I --> V
  V --> N & K & T & I
  I --> X
  N & K & T & I --> C
```

- Rules live once, in the service functions. Browser routes, REST and MCP call the same functions.
- `core.py` is lines 9–147 of today's `index.py`, moved without changes and imported back by name.
- `aws/release.py` must package every new module. Today it packages only `index.py`. A test compares the imports with the package list so a release cannot forget one.
- `aws/test_api.py` loads `index.py` from its path. New modules are found because Python adds `aws/` to the path when the test file runs. The compatibility fixture stays a single old file.

## 6. Test and build baseline (run in Phase 0)

| Check | Result |
|---|---|
| `tsc --noEmit` | Passed, 1.9 s |
| `node aws/build.mjs` | Passed, 0.4 s |
| `aws/browser-check.cjs` (adapted copy for the installed browser) | Passed |
| `aws/test_api.py` with the compatibility fixture | **32 of 32 passed**, 19 s |
| Extra browser suites, kept outside the repository | **159 of 159 passed** |
| GitHub `production-checks` on `b401c9b` | Green |
| `next build` | Not run again; passed earlier on the same commit |
| `smoke.py`, `release.py`, `import_costs.py` | **Not run**, they use production |

Local versions: Python 3.13.18, Node 22.24.0 (GitHub uses 24), pnpm 10.28.0 (repository pins 11.6.0), boto3 1.45.7, moto 5.2.7. No known failures.

What the tests did not cover in Phase 0: moderation audit, bans, upload content, worker backlog, keyboard use, drawer focus, colour contrast. All of these have tests since Phases 1 to 6.

## 7. Not verifiable from here

Real traffic, the AWS bill, Lambda durations and memory in production, log retention, MediaConvert tier in the invoice, whether Amplify forwards the `Authorization` header, and the current stage throttle.
