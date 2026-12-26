# KiasuJobs

Swipe-based job discovery. One job per card — swipe right to save an external listing or confirm a direct application. Swipe left to skip.

Built the same way as RS Finance: a **Vite + React web app** that runs in your browser, wrapped with
**Capacitor** when you want an Android APK.

```
src/          the app
supabase/     database schema + demo data
landing/      optional Next.js marketing page (separate, self-contained)
```

---

## Run it

```bash
npm install
npm run dev
```

Open **http://localhost:5173**

You'll see a setup screen until you connect a database. That's the next step.

## Connect Supabase (one time, ~2 minutes)

1. Create a free project at [supabase.com/dashboard](https://supabase.com/dashboard).
2. Open **SQL Editor → New query**, paste all of `supabase/schema.sql`, click **Run**.
3. New query → paste `supabase/upgrade-v2.sql` → **Run**. This adds real-job ingestion support,
   the resume AI fields, and match scoring.
4. New query → paste `supabase/upgrade-v3-applications.sql` → **Run** after backing up and testing on staging. Separates private saves from internal applications.
5. For disposable local/staging databases only, run `supabase/seed.sql`. Never use the shared demo passwords in production.
6. Go to **Settings → API** and copy:
   - **Project URL**
   - **anon public** key
7. Paste both into the top of `src/lib/supabase.ts`, replacing the placeholders.

Save the file. Vite hot-reloads and the setup screen disappears.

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

> Supabase turns email confirmation **on** by default. For a smoother dev loop, switch it off under
> **Authentication → Providers → Email**, or click the link in the email it sends.

---

## Real job openings

Jobs come from two places: **employers posting inside the app**, and **an ingestion function
pulling live listings from public job APIs**.

| Source    | Key needed  | What it gives you            |
| --------- | ----------- | ---------------------------- |
| Remotive  | none        | Remote tech roles            |
| Arbeitnow | none        | Global, incl. visa-sponsored |
| Jobicy    | none        | Remote, region-filtered      |
| Adzuna    | free signup | **Real Singapore listings**  |

Deploy it and schedule it — full steps in **[supabase/DEPLOY.md](./supabase/DEPLOY.md)**:

```bash
supabase functions deploy ingest-jobs --no-verify-jwt
supabase secrets set INGEST_SECRET=$(openssl rand -hex 24)
```

Imports are disabled by default. Do not enable a provider until its redistribution,
attribution, eligibility/moderation, data-retention and login-gating requirements
have been reviewed. Set the server-only `INGEST_APPROVED_SOURCES` allowlist only
after approval, and use a staging database first. See [DEPLOY.md](supabase/DEPLOY.md).
Existing global expiry cleanup is skipped unless all sources successfully import;
source-specific expiry checks still need implementation.

> **Why not LinkedIn or Indeed?** Both forbid scraping in their terms, actively block it, and
> Indeed shut down its public API. A scraper would break within days and expose you to legal risk.
> The four sources above publish APIs meant for exactly this.

Ingested jobs have no employer account, so they behave slightly differently: the card is labelled
**via provider** and swiping right creates a private bookmark in Saved jobs. The original listing link is there; the seeker may explicitly mark the external application as self-reported. No resume or employer application is created. Existing global expiry cleanup is conditional; source-specific expiry checks are a follow-up.

## Resume AI

Upload a resume and the app reads it to rank your deck.

1. PDF text is extracted **in the browser** with pdf.js — the file itself never goes to the AI
2. That text goes to the `parse-resume` Edge Function, which extracts skills, titles and keywords
3. Keywords are stored on your profile, and `get_job_feed` ranks jobs by how many they hit

Cards then show a **84% match** badge and the specific terms that matched, so the ranking is
explainable rather than a black box.

**It works with no AI key.** Without `OPENROUTER_API_KEY` the function falls back to dictionary
matching over ~200 skills — less nuanced, but free, instant, and enough to rank a feed. Add an
[OpenRouter](https://openrouter.ai) key (free models available, same provider RS Finance uses) for
better extraction:

```bash
supabase functions deploy parse-resume
supabase secrets set OPENROUTER_API_KEY=sk-or-v1-...
```

Scanned or image-only PDFs can't be read — the UI detects that and offers a paste-the-text box
instead of failing silently.

## Google sign-in

The code is already wired up (PKCE flow). You just need to enable the provider — see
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
