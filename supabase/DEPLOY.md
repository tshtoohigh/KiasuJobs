# Deploying the Edge Functions

Two functions power the parts of KiasuJobs that need a server:

| Function       | Does                                                       | Needs a key?          |
| -------------- | ---------------------------------------------------------- | --------------------- |
| `ingest-jobs`  | Pulls real job openings from public job APIs on a schedule | Optional (Adzuna)     |
| `parse-resume` | Retired endpoint; returns 410                            | None |

Resume matching is entirely local. External ingestion is disabled by default and requires explicit source approval.

## Prerequisites

```bash
npm install -g supabase
supabase login
supabase link --project-ref YOUR_STAGING_PROJECT_REF
```

---

## 1. Database first

In the Supabase SQL Editor, run in this order:

1. `schema.sql` — tables, RLS, storage, functions (skip if already done)
2. `upgrade-v2.sql` — external job columns, AI fields, match scoring
3. `upgrade-v3-applications.sql` — saved external jobs, validated application RPCs and retained closed-job history
4. `upgrade-v4-resume-privacy.sql` — exact resume snapshots, private profiles and raw text removal
5. `upgrade-v5-beta-auth.sql` — role immutability and draft-only employer publishing
6. `upgrade-v6-import-review.sql` — external imports staged for review; changed listings re-reviewed
7. `seed.sql` — disposable local/staging demo employers and jobs only (optional)

On upgrade, legacy external application rows are converted to private saved jobs before removal.
They are not marked applied: the old system could not verify an external submission. Back up first.
Apply all migrations in order before deploying the matching frontend. Do not roll the database
back to v2 while serving the v3 client.

The upgrade is transactional and rerunnable on the canonical v1/v2 schema.
Back up existing data and test on staging first. It will abort if existing rows
violate the source ownership constraints or if unexpected dependencies block
the RPC replacement. Do not use CASCADE to bypass dependency checks.
See [tests/upgrade-v2-smoke.sql](tests/upgrade-v2-smoke.sql) for the regression checks.
Demo seed data is for disposable local/staging databases only.

---

## 2. Resume matching and beta privacy

Deploy the retired endpoint to prevent outdated clients from sending resume text to the former AI service:

```bash
supabase functions deploy parse-resume
```

No OpenRouter key is needed. Browser matching stores only dictionary matches. Back up and review the raw-text purge before v4. Old backups and third-party retention are not automatically erased. Submitted versions remain immutable; removing a future attachment is not deletion. Before public beta, establish an operator deletion/retention process, privacy notice, incident contact and employer review.

New employer postings are drafts. A trusted operator must verify the employer, review the role for student suitability and safety, and publish it through the database using administrative access. Review existing published listings before launching; the migration does not approve them. External feeds remain disabled pending permission and moderation.

Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in Vercel; never use administrative credentials. Set VITE_GOOGLE_AUTH only after configuring the provider. Configure the exact production and staging origins as auth redirect allowlist entries, including /reset-password, email confirmation and minimum password length of 10. Test real email delivery and recovery. Do not disable email confirmation in production.

## 3. Real job ingestion — `ingest-jobs`

```bash
supabase functions deploy ingest-jobs --no-verify-jwt
supabase secrets set INGEST_SECRET=$(openssl rand -hex 24)
```

`--no-verify-jwt` is required: the caller is Postgres on a cron, not a signed-in
user. Authorisation is the `INGEST_SECRET` header instead.

### Sources

All adapters are disabled unless explicitly approved in the server environment. Apply v6 before enabling any importer: external listings arrive as drafts, unchanged reviewed versions remain published, and changed versions return to review. Jobicy uses the official APAC internship/part-time feed; APAC coverage does not assure Singapore eligibility. See [job aggregation plan](../docs/job-aggregation.md).
Before enabling any source, verify redistribution and sign-in restrictions,
attribution, Singapore coverage, age-appropriate listing moderation, and retention
requirements. A publicly available API does not imply permission to republish.
Set `INGEST_APPROVED_SOURCES` to a comma-separated list of approved provider IDs;
leave it unset for the initial beta until these checks are complete.


| Source    | Key  | What you get                 |
| --------- | ---- | ---------------------------- |
| Remotive  | none | Remote tech roles            |
| Arbeitnow | none | Global, incl. visa-sponsored |
| Jobicy    | none | Remote, with regions         |
| Adzuna    | key + licence for login-gated use | Singapore coverage must be confirmed |

To investigate Singapore API coverage and permitted usage, start at
[developer.adzuna.com](https://developer.adzuna.com/):

```bash
supabase secrets set ADZUNA_APP_ID=your-app-id
supabase secrets set ADZUNA_APP_KEY=your-app-key
supabase secrets set ADZUNA_COUNTRY=sg # only after confirming supported coverage
```

### Run it once by hand

```bash
curl -X POST \
  -H "x-ingest-secret: YOUR_INGEST_SECRET" \
  https://owgbiyehihsdvpkgsllg.supabase.co/functions/v1/ingest-jobs
```

You get a report back:

```json
{
  "ok": true,
  "total_written": 118,
  "sources": {
    "remotive": { "fetched": 40, "written": 40 },
    "arbeitnow": { "fetched": 40, "written": 40 },
    "jobicy": { "fetched": 38, "written": 38 },
    "adzuna": { "fetched": 0, "written": 0 }
  }
}
```

### Then automate it

Open `supabase/cron.sql`, replace `<INGEST_SECRET>` with your secret, and run it
in the SQL Editor. It schedules a run every 6 hours using `pg_cron` + `pg_net`.

Check on it:

```sql
select jobname, schedule, active from cron.job;

select source, count(*) filter (where status = 'published') as live, max(updated_at)
from public.job_postings group by source order by live desc;
```

---

## How ingested jobs differ

An ingested posting has no employer account behind it, so:

- `employer_id` is `null` and `source` is the provider id
- The card shows a **via Remotive** style label
- Swiping right creates a private bookmark in Saved jobs, not a row in applications
- Saved jobs shows the original listing link and supports explicit self-reported application status
- The employer never receives a resume or application from a save
- The existing 45-day global cleanup runs only when all adapters successfully import; provider-specific expiry verification is a follow-up

Jobs posted by employers inside the app are unaffected and still work end to end.

---

## Google sign-in

The app code is already wired for it (PKCE, `signInWithOAuth`). You only need to
configure the provider:

1. [Google Cloud Console](https://console.cloud.google.com/) → **APIs & Services
   → Credentials → Create Credentials → OAuth client ID**
2. Application type: **Web application**
3. Authorised redirect URI — copy this exactly:
   ```
   https://owgbiyehihsdvpkgsllg.supabase.co/auth/v1/callback
   ```
4. Copy the **Client ID** and **Client secret**
5. In Supabase: **Authentication → Providers → Google** → enable, paste both, save
6. In Supabase: **Authentication → URL Configuration** → add your app origins to
   **Redirect URLs**:
   ```
   http://localhost:5173
   https://your-production-domain.com
   ```

Google accounts arrive with no role, so they land on the role-selection screen —
that's intended, not a bug.

## Costs

- Supabase Edge Functions: 500,000 invocations/month free
- OpenRouter: free tier models, rate-limited
- Remotive / Arbeitnow / Jobicy: free, no key
- Adzuna: free developer tier
- `pg_cron`: included
