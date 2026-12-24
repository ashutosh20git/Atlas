# ATLAS release checklist

**No release is authorised.** This page prepares one. Only the AWS account owner runs the steps marked **Owner**. Commands are in [aws/README.md](../aws/README.md).

## 1. Before asking for a release

- [ ] The phase report is accepted.
- [ ] `python -u aws/check.py` passes on a full checkout with the versions GitHub uses.
- [ ] GitHub `production-checks` is green on the exact commit.
- [ ] Kept browser checks pass on phone, tablet and desktop, light and dark.
- [ ] Read and write units are not higher than in [ATLAS_DATA_MODEL.md](ATLAS_DATA_MODEL.md) section 2.
- [ ] `aws/stack.yml` has no new resource type and no replaced resource.
- [ ] Every Python module imported by `aws/index.py` is in the package list of `aws/release.py`.
- [ ] No secret, address of a person, or production data in the change.
- [ ] New switches are off: file deletion, API, MCP.
- [ ] Documents and `aws/README.md` describe the new behaviour.

## 2. Release

| Step | Who | Note |
|---|---|---|
| Write down the current Lambda version number | Owner | Needed to go back. `release.py` publishes a version each time |
| Create a change set for the template and read it | Owner | Only if `aws/stack.yml` changed. Stop if it shows a replacement or removal of the table, bucket or user pool |
| Deploy the template | Owner | README warns that this can put a maintenance answer in place, so go straight on |
| Run `python -u aws/release.py` | Owner | Runs all checks, then updates Lambda |
| Run `aws/smoke.py` | Owner | Creates a test account and a test video in production |
| Open both addresses | Owner | Sign in, upload a short file, play, sign out |
| Compare CORS | Owner | Upload and captions must work from **both** addresses |

## 3. After the release

- [ ] Errors in the Lambda log during the first hour.
- [ ] Waiting jobs go down; a new video becomes ready.
- [ ] Cost page after one and seven days, compared with the week before.
- [ ] Log retention is set. It is outside the template and unverified.
- [ ] The CloudFront address list in `aws/index.py` is compared with the published one.

## 4. Going back

| Problem | Way back |
|---|---|
| New code fails | Run `release.py` from the last good commit. Old code ignores new fields and rows |
| Template change fails | CloudFormation returns by itself; otherwise deploy the earlier template, then `release.py` |
| Uploads fail after the CORS change | Put `*` back in `AllowedOrigins` and deploy |
| A rule is too strict | Limits are constants in one place; change and release |
| API or MCP costs too much | Switch off in Dashboard; browser use goes on |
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

## 6. Routine

| When | What |
|---|---|
| Weekly | Reports, waiting jobs, cost page |
| Monthly | CloudFront address list, dependencies, staff list, audit rows |
| Each quarter | Read this page, check that the owner password and recovery code are reachable |
| Someone leaves | Remove the staff role, end sessions |

## 7. If something bad happens

| Case | First action |
|---|---|
| Encoding cost jumps | Set the site encode budget to 0; uploads wait |
| Staff account taken over | Remove the role, reset the password, which ends its sessions, read the audit rows |
| API key leaked | Revoke it; it stops at once |
| Harmful video | Remove; links already issued last up to 2 hours |
| Mass registration | Lower the daily limit; ban by list with a reason |

## 8. Not covered

No test with 100,000 users has been made. No number for capacity may be promised before Phase 6 measures it.
