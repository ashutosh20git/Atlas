# ATLAS Videos

A focused campus video library based on `config/hub.config.json`. Guests can browse, search, share links and watch. Verified students can upload from the top-bar Create action. Maintainers can hide, restore and remove videos. The home feed ranks recent videos using subjects watched and selected on that browser; new visitors see recent uploads. The notification bell shows new uploads in those subjects, with browser-local read state.

## Local setup

1. Create a Supabase project. Run [`database/schema.sql`](database/schema.sql) in its SQL editor.
2. Create a **private** Storage bucket called `videos`. Set its file size limit to 2 GB and allow `video/mp4` and `video/webm`. Create a **public** `video-posters` bucket for JPEG thumbnails. The database policy lets active students upload video sources only to a server-created path; the server issues short-lived signed upload tokens for thumbnails.
3. In Supabase Auth, enable email OTP and edit the email template to display `{{ .Token }}` as a code. Set the site URL to your app origin.
4. Copy `.env.example` to `.env.local`. Set the Supabase URL, anon key and service role key. Set both `ALLOWED_EMAIL_DOMAINS` and `NEXT_PUBLIC_ALLOWED_EMAIL_DOMAINS` to the same comma-separated college domains, such as `pict.edu`. Set `NEXT_PUBLIC_SUPABASE_STORAGE_URL` to the direct storage origin (`https://<project-id>.storage.supabase.co`) for faster large uploads, or leave it blank to use the regular project URL. Keep the service role key server-side.
5. Run `pnpm install` and `pnpm dev`. On PowerShell systems that block script shims, use `pnpm.cmd`.

To grant a maintainer role, update that user's `public.profiles.role` to `maintainer` in the Supabase SQL editor. Users cannot assign this role to themselves. API routes verify the Supabase access token, confirmed email, allowed domain, profile role and state before writes.

## Storage and cost

Uploads go directly from the browser to private Supabase Storage using resumable TUS transfers; the Next.js server only stores metadata and confirms the final object size. The upload form supports pause and resume. It saves the video record and form details locally, so after a failed connection or page reload the student can select the same file and continue from the stored TUS offset. Each chunk uses a refreshed auth token. Supabase's partial upload URL lasts up to 24 hours; after that, the transfer restarts from byte zero under the same video record. A small JPEG thumbnail is generated in the browser and stored separately. Playback uses an hour-long signed URL. The original MP4 or WebM is served directly, with no transcoding bill or streaming server. Encode MP4 as H.264/AAC or WebM as VP9/Opus before upload for reliable browser playback. A 2 GB source file will consume 2 GB of storage, and each full watch transfers roughly the file's size; watch bandwidth and bucket limits as usage grows.

The database keeps one row per video and narrow indexes for newest, subject and owner queries. It does not create per-view rows. Interest scores stay in the browser's local storage, including for guests, and are not synced across devices. The config's HLS ladder, MOV/MKV ingest and captions are future pipeline work: those need media processing and would add storage and compute cost. This launch accepts browser-ready MP4 and WebM so every accepted upload can be watched immediately.

The app does not ship credentials. Until the environment and Supabase project are configured, the catalog shows a setup message and uploads are unavailable.
