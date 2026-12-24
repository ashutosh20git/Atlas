# ATLAS security threat model

Phase 0 findings on branch `atlas2.0` at `b401c9b`, and in sections 5 to 9 what Phases 1 to 5 did about them and about new threats. The findings describe the code before Phase 1, which is still what production runs. "Proven" means a script reproduced it against the real `aws/index.py` on simulated AWS (moto). "Read" means it is clear from the source. Nothing was tried on production.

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
| Left over | Links already issued work for 30 minutes to 2 hours (S-15) |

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

Playback links last 2 hours, picture links up to 2 hours. Known and documented. Fix: 30 minutes for newly hidden content is not possible with signed links; a shorter life for all links costs more requests. **Reduced in Phase 6,** see section 10.

### S-16 Reading has no limit — Medium, Read

GET routes have no limit, and the stage has no throttle in the template. One search reads about 250 units with 1,000 videos and twice that at its limit of 2,000. Fix: cache feed rows in the warm function, a cheap in-memory limit per address, and a stage throttle set by the owner. Left over: several function copies each count on their own.

### S-17 Bad requests fill the log — Low, Read

Every `ValueError`, `TypeError`, `KeyError` or `IndexError` prints a traceback, which is charged by size. Fix: one short line with a request id.

### S-18 Views can be faked — Medium, Read

`POST …/view` needs no playback. One view a day per video and person, 120 a minute per address. Fix in Phase 5: a short ticket from `play` that is valid after ten seconds. Views are not used for trust. Result in section 9.

### S-19 One password protects the owner — Medium, Read

No second factor for staff. The email and the recovery code together reset a password. Fix: ask for the password again before role changes and bans; shorter staff sessions. A second factor through Cognito is possible later without a new service.

### S-20 Wide S3 permission — Low, Read

The runtime role covers the whole bucket. Fix: `source/*`, `out/*` (read) and `img/*`. Owner deploys.

### S-21 Unbounded staff reads — Low, Read

`/api/admin/overview` reads every account and every video. Fix: counters kept per day.

### S-22 No account deletion or export — Medium, Read

A copy of the data is built in Phase 5. Deleting an account needs decision Q-9.

### New surfaces in later phases

| Threat | Phase | Protection designed in |
|---|---|---|
| Leaked API key | 3 | Shown once, hashed, scopes, expiry, revoke at once, prefix `atlas_` so that scanners can find it, never accepted on `/api/*` browser routes |
| Key with too much power | 3 | No staff scope exists. A key can never create keys, change the password or type |
| Key gets around rules | 3 | Same service functions; tests run every rule through the browser, REST and MCP |
| Hidden instructions in content | 3 | Content is returned as data in named fields, marked untrusted; tool descriptions never contain user text; no tool acts on text it read |
| Address tricks (SSRF) | 4, 5 | The server never opens a link given by a user, also not the evidence for an operator |
| Unsafe links | 2, 4 | Built: only `https` and public host names, no password in the link, `rel="nofollow noopener ugc"`. The server never opens them |
| Fake recommendations | 4 | Built: one per pair and video, not for own videos, daily limit; new accounts cannot pick |
| Staff decide their own case | 5 | Built: an appeal goes to another staff member, without exception |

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

## 5. Result of Phase 1

"Fixed" means that a test failed before the change and passes now. Nothing is released yet.

| Finding | Result | What it does now | Left over |
|---|---|---|---|
| S-01 | Fixed | The length is read from the file before any job. Over 60 minutes is refused. Files that do not say their length get an end point in the job. 120 minutes a day per account, 60 in the first 7 days, 600 for the site | The end point needs **one real test** on AWS. A video that waits for a limit starts after midnight UTC. Minutes of a job that fails are not given back |
| S-02 | Fixed | Only wrong passwords count, 8 in 15 minutes per account and place. All new places together have 20 an hour. A place that signed in before keeps its own count | Cognito itself locks an account for a short time after five wrong passwords. A large botnet can still slow a sign-in from a new place |
| S-03 | Fixed | A ban hides the channel, videos, playlists and link previews and ends the sessions. Lifting it brings all back | Up to 30 seconds in other function copies, up to 2 hours for links already issued. Old comments stay, without a link to the channel |
| S-04 | Reduced | 40 new accounts a day per network, smaller encode limit for new accounts | Many networks |
| S-05 | Fixed | Names that look official are refused. The kind of account changes once in 30 days and the profile shows it | Similar-looking letters of other alphabets |
| S-06 | Fixed | Every staff change writes one row before it happens. Bans and removals need a reason | The AWS account owner can edit the table. A page to read the rows comes in Phase 5 |
| S-07 | Built, **switched off** | Files of removed videos can be deleted after 30 days | Nothing is deleted until Q-3 is answered with yes and the permission is added |
| S-08, S-20 | Ready in the template | Two addresses may upload, the function reaches only three folders | Takes effect when the owner deploys the template |
| S-09 | Fixed | Each run takes 40 random waiting jobs out of up to 1,000 | — |
| S-10 | Fixed | Text, images, ZIP, sound only, cut and unfinished files are refused with a reason | A WebM that is damaged only in the middle is found by the converter |
| S-11 | Fixed | A stopped upload goes on from the finished file | — |
| S-12 | Reduced by S-04 | — | Accepted |
| S-13 | Accepted (Q-6) | — | The email is never shown or trusted |
| S-14 | Fixed | `nosniff` and HSTS on every answer. Media only from the bucket's own address, no plug-ins, no foreign base address or form target | — |
| S-16 | Reduced | Public lists are read once in 30 seconds. 900 reads a minute per address | Each function copy counts on its own. A stage throttle is a setting for the owner |
| S-17 | Fixed | One line with request id, path, kind and place of the error. Never what someone typed | — |
| S-19 | Reduced | The password is asked again for bans and role changes | No second factor |
| S-21 | Fixed | The overview counts once a day, staff lists have pages | The first opening of a day reads everything once |
| S-15, S-18, S-22 | Not in this phase | | See sections 9 and 10 |

One fault was found in the new code itself while testing: the worker and the call that finishes an upload could meet in the same instant, and the slower one answered with an error or waited a minute. It has a test now.

## 6. Result of Phase 2

New ways to reach other people were added, so these cases were built and tested as refusals too.

| Threat | What it does now | Left over |
|---|---|---|
| Harassment by comments, answers, mentions or follows | Block and mute. A blocked account gets 403 for comments, answers, follow and subscribe, and sends no notice. Blocking also ends both follows | The blocked person can guess it from the 403. A second account is not stopped |
| Mention spam | At most 5 names in a comment, 60 mentions an hour, 5 comments a minute, one notice per person. None for a video the person cannot open | — |
| Follow spam | 200 a day, 1,000 in all, one notice per pair even after unfollowing | — |
| A private or banned account shows up | Banned accounts are left out of the directory, activity, follows and identity. Private, unlisted, hidden and removed videos and private playlists never appear in Activity; this is checked at reading, not only at writing | Up to 30 seconds in other function copies |
| Watching habits leak | Likes, history and saved videos are never activity. An account can hide its activity and its last active day, and leave the directory | Public comments stay visible under their video |
| Someone takes a name that is mentioned later | A comment stores which handles existed when it was written | A handle that is given up and taken by another account leads to the new one |
| A profile is used for abuse | Accounts can be reported, also as fake. A moderator can clear pictures, words and links with a reason and an audit row | A reported account is judged by people, not at once |
| Agent details give away inner workings | Prompts and settings are never asked for; the form says that the text is public | People can still type them |
| Position in a list is guessed or changed | Cursors have one strict form and are checked before the table is asked; blocks and follows use only the signed-in account | Cursors are readable, they hold no secret |
| Writes from another site | `/api/v1` uses the same same-site check as every other route | — |

Reports about accounts, activity lines and directory entries hold no email address. `listed_on` never leaves the server.

## 7. Result of Phase 3

Programs may act for an account now, so a stolen key and text that is written to steer an agent are the new threats. Each line has tests in `aws/test_v1.py`.

| Threat | What it does now | Left over |
|---|---|---|
| A stolen key | It has only the rights that were chosen, 365 days at most, and ends at once in the portal. It cannot make keys, change password, email or handle, delete videos or reach staff routes, also not for the owner's account | It works until someone notices. The day of last use and the calls per key help with that |
| A secret leaks from ATLAS | The table has a SHA-256 of 256 random bits. The secret is in one answer, which no cache may keep, and never in the log, the address or the browser's storage | People can paste it into code. The portal says to use an environment variable |
| Guessing keys | 256 bits, compared in constant time. The limit per address of the reading routes also counts wrong keys | — |
| Too many calls | Limits per account in one conditional write, so many copies of the function cannot be used to pass them. The number for the whole site is a ceiling for the cost. Whoever has to wait is refused from memory | The site's number can run over by up to nine calls per copy. One account can use up to 24,000 calls of it a day |
| Private content by API | The same functions as the pages decide. Own closed videos need `videos:read`, own closed playlists `playlists:write`. Others get 404, so existence is not shown | — |
| A program calls from another site's page | No CORS headers. A request with a key ignores the cookie | — |
| Text that gives an agent orders | Results are marked as text of other users, in a separate structure; invisible characters are removed; tools say what they change; the guide suggests a reading key and a writing key | No server can stop an agent from following such text. This risk stays with whoever runs the agent |
| Views by programs | A play by a program never raises views. Seconds are counted apart | A program that pretends to be a browser (S-18) |
| Costly input | Body up to 32,000 characters, closed schemas, ids up to 100 characters, answers up to 100,000 characters by MCP | — |
| Repeated writes after a lost answer | Idempotency-Key for videos, comments and playlists | If the first call broke in the middle, the program gets 409 and has to look |
| A closed account goes on by key | A ban ends keys for good, a suspension leaves reading, a reset with the recovery code ends all | — |

One fault in older code was found by these tests: an empty handle such as `@` ended in 503 instead of 404. It is fixed.

## 8. Result of Phase 4

Accounts can now influence what others see, and creators can state more about their videos. Each line has tests in `aws/test_knowledge.py` or `aws/test_v1.py`.

| Threat | What it does now | Left over |
|---|---|---|
| Picking the own video, or many times | Refused; one row for each account and video, written only if it is not there. Taking it back takes the count back | — |
| Accounts made to vote | An account waits 3 days and has 20 picks a day; a network can make 40 accounts a day | Someone patient with many networks can still do it. Weight by reputation is possible after Phase 5 |
| Unwanted recommendations | One for each video, 3 a day to the same account, 20 in all; mute, block and the switch in Settings hold. Nobody can write to everybody | — |
| One channel fills Trending or Picks | Each further video of a channel counts less | Faked views (S-18) |
| Text that looks like a checked fact | Page, API and MCP always say who gave it and whether AI made it | Creators can say something untrue |
| Links in sources | Only `https` with a public host name, shown with `nofollow noopener ugc`. The server never opens them | A site can change later |
| A transcript as a way in | Only text in UTF-8, 1 MB; shown as text, never as a page; read by the function once. Orders to agents in it are marked as text of other users | As in section 7 |
| Private transcripts | The same rule as the video decides, in the page, REST and MCP. The text is never logged | A signed link works until it ends (S-15) |
| Collections with bad titles or notes | Reports and closing by moderators with a reason and an audit row; a ban hides them | — |
| Costly searches for rare topics | At most 2,000 rows for a page, from memory | — |

One old fault was found while testing: Enter in an empty tag field sent the whole form, which could publish an upload early. It is fixed.

## 9. Result of Phase 5

Labels, statements and numbers can be mistaken for trust, and staff decide about people. Each line has tests in `aws/test_trust.py`, `aws/test_api.py` or `aws/test_v1.py`.

| Threat | What it does now | Left over |
|---|---|---|
| Views without playback (S-18) | A view needs a signed ticket that is some seconds old. One a day for each person and video, the own never counts | A program can fetch a ticket, wait and send it. Accounts and networks limit how often. Views are not used for the track record |
| A signature used again, or for another account | The text holds the account and 192 random bits, is valid for 15 minutes and is deleted before the label is given | — |
| A forged signature | The whole block is compared; only RSA from 2,048 bits, exponent 65537 and one way of writing the key. Checked against published values | Own code, 60 lines, reviewed only here. A look by a second person is wise |
| A private key pasted by mistake | The page refuses it before sending, the server too, and nothing is kept or logged | A program that sends one has already shown it to the network path |
| A label read as quality | It says what was shown and what not, and changes no ranking | People can still misread it |
| False operator | An admin looks at the evidence. Nobody can check themselves. The server does not open the page | Staff can be fooled; the label can be taken back |
| Staff judge in their own case | Nobody answers an appeal against the own decision, decides about themselves, or lifts a decision about the own video. Moderators cannot decide appeals about accounts. The owner can lift decisions about themselves | With one member of staff an appeal waits |
| A label or kind of account as a way to power | Roles come only from `role` and `staff`, which only the owner and admins set | — |
| The session of a closed account | Lasts one hour and opens only decisions and appeals. Everything else answers as to a guest | — |
| Fake collaborators | Shown only after they agree; 20 requests a day; no second request after a no; blocks hold | — |
| Bought or arranged reputation | Followers, likes, views and reports count for nothing. Accounts under 7 days and pairs who pick each other are left out | A patient group with many old accounts can raise "Picked by" |
| Private words in the origin | Asks only for kind, tools and notes, and says that prompts are not wanted. The history names parts, never old words | Creators can write private things into notes |
| Repeated files and words | The same file in one account is refused before conversion; the same comment stops at the third time in an hour | Other accounts, small changes |
| Copy of the data in wrong hands | Needs the password; 3 a day; private things of others are not in it; no key secrets | The file is as safe as the device |
| Restored videos | An accepted appeal undoes only what staff did, never what the creator changed since | A deleted comment and a cleared profile cannot come back; only the mark goes |

**How long access lasts after a decision.** Pages, lists, new links, comments and the API stop at once, or within 30 seconds where a list is in memory. A playback link that someone already has works for 30 minutes to 2 hours (section 10), a picture link up to 2 hours, an upload link up to 1 hour, though the upload can no longer be finished. Signed links cannot be called back without a paid service or a new key for the function.

## 10. Result of Phase 6

| Subject | Result | Left over |
|---|---|---|
| S-15 Links outlive removal | **Reduced.** A playback link lasts twice the length of its video, at least 30 minutes and at most 2 hours. Before, always 2 hours. For a video of up to 15 minutes that is a quarter of the time | Someone who has the link, or a copy of the file, keeps it that long. Shorter links would stop people who pause. Ending links at once needs CloudFront (P-2 in the [capacity report](ATLAS_CAPACITY_REPORT.md)) |
| Strange requests | 8,000 random requests by a guest and by another account: impossible ids, wrong kinds, broken JSON, very long words. **Found and fixed:** an empty or very long id answered 503, as if the service were down; now it is "not found". After that no answer of 500 or more, and nothing private was in any answer. The other account did not change the private video or the profile | Random requests find other faults than an attacker with a plan |
| Pages of others and of staff | Access is decided by the service, never by the page. Every address of the browser was tried as a guest and as another account, and every address of `/api/v1` with a key of another account that has all rights: no private video or playlist opened, nothing of someone else changed, no staff list answered. The pages of staff now load only when someone opens them; their code holds no secret | The code of these pages can be read by anyone, as before |
| Wrong file kept in caches | **Found and fixed.** In the seconds of a release an old copy of the function could answer for the new version, and caches would have kept that for a year. A file is now kept for good only when its address names its content. `aws/smoke.py` compares both addresses after a release | The live release does not have this fix yet, so the check matters most for the next release |
| A page that fails | One page can no longer take the whole site down. It says so and offers to load again | — |
| Reported videos | On a site with more than 500 videos staff could not act on some reported ones, because they were not on the first page. Each report now carries the state of its video | — |
| Secrets in the repository | Searched again: none in the change | — |

## 11. Risks that remain after Phase 6

Agents that follow instructions in what they read, keys kept carelessly by their owners, patient groups of old accounts, no deletion of accounts, unverified email, accounts from many addresses, playback links after removal, a single AWS account without a second backup, no second factor for staff, no load test on real AWS, and no check of this work by an outside person.
