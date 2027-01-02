# Job aggregation beta

## User journey
An approved external listing appears with its provider credit. Open the original
listing with the Apply on [provider] link or swipe right to save it privately.
Neither action creates an internal application. Direct employer jobs still use
explicit application confirmation. A click is not proof of application.

## Source strategy (December 2026)
- Jobicy: official public Jobs API permits aggregators with credit and links
  to Jobicy. Updated endpoint /api/jobs, APAC + internship/part-time +
  entry-level/junior filters. APAC is not proof that a job accepts Singapore
  applicants; the operator must check country, age eligibility and safety.
  https://jobicy.com/jobs-rss-feed
- Adzuna: official search API supports publishing with attribution and links,
  but a commercial licence is required for login-gated listings. Validate SG
  coverage and obtain the appropriate licence before enabling it.
  https://developer.adzuna.com/docs/terms_of_service
- Remotive: public API disallows using listings to collect signups; no public
  API imports into the currently signed-in deck without permission.
  https://remotive.com/remote-jobs/api
- JobStreet/SEEK and Indeed: partner integrations are not unrestricted
  vacancy feeds. Request approval; do not scrape.
  https://developer.seek.com/
  https://docs.indeed.com/job-sync-api/

## Operational checklist
1. First apply v6 to an authorized staging database. V6 quarantines existing
   external published listings on initial migration.
2. Verify provider terms, coverage and authorized operator account, then enable
   only the approved provider in the server allowlist. No secrets in VITE vars.
3. Ingest jobs as drafts and review every listing. Verify original links,
   employer legitimacy, freshness, location and lawful student/age eligibility.
   Exclude adult-only/dangerous work, scams and misleading compensation.
4. An authorized database administrator may publish reviewed drafts using SQL
   Editor/Table Editor. The service-role importer cannot publish fresh or
   changed external listings. Identical reviewed content remains published.
5. Manually recheck availability until provider-specific status checks and
   review dashboard are implemented. A listing missing from a limited page
   does not prove closure. Close stale/invalid listings promptly.
6. Confirm attribution and links, run private tests, then deploy to the beta.
   
No external provider is enabled by this change; no live database or API
credentials have been accessed. Approval and staging are release gates.
