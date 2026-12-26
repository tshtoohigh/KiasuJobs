# KiasuJobs development log

Purpose: track the reasoning behind changes so the project can be discussed
accurately in interviews and portfolio case studies. Do not claim testing or
deployment results until they have actually happened.

## Phase 1 — database migration and import reliability

### Why this matters
The original v2 database upgrade attempted to replace a PostgreSQL function
with different output columns, reordered an existing view, and used a partial
unique index that an ordinary PostgREST upsert could not infer. Those failures
would block a clean deployment or make repeated job imports fail.

### Engineering decisions
- Wrap the upgrade in a transaction. If any part fails, prior database state
  remains intact rather than leaving a partial upgrade.
- Replace the changed function explicitly without CASCADE and reapply its
  intended execution grants. Keep the original view columns in place and
  append new ones so existing consumers remain compatible.
- Use a non-partial unique index on provider plus external ID. Multiple NULL
  values are allowed for employer listings; repeated provider imports update
  the same listing.
- Enforce internal/external ownership and external URL/ID constraints in the
  database instead of trusting client UI.
- Reject invalid rows and duplicate provider IDs before the batch upsert.
- Keep external feeds disabled until their redistribution and moderation
  arrangements have been approved. Do not report a failing import as success.
- Avoid global expiry cleanup when some providers are disabled or failing;
  proper per-provider expiry checks remain a follow-up.

### Verification
- Source diff checked for whitespace errors.
- Added disposable database smoke tests for the migration, repeated imports,
  direct employer listings, source impersonation, view shape and RPC grants.
- Added a CI workflow to create a fresh Supabase database, apply the schema,
  apply the upgrade twice and run those tests.
- Live database not modified. Runtime test results are pending CI; no local
  Supabase, PostgreSQL or Docker runtime was available during this change.

### Interview talking point
The key distinction is database-enforced integrity versus client-side checks:
even if a bad client bypasses the UI, constraints protect the data. An upsert
uses a database uniqueness rule to make importing the same listing twice
safe. A transactional migration protects the application from partially
applied schema changes.

### Next steps
1. Application integrity: separate external saves from actual submissions,
   make internal application retries idempotent, retain closed-job history.
2. Resume privacy: restrict access to the exact submitted snapshot and reduce
   raw resume text retention.
3. Authentication/config and production readiness: account state isolation,
   environment variables, demo-only controls, recovery, reproducible builds.
4. Expand test coverage for role separation and the real end-to-end flow.
