# Phase 3.7 — automatic job feeds

The goal is an independent backend: fetch provider jobs, filter for Singapore
student roles, deduplicate them, save drafts, and check expiry. The website and
laptop do not need to be running. Public approval is still an admin decision.

## What is implemented

- Jobicy: existing Singapore/APAC/global remote filter, draft import, and v8
  explicit availability checks.
- SmartRecruiters: **disabled** opt-in public employer adapter. Only approved
  company identifiers are queried. Filters require Singapore country, internship
  or part-time, non-senior and plausible student suitability. Active detail and
  matching official application URL required. No internal postings or credentials.
  Stores minimal metadata rather than reproducing the ad. Salary stays unknown.
  An admin must verify the full listing and age eligibility before publishing.
- Supabase Cron: automated Jobicy import and availability checks every six hours,
  staggered 30 minutes apart. SmartRecruiters has a separate optional schedule.
- Vault signing: cron commands contain no actual ingest secret; the function
  verifies timed HMAC signatures. Manual x-ingest-secret requests still work.
  Signed requests can be replayed within five minutes; no full nonce store.
- Limits: max four employers, first 100 Singapore results and five details per
  employer each run. No complete feed pagination or automated SmartRecruiters
  expiry. Missing jobs are NOT evidence of closure. Review them manually.
  No permission to republish is implied by the existence of a public API.

Provider docs:
[Posting API](https://developers.smartrecruiters.com/docs/posting-api),
[public posting endpoints](https://developers.smartrecruiters.com/docs/endpoints),
[partner job board API](https://developers.smartrecruiters.com/docs/partners-job-board-api).

## A. Update the local repository and deploy the function (PowerShell)

Run each line in your KiasuJobs folder. If Git reports local changes that would
be overwritten, stop and back them up rather than using a force reset.

```powershell
cd C:\Users\santo\KiasuJobs
git switch phase1-foundation
git pull --ff-only
$project = "owgbiyehihsdvpkgsllg"
npx supabase functions deploy ingest-jobs --project-ref $project --no-verify-jwt --use-api
```

Confirm it uploads index.ts, jobicy.ts, smartrecruiters.ts and scheduled-auth.ts.
Existing Edge Function INGEST_SECRET and INGEST_APPROVED_SOURCES should remain
unchanged. Jobicy must already have permission to be used and be enabled.

## B. Set up Vault and automatic Jobicy sync

In the Supabase project, check the v6/v7 import guard and v8 status migration
were installed. Confirm an existing manual Jobicy preview works first.

Open the dashboard's Vault under Integrations (or search for Vault in the
dashboard). Create two secrets:

| Vault name | Value |
| --- | --- |
| kiasujobs_project_url | https://owgbiyehihsdvpkgsllg.supabase.co |
| kiasujobs_ingest_secret | The exact existing Edge Function INGEST_SECRET, at least 32 characters |

If you forgot the secret, explicitly rotate the Edge Function secret and Vault
value together. Do not paste the value into source code, Git, chat or screenshots.

Copy the updated SQL file from PowerShell:

```powershell
Get-Content -Raw .\supabase\cron.sql | Set-Clipboard
```

Open SQL Editor in the same Supabase project, create a new query, paste and run.
It validates prerequisites and replaces the legacy cron schedule. SQL changes
do not create or approve public jobs. Check both new schedules:

```sql
select jobname, schedule, active from cron.job
where jobname like 'kiasujobs-%';
```

Expected: kiasujobs-jobicy-import and kiasujobs-jobicy-status, both active.
Run a no-write test:

```sql
select public.schedule_kiasujobs_ingest('jobicy','import',true) as request_id;
```

Wait a few seconds, then find that request ID in:

```sql
select id, status_code, timed_out, error_msg, content
from net._http_response order by created desc limit 10;
```

Expected HTTP 200 with `"ok": true`, `"dry_run": true` and `"total_written": 0`.
A cron "succeeded" status alone only means a request was queued. If HTTP 401,
check the secret values; if 403 check approved sources; if 503 check migrations.
If 502 check provider status and function logs. Stop failed schedules rather than
letting them repeatedly fail. Signed test successful? Run a draft import:

```sql
select public.schedule_kiasujobs_ingest('jobicy','import',false);
```

Check response and open your protected admin dashboard to review new drafts.

## C. SmartRecruiters — after written authorisation

This adapter is not active and no employer is configured. Obtain permission
for the intended display, linking, redistribution and student audience from
the participating employer and applicable provider first. Do not access
restricted accounts or use internal posting credentials. Confirm the authorised
public employer identifier(s) with the employer.

Set the server-side `INGEST_SMARTRECRUITERS_COMPANIES` to the comma-separated
authorised identifiers (max 4) and add `smartrecruiters` to the existing
`INGEST_APPROVED_SOURCES` only after approval. Do not overwrite other approved
sources by accident. No new key is needed by the public-only adapter. If
the employer's feed requires credentials or another permission, do not bypass it.

Once approved and configured, run a no-write preview through the signed scheduler:

```sql
select public.schedule_kiasujobs_ingest('smartrecruiters','import',true);
```

Verify the HTTP response, official links, relevance and provider compatibility.
Then run the same function with false to save drafts. On successful review,
the optional SmartRecruiters cron line in cron.sql can be run. SmartRecruiters
drafts are not automatically approved, and closed listings must be checked manually.

## Rollback

```sql
select cron.unschedule('kiasujobs-jobicy-import');
select cron.unschedule('kiasujobs-jobicy-status');
-- Only if you enabled it:
-- select cron.unschedule('kiasujobs-smartrecruiters-import');
```

If you used the old cron with a literal secret, rotate it and update Vault too.
Do not delete listings as part of a scheduler rollback.

## Verification and limitations

```powershell
node --test supabase/tests/*.test.mjs
npm run build
```

Synthetic adapter and signing tests verify the data handling and signature
contract locally. A real SmartRecruiters partner feed and hosted SQL deployment
have not been exercised; validate in staging before announcing public imports.
The adapter records limited metadata, so changes only to the full external ad
are not detected by the existing review trigger. Periodically check published
external listings in the admin dashboard. Jobicy explicit status checks are
automated; other providers require verification. A keyword filter is not a
substitute for reviewing age restrictions, safety and legitimacy.
