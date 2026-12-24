# ATLAS capacity and cost report

Made in Phase 6, December 2026. **Everything here was measured on a development machine with simulated AWS.** Nothing was sent to the production account. Only public pages of the live site were read, a few times, to see its cache headers.

**What this report does not say:** ATLAS has not been tested with 100,000 users, and no number of users is promised. That needs a real load test in a test account, which costs money and needs approval (section 6, P-8).

## 1. How it was measured

| Thing | Value |
|---|---|
| Machine | 4 processors, 15 GB, Linux; Python 3.13.18, Node 22.24.0, boto3 1.45.7, moto 5.2.7 |
| Data | 1,000 and 3,000 public videos; the reader follows 10 channels |
| Work of one request | `python -u aws/load.py 1000`. The answers of the simulated table are recorded, then played back after 5 ms each, so that the simulation itself does not count |
| Assumption 1 | DynamoDB answers one call in 5 ms |
| Assumption 2 | 512 MB of Lambda get 512/1769 of a processor as fast as the one here |
| Read units | The kept script of all phases, first request of a function copy with an empty memory |
| Pages | Chromium, five loads for each number, the middle one; slow phone is a processor four times slower with 1.6 Mbit/s and 150 ms |

Real AWS can be faster or slower. The proportions between requests are more reliable than the milliseconds.

## 2. Pages

| First sight of Home | Before Phase 6 | Now |
|---|---|---|
| Slow phone, slow 4G | 1,560 ms | 1,416 ms |
| Good 4G | 572 ms | 560 ms |
| Desktop | 440 ms | 240 ms |
| JavaScript for the first page, compressed | 171 KB | 137 KB, 20% less |

| Other checks | Result |
|---|---|
| Longest work without a pause on a slow phone | 138 ms on Home, 124 ms on Moderation with 500 rows |
| Layout that moves while loading | Settings moved by 0.108, now below 0.05. Every other page was at most 0.041. Good is below 0.1 |
| Requests of a guest | Home 12, a watch page 20 in the first 16 seconds. A video without a thumbnail adds one, because its first picture comes from the file |
| Files of the page | Amplify already keeps versioned files in its own cache and compresses answers |

## 3. The function

Milliseconds at 512 MB, estimated as in section 1. **First** is a copy of the function with an empty memory, **again** the next request within 30 seconds.

| Request | Table calls first / again | First, 1,000 videos | Again | First, 3,000 videos |
|---|---|---|---|---|
| For you, guest | 22 / 0 | 220 | 51 | 200 |
| For you, signed in | 45 / 33 | 312 | 186 | 322 |
| Latest | 22 / 0 | 94 | 7 | 88 |
| Search | 24 / 0 | 302 | 20 | 541 |
| Subscriptions | 49 / 28 | 250 | 117 | 235 |
| Video | 4 / 2 | 33 | 16 | 32 |
| Play | 2 / 1 | 18 | 10 | 18 |
| Likes | 4 / 3 | 31 | 24 | 32 |
| Comments | 4 / 3 | 32 | 24 | 33 |
| Related | 13 / 1 | 156 | 49 | 163 |
| Notifications | 17 / 6 | 117 | 52 | 119 |
| History | 55 / 34 | 218 | 144 | 210 |
| Agent Network | 2 / 0 | 16 | 0 | 17 |

Two runs on this machine differed by up to 18%. With three times as many videos only the first search gets slower, because every list has an upper limit.

**Many at once.** 216 requests, 24 at the same moment, with likes, subscriptions, follows, comments and repeated requests. All answered 200. Each of the five numbers was exactly 24 of 24, so nothing was lost or counted twice.

**Start of a new copy.** About 250 ms here, of which boto3 needs 134 and the four AWS clients 113. The worker runs every minute and keeps one copy ready. Making the clients later would save about 40 ms, so it was left (D-64).

## 4. What gives way first

Known limits of AWS and of ATLAS, set against the measured use. The AWS limits are the published defaults; **this account was not checked**, and new accounts can have much lower ones.

| Order | Limit | Meaning |
|---|---|---|
| 1 | ATLAS converts 600 minutes of video a day, 120 for one account | 120 videos of five minutes a day for the whole site. On purpose: at most $13.50 a day. `ENCODE` in `aws/index.py` |
| 2 | Lambda copies at the same moment: 1,000 by default, 10 in some new accounts | A guest who opens Home and one video keeps the function busy for about 0.2 to 0.5 seconds in all. With 10 copies that is about 20 to 45 such visits a second, with 1,000 about 1,800 to 4,400, before the next lines |
| 3 | One part of the table takes 1,000 write units a second | The numbers of a channel for one day are one row. A counted view needs up to 9 units, so one channel can take about 110 counted views a second. A progress report needs up to 5, every 15 seconds, so about 3,000 signed-in people can watch the videos of **one** channel at the same moment. Above that, some reports are refused and lost; playing goes on, because it comes from S3 |
| 4 | One row counts the views of the site | About 1,000 counted views a second |
| 5 | HTTP API: 10,000 requests a second by default | Not reached before lines 2 to 4 |
| 6 | Search looks at the newest 2,000 videos, Trending at 500 | Older videos stay reachable through channels, playlists and links. OpenSearch is proposal P-3 |
| 7 | The worker takes 40 waiting videos a minute | More than line 1 allows |

Video files come from S3 straight to the viewer and do not pass the function.

## 5. What it costs

Mumbai list prices from the public AWS price files, published 10 December 2026 and earlier, without tax and without free allowances.

**1,000 visits of guests** who open Home and watch one video of five minutes:

| Part | Cost |
|---|---|
| Video in 480p, at most 1 Mbit/s | $4.10 |
| Video in 720p, at most 2.65 Mbit/s | $10.86 |
| Table | $0.014 to $0.030 |
| Function | $0.004 to $0.007 |
| HTTP API | about $0.011 |
| **All but the video** | **$0.03 to $0.05** |

Sending video is more than 98% of a visit. Everything else together is small.

| Other unit | Cost |
|---|---|
| One hour of watching with an account, without the video | at most $0.0014 for 240 progress reports |
| Converting one minute of video, both sizes | $0.0225 |
| The daily limit for converting, used up every day of a month | at most $405 |
| Storing | $0.025 a GB each month |

**Only the video files, by formula.** This is a price list, not a statement that ATLAS can serve these numbers:

| People who watch one hour a month each | Sent, 480p to 720p | Cost a month |
|---|---|---|
| 1,000 | 0.5 to 1.2 TB | $49 to $130 |
| 10,000 | 4.5 to 12 TB | $490 to $1,260 |
| 100,000 | 45 to 119 TB | $4,100 to $10,200 |

The real bill is not known here. The owner can compare it with these units on the cost page.

**What Phase 6 changes in the bill: less, or the same.** Fewer bytes for each new visitor. Playback links are shorter, so a page that stays open for long asks for new ones a little more often: 7 table calls each time, under $0.000004. Moderation reads up to 100 rows more when the site has more than 500 videos. No new resource.

## 6. Proposals, each with its price. None is built

Every line needs a separate approval. Prices are for Mumbai from the same price files. "Free" allowances are not counted.

| No. | Proposal | Helps with | Price | Work and risk | When |
|---|---|---|---|---|---|
| P-1 | **ARM processor for the function** | Cost | **Less:** $0.0000133334 instead of $0.0000166667 for a GB-second, 20% off the function. About $0.33 for a million requests of 200 ms | One setting, the package has no compiled parts. Speed must be measured once on AWS. Going back is the same setting | With any release, first choice |
| P-2 | **CloudFront before the video files** | Speed far from Mumbai, access that can be ended at once | $0.109 a GB in India for the first 10 TB, S3 takes $0.1093, so **no saving** there; $0.012 for 10,000 requests, S3 takes $0.004. AWS names 1 TB a month as free, which must be checked for this account. From S3 to CloudFront is free | New links with another signature, all players and captions, cookies or keys. Several days | When many viewers are outside India, or videos must stop within minutes |
| P-3 | **OpenSearch** | Search in all videos and whole transcripts | Serverless: at least 2 units at $0.2472 an hour, **about $361 a month even when nobody searches**, about $180 without a second copy. One small server: about $40, without a spare | A second store that must be kept in step | Above about 10,000 videos, when search is measured as weak |
| P-4 | **SQS with a queue for failed jobs** | Converting starts at once and failures are kept | $0.40 for a million requests; under $1 a month here | New trigger and permissions, two ways to start a job during the change | When waiting jobs pile up; today they do not |
| P-5 | **Transcripts by Amazon Transcribe** | Captions, search, access for deaf people | $0.0001 a second, so $0.006 a minute and $0.36 an hour. With the daily limit of 600 minutes at most $108 a month | Label as made by a machine, let creators correct it, a daily limit | When creators ask, as a choice for each video |
| P-6 | **A copy of the data in another account** | Mistakes or an attack that delete both data and its history | Table: $0.114 a GB each month. Media in the same region: $0.025 a GB each month, or $0.005 in a colder class with charges for reading | A second account with other people in charge, a practice restore | Before a large launch. Recommended |
| P-7 | **Recovery in another region** | Mumbai is not reachable | Media: $0.086 a GB once to send, then about $0.025 a GB a month. 500 GB: $43 once and $12.50 a month. Table copy: $0.106 a GB to send for backups | Backups alone take hours to bring back. Running in two regions at once also needs a second sign-in service and is a project of its own | After the owner has set how much time and data may be lost |
| P-8 | **Load test in a test account** | Real numbers instead of estimates | By use. 100,000 visits as in section 5 without video: $3 to $5. With video in 480p: about $410 more, so test the files with a few | A second stack, a limit on the budget, never in production | Before any promise about numbers |
| P-9 | **Ready copies of the function** | No slow first request | $5.91 a month for each copy of 512 MB, before its use | One setting | When the log shows many slow starts |
| P-10 | **WAF** | Attacks from many addresses | $5 a month for a list, $1 for each rule, $0.60 for a million requests | It cannot stand before the HTTP API of today, only before CloudFront or Amplify | When limits in the code are not enough |

**Suggested order:** P-1 with the next release, P-6 before many people come, P-8 before any claim, P-5 when creators ask. The rest waits for a measured need.

## 7. Sources

Price files `https://pricing.us-east-1.amazonaws.com/offers/v1.0/aws/<service>/current/ap-south-1/index.csv`, read on 24 December 2026. The free 1 TB of CloudFront and the smallest size of OpenSearch Serverless are from the public pages [CloudFront pricing](https://aws.amazon.com/cloudfront/pricing/) and [OpenSearch pricing](https://aws.amazon.com/opensearch-service/pricing/).

## 8. Measure again

```sh
node aws/build.mjs
python -u aws/load.py 1000
node aws/test_access.cjs
```

The first shows the size of the files. The second takes about half a minute and never reaches AWS. Compare read units with [ATLAS_DATA_MODEL.md](ATLAS_DATA_MODEL.md) section 2.
