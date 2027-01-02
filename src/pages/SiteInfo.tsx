import { AnalyticsPreference, BetaSupportForm } from "@/components/BetaTools";
import { ArrowLeft, Flag, Mail, ShieldCheck } from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { PublicHeader } from "./WebsiteHome";
import { hasSupportEmail, supportEmail, supportMailto } from "@/lib/release";
import { isSupabaseConfigured } from "@/lib/supabase";

export type InfoPage = "about" | "privacy" | "safety" | "support";

export function SiteInfo({ page }: {page: InfoPage}) {
  const [params] = useSearchParams();
  const job = params.get("job")?.slice(0, 100) ?? "";
  const topic = params.get("topic") === "report" ? "Report a listing" : params.get("topic") === "privacy" ? "Privacy or account request" : "Beta feedback";
  const mailto = supportMailto(`KiasuJobs: ${topic}`, `${job ? "Listing reference: " + job + "\n\n" : ""}Please describe your request:\n\n`);
  const title = {about:"About KiasuJobs",privacy:"Privacy and your data",safety:"Safe job searching",support:topic}[page];
  return <div className="website">
    <PublicHeader />
    <main className="site-main info-page">
      <Link to="/" className="info-back"><ArrowLeft size={16}/> Back to KiasuJobs</Link>
      <header className="info-heading">
        <span className="site-kicker"><ShieldCheck size={17}/> KiasuJobs beta</span>
        <h1>{title}</h1>
      </header>
      <article className="web-panel info-content">
        {page === "about" && <>
          <p>KiasuJobs is a student-built job discovery project for Singapore. It aims to make internships, part-time work and entry-level opportunities easier to explore in one place.</p>
          <h2>How it works</h2><p>Browse one role at a time, skip what does not fit, and save interesting external jobs. Follow the original listing to apply, or explicitly confirm an application for a direct employer posting.</p>
          <h2>Help shape the beta</h2><p>This is an early release. Real vacancy availability may change, and the demo uses fictional examples. Tell us what worked, what was confusing and what you would improve.</p>
          <Link to="/support" className="site-button site-button-primary">Share feedback</Link>
        </>}
        {page === "privacy" && <>
          <p>{isSupabaseConfigured ? "Live accounts are enabled for this beta." : "This website is currently in demo mode. The demo does not create accounts or send job applications."}</p>
          <h2>What the live service uses</h2>
          <p>Account email, name, role and sign-in session; job preferences, saved listings, decisions and application history; company profiles and direct listings for employers. Résumés are optional. The matching feature extracts skill terms in the browser; uploaded PDFs are stored privately.</p>
          <h2>When information is shared</h2>
          <p>Supabase provides authentication, database and file storage. Saving an external listing does not send your information to an employer. A confirmed direct application shares the relevant profile and attached résumé version with that employer. Removing a current résumé does not remove previously submitted copies. External sites have their own privacy practices. Hosting and infrastructure may record technical information to operate the service.</p>
          <h2>Optional analytics</h2><p>Signed-in users can choose to share capped daily activity counts, without search terms, listing identifiers or advertising cookies. Opting out removes your stored analytics. Counts are retained for 30 days; resolved suggestions and feedback for 90 days when the retention task is running. Open reports and suggestions remain until resolved.</p><AnalyticsPreference/><h2>Your choices</h2>
          <p>Only provide details needed for finding work. Do not upload identity numbers, payment information, home addresses or other sensitive information. You can update preferences and remove a current résumé from your profile. For account deletion, access or correction requests, use the privacy contact below; requests require identity verification and are handled manually.</p>
          <p>For the public live trial, the operator must confirm the retention schedule, deletion procedure, responsible contact and processing arrangements before collecting real user information.</p>
          <Link to="/support?topic=privacy" className="site-button site-button-secondary">Privacy or account request</Link>
        </>}
        {page === "safety" && <>
          <p>Review the original vacancy and verify the employer before applying. Moderation does not guarantee that a job is still available, suitable for you or genuine.</p>
          <h2>Look out for warning signs</h2><ul><li>Requests for upfront fees, deposits, bank details or passwords.</li><li>Unclear job duties, unrealistic pay or pressure to respond immediately.</li><li>Jobs that are not appropriate for your age, schedule or location.</li></ul>
          <h2>Employer listing rules</h2><p>Listings must accurately describe the role, employer, location and requirements. Do not post misleading, exploitative, age-restricted or unsafe opportunities, or request unnecessary sensitive information. Listings may be rejected or closed.</p>
          <h2>Report a concern</h2><p>Do not continue with a suspicious listing. Report it with the title, company and reason. Avoid sharing private applicant information.</p>
          <Link to="/support?topic=report" className="site-button site-button-secondary"><Flag size={17}/> Report a listing</Link>
        </>}
        {page === "support" && <>
          <p>{topic === "Report a listing" ? "Tell us which listing concerns you and why. This does not automatically close a job." : topic === "Privacy or account request" ? "Contact the operator for access, correction or account deletion requests. Do not include passwords or identity documents." : "Tell us about your experience, including any errors or features you would like improved."}</p>
          {job && <p className="rounded-xl border border-border p-3 text-sm">Listing reference: {job}</p>}
          <BetaSupportForm topic={topic} job={job}/>{hasSupportEmail && mailto ? <><p>Contact: <span className="text-white break-all">{supportEmail}</span></p><a href={mailto} className="site-button site-button-primary"><Mail size={17}/> Open email draft</a><p className="text-sm">Your email app will open a draft for you to send. Nothing is submitted automatically.</p></> : <div className="website-notice"><div><strong>Support is not set up yet</strong><p>For now, share feedback directly with the person who invited you to test. Do not send personal information publicly. Live public signup is not ready until the operator has configured a monitored contact.</p></div></div>}
        </>}
      </article>
    </main>
    <SiteFooter />
  </div>;
}
