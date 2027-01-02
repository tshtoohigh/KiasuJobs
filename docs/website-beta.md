# Website-first trial redesign

The browser website is now the primary release target; Capacitor remains in the
repository for a later native release. The frontend still uses React, Vite and
Supabase rather than duplicating the backend in another framework.

## Public experience
- `src/pages/WebsiteHome.tsx`: public home, desktop header, student and employer entry points.
- `src/pages/WebsitePreview.tsx`: interactive, explicitly fictional job examples;
  local component-only saves and skips, no account, résumé or database writes.
- `src/pages/Login.tsx`, `src/App.tsx`: sign-in and signup entry routes;
  recovery and account onboarding remain intact. If the database is absent,
  the front page and demo are still usable and sign-in explains the limitation.
- `src/components/layout/WebsiteBrand.tsx`: shared website branding.

## Signed-in experience
- `src/components/layout/AppShell.tsx`, `src/index.css`: responsive horizontal
  navigation, full-width desktop content and mobile page scrolling.
- `src/pages/Discover.tsx`, `src/components/deck/SwipeDeck.tsx`,
  `SwipeCard.tsx`, `JobCard.tsx`: two-column card + full details, real skip/save/
  apply actions still go through existing consent and server-confirmed writes.
- `src/pages/Applications.tsx`, `SavedJobs.tsx`, `Postings.tsx`,
  `SeekerProfile.tsx`: desktop grids and previously phone-sized areas.
- `src/pages/OnboardSeeker.tsx`, `OnboardEmployer.tsx`, `RoleSelect.tsx`,
  `ResetPassword.tsx`: wider responsive account screens.

## Reliability and validation
- `src/components/AppErrorBoundary.tsx`, `src/main.tsx`: recoverable render-error screen.
- `src/lib/supabase.ts`: validate URL before initializing client.
- `src/stores/useAuth.ts`: timeout instead of indefinite initial loading.
- `src/pages/SetupNotice.tsx`: corrected development setup sequence.
- `index.html`: website title, natural vertical scrolling.
- `playwright.config.ts`, `tests/website.spec.ts`, `package.json`,
  `package-lock.json`, `.gitignore`, `.github/workflows/database-smoke.yml`:
  desktop and mobile production-preview browser tests in CI.

## Run the website
```bash
npm ci
npm run dev
```
Open http://localhost:5173. Use /preview for sample jobs without backend credentials.
Configure the Supabase development project and migrations to test real accounts.
For production bundle testing: `npm run build && npm run preview`.

Browser regression tests: `npx playwright install chromium`, then `npm run test:web`.
The tests launch a production preview without database credentials.

No production data or deployment was changed. The demo is safe to use for
interface feedback and contains no genuine vacancies; do not count sample saves
as real applications. For a live trial, configure an approved staging project,
email confirmation and recovery, review student-suitable listings, verify
account/storage flows, and set up a privacy notice, retention/deletion and
feedback/reporting process. The Phase 1 safeguards continue to apply.
