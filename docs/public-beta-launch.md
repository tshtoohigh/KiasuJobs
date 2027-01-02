# Public beta launch (Phase 3)

Goal: a shareable website for testers, then a real-job pilot before a wider
LinkedIn announcement. Do not promise production readiness before the following
checks pass. The native app, licensed local job feeds and automated moderation
are later work.

## Track A: GitHub changes

- Shared footer with About, Privacy, Job safety and Feedback & support.
- Public informational routes work in demo mode and while signed in.
- Report links on discovery details, the modal and saved jobs pass only a job ID
  into the support page. Support uses an explicit email draft, not a database
  write; no report is delivered until the tester sends the email.
- Sign-up links to privacy and job safety information.
- Production builds default to demo; an explicit live release setting, readiness
  flag, valid project mailbox and public Supabase credentials are required for
  live frontend authentication. This is NOT a server-side authorization policy.
- Netlify build and SPA routing configuration; existing Vercel config unchanged.
- Browser regression tests for the new public routes.

## Track B: deploy an initial public demo

Use an authorized hosting account and review the service terms. Netlify can
import the existing GitHub repository; its static hosting configuration is in
`netlify.toml`. No paid domain or paid plan is required for a basic demo, subject
to the host's plan and usage limits.

1. In the hosting dashboard import the GitHub repo `tshtoohigh/KiasuJobs`.
2. Select branch `phase1-foundation` (not the legacy default branch).
3. Build command `npm run build`, publish directory `dist`, Node 22. Base
   directory is the repository root, not `landing/`.
4. For the initial demo set `VITE_RELEASE_MODE=demo`; leave all Supabase keys
   unset. Deploy. Copy the generated HTTPS address.
5. Test home, /preview, /privacy, /support and /admin/login directly on the URL,
   including refreshing each route and trying on a separate phone. In demo
   mode no live login or moderation actions should be available.
6. Do not announce this as real-job beta until the following checks pass.

## Track C: real-job pilot gates (operator responsibility)

- [ ] Assign a responsible operator and monitored public project mailbox. Confirm
  the privacy notice accurately describes the actual hosting, Supabase processing,
  access/correction/deletion and retention procedures. Review age-appropriate
  privacy and job eligibility with a responsible adult or qualified advisor.
  Do not collect demo tester résumés or unnecessary sensitive information.
- [ ] Use a clean approved database for the beta; back up and apply all v1–v9
  migrations in order if missing. Never run seed.sql on a live database.
- [ ] Verify RLS with ordinary seeker, employer, administrator and logged-out
  identities, including storage access. Run GitHub database/frontend checks.
  Confirm no unreviewed listings are published or test accounts exposed.
- [ ] Configure Supabase Auth custom SMTP using an authorized email service,
  Confirm email ON, abuse controls/rate limits, and the deployed HTTPS origin
  as Site URL. Allow exact redirects for the site root and /reset-password
  (and staging origin only if needed). Keep SMTP and service-role secrets server-side.
  Test confirmation, login and recovery with a non-team email account.
- [ ] Review permitted source terms before enabling imports. Confirm each
  published job is active, legitimate, Singapore-eligible and student-appropriate.
  Aim for 20–30 suitable listings, not a quota of irrelevant vacancies; direct
  employer posts also require review. Establish a daily check and report response.
- [ ] Approve the support mailbox, verify delivery using a test report and
  confirm an account deletion request can actually be processed (including
  storage and applications). The website describes a manual request, not
  automatic deletion. Do not state compliance without reviewing operations.
- [ ] Run the 5–10-person private pilot with realistic non-sensitive test
  accounts and verify real saves, external application links, permitted direct
  applications, mobile swipes, logout, and non-admin access denial.
- [ ] Configure backup, monitoring, a rollback owner and incident response.
  Confirm the host and Supabase limits can support the planned testers.

When all gates are confirmed, set production build variables:

```dotenv
VITE_RELEASE_MODE=live
VITE_PUBLIC_BETA_READY=true
VITE_SUPPORT_EMAIL=YOUR_MONITORED_PROJECT_EMAIL
VITE_SUPABASE_URL=YOUR_APPROVED_SUPABASE_PROJECT_URL
VITE_SUPABASE_ANON_KEY=YOUR_PUBLIC_ANON_OR_PUBLISHABLE_KEY
VITE_GOOGLE_AUTH=false
```

Never use a service-role key or INGEST_SECRET in these browser variables.
Redeploy, then repeat the live pilot on the HTTPS address before sharing it.
For localhost, use the previous .env.local; Vite development defaults to live
when valid credentials exist unless VITE_RELEASE_MODE is explicitly demo.

If something goes wrong: switch VITE_RELEASE_MODE to demo, redeploy, halt new
signups at Supabase Auth, pause imports and review logs. The frontend switch alone
does not prevent direct API calls or invalidate sessions.

## Suggested rollout

1. Public demo link + private usability feedback.
2. 5–10 real-account testers after the gates pass.
3. 25–50 testers after fixing critical issues.
4. Wider LinkedIn announcement and target of 100–300 testers after monitoring
   signup success, job supply, feedback response and moderation capacity.

Track aggregate test metrics without adding invasive analytics: testers,
successful signups, useful reviewed vacancies, completed saves, error reports,
and consented feedback. Do not count external link clicks as applications.

References: [Netlify deployment](https://docs.netlify.com/manage/projects/add-new-project/),
[Supabase production checklist](https://supabase.com/docs/guides/deployment/going-into-prod),
[Supabase custom SMTP](https://supabase.com/docs/guides/auth/auth-smtp),
[Singapore PDPC guidance](https://www.pdpc.gov.sg/).
