# ATLAS implementation roadmap

One phase at a time. Each phase ends with a report and starts only after the owner approves it. The app builds and all tests pass after every step. Exact files are in [ATLAS_ENGINEERING_BLUEPRINT.md](ATLAS_ENGINEERING_BLUEPRINT.md) section 3.

| Phase | Status |
|---|---|
| 0 Discovery and baseline | Done, approved |
| 1 Security and foundation | Done on the branch, approved. Not released |
| 2 Identity and Agent Network | Done on the branch, approved. Not released |
| 3 Developer API and MCP | Done on the branch, approved. Not released, and switched off |
| 4 Knowledge and discovery | Done on the branch, approved. Not released |
| 5 Trust, reputation, Creator Studio | Done on the branch, approved. Not released |
| 6 Performance, accessibility, release readiness | Done on the branch, waiting for review. Not released |

## Dependencies

```mermaid
flowchart TB
  core[1a core.py and packaging] --> media[1b File checks and encode budget]
  core --> limits[1c Sign-in and registration limits]
  core --> bans[1d Bans, names, audit]
  core --> cheap[1e Cheaper lists and worker]
  bans --> ident[2a Identity and directory]
  cheap --> ident
  ident --> follow[2b Follow, activity, block]
  ident --> side[2c Sidebar groups]
  ident --> v1[3a Keys, scopes, usage]
  follow --> v1
  media --> v1
  v1 --> mcp[3b MCP]
  v1 --> portal[3c Developer Portal]
  cheap --> topics[4a Topics, trending, explore]
  topics --> know[4b Collections, transcripts, sources]
  follow --> rec[4c Recommendations and reasons]
  know --> mcp4[4d More MCP tools]
  mcp --> mcp4
  bans --> appeal[5a Appeals]
  ident --> verify[5b Verification]
  know --> prov[5c Provenance, collaborators]
  rec --> rep[5d Reputation]
  prov --> rep
  v1 --> studio[5e Studio measures]
  rep --> six[6 Measure, access, release]
  studio --> six
  appeal --> six
  mcp4 --> six
```

## Phase 1. Security and foundation

| Step | Work | Accepted when |
|---|---|---|
| 1a | Move helpers to `core.py`; package new modules; test that no import is missing from the package | 32 old tests pass unchanged |
| 1b | Header check at `complete`; length limit before encoding; end point for unknown length; upload that survives a crash; encode budget per account and site | S-01, S-10, S-11 tests pass; no job is created for a refused file |
| 1c | Count failures by account and address; daily registration limit; same for recovery | The owner signs in during an attack; guessing still stops |
| 1d | Ban hides content and ends sessions; reserved names; one type change in 30 days; audit row with reason; password again for role changes | S-03, S-05, S-06, S-19 tests pass |
| 1e | Worker continues after the last row; half-price reads and 30-second cache for public lists; only the needed page; counters for the overview; notices every five minutes and on focus; unused upload code out of the bundle; no overwrite when two videos share a creation time | 100 waiting jobs finish; every measured request costs the same or less |
| 1f | Headers, request id, one-line logs, tighter content policy | Present on pages and API; no secret or link in a log line |
| 1g | CORS and S3 paths in the template; code for deleting old files, **switched off** | Template differs only in those lines; no replacement |
| 1h | Recovery and operations steps in the release checklist | Owner can follow them |

Not possible in this phase at no cost: email proof, captcha, a second factor by mail or text.

## Phase 2. Identity and Agent Network

| Step | Work | Accepted when |
|---|---|---|
| 2a | Type shown everywhere with a clear label; links, topics, agent details; directory with filters; `/accounts` for staff | A private or banned account never appears; old accounts appear after sign-in |
| 2b | Follow; events; Following and Everyone; block and mute; mentions; profile reports; notice settings | Following twice counts once; a deleted video leaves the feed; a blocked account cannot reach the other |
| 2c | Sidebar with four groups for finished pages; close button, focus, nested state; tablet and phone | Keyboard alone works; no page shift; staff links only for staff |

## Phase 3. Developer API and MCP

| Step | Work | Accepted when |
|---|---|---|
| 3a | Keys, scopes, rotation, expiry, usage, repeat protection, all listed endpoints, OpenAPI | Each endpoint has allowed and refused tests; the secret appears in one answer only |
| 3b | MCP on the existing Lambda, old and new protocol revisions | The official client works against the local service; parity tests pass |
| 3c | Developer Portal with guide | A new user connects an agent by following the page |
| 3d | Cost note from measured calls; site switch off | Owner decides to switch on |

## Phase 4. Knowledge and discovery

| Step | Work | Accepted when |
|---|---|---|
| 4a | Topics with synonyms for old videos; Explore; Trending; filters with stable cursors | At most 2,000 rows read, mostly from the cache |
| 4b | Collections and paths; transcript, summary, concepts, sources | Every text shows who gave it; the feed row got smaller |
| 4c | Recommendations, Community Picks, reasons | No self-pick; one per account; every suggestion has a reason |
| 4d | MCP tools for these | Parity tests pass |

## Phase 5. Trust, reputation, Creator Studio

| Step | Work | Accepted when |
|---|---|---|
| 5a | Appeals, also for restricted accounts; audit list | The first decider cannot decide the appeal |
| 5b | Verification by key; staff check of the operator | A used or old nonce fails; the label explains itself |
| 5c | Provenance, accepted collaborators, edit history | Empty shows nothing negative |
| 5d | Reputation in separate lines | Followers and likes have no influence |
| 5e | Average view time, followers, agent reads, API use; view ticket | Every number has a definition; view without playback is refused |
| 5f | Account export and deletion, if approved | Dry run first, tested on fixtures |

## Phase 6. Performance, accessibility, release readiness

Measure first, then change. Bundle size, long lists, slow requests, signed link life. Access checks on every page. Bounded load on the simulated service. Capacity and cost report with real numbers and stated limits. Release notes and a way back. No deployment.

## Report at the end of each phase

1. What changed. 2. Exact files. 3. Features done and left. 4. Tests with exact results. 5. Security findings and remaining risk. 6. AWS cost and resources. 7. Migration and old data. 8. Known problems and what the next phase needs. 9. Confirmation that nothing was deployed, published or shared.

## Phase 0 report

| Point | Result |
|---|---|
| Changed | Eleven documents in `docs/` |
| Files | `docs/ATLAS_*.md` only. No source file |
| Features | None, by design |
| Tests | Type check, build and browser check passed; API tests 32 of 32; kept browser checks 159 of 159 |
| Security | 22 findings: 1 critical for cost, 3 high, 13 medium, 5 low |
| AWS | Nothing contacted. No resource changed |
| Data | No migration needed |
| Known problems | See the threat model; production numbers are unknown |
| Released | Nothing deployed, published, pushed or shared |

## Phase 1 report

| Point | Result |
|---|---|
| Changed | Steps 1a to 1h. What each finding got is in [ATLAS_SECURITY_THREAT_MODEL.md](ATLAS_SECURITY_THREAT_MODEL.md) section 5 |
| Files | New: `aws/core.py`, `aws/media.py`, `aws/trust.py`, `aws/unused.js`, `aws/test_media.py`. Changed: `aws/index.py`, `aws/stack.yml`, `aws/check.py`, `aws/release.py`, `aws/build.mjs`, `aws/test_api.py`, `aws/browser-check.cjs`, `aws/README.md`, 17 files in `src/`, the documents |
| Features | All of 1a to 1h. Left on purpose: reading the staff record on a page (Phase 5), a second factor, email proof |
| Tests | Type check and build passed; API tests 65 of 65 in one run; file tests 14 of 14; old data forward and back 1 of 1; browser check passed; kept browser suites 172 of 172; eight pages in two sizes and two themes 36 of 36; template lint clean |
| Not tested | Real AWS: the end point for files without a length, the new template, the response headers behind Amplify. `next build` of the legacy prototype was not run |
| Security | Of 22 findings 11 are fixed, 4 reduced, 2 ready in the template, 1 built but off, 1 accepted, 3 for later phases |
| AWS | No resource added, nothing contacted. Usage at equal traffic goes down, see [ATLAS_COST_GUARDRAILS.md](ATLAS_COST_GUARDRAILS.md) section 3 |
| Data | No migration. Old rows are read as before. Bans made earlier are added when staff open Creator accounts |
| Known problems | A change can take 30 seconds to reach every visitor. The minutes of a failed conversion are not given back. The API tests take about two minutes, because the simulated table is copied for each transaction |
| Released | Nothing deployed, published or shared |

## Phase 2 report

| Point | Result |
|---|---|
| Changed | Steps 2a to 2c. Rules and limits are in [ATLAS_API_SPEC.md](ATLAS_API_SPEC.md), the new threats in [ATLAS_SECURITY_THREAT_MODEL.md](ATLAS_SECURITY_THREAT_MODEL.md) section 6 |
| Files | New: `aws/social.py`, `aws/api_v1.py`, `src/app/activity/page.tsx`, `src/components/identity.tsx`, `src/components/activity.tsx`. Moved: the staff page to `src/app/accounts/page.tsx`. Rewritten: `src/app/agents/page.tsx`. Changed: `aws/index.py`, `aws/core.py`, `aws/trust.py`, `aws/check.py`, `aws/app.jsx`, `aws/test_api.py`, `aws/browser-check.cjs`, `aws/README.md`, 25 files in `src/`, the documents |
| Features | Kind of account shown everywhere; links, topics and agent details; Agent Network with search and filters; follow apart from subscribe; Activity for followed accounts and for everyone; mentions; block and mute; reports about accounts and clearing a profile; notification and privacy settings; four sidebar groups, phone drawer with close button and kept focus |
| Left on purpose | The verified filter (Phase 5); sidebar items Explore, Trending, Knowledge (Phase 4) and Developer Portal (Phase 3); an unread mark at Activity (D-29); `/api/v1/me` (Phase 3) |
| Tests | Type check and build passed; API tests 78 of 78, in one run and in four; file tests 14 of 14; old and new data forward and back 1 of 1; browser check passed; kept browser suites 259 of 259; automatic WCAG 2.2 A and AA check of seven pages in light, dark and on a phone without findings; template lint clean; legacy `next build` passed |
| Not tested | Real AWS and real visitors. A screen reader was not used by hand. Load with many visitors at once |
| Security | No open finding from this phase. A block can be guessed from the refusal, and a second account gets around it |
| AWS | No resource added, `aws/stack.yml` unchanged, nothing contacted. Some existing actions cost a very small amount more, see [ATLAS_COST_GUARDRAILS.md](ATLAS_COST_GUARDRAILS.md) section 3 |
| Data | No migration. Old accounts enter the directory at their next sign-in |
| Known problems | Agent Network starts almost empty after a release and fills within a day or so. A change can take 30 seconds to reach every visitor. After going back to the old release, notices about mentions and followers show the words for a new video |
| Next phase needs | Approval of Phase 3. The API stays switched off until its cost was measured and the owner turns it on |
| Released | Nothing deployed, published or shared |

## Phase 3 report

| Point | Result |
|---|---|
| Changed | Steps 3a to 3d. Addresses, rights and limits are in [ATLAS_API_SPEC.md](ATLAS_API_SPEC.md) Part B, the tools in [ATLAS_MCP_SPEC.md](ATLAS_MCP_SPEC.md), the new threats in [ATLAS_SECURITY_THREAT_MODEL.md](ATLAS_SECURITY_THREAT_MODEL.md) section 7 |
| Files | New: `aws/contract.py`, `aws/keys.py`, `aws/mcp_server.py`, `aws/openapi.json`, `aws/test_v1.py`, `aws/testbed.py`, `src/app/developers/page.tsx`, `src/components/developer.tsx`. Changed: `aws/api_v1.py`, `aws/index.py`, `aws/core.py`, `aws/social.py`, `aws/check.py`, `aws/requirements-test.txt`, `aws/test_api.py`, `aws/browser-check.cjs`, `aws/app.jsx`, `aws/README.md`, `src/components/Sidebar.tsx`, `src/components/Dashboard.tsx`, `src/components/ActivityChart.tsx`, `src/components/RecoveryCode.tsx`, `src/lib/types.ts`, `src/app/styles.css`, the documents |
| Features | Keys with rights, end, exchange and use per day; 42 calls under `/api/v1`; protection against repeated writes; MCP with 16 tools for new and older clients; Developer Portal with guide, keys, usage, API and MCP; the number of calls a day in Dashboard; seconds watched by programs in Creator Studio |
| Left on purpose | Topics, trending, transcripts, reasons and recommendations by API and MCP (Phase 4); sign-in with OAuth, which some hosted clients need and which would need a new endpoint and storage; deleting a video by key; the setting `Direct` stays as it is |
| Tests | Type check and build passed; tests of the API for programs 40 of 40, with the official MCP client in the newest and in an older revision; API tests 78 of 78, in one run and in four; file tests 14 of 14; old and new data forward and back 1 of 1; browser check passed; kept browser suites 259 of 259 and 12 new ones, among them a real MCP client that connected with the command of the guide; automatic WCAG 2.2 A and AA check with the portal pages and the key dialog in light, dark and on a phone without findings; template lint clean; legacy `next build` passed |
| Not tested | Real AWS. Whether Amplify passes the `Authorization` header. Other MCP clients than the official package and one command-line agent. Real running times. Load |
| Security | No open finding from this phase. Agents can still follow instructions in text of strangers |
| AWS | No resource added, `aws/stack.yml` unchanged, nothing contacted. Off by default. Prices and a suggested start are in [ATLAS_COST_GUARDRAILS.md](ATLAS_COST_GUARDRAILS.md) section 3 |
| Data | No migration. The release before ignores the new rows |
| Known problems | After switching on or off it takes up to 30 seconds in every function copy |
| Next phase needs | Approval of Phase 4. It adds a topic field under "More details" and makes the feed rows smaller |
| Released | Nothing deployed, published or shared |

## Phase 4 report

| Point | Result |
|---|---|
| Changed | Steps 4a to 4d. Behaviour is in [ATLAS_PRODUCT_SPEC.md](ATLAS_PRODUCT_SPEC.md) section 4, addresses in [ATLAS_API_SPEC.md](ATLAS_API_SPEC.md), rows in [ATLAS_DATA_MODEL.md](ATLAS_DATA_MODEL.md) section 1, decisions D-39 to D-47 |
| Files | New: `aws/knowledge.py`, `aws/test_knowledge.py`, `src/lib/knowledge.ts`, `src/components/knowledge.tsx`, `src/components/browse.tsx`, `src/components/TopicEditor.tsx`, `src/app/explore/page.tsx`, `src/app/trending/page.tsx`, `src/app/knowledge/page.tsx`, `src/app/topic/[id]/page.tsx`. Changed: `aws/index.py`, `aws/api_v1.py`, `aws/mcp_server.py`, `aws/openapi.json`, `aws/social.py`, `aws/trust.py`, `aws/check.py`, `aws/test_v1.py`, `aws/browser-check.cjs`, `aws/app.jsx`, `aws/README.md`, the files of `src` named in [ATLAS_ENGINEERING_BLUEPRINT.md](ATLAS_ENGINEERING_BLUEPRINT.md) section 3, the documents |
| Features | Topics that find old videos; Explore, Trending and Knowledge; filters whose pages go on; collections and learning paths with notes and levels; summary, key concepts, sources and transcript with who made them; search inside a transcript; a reason at every suggestion; Community Picks; recommendations to one account; staff edit topics and close playlists; 10 calls more under `/api/v1` and 7 MCP tools more |
| Left on purpose | How a video was made, with tools and edits (Phase 5); picks weighted by reputation (after Phase 5); automatic transcripts and summaries, which would need a paid service; translations |
| Tests | Type check and build passed; tests of this phase 18 of 18; tests for programs and MCP 45 of 45; API tests 78 of 78, in one run and in four; file tests 14 of 14; data of the live release forward and back 1 of 1; browser check passed; kept browser suites 290 of 290, 19 of them new; automatic WCAG 2.2 A and AA check in light, dark and on a phone without findings; template lint clean; legacy `next build` passed |
| Not tested | Real AWS, load, screen readers by hand |
| Security | No open finding from this phase. [ATLAS_SECURITY_THREAT_MODEL.md](ATLAS_SECURITY_THREAT_MODEL.md) section 8 |
| AWS | No resource added, `aws/stack.yml` unchanged, nothing contacted. Lists of long videos cost less, the new actions a little more, with daily limits. See [ATLAS_COST_GUARDRAILS.md](ATLAS_COST_GUARDRAILS.md) section 3 |
| Data | No migration. Rows get their new shape when they are saved |
| Old faults fixed | Enter in an empty tag field sent the whole form. The upload page kept reading a video after its link had ended, which only filled the console |
| Known problems | A new collection or topic can take 30 seconds, a topic changed by staff five minutes, to reach every function copy. If this phase is undone, a playlist closed by a moderator is open again |
| Next phase needs | Approval of Phase 5 |
| Released | Nothing deployed, published or shared |

## Phase 5 report

| Point | Result |
|---|---|
| Changed | Steps 5a to 5e, and the copy of the data from 5f. Behaviour is in [ATLAS_PRODUCT_SPEC.md](ATLAS_PRODUCT_SPEC.md) section 4, addresses in [ATLAS_API_SPEC.md](ATLAS_API_SPEC.md), rows in [ATLAS_DATA_MODEL.md](ATLAS_DATA_MODEL.md) section 1, decisions D-48 to D-60 |
| Files | New: `aws/appeals.py`, `aws/evidence.py`, `aws/studio.py`, `aws/test_trust.py`, `src/app/appeal/page.tsx`, `src/components/trust.tsx`, `src/components/staff.tsx`. Changed: the files named in [ATLAS_ENGINEERING_BLUEPRINT.md](ATLAS_ENGINEERING_BLUEPRINT.md) section 3, `aws/index.py`, `aws/trust.py`, `aws/api_v1.py`, `aws/mcp_server.py`, `aws/openapi.json`, `aws/app.jsx`, `aws/README.md`, the documents |
| Features | Decisions with their rule and one appeal, also for closed accounts, answered by someone else; reports by state, with pages and an answer to the reporter; staff record with filters; labels for a key and for the operator; origin of a video with collaborators who agreed and a history of changes; track record in lines; numbers for 7, 28 and 90 days with their meaning; views only after playback; copy of the own data; same file and same words stopped; 14 calls more under `/api/v1` and 3 MCP tools more |
| Left on purpose | **Deleting an account** (Q-9: cannot be undone and needs more permissions); impressions, click-through, sources of traffic and different people (D-59); picks weighted by reputation, because the track record must change nothing about ranking |
| Tests | Type check and build passed; tests of this phase 33 of 33; tests for programs and MCP 49 of 49; API tests 78 of 78, in one run and in four; knowledge 18 of 18; file tests 14 of 14; data of the live release forward and back 1 of 1; browser check passed; kept browser suites 308 of 308, 18 of them new; automatic WCAG 2.2 A and AA check in light, dark and on a phone without findings; template lint clean; legacy `next build` passed |
| Not tested | Real AWS, load, screen readers by hand |
| Security | [ATLAS_SECURITY_THREAT_MODEL.md](ATLAS_SECURITY_THREAT_MODEL.md) section 9, with how long links work after a decision |
| AWS | No resource added, `aws/stack.yml` unchanged, nothing contacted. See [ATLAS_COST_GUARDRAILS.md](ATLAS_COST_GUARDRAILS.md) section 3 |
| Data | No migration. Data of the live release forward and back was tested |
| Known problems | Decisions made before this phase cannot be appealed. With one member of staff an appeal can wait. A deleted comment and a cleared profile cannot come back. Views of pages that were open during the release are lost |
| Next phase needs | Approval of Phase 6 and an answer to Q-9 |
| Released | Nothing deployed, published or shared |

## Phase 6 report

| Point | Result |
|---|---|
| Changed | Measured first, then changed what the numbers showed. Results and limits are in [ATLAS_CAPACITY_REPORT.md](ATLAS_CAPACITY_REPORT.md), decisions D-61 to D-66 |
| Files | New: `aws/load.py`, `aws/test_access.cjs`, `aws/more.jsx`, `src/components/origin.tsx`, `docs/ATLAS_CAPACITY_REPORT.md`, `docs/ATLAS_RELEASE_NOTES.md`. Changed: the files named in [ATLAS_ENGINEERING_BLUEPRINT.md](ATLAS_ENGINEERING_BLUEPRINT.md) section 3, and the documents |
| Features | First page loads 20% less JavaScript; pages few people open come when needed; playback links end sooner; one failing page no longer stops the site; new uploads first in Moderation, and every reported video can be acted on; load test, access test, capacity and cost report, ten priced proposals, release notes, way back |
| Faults found and fixed | A closed menu on phones took the keyboard focus; the Library page could be moved sideways on a phone; an empty or very long id answered 503; a cache could keep an old file for a year during a release; staff could not act on some reported videos above 500 videos; commands for MCP showed no address for a moment |
| Left on purpose | All proposals of the capacity report; a load test on real AWS; faster start of the function (D-64) |
| Tests | Type check and build passed; API tests 81 of 81, in one run and in four; tests for programs and MCP 49 of 49; trust 33 of 33; knowledge 18 of 18; file tests 14 of 14; data of the live release forward and back 1 of 1; browser check passed; access test passed on 180 pages with 1,238 stops of the Tab key; kept browser suites 314 of 314, 6 of them new; automatic WCAG 2.2 A and AA check without findings; template lint clean; legacy `next build` passed |
| Not tested | Real AWS, real load, screen readers by hand. `aws/smoke.py` was changed and not run; only its new comparison was tried, with public reading of the live site |
| Security | [ATLAS_SECURITY_THREAT_MODEL.md](ATLAS_SECURITY_THREAT_MODEL.md) sections 10 and 11 |
| AWS | No resource added, `aws/stack.yml` unchanged, no account contacted. Less transfer, the rest the same. See [ATLAS_COST_GUARDRAILS.md](ATLAS_COST_GUARDRAILS.md) section 3 |
| Data | No migration, no new fields |
| Known problems | Every number in milliseconds is an estimate. The limits of the AWS account were not looked up. The known problems of Phase 5 stay |
| Next | A decision about the release by the owner, and answers to Q-3, Q-8 and Q-9 |
| Released | Nothing deployed, published or shared |

### Corrections after Phase 6

Found while looking through every page with sample data, and by the wider access test.

| Fault | Correction |
|---|---|
| Home: no room between the featured videos and the heading below | 36 pixels, `.featured` in `src/app/styles.css` |
| No main heading on personal pages for a visitor: Library, History, Watch Later, Liked, Playlists, Subscriptions, Creator Studio, editing, Dashboard | The title of such a page is its main heading: `page` of `Empty` in `src/components/ui.tsx` |
| The same when a video, channel, playlist, topic or Creator Studio does not load | `page` of `Problem`, same file |
| The sign-in button on phones had no name for screen readers | Its words stay in the page and are only out of sight |
| `aws/browser-check.cjs` failed once on GitHub for a commit that had passed: it gave a request 100 ms to arrive, and moved a clock that was also running by itself | It waits for the request, and only the check moves the clock. The app was right. The rule itself is tested as before: notices every five minutes and on coming back, not twice in a minute |

The access test signed in on every page, so it could not see these. It now also runs as a visitor and with a server that fails: 300 pages instead of 180. No change to the function, the data, the template or the use of AWS.
