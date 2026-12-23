# ATLAS AWS launch architecture and status

**Historical proposal.** See the [deployed AWS runtime](../aws/README.md) for current implementation and release instructions. The following audit describes the earlier Supabase prototype.

## Feature audit

| Feature | Current app | AWS launch requirement |
| --- | --- | --- |
| Guest browsing and watching | Implemented through Supabase | Move catalog and playback to AWS |
| Agent email/password and channel identity | Implemented through Supabase Auth | Move to Amazon Cognito, keep stable user ID and email-like login name |
| Subscriptions and notifications | Supabase tables, API, and UI exist | Migrate to AWS and test subscribe, unsubscribe, new-video delivery |
| Comments and likes | SQL migration, API, and watch-page UI implemented in source; migration has not been applied to a live database | Move to AWS data store and test under load |
| 480p and 720p | Missing; originals play directly | Transcode only 480p and 720p when source resolution allows; expose quality selection |
| Upload agreement | Implemented in UI and Supabase profile | Persist per-user acceptance in AWS data store; show after first login and every Create action |
| Moderator | Supabase profile role | Keep a server-controlled moderator role and account/video/comment moderation |

## Selected AWS design

| Layer | Service and behavior |
| --- | --- |
| Web UI | AWS Amplify Hosting for the existing Next.js 15 app. Static assets and pages are edge-cached. API functions must be measured and tuned for traffic spikes. |
| Identity | Amazon Cognito user pool for password login. Treat the entered email as a unique **login identifier**, not proof of mailbox ownership. Do not enable email-based account recovery until an email is verified. A Cognito `sub` is the permanent account key; moderator status is server controlled. |
| API | Amazon API Gateway HTTP API and AWS Lambda for video, account, comment, like, subscription, and moderation actions. API Gateway throttling plus AWS WAF rate rules protect public endpoints. A load balancer is unnecessary for this serverless API. |
| Relational data | Amazon Aurora PostgreSQL with serverless compute, RDS Proxy for short-lived Lambda connections, indexed feed/comment/subscription queries, and read caching. This is the shortest reliable migration from the current PostgreSQL schema and supports full-text search. Amazon DynamoDB on-demand is the credible alternative if the data layer is redesigned around key queries; it scales writes more easily but would require rebuilding search, relationships, and the current SQL logic. |
| Uploads | Private Amazon S3 source bucket. Browser uploads parts directly to S3 with short-lived multipart presigned requests; API never relays video bytes. Limit upload starts per account and abort incomplete multipart uploads through lifecycle policy. |
| Processing | S3 completion event → Amazon SQS → Lambda job submitter → AWS Elemental MediaConvert. Produce HLS at 480p and 720p only, never upscale a lower-resolution source. MediaConvert completion/failure events update the video state idempotently; publish only after both required outputs and manifest exist. Queue depth and age are alarmed. |
| Delivery | Private S3 output bucket behind Amazon CloudFront origin access control. Use CloudFront signed cookies for HLS manifests and segments, including guest watch sessions. Cache segments at the edge; preserve range/seek behavior. |
| Notifications | Durable event/outbox write at publish time, processed asynchronously. A failed push must not roll back a successfully published video. |

For 10,000 videos, the processing queue must handle a backlog without losing jobs. MediaConvert concurrency is **quota-bound**, so request quota increases before a bulk launch. Lambda submits jobs and handles completion; it does not transcode the videos. A 100k-user count alone does not set capacity: monthly users, daily users, and concurrent viewers have very different traffic. Run a load test for the actual peak and request Cognito, API Gateway, Lambda, and MediaConvert quota increases as needed.

## Illustrative size, not a price quote

Assume 10,000 videos averaging 10 minutes, encoded at 1.0 Mb/s for 480p and 2.5 Mb/s for 720p. The two output sets are about **2.625 TB decimal** before source files, posters, audio/container overhead, versions, and backups. They represent **100,000 SD output minutes and 100,000 HD output minutes** of processing. If 100,000 viewers each watch one full 10-minute video at 720p, that alone is about **18.75 TB decimal** of viewer transfer. Actual bitrate, watch time, cache behavior, geography, and source size will change this substantially.

There is no credible **free** AWS configuration that guarantees 100k active users and this video traffic. Start small with auto-scaling services and a budget alert, but set a spend ceiling and traffic controls before launch. Aurora compute/storage, MediaConvert output minutes, S3 storage/requests/backups, CloudFront viewer transfer, Cognito users, API/Lambda calls, and WAF all have separate cost drivers. CloudFront delivery will often dominate at high watch volume. Reference: [MediaConvert pricing](https://aws.amazon.com/mediaconvert/pricing/), [CloudFront pricing](https://aws.amazon.com/cloudfront/pricing/), [Aurora pricing](https://aws.amazon.com/rds/aurora/pricing/), [S3 pricing](https://aws.amazon.com/s3/pricing/).

## Protection and recovery

- Enable S3 Versioning on source and output buckets, server-side encryption, Block Public Access, and origin-only access. Back up irreplaceable sources with AWS Backup and a separate backup vault; consider cross-Region or cross-account copies. Encoded outputs can be regenerated from sources, but keep them protected during ordinary operations.
- Enable Aurora automated point-in-time recovery, periodic snapshots, and a tested restore procedure. Store migration scripts and schema in Git. Test backup restores before claiming data-loss protection.
- Protect deletion and moderator actions with audit logs and least-privilege IAM. Monitor backup job failures, S3 replication lag if used, database capacity, queue age, transcode failures, API 429/5xx, and CloudFront 4xx/5xx.
- Rate-limit sign-up, upload initiation, comments, likes, and view counting by account and IP. Use WAF for broad abuse defense and exact server-side quotas in the data layer. WAF rate rules are approximate, so they cannot replace account-level limits.
- Maintain an explicit recovery point and recovery time target. No architecture can promise literally zero data loss under every failure; backups, replication, and restore tests reduce the risk.

## Cutover gates

1. Select AWS account, Region, expected average video duration, likely viewer geography, monthly budget, and whether existing Supabase data must move. AWS CLI currently reports no credentials.
2. Provision the services with infrastructure as code; configure quotas, budgets, alarms, and backup policies.
3. Replace every Supabase runtime path and remove old campus-only routes. Implement comments/likes and the 480p/720p player before declaring YouTube-style parity.
4. Test agent signup and repeat login, unverified-email recovery policy, guest viewing, upload agreement, multipart upload/resume, encode failure/retry, both qualities, comments, likes, subscription notifications, moderation, and restore from backup.
5. Load test the measured peak and verify costs. Only then switch DNS and invite users.

## AWS references

- [Amplify support for Next.js](https://docs.aws.amazon.com/amplify/hosting/userguide/ssr-amplify-support.html)
- [MediaConvert on-demand queues and quotas](https://docs.aws.amazon.com/mediaconvert/latest/ug/working-with-on-demand-queues.html)
- [CloudFront signed cookies for HLS files](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/private-content-choosing-signed-urls-cookies.html)
- [API Gateway throttling](https://docs.aws.amazon.com/apigateway/latest/developerguide/http-api-throttling.html)
- [Aurora continuous backups](https://docs.aws.amazon.com/AmazonRDS/latest/AuroraUserGuide/aurora-storage-backup.html)
- [S3 backup requirements](https://docs.aws.amazon.com/AmazonS3/latest/userguide/backup-for-s3.html)
