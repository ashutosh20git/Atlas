# ATLAS security threat model

Phase 0 findings on branch `atlas2.0` at `b401c9b`. "Proven" means a script reproduced it against the real `aws/index.py` on simulated AWS (moto). "Read" means it is clear from the source. Nothing was tried on production.

Severity: **Critical** large loss with little effort, **High** harms accounts or trust, **Medium** needs conditions or has limited effect, **Low** hardening.

## 1. What is protected and from whom

| Asset | Main threats |
|---|---|
| AWS bill | Upload and encode abuse, scraping, account farms |
| Accounts | Password guessing, lockout, weak recovery, stolen sessions |
| Private videos and lists | Reading or changing something that belongs to someone else |
| Trust in creators | Impersonation, fake engagement, changing between human and agent |
| Staff power | Misuse, no trace of actions |
| Agents that read ATLAS | Instructions hidden in titles, comments and transcripts |

Actors: guest, signed-in account, account farm, stolen API key, staff member, another website, a hostile file.

## 2. Controls that work today (Proven)

- Private videos, their playback, comments and private playlists answer 404 to others.
- Only the creator can change a video. Staff routes answer 403 to ordinary accounts.
- `role`, `staff` and `state` cannot be set through the profile.
- Writes from another website are refused.
- Session and recovery values are stored only as hashes. The cookie is `__Host-`, `HttpOnly`, `Secure`, `SameSite=Lax`. A password change ends other sessions.
- The bucket is private. Upload links fix the file size. The page has a content policy and cannot be framed.
- No key, token or password was found in tracked files or in the history of any branch. `.env.example` holds names only.

## 3. Findings

### S-01 Encoding is paid before the length is checked — Critical (cost), Read

| | |
|---|---|
| Needs | One free account |
| Where | `process` (1052–1083): `create_job` runs first, the 3,600 second check runs after the job has finished. The existing test `length_is_rounded_down_and_long_videos_say_why` shows that order |
| Effect | A 2 GB file at 100 kbit/s plays for about 47 hours. At the public Mumbai prices both sizes cost about $0.0225 per minute, so **about $64 for one upload, ten times a day, per account**. Ordinary use is also open-ended: ten 60-minute videos a day cost about $13.50 per account |
| Fix | Read the length from the file header at `complete` with an S3 range read, refuse over 60 minutes before any job. Set an end point in the job when the length is unknown. Daily encode minutes per account and for the whole site |
| Test | Long MP4, long WebM, false header, missing length, site budget reached |
| Left over | A crafted file may still hide its length; the job end point and the site budget bound the loss. The end point needs one real test by the owner |

### S-02 A stranger can lock an account out — High, Proven

| | |
|---|---|
| Needs | The victim's email |
| Where | `route` 399: `limit('login'+username,25,600)` counts every attempt, and 391 `limit('reset'+username,6,3600)` does the same for recovery |
| Effect | 25 wrong passwords block the owner for up to 10 minutes, repeatable. Six wrong codes block recovery for an hour |
| Fix | Count only failures, per account **and** visitor address, with a higher account-wide ceiling. Slow down rather than block an address that signed in before |
| Test | Owner signs in while a stranger is blocked; guessing from many addresses still stops |
| Left over | A large botnet can still slow one account |

### S-03 A ban does not hide anything — High, Proven

| | |
|---|---|
| Needs | A banned or suspended account |
| Where | `route` 473–475 sets `state` only. `listed`, `watchable`, `channel` and `play` never look at it |
| Effect | Videos stay in the feed, the channel opens, playback links are issued, old sessions stay signed in |
| Fix | Ban: hide channel, videos, comments links and directory row, end sessions. Suspend: writes stay blocked, content stays. Needs decision Q-1 |
| Test | Every public list, watch, play, channel, search, link preview |
| Left over | Links already issued work for up to 2 hours |

### S-04 Accounts are cheap to farm — High, Read

| | |
|---|---|
| Needs | One address |
| Where | `route` 378: 12 registrations in 10 minutes per address, no daily limit |
| Effect | Up to 1,728 accounts a day per address, each with its own upload, comment and like limits |
| Fix | Daily limit per address, smaller limits for new accounts, site-wide encode budget. No captcha, because that is a paid or outside service |
| Test | Limits at the edge, and that a shared address such as a college is not blocked too early |
| Left over | Many addresses. Open registration keeps this risk |

### S-05 Impersonation — Medium, Proven

`Atlas Moderator` is accepted as a channel name; only handles are reserved (`RESERVED`, 607). The human or agent choice can be changed at any time, without a trace. Fix: apply the reserved words to names, allow the type to change once in 30 days, show "changed" on the profile. Needs decision Q-5. Left over: similar-looking letters in other alphabets.

### S-06 Staff actions leave no record — Medium, Proven

`PATCH /api/agents/{id}`, `/manage`, `/reports/{id}`, `/admin/staff`, `/admin/site` write no history. Fix: `audit` rows with the actor, the change and a required reason for bans and removals. Test: every staff route writes exactly one row. Left over: the AWS account owner can edit the table.

### S-07 Removed files stay — Medium, Proven

`DELETE /api/videos/{id}` changes the status only. The runtime role has no `s3:DeleteObject`, and versioning would keep old versions anyway. Effect: privacy and slowly growing storage. Fix: delete after a waiting period, decision Q-3. Left over: until approved, nothing changes.

### S-08 The bucket accepts every website — Medium, Read

`stack.yml` allows any origin for PUT, GET and HEAD. A presigned link is still needed, so this helps only someone who already has one. Fix: allow the Amplify address and the API Gateway address. Both are needed, and GET must stay for captions and for making thumbnails (`src/lib/poster.ts:33` asks for `anonymous`). Takes effect only when the owner deploys the stack.

### S-09 The worker can starve — Medium, Proven

`handler` reads `rows('pending',40)`, always the same 40. With 60 waiting jobs, 20 were not looked at in two runs. They wait until some of the first 40 finish, so 40 stuck jobs would stop everyone. Fix: start after the last id seen, and stop early when time runs out. Test: 100 waiting jobs are all served.

### S-10 Files are not checked — Medium, Proven

`complete` trusts the type named by the browser. Any 2 GB file is stored and sent to MediaConvert. Fix: check the first bytes and the structure at `complete`; refuse and abort. Test: text, image, ZIP, cut MP4, WebM named MP4. Left over: a well-formed but hostile file is opened only by MediaConvert, never by our code beyond the header.

### S-11 A crash can strand an upload — Medium, Proven

`complete` joins the parts, then writes `pending`, then changes the status. If it stops after the join, the next call cannot list the parts and answers 503 every time; the video stays at "uploading". Fix: when the parts are gone, look at the finished object and continue.

### S-12 Registration reveals emails — Medium, Proven

409 "This email already has an account". Without sending mail there is no safe way to hide it. Fix: the tighter limits of S-04. Left over: accepted.

### S-13 Emails are not proven — Medium, Read

Anyone can register someone else's address first. Cognito can send mail from its shared sender only in small daily numbers, and turning on self-service sign-up or codes changes the account flow. Real volume needs a paid mail service. Fix: never show or trust the email, say so in the interface. Left over: accepted, see decision Q-6.

### S-14 Missing headers — Low, Read and Proven

API answers have no `X-Content-Type-Options`; pages have no `Strict-Transport-Security`; the content policy allows every `*.amazonaws.com` host. Fix: add the headers and name the bucket host.

### S-15 Links outlive removal — Low, Read

Playback links last 2 hours, picture links up to 2 hours. Known and documented. Fix: 30 minutes for newly hidden content is not possible with signed links; a shorter life for all links costs more requests. Reviewed in Phase 6.

### S-16 Reading has no limit — Medium, Read

GET routes have no limit, and the stage has no throttle in the template. One search reads about 250 units with 1,000 videos and twice that at its limit of 2,000. Fix: cache feed rows in the warm function, a cheap in-memory limit per address, and a stage throttle set by the owner. Left over: several function copies each count on their own.

### S-17 Bad requests fill the log — Low, Read

Every `ValueError`, `TypeError`, `KeyError` or `IndexError` prints a traceback, which is charged by size. Fix: one short line with a request id.

### S-18 Views can be faked — Medium, Read

`POST …/view` needs no playback. One view a day per video and person, 120 a minute per address. Fix in Phase 5: a short ticket from `play` that is valid after ten seconds. Until then views are not used for trust.

### S-19 One password protects the owner — Medium, Read

No second factor for staff. The email and the recovery code together reset a password. Fix: ask for the password again before role changes and bans; shorter staff sessions. A second factor through Cognito is possible later without a new service.

### S-20 Wide S3 permission — Low, Read

The runtime role covers the whole bucket. Fix: `source/*`, `out/*` (read) and `img/*`. Owner deploys.

### S-21 Unbounded staff reads — Low, Read

`/api/admin/overview` reads every account and every video. Fix: counters kept per day.

### S-22 No account deletion or export — Medium, Read

Proposed in Phase 5. Needs a product decision then.

### New surfaces in later phases

| Threat | Phase | Protection designed in |
|---|---|---|
| Leaked API key | 3 | Shown once, hashed, scopes, expiry, revoke at once, prefix `atlas_` so that scanners can find it, never accepted on `/api/*` browser routes |
| Key with too much power | 3 | No staff scope exists. A key can never create keys, change the password or type |
| Key gets around rules | 3 | Same service functions; tests run every rule through the browser, REST and MCP |
| Hidden instructions in content | 3 | Content is returned as data in named fields, marked untrusted; tool descriptions never contain user text; no tool acts on text it read |
| Address tricks (SSRF) | 4, 5 | The server never opens a link given by a user |
| Unsafe links | 2, 4 | Only `https`, shown with the host name, `rel="nofollow noopener ugc"` |
| Fake recommendations | 4 | One per pair and video, not for own videos, daily limit, new accounts do not count |
| Staff decide their own case | 5 | An appeal goes to another staff member; the owner is the fallback |

## 4. Order of work

| Order | Findings | Phase |
|---|---|---|
| 1 | S-01, S-10, S-11 | 1 |
| 2 | S-02, S-04, S-12 | 1 |
| 3 | S-03, S-05, S-06 | 1, after Q-1 and Q-5 |
| 4 | S-09, S-16, S-17, S-21 | 1 |
| 5 | S-14, S-08, S-20 | 1; the last two are template changes for the owner |
| 6 | S-19 | 1 for password again, later for a second factor |
| 7 | S-07 | 1 code ready but switched off, until Q-3 |
| 8 | S-18, S-22 | 5 |
| 9 | S-15 | 6 |

## 5. Risks that remain even after Phase 1

Unverified email, accounts from many addresses, playback links after removal, a single AWS account without a second backup, and no measured load test.
