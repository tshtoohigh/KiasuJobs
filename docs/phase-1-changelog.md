# Phase 1 — beta foundation: file-by-file change log

Changes are on the review branch; production has not been modified. Apply migrations in order only after staging verification and backups.

## 1.1 — source/database integrity
- `supabase/upgrade-v2.sql`: transactional migration, correct function/view replacement, source constraints and deduplication index.
- `supabase/functions/ingest-jobs/index.ts`: opt-in provider imports, validate and deduplicate listings, report failures, skip unsafe global expiry.
- `src/lib/database.ts`: typed external listing fields.
- `supabase/tests/upgrade-v2-smoke.sql`: migration, repeated import and grants checks.
- `.github/workflows/database-smoke.yml`: disposable database CI.
- `README.md`, `supabase/DEPLOY.md`, `docs/development-log.md`: setup and decisions.

## 1.2 — application integrity and consent
- `supabase/upgrade-v3-applications.sql`: private bookmarks, migrate incorrect external applications, idempotent apply RPC, restrict direct writes, preserve closed-job history.
- `supabase/tests/legacy-external-fixture.sql`, `supabase/tests/application-integrity.sql`: simulate old records, test retries, account isolation and closed jobs.
- `src/pages/SavedJobs.tsx`: new saved external jobs page with explicit self-reported status.
- `src/pages/Applications.tsx`: show actual internal submissions and status.
- `src/App.tsx`, `src/pages/SeekerProfile.tsx`: saved navigation and clearer profile wording.
- `src/components/deck/JobDetailsModal.tsx`, `SwipeCard.tsx`, `SwipeDeck.tsx` (same deck folder): distinguish saves/applications; confirm profile and resume sharing; show pending/confirmed outcomes.
- `src/hooks/useSwipeCard.ts`, `src/stores/useJobQueue.ts`: restore failed decisions; prevent stale account/deck actions.
- `src/stores/useAuth.ts`: reset account-scoped queue and notifications on logout/switch.
- `src/services/applications.ts`, `src/services/jobs.ts`: distinct server actions and typed results.
- `src/lib/database.ts`, `src/lib/models.ts`: bookmark and application types.
- `.github/workflows/database-smoke.yml`, `README.md`, `supabase/DEPLOY.md`, `docs/development-log.md`: CI and documentation.

## 1.3 — resume privacy
- `supabase/upgrade-v4-resume-privacy.sql`: private user/profile tables, restricted applicant view, authorized exact submitted snapshot, immutable storage paths, purge raw text and free-form summaries.
- `src/lib/resumeMatching.ts`: local dictionary matcher extracted from the former edge function.
- `src/services/resume.ts`: local PDF text extraction with safer pdf.js settings, no raw text stored or sent.
- `src/services/storage.ts`: PDF size/signature validation, unique immutable filenames.
- `src/services/profiles.ts`: clear attachment and matching fields when replaced or removed.
- `src/components/ResumePanel.tsx`: explain sharing, attach/replace/remove for future applications, clear matching terms and optional local text input.
- `supabase/functions/parse-resume/index.ts`: retire outdated server resume parsing with HTTP 410.
- `src/lib/models.ts`: document legacy raw text field.

## 1.4 — auth, configuration and beta publishing
- `.env.example`, `src/vite-env.d.ts`, `src/lib/supabase.ts`: public environment variables, reject secret keys, opt-in Google.
- `src/pages/SetupNotice.tsx`: developer setup vs generic production failure.
- `src/pages/Login.tsx`: remove demo credentials and disabling-confirmation advice, password reset, stronger signup and honest wording.
- `src/pages/ResetPassword.tsx`: recovery screen.
- `src/stores/useAuth.ts`, `src/App.tsx`: auth callback deferral, stale fetch protection, retry screen, account-keyed app routes.
- `supabase/upgrade-v5-beta-auth.sql`: role choice guard, employer draft-only writes; operator must publish reviewed listings.
- `src/pages/NewJob.tsx`, `src/services/jobs.ts`: draft workflow.
- `README.md`, `supabase/DEPLOY.md`: environment, email and staged rollout instructions.

## 1.5 — build and web readiness
- `package.json`, `package-lock.json`, `tsconfig.json`, `tsconfig.node.json`: separate type checks to fix TS6310; lock dependencies for reproducible install and production build.
- `src/lib/database.ts`: map row types and declare job/application foreign key for Supabase type compatibility.
- `vercel.json`: SPA routes, basic browser security headers.
- `public/sw.js`: retire cache-first worker and KiasuJobs caches, avoiding stale/private responses.
- `index.html`: allow zoom and update description.
- `supabase/tests/beta-privacy.sql`: role, cross-account view/snapshot and draft publishing checks.
- `.github/workflows/database-smoke.yml`: apply v4/v5 twice and run regression checks.
- `docs/phase-1-changelog.md`, `docs/development-log.md`: review record.

## Verification and limits
The prior v2/v3 CI database check passed; the prior web build failed TS6310. New CI must pass before merging. No live migration, API approval, publication or deployment occurred. A full retention/deletion workflow, moderated external listings, employer review tooling, real email and browser end-to-end tests remain beta release gates. No global CSS stylesheet was changed; UI updates use existing Tailwind styles.
