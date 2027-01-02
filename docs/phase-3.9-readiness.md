# Phase 3.9 — release checklist

## What changed
- Website: restrained light theme, searchable homepage and category shortcuts; catalogue remains Singapore-first.
- Swipe: undo only the last successful skip, refreshing the current eligible feed.
- Product analytics: signed-in opt-in daily counts, no search text or job IDs in event RPCs; 7 UTC calendar days and explicit definitions. Real saved-job and direct application counts are separate. These are directional beta metrics, not audited traffic.
- Support: in-app feedback, bug reports and vacancy suggestions; maximum five per account per rolling day for each queue. Admin review does not automatically publish or close listings.
- Security: new private tables with RLS/no direct client grants, explicit admin checks, no public trigger execute, no third-party company logo requests, anti-frame/base/object policy on hosting.
- Retention: 30 UTC dates of daily counts, 90 days after report/suggestion resolution. Unresolved items require manual attention.

## Before any external testing
1. Apply v12 and the retention schedule in a test database, verify CI and test login, reporting, suggestion and admin authorization using different accounts.
2. Use a monitored project contact (not a personal email); confirm who owns the service, responds to scam reports and handles access, correction/deletion requests. Review applicable Singapore privacy obligations with a responsible adult or school mentor. Establish deletion procedures covering auth, database, application snapshots, storage and backups.
3. Verify candidate and employer cross-account isolation, OAuth redirect allowlists, signup verification, RLS tests, security advisor findings, private résumé access and dependency alerts. Do not dismiss advisor findings without understanding each intentional RPC grant.
4. Review each live listing for Singapore eligibility, age-appropriate work, current availability and permission to display it. Quarantine fictional seed data. No unauthorized scraping, provider feeds, or fake vacancy counts.
5. Confirm support and admin review coverage. Verify scheduled imports and retention are actually executing. Test broken links, empty states, error states and mobile/desktop usability.
6. Use an eligible authorized hosting operator; import the Git repo branch into the hosting project with Vite build command `npm run build`, output `dist`, Node 22. Initially set `VITE_RELEASE_MODE=demo`. Demo is not real job testing.
7. Configure a staging URL, then after all above passes set the public browser project URL and anon/publishable key, `VITE_SUPPORT_EMAIL`, `VITE_RELEASE_MODE=live` and `VITE_PUBLIC_BETA_READY=true`. Never expose service-role keys, ingestion secret, provider credentials, or database passwords in VITE variables.
8. Add only the exact deployed site URL and approved callback path to Supabase Auth settings; test confirmation and password reset with test accounts. Verify HTTPS and headers. Keep a demo rollback build ready; frontend flags are not database security controls.
9. Invite a small group before scaling to a few hundred. Review listing reports, feedback, source failures and actual usage daily. Suspend live rollout if privacy or authorization fails.

## Known limits
No additional provider access or employers are claimed by this phase; new suggestions
are not automatically syndicated. Analytics are incomplete by design (opt-in); clicks
do not prove an external application. Content-security policy is a limited baseline,
not a complete script policy. Hosted end-to-end checks and a real operator privacy
review are required; no certification or production security guarantee is claimed.
