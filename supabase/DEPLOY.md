# Deploying the Edge Functions

Two functions power the parts of KiasuJobs that need a server:

| Function       | Does                                                       | Needs a key?          |
| -------------- | ---------------------------------------------------------- | --------------------- |
| `ingest-jobs`  | Pulls real job openings from public job APIs on a schedule | Optional (Adzuna)     |
| `parse-resume` | Retired endpoint; returns 410                            | None |

Resume matching is entirely local. External ingestion is disabled by default and requires explicit source approval.

## Prerequisites

```bash
npx supabase login
npx supabase projects list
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
7. `upgrade-v7-import-readiness.sql` — refuse writes unless the review trigger is enabled
8. `upgrade-v8-jobicy-status.sql` — record provider-confirmed availability; never auto-publish
9. `upgrade-v9-admin-moderation.sql` — protected administrator moderation and audit history
10. `seed.sql` — disposable local/staging demo employers and jobs only (optional)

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
npx supabase functions deploy parse-resume --project-ref YOUR_STAGING_PROJECT_REF
```

No OpenRouter key is needed. Browser matching stores only dictionary matches. Back up and review the raw-text purge before v4. Old backups and third-party retention are not automatically erased. Submitted versions remain immutable; removing a future attachment is not deletion. Before public beta, establish an operator deletion/retention process, privacy notice, incident contact and employer review.

New employer postings are drafts. A trusted operator must verify the employer, review the role for student suitability and safety, and publish it through the [protected admin dashboard](../docs/admin-dashboard.md) after applying v9. Review existing published listings before launching; the migration does not approve them. External feeds remain disabled pending permission and moderation.

Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in Vercel; never use administrative credentials. Set VITE_GOOGLE_AUTH only after configuring the provider. Configure the exact production and staging origins as auth redirect allowlist entries, including /reset-password, email confirmation and minimum password length of 10. Test real email delivery and recovery. Do not disable email confirmation in production.

## 3. Real job ingestion — `ingest-jobs`

Follow the **[Phase 2.2 Windows setup and first-import guide](../docs/phase-2.2-live-jobs.md)**.
It contains exact SQL migration links, the PowerShell commands for deployment and
secrets, a no-write preview, an authorized import, and selective publication.

Jobicy is the first candidate: remote internships, part-time jobs, and junior/entry-level
full-time or contract roles with Singapore, APAC or worldwide eligibility. Attribution
and the original Jobicy URL are retained. No paid API key is required. Treat all
imports as unverified drafts until a trusted operator checks location, availability,
employer, and suitability for students. Do not enable other providers or cron until
terms, moderation and expiry handling are validated. Jobicy status checks require v8. Phase 3.7 offers an opt-in signed scheduler and disabled SmartRecruiters adapter; follow the [automatic feeds guide](../docs/phase-3.7-automatic-feeds.md) for setup, testing and limitations.

The importer is disabled by default. Writes fail closed unless v6/v7 review protection
is present. `--no-verify-jwt` is scoped to the ingest function only; the caller
must send a server-only secret instead. Never put it in browser code.

---
 
## How ingested jobs differ

An ingested posting has no employer account behind it, so:

- `employer_id` is `null` and `source` is the provider id
- The card shows a **via Remotive** style label
- Swiping right creates a private bookmark in Saved jobs, not a row in applications
- Saved jobs shows the original listing link and supports explicit self-reported application status
- The employer never receives a resume or application from a save
- No global age-based cleanup: Jobicy supports explicit status checks (active/closed/unknown). See the Phase 2.2 guide. Other providers still require manual status checks.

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
- Jobicy: public feed; review current terms before enabling.
- Other providers: disabled pending permission and coverage.
- `pg_cron`: included

## Phase 3.8 freshness migration

After v10, follow [Phase 3.8](../docs/phase-3.8-job-freshness.md) to apply v11, schedule the sweep and redeploy the importer. External listings without a current recorded review return to draft; saved history is preserved.

### Phase 3.9 — beta operations (v12)

After v11, run `supabase/upgrade-v12-beta-readiness.sql` in the SQL Editor, then
`supabase/cron-beta-retention.sql`. No ingestion function redeploy is required.
Do not rerun the original schema or seed on a live database.

Check without revealing secrets:
```sql
select to_regprocedure('public.admin_beta_metrics()') is not null as beta_ready;
select jobname,schedule,active from cron.job where jobname='kiasujobs-beta-retention';
```

The new tables have no direct client grants. Signed-in users can submit at most
five feedback items and five suggestions per day; admin-only RPCs return queues
without account email or user IDs. An explicit analytics opt-in is required;
opting out deletes the account's daily event counts. Daily retention removes
event counts after 30 UTC dates and resolved feedback/suggestions after 90 days.
Open cases require operator attention. Do not ask users for identity documents.
