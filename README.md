# KiasuJobs

Swipe-based job discovery. One job per card — swipe right to save an external listing or confirm a direct application. Swipe left to skip.

KiasuJobs is a **website-first React + Vite platform** for student job discovery in Singapore. The responsive browser experience is the primary beta release; a native Android app can be developed later using the existing Capacitor wrapper.

```
src/          the app
supabase/     database schema + demo data
landing/      optional Next.js marketing page (separate, self-contained)
```

---

## Run the web app locally (localhost)

This runs the redesigned KiasuJobs website (not the separate legacy marketing project or Android APK).

**Try it without Supabase:** start the frontend, open `http://localhost:5173`, then choose **Explore the demo** (or visit `/preview`). The demo uses clearly fictional roles and session-only saves; no account, résumé or applications are submitted. For real sign-in and job listings, configure the development database below.

### 1. Prerequisites

Install Git and Node.js 22 (with npm). Check them in VS Code's terminal:

```bash
git --version
node --version
npm --version
```

### 2. Download the project

If you do not already have the repository on your computer:

```bash
git clone --branch phase1-foundation https://github.com/tshtoohigh/KiasuJobs.git
cd KiasuJobs
```

If you already cloned it, open the repository folder in VS Code, then run:

```bash
git switch phase1-foundation
git pull --ff-only origin phase1-foundation
```

The Phase 1 branch is currently the working beta branch; it is not yet merged into the default branch.

### 3. Install dependencies

From the repository root (the folder containing `package.json`):

```bash
npm ci
```

### 4. Configure the database

Create a file named `.env.local` in the repository root by copying `.env.example`.

Windows PowerShell:

```powershell
Copy-Item .env.example .env.local
```

macOS / Linux:

```bash
cp .env.example .env.local
```

Set the following values in `.env.local` using your own development Supabase project settings:

```dotenv
VITE_SUPABASE_URL=https://YOUR-PROJECT-REF.supabase.co
VITE_SUPABASE_ANON_KEY=YOUR_PUBLIC_ANON_KEY
VITE_GOOGLE_AUTH=false
```

Follow [Connect Supabase](#connect-supabase-one-time-setup) below to initialize the database and apply the migrations in order. Do not use a production database or administrative key for local testing. Keep `.env.local` out of Git.

You can start the frontend without these values to use the homepage and interactive demo. Live login, actual job discovery and applications require a configured database.

### 5. Start the web app

```bash
npm run dev
```

Open **[http://localhost:5173](http://localhost:5173)** in Chrome, Edge or another browser. If port 5173 is busy, Vite may print a different URL in the terminal; use that URL instead.

Keep the terminal running while you use the app. Changes to the React source will normally refresh the page automatically. Stop the server with `Ctrl+C`.

### 6. Preview the production build (optional)

```bash
npm run build
npm run preview
```

Open the local URL shown in the terminal (normally [http://localhost:4173](http://localhost:4173)). This is a local preview, not a public deployment.

### Troubleshooting

| Problem | What to check |
| --- | --- |
| `npm` is not recognized | Install Node.js and reopen the terminal. |
| `package.json` not found | Run commands from the KiasuJobs repository root, not the `landing/` folder. |
| Live accounts not connected | Check `.env.local` and restart the dev server; the demo still works. |
| Cannot sign in or load jobs | Confirm database migrations, correct public keys, network access and email confirmation. |
| Browser cannot connect | Keep Vite running and use the Local URL printed in the terminal. |

For phone testing, see [Testing on your phone over Wi-Fi](#testing-on-your-phone-over-wi-fi).

## Singapore job catalogue — Phase 3\n\nThe public `/jobs` route provides Singapore-first job search alongside the personalized swipe deck. Apply `supabase/upgrade-v10-singapore-catalogue.sql` after v9. Administrators can add original employer links as drafts and approve eligible listings. See [Singapore candidate shortlist and sourcing instructions](docs/singapore-job-candidates.md). No real jobs are added by the migration itself.\n\n## Public beta launch — Phase 3

Follow [the public beta launch checklist](docs/public-beta-launch.md) for the hosted demo, support setup, real-account release gates and rollback plan. Production builds default to demo. To intentionally enable live authentication after the gates pass, configure `VITE_RELEASE_MODE=live`, `VITE_PUBLIC_BETA_READY=true`, a monitored public `VITE_SUPPORT_EMAIL`, and the correct public Supabase values. Do not use secrets in frontend variables.

## Website beta and testers

- Desktop and mobile use the same responsive website.
- Demo mode is for usability feedback, not real job applications.
- To let other people test from their own devices, deploy the repository root to a web host such as Vercel (the build command is `npm run build`, output directory `dist`). Localhost only works on your computer.
- Configure the approved staging Supabase project, authentication redirect URLs, privacy and account handling, and student-appropriate listing moderation before enabling real accounts. Do not share secret keys or use demo credentials in production.
- Browser regression tests: `npx playwright install chromium`, then `npm run test:web` (runs the built website in desktop and mobile Chromium).

See [website beta development log](docs/website-beta.md) for the redesign and changed files.

## Connect Supabase (one-time setup)

1. Create a free project at [supabase.com/dashboard](https://supabase.com/dashboard).
2. Open **SQL Editor → New query**, paste all of `supabase/schema.sql`, click **Run**.
3. New query → paste `supabase/upgrade-v2.sql` → **Run**. This adds real-job ingestion support,
   the resume AI fields, and match scoring.
4. New query → paste `supabase/upgrade-v3-applications.sql` → **Run** after backing up and testing on staging. Separates private saves from internal applications.
5. Apply `supabase/upgrade-v4-resume-privacy.sql` then `supabase/upgrade-v5-beta-auth.sql`, then `supabase/upgrade-v6-import-review.sql` and `supabase/upgrade-v7-import-readiness.sql`, then `supabase/upgrade-v8-jobicy-status.sql` and `supabase/upgrade-v9-admin-moderation.sql`, then `supabase/upgrade-v10-singapore-catalogue.sql`.
6. For disposable local/staging databases only, run `supabase/seed.sql`. Never use the shared demo passwords in production.
7. Go to **Settings → API** and copy:
   - **Project URL**
   - **anon public** key
8. Copy `.env.example` to `.env.local`, set the public URL and anon key, then restart Vite.

Never seed production. For web hosting set the same public variables in the hosting dashboard.

> The anon key belongs in client code — every table is protected by Row Level Security, so it grants
> no access to anyone else's data on its own. Never paste the `service_role` key.

> If `seed.sql` errors on `crypt`, run this first, then re-run the seed:
> `create extension if not exists pgcrypto with schema extensions;`

## Sign in

Demo accounts from `seed.sql` — password `password123` for all of them:

| Email                        | Role       | What's there                                        |
| ---------------------------- | ---------- | --------------------------------------------------- |
| `seeker@kiasujobs.test`      | Job seeker | Onboarded, wide preferences, 1 existing application |
| `hiring@kopitech.test`       | Employer   | Kopi Tech · 4 live postings, 1 applicant            |
| `hiring@merliondigital.test` | Employer   | Merlion Digital · 4 live postings                   |
| `hiring@sembawangsys.test`   | Employer   | Sembawang Systems · 4 live postings                 |

Or create your own account — the sign-up form asks which role you want.

> Keep email confirmation enabled for public beta and production. For real sign-ups, check the confirmation email before signing in. Demo accounts are for disposable development databases only.

---

## External jobs and applications

The discovery deck shows a single active card. Drag deliberately left to skip or right to save an external job (or confirm an internal application). Buttons are locked during the transition and server response.

Approved external listings have an **Apply on [provider]** link that opens the source's original listing without submitting an application. Imported listings are private drafts until reviewed. See [the job aggregation plan](docs/job-aggregation.md) for provider terms, approval and rollout.

## Real job openings (Phase 2.2)

**[First live import — Windows and Supabase copy/paste guide](docs/phase-2.2-live-jobs.md)**

KiasuJobs supports both employer-created listings and approved provider imports. The first enabled provider for staging is Jobicy (remote roles with Singapore, APAC or anywhere eligibility). Its public API requires source attribution and the original Jobicy listing link. No API key is needed. Actual availability varies; local on-site student jobs require direct employers or licensed local feed partners.

Imports are disabled by default. After the v6–v8 database migrations, deploy the importer, set the server-only source allowlist and secret, and preview before writing. Imported jobs are drafts until a trusted operator reviews the original posting and publishes selected suitable roles. A right swipe saves an external listing; it does not submit an application or resume. Keep the original source link and review active listings regularly.

Do not enable Remotive, Arbeitnow, Adzuna or any other source before validating their redistribution, eligibility, attribution and sign-in conditions. Jobicy status checks are available on demand: confirmed closed listings are closed, unknown listings are hidden as drafts, and active ones are never auto-published. No global stale cleanup is enabled. Phase 3.7 adds optional signed automatic Jobicy sync and a disabled, employer-authorised SmartRecruiters adapter. See the [automatic feeds guide](docs/phase-3.7-automatic-feeds.md) for exact setup, preview and monitoring.

## Administrator dashboard

Use **Admin login** in the shared website footer, or go directly to `/admin/login`. Sign in with an existing approved account to open the protected moderation dashboard at `/admin`. If already signed in, the session is reused; an ordinary account is denied access. This requires v9 and administrator membership to be configured once. Review drafts, approve individual suitable jobs, reject or close listings with a reason, and search the queue. See [admin setup and access instructions](docs/admin-dashboard.md). Admin privileges are never assigned through public signup. 

## Private resume matching

PDFs are optional and stored in a private storage bucket. The browser extracts text and matches a fixed skill dictionary locally; only matching terms are stored, never raw text. Employers see the exact submitted PDF version after a confirmed in-app application. Removing a future attachment does not erase previously submitted files. The legacy parse-resume endpoint is retired; deploy its replacement to disable third-party traffic.

Scanned PDFs can use optional local text matching. See [deployment guide](supabase/DEPLOY.md) for beta privacy and retention requirements.

## Google sign-in

The code is wired up (PKCE flow). Set `VITE_GOOGLE_AUTH=true` only after configuring Google. You just need to enable the provider — see
**[supabase/DEPLOY.md → Google sign-in](./supabase/DEPLOY.md#google-sign-in)** for the exact
redirect URI and dashboard steps.

Google accounts arrive without a role, so they land on the role-selection screen first. That's
deliberate: defaulting them to "job seeker" would silently mis-file anyone signing up to hire.

## Try the end-to-end slice

Worth walking this first — it crosses every layer of the app:

1. Sign in as `hiring@kopitech.test` → **Post a job** → fill it in → **Publish job**
2. Sign out, sign in as `seeker@kiasujobs.test`
3. The new role is in the deck. Click the card to read it in full, then **drag it right**
4. "Applied to …" appears instantly — before the database write finishes
5. **Applications** tab → the job is listed as _Applied_
6. Sign back in as the employer → the posting shows a **1 new** badge
7. Open it. The applicant is there with their resume. The seeker's tracker now reads
   _Viewed by employer_
8. Click **Shortlisted** → the seeker's tracker advances

---

## How the swipe deck works

Three separate concerns:

**Gesture physics** — `src/hooks/useSwipeCard.ts`

Built on Pointer Events, so mouse, touch and pen all work from the same code. A card commits when
it crosses 28% of its width **or** when horizontal velocity exceeds 0.55 px/ms, so a fast flick
works without dragging the full distance. Below that it springs back.

During a drag, `transform` is written **straight to the DOM node** rather than through React state —
a `setState` per `pointermove` would re-render the card ~60 times a second and visibly lag your
finger. The APPLY/SKIP stamps fade in via CSS custom properties (`--apply-op`, `--skip-op`) written
by the same code, for the same reason.

Keyboard works too: **←** skips, **→** saves an external job or asks for confirmation before an internal application.

**Pre-fetching** — `src/stores/useJobQueue.ts`

The queue holds 10 cards and tops up in the background once it drops to 5. Top-ups send the ids
currently held to `get_job_feed(p_limit, p_exclude)`, so the server never returns a card already on
screen. Only the very first load shows a spinner.

**Optimistic apply** — `commitSwipe` in the same file

The card animates out immediately, but success is shown only after the server confirms its write.
If it fails, the card returns to the front of the queue for retry. Pending decisions are serialized,
and stale callbacks are checked against the account, deck generation and job ID.

`apply_to_job` and `save_external_job` write their own distinct record and swipe atomically.
Retries preserve the original submission or bookmark. Closed listings stay in the relevant
user's history. A direct application requires explicit confirmation.

---

## 🚩 RLS decisions that need your call

`supabase/schema.sql` has 27 policies. Five are judgement calls — I picked a default and flagged it
rather than deciding silently.

1. **Company profiles are readable by every signed-in user.** A card has to render the company name
   and logo, and denormalising them onto each posting would let them drift. Nothing private lives on
   that table.
2. **`users.role` is nullable.** Google sign-ups arrive without a role, so they land on a
   role-selection screen. Defaulting to `seeker` would silently mis-file anyone signing up to hire.
3. **Seekers cannot withdraw an application.** There's no seeker `UPDATE`/`DELETE` policy on
   `applications`. _Decide:_ should withdrawal set a `withdrawn` status, or delete the row?
4. **An employer can read a seeker's resume only after that seeker applies to one of their
   postings.** Enforced by a storage policy on the object path, so `createSignedUrl` fails for
   anyone else even with a valid path. Opening this up to a searchable candidate database is a much
   bigger privacy decision.
5. **Left-swipes are permanent.** No undo. _Decide:_ do you want a "rewind last swipe"?

One table beyond the original spec: **`job_swipes`**. "Swipe left → don't show again" needs
persistence, and `applications` only records right-swipes.

---

## Android APK

See **[BUILD_APK.md](./BUILD_APK.md)**. Short version:

```bash
npm run build
npx cap add android
npx cap sync
npx cap open android
```

Then **Build → Build Bundle(s) / APK(s) → Build APK(s)** in Android Studio.

## Tech stack

See **[TECH_STACK.md](./TECH_STACK.md)** for the full breakdown and the reasoning behind each choice.

| Layer          | Choice                                          |
| -------------- | ----------------------------------------------- |
| UI             | React 18 + TypeScript                           |
| Build          | Vite 5                                          |
| Styling        | Tailwind CSS 3.4                                |
| Routing        | React Router 6                                  |
| State          | Zustand                                         |
| Backend        | Supabase (Postgres + Auth + Storage + Realtime) |
| Native wrapper | Capacitor 6                                     |
| Icons          | lucide-react                                    |

## Scripts

| Command             | Does                                          |
| ------------------- | --------------------------------------------- |
| `npm run dev`       | Dev server with hot reload                    |
| `npm run build`     | Type-check then production build into `dist/` |
| `npm run preview`   | Serve the production build locally            |
| `npm run typecheck` | Types only, no build                          |

## Landing page (optional)

A separate Next.js marketing page lives in `landing/`. It's fully self-contained:

```bash
cd landing
npm install
npm run dev      # → http://localhost:3000
```

Deploy to Vercel with root directory `landing`, and set `NEXT_PUBLIC_SITE_URL` to your domain.

## Testing on your phone over Wi-Fi

`vite.config.ts` sets `server.host = true`, so the dev server is reachable on your network. Run
`npm run dev` and use the **Network** URL it prints (e.g. `http://192.168.1.20:5173`) on your phone.
Both devices need to be on the same Wi-Fi.

### Phase 3.8 — job freshness and opt-in employer feeds

See [setup and verification](docs/phase-3.8-job-freshness.md) for v11, stale listing protection, the hourly sweep and the disabled Lever/Greenhouse adapters. Existing external jobs require a recorded human review; direct employer jobs keep the existing workflow.

## Phase 3.9 — public beta readiness

The homepage is search-first with a responsive light theme, category shortcuts
and a separate swipe experience. Admin tools include aggregate opt-in analytics,
feedback/report handling and suggested vacancies for manual review. The deck
can undo the most recent successful skip; this is not an application withdrawal.

### Update and test locally (Windows PowerShell)

```powershell
cd C:\Users\santo\KiasuJobs
git switch phase1-foundation
git pull --ff-only origin phase1-foundation
npm ci
npm run dev
```

For a connected test, apply the v12 upgrade and retention script described in
[Supabase deployment](supabase/DEPLOY.md). For testing a public demo without
accounts, set `VITE_RELEASE_MODE=demo`. For a real beta, complete the
[launch readiness checklist](docs/phase-3.9-readiness.md) before enabling live mode.
