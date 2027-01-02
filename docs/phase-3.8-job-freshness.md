# Phase 3.8 — listing freshness and more employer adapters

## What changed

- v11 hides stale external vacancies at database read time across public
  catalogue, swipe feed, RLS, new saves and the saved-job availability view.
  An external listing needs a human review within 30 days, and either a human
  review within 48 hours or a Jobicy confirmed-active status check within 48 hours.
  Closed/unknown provider status is never treated as active.
- An hourly sweep moves stale external published rows to draft for review. No
  deletions, no automatic re-publication, and no loss of bookmarks. Existing
  external publications with no recorded v11 review will become drafts at first run.
- Direct employer jobs retain their previous moderation and closure workflow;
  this migration does NOT implement a direct employer expiry deadline.
- The admin page displays real database counts per source and highlights close
  metadata matches across sources. Similar metadata is a warning, not proof of
  duplicate jobs. No rows are automatically merged or rejected.
- Authorised Lever and Greenhouse public employer adapters have been added in
  addition to SmartRecruiters and Jobicy, but are **disabled**. No real employer
  feed, permissions or API keys are supplied. Importing does not publish a job.
- Only Jobicy supports automatic provider availability checks. Other external
  sources require a fresh admin review every 48h. Full-ad edits, removed listings
  between checks, and cross-provider fuzzy matches are not comprehensively detected.
  Greenhouse detail checks an explicit deadline when provided; an expired deadline
  is rejected at import, not a promise of automatic closure of existing listings.
- Unknown provider dates and salary are not invented; unknown workplace mode is
  rejected unless an employer confirms the board's default work arrangement.

## A. Update code (PowerShell)

```powershell
cd C:\Users\santo\KiasuJobs
git switch phase1-foundation
git pull --ff-only
npm ci
```

Stop if Git says local changes would be overwritten. Don't force reset.

## B. Database update

Use staging first if available. Keep a backup. This migration intentionally
unpublishes any prior external listing lacking a fresh v11 review; existing
direct-employer rows and saved history are not deleted or changed by the sweep.
Do **not** rerun older migrations after v11, because they define older RPCs/policies.

Copy and run in the SQL Editor (same project):

```powershell
Get-Content -Raw .\supabase\upgrade-v11-job-freshness.sql | Set-Clipboard
```

Then separately copy and run:

```powershell
Get-Content -Raw .\supabase\cron-freshness.sql | Set-Clipboard
```

This uses the existing pg_cron extension, no new secrets. Inspect the schedule:

```sql
select jobname,schedule,active from cron.job where jobname like 'kiasujobs-%';
```

Expected: existing Jobicy import/status schedules plus kiasujobs-freshness-sweep
at minute 47 each hour. Verify the current source inventory in admin.
Recheck original external vacancies before approving any returned draft.

## C. Deploy refreshed importer

```powershell
$project = "owgbiyehihsdvpkgsllg"
npx supabase functions deploy ingest-jobs --project-ref $project --no-verify-jwt --use-api
npm run dev
```

Existing Jobicy setup, secret and schedule remain unchanged. New optional
provider scheduling requires rerunning updated cron.sql after confirming the
existing Vault settings, and only enabling the approved provider's optional
schedule after a successful dry-run preview.

## D. Optional additional authorised feeds

Do not add employers without documented permission for aggregation and the
intended student audience. Public APIs are not permission to redistribute.
Do not use private or internal APIs or collect applicant data from these feeds.

Official docs: [Lever public postings](https://github.com/lever/postings-api),
[Greenhouse job board](https://docs.greenhouse.io/job-board.html).

Once permissions are obtained, the server-side configuration is:
- INGEST_LEVER_BOARDS: JSON array of up to 4 authorised objects with id
  (board identifier), company (approved display name), and optional
  defaultWorkplace (onsite/hybrid/remote only if confirmed for the board).
- INGEST_GREENHOUSE_BOARDS: same fields; employer-confirmed defaultWorkplace
  is required by this adapter because the standard API lacks workplace type.
- Add the relevant provider ID to INGEST_APPROVED_SOURCES without removing
  previously approved sources. Never put these values or secret keys into Vite.
- Start with the provider's dry-run. Only after permissions, relevance and
  complete original application links are checked, enable scheduled import.
- Greenhouse limits to five eligible details per board per run and 40 jobs
  total per provider. Lever reads the first 100 results per board, up to 40
  candidates total. These conservative limits do not guarantee complete coverage.
  Off-domain/custom careers URLs are rejected until explicitly supported.

No new employers are preconfigured. For a public student beta, obtain a
project feedback channel, review sample/test employer jobs, and validate
safety and age eligibility before publishing.

## E. Verification

```powershell
node --test supabase/tests/*.test.mjs
npm run build
```

CI runs v11 twice and SQL regression tests on a disposable database. Local
tests use synthetic provider responses, not live employer data. If schedule
or SQL validation fails, stop and review rather than weakening freshness checks.
Disable the hourly sweep if needed via cron.unschedule('kiasujobs-freshness-sweep');
read-time freshness remains enforced.
