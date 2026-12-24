# ATLAS release checklist

**No release is authorised.** This page prepares one. What people will notice is in [ATLAS_RELEASE_NOTES.md](ATLAS_RELEASE_NOTES.md). Only the AWS account owner runs the steps marked **Owner**. Commands are in [aws/README.md](../aws/README.md).

## 1. Before asking for a release

- [ ] The phase report is accepted.
- [ ] `python -u aws/check.py` passes on a full checkout with the versions GitHub uses.
- [ ] GitHub `production-checks` is green on the exact commit.
- [ ] Kept browser checks pass on phone, tablet and desktop, light and dark.
- [ ] Read and write units are not higher than in [ATLAS_DATA_MODEL.md](ATLAS_DATA_MODEL.md) section 2.
- [ ] `aws/stack.yml` has no new resource type and no replaced resource.
- [ ] Every Python module imported by `aws/index.py` is in `MODULES` in `aws/check.py`. A test starts the package on its own.
- [ ] `LAST` in `aws/check.py` is the commit that production runs, so going back is tested.
- [ ] No secret, address of a person, or production data in the change.
- [ ] New switches are off: file deletion (`CLEAN_DAYS = 0`), and Developer access in Dashboard is 0.
- [ ] Documents and `aws/README.md` describe the new behaviour.

## 2. Release

| Step | Who | Note |
|---|---|---|
| Write down the current Lambda version number | Owner | Needed to go back. `release.py` publishes a version each time |
| Create a change set for the template and read it | Owner | Only if `aws/stack.yml` changed. Stop if it shows a replacement or removal of the table, bucket or user pool. Phase 1 should show only the bucket (CORS) and the `Runtime` role (S3 folders) as modified, both without replacement; the function is untouched or listed as conditional |
| Give the parameter `Direct` | Owner | The stack output Url. Without it the deploy stops |
| Deploy the template | Owner | README warns that this can put a maintenance answer in place, so go straight on |
| Run `python -u aws/release.py` | Owner | Runs all checks, then updates Lambda |
| Run `aws/smoke.py` | Owner | Creates a test account and a test video in production |
| Open both addresses | Owner | Sign in, upload a short file, play, sign out |
| Compare CORS | Owner | Upload and captions must work from **both** addresses |

The new code also runs with the old template, and the old code with the new one, so the two steps can be done on different days.

### Once after the release of Phase 1 (Owner)

1. Open **Creator accounts** as the owner and press Show more until the end. This adds the bans made before the release to the new list. Until then those channels stay visible.
2. Upload a short video that was **recorded in a browser**, for example with an online screen recorder that saves WebM. Such files often do not say their length, and only this case uses the end point in the job. It must become ready. If it fails, note the error code of the line `encoding failed` in the log.
3. Upload a text file renamed to `.mp4`. It must be refused with a reason, and MediaConvert must show no job.
4. Look at the response headers of the page: the content policy names the bucket, and pictures and videos load.

### Once after the release of Phase 2 (Owner)

1. Nothing has to be moved. Agent Network starts almost empty and fills as people sign in, because an account gets its entry at its next sign-in or with its first public video. A session lasts 24 hours, so most active accounts are there after one day.
2. Bookmarks of staff: Creator accounts is now at `/accounts`.
3. Sign in as a test account, follow another one, open Activity, block and unblock it.

### Once after the release of Phase 3 (Owner)

1. The API and MCP stay off. The portal says so, and nobody can make a key.
2. Read the prices in [ATLAS_COST_GUARDRAILS.md](ATLAS_COST_GUARDRAILS.md) section 3. To switch on, open Dashboard, Developer access, and set calls a day for all programs. 1,000 is a good start.
3. Make a key for a test account in the Developer Portal and send the first example of the page. Then send it again with the public address in place of the direct one. If the second one answers 401, Amplify does not pass the `Authorization` header, and programs have to use the direct address that Keys shows.
4. Connect an agent with the command on the MCP page and let it search. End the test key.

### Once after the release of Phase 4 (Owner)

1. Nothing has to be moved. Topics find old videos by their tags. Knowledge starts without collections, so make two or three public ones as a start.
2. Open Dashboard, Topics, and look whether names and words fit the videos.
3. Give one test video a summary and a transcript, open its page as a guest and search for a word of the transcript.
4. Trending and Community Picks are empty until people watch and pick.

### Once after the release of Phase 5 (Owner)

1. Name a second member of staff who can decide appeals. Nobody can answer an appeal against the own decision.
2. Bans, suspensions and hidden videos from before this release have no decision that can be appealed. Where an appeal should be possible, take the decision back and make it again with a rule.
3. Pages that were open during the release send no ticket, so their views are not counted until they are loaded again. Views can look a little lower on that day.
4. Hide a test video with a rule, appeal as its creator, and answer as the second member of staff.
5. Open Creator Studio, Performance. The numbers of each video, viewings and people who left start on this day.

### Once after the release of Phase 6 (Owner)

1. `aws/smoke.py` must print "Right version" for `atlas.svg`, `app.css` and `app.js` at **both** addresses. If it stops there, an old copy of the function answered during the release and a cache kept the old file. Change any text of a page and release again, so that the file gets a new address.
2. A page that was open during the release may load itself once when someone opens Upload, Settings or Creator Studio. That is expected.
3. Open Settings and Creator Studio once on a phone.
4. Compare the response times in the Lambda log with [ATLAS_CAPACITY_REPORT.md](ATLAS_CAPACITY_REPORT.md) section 3 and write the real ones there.
5. Look up the limits of the account in Service Quotas: Lambda concurrent executions, and HTTP API requests a second. The report assumes the usual ones.

## 3. After the release

- [ ] Errors in the Lambda log during the first hour. Each is one JSON line; search `"error"`, or the `X-Request-Id` a user reports.
- [ ] Waiting jobs go down; a new video becomes ready.
- [ ] Cost page after one and seven days, compared with the week before.
- [ ] Log retention is set. It is outside the template and unverified.
- [ ] The CloudFront address list in `aws/core.py` is compared with the published one.

## 4. Going back

| Problem | Way back |
|---|---|
| New code fails | Run `release.py` from the last good commit. Old code ignores new fields and rows |
| Phase 2 must be undone | Release the last good commit. New rows and fields stay unused. The old page shows notices about a mention or a new follower with the words for a new video. Follows, blocks and directory entries are there again when Phase 2 comes back |
| Template change fails | CloudFormation returns by itself; otherwise deploy the earlier template, then `release.py` |
| Uploads fail after the CORS change | Compare `Site` and `Direct` with the addresses in the browser, without a slash at the end. To go back, put `'*'` in `AllowedOrigins` and deploy |
| Pictures or videos do not load after the release | The content policy names another bucket host. Release the last good commit and compare `STORE` in `aws/core.py` with a playback link |
| A rule is too strict | Limits are constants in one place; change and release |
| API or MCP costs too much | Set 0 in Dashboard, Developer access. It is off within 30 seconds; browser use goes on |
| Phase 3 must be undone | Release the last good commit. Keys stop working, because the old code does not know them; they work again when Phase 3 comes back |
| Phase 4 must be undone | Release the last good commit. Summaries, topics and picks stay unused and come back with Phase 4. **A playlist that a moderator closed is open again under the old code**, and a notice about a recommendation has the words for a new video |
| Phase 5 must be undone | Release the last good commit. Decisions, labels and origins stay unused and come back with Phase 5. Views count without a ticket again. A closed account cannot see its decision under the old code |
| Phase 6 must be undone | Release the last good commit. It writes no new data. Pages that are open load themselves again |
| **Everything of ATLAS 2.0 must be undone** | Release `b401c9b`. Moving data from that release to this one and back is a test in `aws/check.py`. New rows stay unused and come back later. The lines above for Phases 2 to 5 apply together; the most important: playlists closed by a moderator are open again, and API keys stop |
| Data was changed wrongly | Point-in-time recovery, section 5 |

Rule for writers: a release that writes a new shape follows a release that can read it. Going back one version is therefore always safe.

## 5. Recovery (Owner)

What exists: 35 days of point-in-time recovery for the table, versions of files in S3, deletion protection for the table and user pool. What does not exist: a copy in another account or region, and a restore that was ever tried.

**Table**

1. Note the last good minute.
2. Restore to a **new** table with that time. This creates a billable table, so it needs the owner's approval at that moment.
3. Compare a few accounts and videos.
4. Copy back only the damaged rows, or point `TABLE` at the new table. The restored table needs TTL, recovery and deletion protection set again.
5. Remove the spare table later.

**A file:** list its versions in S3 and copy the good version over the current one.

**Sign-in:** Cognito has no restore. Accounts removed there are lost, which is why the pool has deletion protection.

A practice restore is recommended before a large launch. It has a small cost and is therefore a proposal.

## 6. Deleting the files of removed videos (Owner, off)

**This cannot be undone. Needs a clear yes to Q-3.** Today the files stay for ever.

1. Add to the `Runtime` role in `aws/stack.yml` and deploy:

```yaml
- {Effect: Allow, Action: ['s3:DeleteObject','s3:DeleteObjectVersion'], Resource: [!Sub '${Media.Arn}/source/*', !Sub '${Media.Arn}/out/*', !Sub '${Media.Arn}/img/*']}
- {Effect: Allow, Action: 's3:ListBucketVersions', Resource: !GetAtt Media.Arn}
```

2. Set `CLEAN_DAYS = 30` in `aws/index.py` and release.
3. Every night at 03:00 UTC the worker looks at up to 2,000 videos and goes on from there the next night. It deletes all versions of the source, the two outputs, thumbnails and captions of videos that were removed more than 30 days ago. For videos removed before Phase 1 the 30 days start on the first night.
4. To stop, set 0 and release. The table keeps the row of the video.

## 7. Routine

| When | What |
|---|---|
| Weekly | Reports, waiting jobs, cost page |
| Monthly | CloudFront address list, dependencies, staff list, audit rows |
| Each quarter | Read this page, check that the owner password and recovery code are reachable |
| Someone leaves | Remove the staff role, end sessions |

## 8. If something bad happens

| Case | First action |
|---|---|
| Encoding cost jumps | Set `site` in `ENCODE` (`aws/index.py`) to 0 and release. New uploads are refused with a message, waiting ones stay until the number is above 0 again |
| Staff account taken over | Remove the role, reset the password, which ends its sessions, read the audit rows |
| API key leaked | Its owner ends it in the Developer Portal; it stops at once. A ban ends all keys of an account |
| Harmful video | Remove; links already issued last 30 minutes to 2 hours |
| Mass registration | Lower the 40 a day per network in the register route and release; ban the accounts with a reason |

## 9. Not covered

No test with 100,000 users has been made, and none on real AWS. Phase 6 measured on simulated AWS; [ATLAS_CAPACITY_REPORT.md](ATLAS_CAPACITY_REPORT.md) says what that means and what it does not. No number of users may be promised before proposal P-8 is done.
