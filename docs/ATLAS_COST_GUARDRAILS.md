# ATLAS cost guardrails

**Rule: at the same traffic, no phase may raise the AWS bill, and no new billable resource is added without the owner's written approval.** A free tier is not permission.

Classes: **NEUTRAL** same resources and no more usage at equal traffic, **REDUCING**, **INCREASING** (needs approval), **UNCERTAIN** (off by default until measured and approved).

## 1. What is known and not known

The real bill, traffic and production durations cannot be seen from the repository. All sums below multiply **measured request sizes on simulated AWS** by **public list prices for Mumbai** (AWS price files read in December 2026). They show proportions, not the invoice. Taxes and free allowances are left out.

| Service | Price |
|---|---|
| DynamoDB | reads $0.1425 per million units, writes $0.71 per million, storage $0.285 per GB-month, point-in-time recovery $0.228 per GB-month |
| Lambda | $0.20 per million calls and $0.0000166667 per GB-second |
| HTTP API | $1.05 per million calls |
| S3 Standard | $0.025 per GB-month, writes $0.005 per 1,000, reads $0.004 per 10,000 |
| Data to the internet | $0.1093 per GB |
| CloudWatch Logs | $0.67 per GB written, $0.03 per GB-month |
| Amplify Hosting | $0.15 per GB sent |
| MediaConvert, H.264 single pass, Basic tier | 480p $0.0075 per minute, 720p $0.015 per minute up to 30 frames a second; 25% more up to 60, 50% more up to 120 |
| Cognito Lite | $0.0055 per monthly user after the free allowance |

The Basic tier is an assumption. The owner can confirm it on the invoice.

## 2. What drives the bill

| Driver | Cost of one unit |
|---|---|
| **Encoding** one source minute in both sizes | $0.0225, so $1.35 for 60 minutes |
| **Watching** one hour | at most $0.13 in 720p, $0.05 in 480p, straight from S3 |
| Storing one hour of video | at most about 1.7 GB of outputs plus the original, about $0.04 a month plus the original |
| One API call of 200 ms | about $0.000003, plus its reads |
| Watching, progress calls for one hour | $0.00065 of table use |
| Notifications, one visible tab for one hour | $0.0003 of table reads |
| 1,000 visible tabs for a whole day | about $7.40 of table reads |
| Worker when idle, per month | about $0.04, if a run takes 50 ms |

Encoding and data transfer decide the bill. Table and Lambda matter for loops, polling and long scans.

## 3. Savings that pay for new features

Phase 1 ships these **first**, so later features have room.

| Change | Class | Effect at 1,000 videos (estimated in Phase 0) |
|---|---|---|
| Refuse long and wrong files before encoding (S-01, S-10) | REDUCING | Removes the largest abuse case, about $64 for one file |
| Daily encode minutes per account and site | REDUCING | Fixed ceiling. 600 minutes a day is at most $13.50 a day |
| Eventually consistent reads for public lists | REDUCING | Half price: For you 112 → 56, search 250 → 125 units |
| Keep feed rows in the warm function for 30 s | REDUCING | Repeated Home, search and suggestion calls read 0 feed units |
| Read only the needed page for Latest | REDUCING | 135 → about 10 units |
| Ask for notifications every five minutes instead of every minute, and when the tab gets focus. Hidden tabs already stop. A notice can then show up to five minutes later | REDUCING | Up to 80% fewer of those calls |
| One log line instead of a traceback for bad requests | REDUCING | Less log volume |
| Drop the unused tus upload code from the bundle | REDUCING | 489 → 428 KB, compressed 148 → 132 KB (measured with a test build) |

A cached list can be up to 30 seconds old. Opening a video always checks the master row, so a hidden or private video never plays because of the cache.

### Measured after Phase 1

The same script on simulated AWS, before and after. The full table is in [ATLAS_DATA_MODEL.md](ATLAS_DATA_MODEL.md) section 2.

| Request at 1,000 videos | Read units before | First request | Again within 30 s |
|---|---|---|---|
| For you, signed in | 135 | 86.5 | 30 |
| Latest | 135 | 23.5 | 0 |
| Search | 250 | 135.5 | 0 |
| Notifications, one visible tab for one hour | 2,160 | at most 258 | — |
| Admin overview | 268 | 254.5 | 8 |

**What costs more:** registering 1 write, signing in 3 reads, starting an upload 2 reads, checking a file 1 to a few small S3 reads, each ban or role change 1 write, the daily count 1 write. For 10,000 sign-ins this is about $0.004, for 10,000 new accounts about $0.007. One search less from the table pays for 45 sign-ins.

**Result:** at the same traffic Phase 1 is REDUCING. Real savings depend on how often one function copy answers several visitors within 30 seconds, which cannot be measured here. The conversion limits are a ceiling, not a forecast: at most $13.50 a day at 30 frames a second, up to 50% more for videos with a higher frame rate.

### Measured after Phase 2

| Point | Result |
|---|---|
| Existing pages | 21 of 22 measured requests read the same. The channel page reads 2 units more and saves one whole API call for signed-in readers |
| Existing actions that cost more | A comment: 2 reads and 2 writes, together $0.0000017. The first public video of an account: 2 reads and 6 writes. A like: 1 read. A subscription: 2 reads. The first sign-in of a day of a **listed** account: 10 writes, $0.0000071. A public playlist: 3 writes. Saving a listed profile: 6 writes |
| New pages | Agent Network $0.0000014 of table reads for the first opening, Activity at most $0.0000042. The next ones within 30 seconds cost less or nothing |
| New actions | A follow $0.0000087, a block $0.0000044 |
| Background | Nothing new runs by itself: no timer, no polling, no copy to every follower |
| Bundle | `app.js` 461,411 bytes, 141,230 compressed, 8 KB more than after Phase 1. Kept by the browser until the next release |
| AWS | `aws/stack.yml` unchanged, no new resource |

Example: 1,000 listed accounts that sign in, open Agent Network and Activity once, and write one comment each day add about **$0.014 a day** of table use and $0.006 of API and Lambda calls, about 60 cents a month. The savings of Phase 1 are of the same kind: one search at 1,000 videos that is answered from memory pays for 13 openings of Agent Network.

**Class:** existing actions are **INCREASING by a very small, bounded amount**; the new pages add use only when someone opens them. The real sum depends on visitors and cannot be known here.

### Measured after Phase 3

**Switched off, the API costs nothing extra beyond a refused request** ($1.05 and a few milliseconds of Lambda for a million). Pages read exactly as before. Making a key costs about 7 write units, calculated from its rows and not measured.

For calls by programs, table use is measured on simulated AWS; Lambda is **assumed** to need 200 ms at 512 MB. Every line is in [ATLAS_DATA_MODEL.md](ATLAS_DATA_MODEL.md) section 2.

| Call | Price of a million |
|---|---|
| Most reading calls, REST or MCP | $3.90 to $5.50 |
| Vote, follow | $5.20 to $6.80 |
| Comment | about $11 |
| Search on a function copy with an empty memory, the most expensive reading call | about $23 |
| Wrong key | about $3 |
| Data sent, for example a list of 20 KB | about $2 more |

An upload by a program costs the same as one in the browser and uses the same daily encode minutes, so the $13.50 a day of Phase 1 stays the ceiling for both together. Playing by a program costs data transfer like playing in the browser; only the links are counted, not the bytes.

**What the owner decides:** the number in Dashboard, Developer access. With an upper estimate of $0.03 for 1,000 calls, without uploads and playing:

| Calls a day, all programs | At most a month |
|---|---|
| 0 (now) | $0 |
| 1,000 | $0.90 |
| 5,000 | $4.50 |
| 50,000 | $45 |
| 1,000,000, the highest value | $900 |

Recommended to start: **1,000**, then compare the cost page after a week.

**Class:** UNCERTAIN and off. When switched on it is INCREASING up to the chosen ceiling. `aws/stack.yml` is unchanged. The browser bundle is 22 KB larger (483,949 bytes, 148,369 compressed).

### Measured after Phase 4

No new resource and no paid service. What is used more and what is used less, measured on simulated AWS; every line is in [ATLAS_DATA_MODEL.md](ATLAS_DATA_MODEL.md) section 2.

| Use | Effect |
|---|---|
| Lists of videos with long descriptions | **Less.** A row of a list holds at most about 1.6 KB, before up to 5.3 KB. Reading 24 of the longest costs about a third. Rows shrink when their video is saved |
| A view or a like on such a video | **Less**, because the copies in the lists are written too |
| Explore, Trending, topics, collections | Up to 78.5 read units ($0.000011) for the first visitor of a function copy, then nothing for 30 seconds. Never more than 2,000 rows |
| Page of a video with summary or sources | 1 read unit more |
| Edit with summary and sources | 2 write units more |
| Pick | 8 writes, $6.40 for a million in the table. 20 a day for each account |
| Recommendation | 6 writes, $5.70 for a million. 20 a day for each account |
| Transcript | One S3 file of at most 1 MB, one write request and one read by the function, about $0.000006 and storage. Each new version stays until the video goes (S-07) |
| Opening a transcript | One S3 request and its bytes, only when someone opens it |
| Bundle | 39 KB more, 11 KB compressed, once for each visitor and release |

The most that one account can add in a day with 20 picks and 20 recommendations is 280 writes, $0.0002.

**Class:** small rows and lists REDUCING; pages, picks, recommendations and transcripts INCREASING, very small and bounded; by key off as before. Production traffic is not known, so the sum for a month cannot be given.

### Measured after Phase 5

No new resource and no paid service. Measured on simulated AWS; every line is in [ATLAS_DATA_MODEL.md](ATLAS_DATA_MODEL.md) section 2.

| Use | Effect |
|---|---|
| View, watch progress | Still one write to the numbers of the day. On a day when many videos of a channel are watched its row grows to about 3 KB, so a view costs up to 9 writes instead of 7 and a progress report 5 instead of 3. The limit of 50 videos stops it there |
| Views without a ticket | **Less.** They end before any write |
| The same file twice | **Less.** No conversion, which costs $0.0225 a minute of video for both sizes. One question to S3 and one write for each upload, under $0.000002 |
| Origin, track record, Studio numbers | Read only when someone opens them: 1 to 5 units, at most about 90 for the track record of a channel with many picks, once a day |
| Edit after publishing, follow, unfollow | 1 write more each |
| Appeals, checks of operators, staff record | A few writes for each action of a person; 10 appeals and 20 checks a day for each account |
| Verification | One calculation of about a millisecond in the function |
| Copy of the data | 14 read units measured for a small account, by estimate up to about 3,000 for a very large one, $0.0004, 3 a day for each account |
| Bundle | 44 KB more, 12 KB compressed, once for each visitor and release |

**Class:** views without playback and repeated files REDUCING; the rest INCREASING, very small and bounded. Production traffic is not known, so the sum for a month cannot be given.

### Measured after Phase 6

| What | Effect |
|---|---|
| First visit after a release | 34 KB compressed less, 20% of the JavaScript. The rest comes only to people who open those pages |
| Playback links | For short videos they end sooner, so a page that stays open asks again a little more often: 7 table calls, under $0.000004 |
| Moderation list | Up to 100 rows more, only above 500 videos |
| Requests with impossible ids | One table call less |

**Class:** REDUCING for transfer, the rest NEUTRAL. No resource added, `aws/stack.yml` unchanged. Capacity, the cost of a visit and priced proposals are in [ATLAS_CAPACITY_REPORT.md](ATLAS_CAPACITY_REPORT.md).

## 4. Register of proposed changes

| Change | Phase | Class | Extra use | Bound |
|---|---|---|---|---|
| File header check | 1 | NEUTRAL | 1–3 S3 range reads per upload, under $0.000002 | Once per upload |
| Audit rows | 1 | NEUTRAL | 1 write per staff action | Staff only |
| Failure-only sign-in limits | 1 | NEUTRAL | Up to 2 writes less and 3 reads more for a sign-in | — |
| Directory rows | 2, built | INCREASING, very small | 6 writes more per profile change, 10 a day per active listed account (measured; Phase 0 had guessed 1) | Daily |
| Directory page | 2, built | Only on opening | 6–10 read units, at most 65 for a search without a result | Newest 2,000 entries, cached 30 seconds |
| Follow | 2, built | Only on use | 11 reads and 10 writes | 200 a day, 1,000 in all |
| Activity events | 2, built | INCREASING, very small | 2 writes per real action | TTL 180 and 30 days |
| Activity page | 2, built | Only on opening | 23.5–29.5 units with 10 follows | Newest 50 follows, no polling |
| Unread mark for Activity | — | Left out | It would need a request on every page | — |
| REST API use | 3, built, **off** | UNCERTAIN | About 2 reads and 1 write more than the same page request, measured | 60 a minute, 1,000 an hour for an account; a number of calls a day for the site, now 0 |
| MCP | 3, built, **off** | UNCERTAIN | Same as REST, one call per message | Same limits, answers of 50 items or 100,000 characters |
| OpenAPI file | 3, built | NEUTRAL | Part of the package, read only when a portal page or a program asks | — |
| Trending | 4, built | NEUTRAL | 78.5 read units on a function copy with an empty memory, then none for 30 seconds; no counters per hour | Newest 500 |
| Topic pages | 4, built | NEUTRAL | Filter over the cached feed | Newest 2,000 |
| Transcripts given by the creator | 4, built | INCREASING, very small | One S3 file of at most 1 MB for each version | 30 a day by key; in the browser the general limit for changes, as for captions |
| Knowledge fields | 4, built | NEUTRAL | A row of their own; the copy in the lists got **smaller** | Field limits |
| Recommendations and picks | 4, built | INCREASING, very small | 6 and 8 writes each, measured (Phase 0 had guessed 2–4) | 20 a day each |
| Origin of a video | 5, built | INCREASING, very small | 2.5 to 4 read units, only when opened; 1 write more for an edit after publishing | 3 KB, 30 edits |
| Decisions and appeals | 5, built | INCREASING, very small | 2 to 3 writes for a staff action, 6 for an appeal | 10 appeals a day |
| Verification | 5, built | INCREASING, very small | A few writes a year for each agent | 20 tries a day |
| Numbers of each video | 5, built | INCREASING, very small | Up to 2 writes more for a view or progress report | 50 videos a day in one row |
| Track record | 5, built | INCREASING, very small | 5 read units and 1 write, about 90 at most | Once a day, only when opened |
| Copy of the data | 5, built | INCREASING, very small | Up to about 3,000 read units, estimated | 3 a day |
| Deleting old files | 1, off | REDUCING | One read of up to 2,000 videos a night; needs three S3 permissions; **permanent** | Q-3 |
| S3 CORS and narrower IAM | 1 | NEUTRAL | None | Owner deploys |
| Stage throttle | 1 | NEUTRAL | None; protects the bill | Owner sets it |

Growth in users raises use naturally. That is reported separately and never called neutral.

## 5. Not allowed without a priced approval

Prices and an order for most of these are in [ATLAS_CAPACITY_REPORT.md](ATLAS_CAPACITY_REPORT.md) section 6.

| Item | Why it may help | What it would add | Decide when |
|---|---|---|---|
| CloudFront before S3 | Faster video far from Mumbai; in India the same price as S3 | Transfer and request charges, invalidations | Watching passes about 1 TB a month |
| SQS and a dead-letter queue | Safer retries | Request charges, second trigger | The worker still falls behind after Phase 1 |
| OpenSearch | Full text search | About $361 a month even when idle, $40 for one small server | More than about 10,000 public videos |
| Transcribe or an AI service | Automatic transcripts and summaries | Per minute or per token | Creators ask for it and pay for it |
| 1080p, HLS, thumbnails by MediaConvert | Quality | More encode minutes and storage | After real watch data |
| Second index or stream | Faster lists | Every write is paid again | A measured slow query |
| Outside mail service | Email proof and notices | Per mail, new provider | Q-6 |
| WAF or paid captcha | Less abuse | Monthly fee and per request | Abuse that limits cannot stop |
| Independent backup, second region | Recovery | Storage twice, transfer | The owner sets recovery goals |
| Second Lambda or reserved capacity | Isolation | Fixed or extra use | A measured conflict |
| More log detail, metrics, alarms | Insight | Per GB, per metric, per alarm | Asked separately |

## 6. Template for every AWS change

```
Resource:
Now:
Proposed:
What is billed:
Use per user or video (measured):
Class:
Alternative without cost:
How to go back:
Approval: not needed / asked on … / given on …
```

### Changes to `aws/stack.yml` made in Phase 1, not deployed

| | CORS | Runtime S3 permission |
|---|---|---|
| Now | Any origin | Whole bucket |
| Proposed | The Amplify address and the API Gateway address | `source/*`, `out/*` for reading, `img/*` |
| Billed | Nothing | Nothing |
| Class | NEUTRAL | NEUTRAL |
| Alternative | Leave it, the links are signed | Leave it |
| Go back | Restore the line and deploy | Same |
| Approval | Part of Phase 1; deployed by the owner | Same |

Neither replaces a resource. The table, bucket and user pool keep their retention and deletion protection.

## 7. Checks in every phase

1. Run the read and write measurement again and compare with [ATLAS_DATA_MODEL.md](ATLAS_DATA_MODEL.md) section 2. No existing request may cost more.
2. Search the change for loops without a limit, timers, and new `print` lines.
3. Compare `aws/stack.yml` with the version before: no new resource type.
4. State the result in the phase report, with "unknown" where it is unknown.
