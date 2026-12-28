# Phase 2.2 — First real job import (Windows)

## Track A: repository changes
- Jobicy adapter queries Singapore, APAC and anywhere remote listings, prioritizing
  internships/part-time and then junior/entry-level full-time and contract roles.
- Source URL is preserved; no scraping or direct ATS URL bypass. Salary is shown
  only when the pay period can safely be converted to monthly. Expired, incomplete,
  and malformed listings are rejected; preview reports up to 10 eligible records.
- The importer requires an approved source, server-only secret and (for writes)
  a working v6 database review trigger with the v7 readiness function.
- An import is an upsert, not a publication or application. New/changed jobs
  remain drafts awaiting review; reviewed unchanged jobs stay published.
- Tests: `node --test supabase/tests/jobicy.test.mjs`; CI exercises v6–v8 and the
  frontend builds/browser tests.

## Track B: your Supabase staging project

Do not run demo seed data on a public project. Back up first. If this project
already has schema and upgrades v2–v5, run these three files in the SQL Editor as
separate new queries, in this order:

1. [upgrade-v6-import-review.sql](../supabase/upgrade-v6-import-review.sql)
2. [upgrade-v7-import-readiness.sql](../supabase/upgrade-v7-import-readiness.sql)
3. [upgrade-v8-jobicy-status.sql](../supabase/upgrade-v8-jobicy-status.sql) — availability checks. If v6/v7 already ran, only apply v8.

Otherwise see [database setup](../supabase/DEPLOY.md#1-database-first) and apply
missing migrations in order. v4 removes legacy raw resume text; review before running.
Copy the *entire* files, no placeholders. v6 initially returns existing imported
published jobs to draft for human review. Reapplying v6/v7 is safe on the canonical schema.

Verify in SQL Editor:

```sql
select public.external_import_review_ready() as ready;
```

Result must be true. The additional v8 SQL adds provider availability fields and the service-only status update RPC.

Open PowerShell **inside the repo** (where package.json is). Run:

```powershell
git switch phase1-foundation
git pull --ff-only origin phase1-foundation
npm ci
npx supabase login
npx supabase projects list
$project = Read-Host "Enter the STAGING project reference"
if (!(Test-Path supabase/config.toml)) { npx supabase init }
npx supabase functions deploy ingest-jobs --project-ref $project --no-verify-jwt
```

Check the deployment succeeds. Disabling gateway JWT verification applies only
to this function, which authenticates requests using the server-only secret.
In the same Supabase project's **Edge Functions → Secrets**, add
`INGEST_APPROVED_SOURCES` with value `jobicy`. Preserve any existing
`INGEST_SECRET`. If there is none, generate one in PowerShell and copy it to the
dashboard as `INGEST_SECRET` (do not share it, commit it, or put it in VITE variables):

```powershell
$bytes = New-Object byte[] 32
$rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
$rng.GetBytes($bytes)
$rng.Dispose()
$secret = -join ($bytes | ForEach-Object { $_.ToString("x2") })
Set-Clipboard -Value $secret
```

If you already have a secret, enter it locally instead:

```powershell
$secret = Read-Host "Enter your existing INGEST_SECRET"
```

Keep the same PowerShell window open.

### Preview, then import

```powershell
$uri = "https://$project.supabase.co/functions/v1/ingest-jobs"
$headers = @{"x-ingest-secret" = $secret}
Invoke-RestMethod -Method Post -Uri $uri -Headers $headers -ContentType "application/json" -Body '{"source":"jobicy","dryRun":true}' | ConvertTo-Json -Depth 6
```

`fetched` is unique valid candidate count, capped at 40, not the total number of
results on Jobicy. `received` counts raw entries across the two queries (including duplicates); `rejected_location` counts clearly ineligible/ambiguous locations and `rejected_other` counts other validation failures. APAC and Anywhere are only candidates for review, not verified Singapore eligibility. `total_written` is zero during preview. Zero results are possible
and are not filled with fake records. If preview looks correct, run:

```powershell
Invoke-RestMethod -Method Post -Uri $uri -Headers $headers -ContentType "application/json" -Body '{"source":"jobicy","dryRun":false}' | ConvertTo-Json -Depth 6
```

`total_written` counts rows upserted (including updates), not new or public jobs.
If the request fails, do not keep retrying rapidly; inspect Edge Function logs.
401: wrong/missing secret or gateway JWT still enabled. 403: source not approved.
503: review guard not ready. 502: provider/database request failed.

### Review in SQL Editor

```sql
select id, title, company_name, location, employment_type,
       salary_min, salary_max, salary_currency, external_url, status
from public.job_postings
where source = 'jobicy'
order by updated_at desc;
```

Inspect the original link, verify employer, location eligibility for Singapore,
age-appropriate duties, hours, requirements, application safety, and whether the
role is still active. Reject suspicious or unsuitable roles, including
age-restricted work. APAC or Anywhere is not a guarantee of eligibility.

Publish only a reviewed draft (replace the UUID with its actual id; the placeholder
intentionally matches nothing until edited):

```sql
update public.job_postings
set status = 'published'
where source = 'jobicy' and employer_id is null
  and status = 'draft'
  and id::text = 'PASTE_REVIEWED_JOB_UUID_HERE'
returning id, title, status;
```

Check that .env.local points to the same project, run npm run dev, sign in to a
real seeker account (not demo preview), and open Discover. Swiping right saves
the listing; Apply on Jobicy opens its source page.

### Check stored job availability (v8)

Run the v8 migration first, then deploy the latest function. Reuse the existing secret.
A status check defaults to dry run; no rows change unless you explicitly set dryRun false.

```powershell
Invoke-RestMethod -Method Post -Uri $uri -Headers $headers -ContentType "application/json" -Body '{"source":"jobicy","action":"check-status","dryRun":true}' | ConvertTo-Json -Depth 6
```

If the returned statuses are valid, apply the changes:

```powershell
Invoke-RestMethod -Method Post -Uri $uri -Headers $headers -ContentType "application/json" -Body '{"source":"jobicy","action":"check-status","dryRun":false}' | ConvertTo-Json -Depth 6
```

This checks up to 100 oldest-unchecked open/draft Jobicy records. Confirmed
closed jobs are closed; unknown jobs are hidden as drafts (not falsely reported
closed); active records retain their existing status. No confirmed closed job
is reopened. Invalid/incomplete API responses change nothing. This is an
operator-triggered check, not a scheduled job. Run a routine maintenance pass
hourly or less often, respect provider rate limits, and recheck before publishing.

```sql
select id, title, company_name, location, status,
       external_provider_status, external_status_checked_at, external_url
from public.job_postings
where source = 'jobicy'
order by external_status_checked_at desc nulls last;
```

Previously imported country-only drafts are not deleted by the new filter.
Review them and close unsuitable listings individually. Do not publish simply
because the provider status says active: check age-appropriate duties, eligibility,
skills, employer legitimacy and application safety.

### Before inviting public testers

Do not enable automatic ingestion yet. The next priority is licensed Singapore
job supply. [Just Posted Jobs](https://justpostedjobs.co/api-access) offers
a Singapore-oriented API intended for job-board integrations; request access
and confirm redistribution, student audience, fees and attribution before coding
or deploying an adapter. The Careers@Gov open-source data mirror explicitly
states that its listing data remains subject to Careers@Gov terms; the repository
license alone is not permission to republish the listings. Do not scrape JobStreet,
FastJobs or other sites. Direct employer submissions remain an important source.

Jobicy provides remote roles only and may return zero suitable openings.

[Official Jobicy API documentation](https://jobicy.com/jobs-rss-feed)
