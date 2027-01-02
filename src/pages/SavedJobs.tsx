import { Link } from "react-router-dom";
import { safeExternalJobUrl, providerName } from "@/lib/externalJobs";
import { ExternalLink } from "lucide-react";
import { useEffect, useState } from "react";
import { Page } from "@/components/layout/AppShell";
import { Button, CompanyLogo, EmptyState, ErrorNotice, PageHeader, Spinner } from "@/components/ui";
import { describeSupabaseError } from "@/lib/supabase";
import { formatRelativeTime, formatSalaryRange } from "@/lib/types";
import type { SavedExternalJobDetail } from "@/lib/types";
import { fetchMySavedExternalJobs, setExternalApplicationReported } from "@/services/applications";
import { useAuth } from "@/stores/useAuth";
import { showToast } from "@/stores/useToast";

export function SavedJobs() {
  const userId = useAuth((s) => s.session?.user?.id);
  // Account changes remount this list, so a previous user's bookmarks cannot flash.
  return userId ? <SavedJobsList key={userId} userId={userId} /> : <Spinner />;
}

function SavedJobsList({ userId }: { userId: string }) {
  const [jobs, setJobs] = useState<SavedExternalJobDetail[]>([]);
  const [loading, setLoading] = useState(true);
  const [retry, setRetry] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [busyJob, setBusyJob] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    void fetchMySavedExternalJobs(userId).then((rows) => {
      if (active) { setJobs(rows); setError(null); }
    }).catch((err) => {
      if (active) setError(describeSupabaseError(err, "Could not load saved jobs."));
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [userId, retry]);

  async function report(job: SavedExternalJobDetail) {
    if (busyJob) return;
    setBusyJob(job.job_id);
    try {
      const row = await setExternalApplicationReported(job.job_id, !job.self_reported_applied_at);
      if (useAuth.getState().session?.user.id !== userId) return;
      setJobs((previous) => previous.map((item) => item.job_id === job.job_id
        ? { ...item, self_reported_applied_at: row.self_reported_applied_at } : item));
      showToast(row.self_reported_applied_at ? "Marked as applied by you." : "Marked as saved.", "success");
    } catch (err) {
      if (useAuth.getState().session?.user.id === userId)
        showToast(describeSupabaseError(err, "Could not update this job."), "error");
    } finally { setBusyJob(null); }
  }

  if (loading) return <Spinner label="Loading saved jobs…" />;
  return (
    <Page>
      <PageHeader title="Saved jobs" subtitle="External listings you've bookmarked. No application is sent by KiasuJobs." />
      {error && <ErrorNotice message={error} onRetry={() => setRetry((n) => n + 1)} />}
      {!error && jobs.length === 0 && <EmptyState title="No saved jobs" message="Swipe right on an external job to save it here." />}
      <ul className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {jobs.map((job) => {
          const reported = job.self_reported_applied_at != null;
          const originalUrl=safeExternalJobUrl(job.external_url);
          return (
            <li key={job.job_id} className="rounded-2xl border border-border bg-card p-4">
              <div className="flex items-start gap-3">
                <CompanyLogo name={job.company_name ?? "Unknown company"} url={job.company_logo_url} size={44} />
                <div className="min-w-0 flex-1">
                  <h3 className="font-bold text-white">{job.job_title}</h3>
                  <p className="text-sm text-muted">{job.company_name ?? "Unknown company"} · via {job.source}</p>
                </div>
              </div>
              <p className="mt-3 text-xs text-muted">{formatSalaryRange(job.salary_min, job.salary_max, job.salary_currency)}
                {" · "}Saved {formatRelativeTime(job.created_at)}</p>
              <p className="mt-2 text-sm font-semibold text-accent">{reported ? "Applied — self-reported" : "Saved — not applied"}</p>
              {job.job_status !== "published" ? (
                <p className="mt-2 text-xs text-muted">This listing is no longer active.</p>
              ) : originalUrl ? (
                <a href={originalUrl} target="_blank" rel="noopener noreferrer"
                  className="mt-3 inline-flex items-center gap-2 text-sm font-semibold text-accent hover:underline">
                  Apply on {providerName(job.source)} <ExternalLink className="h-4 w-4" />
                </a>
              ) : null}
              <Link className="mt-3 block text-sm text-muted underline hover:text-accent" to={`/support?topic=report&job=${encodeURIComponent(job.job_id)}`}>Report this job</Link>
              <div className="mt-3">
                <Button full variant="secondary" disabled={busyJob !== null} loading={busyJob === job.job_id}
                  onClick={() => void report(job)}>
                  {reported ? "Undo applied status" : "I've applied on the original site"}
                </Button>
              </div>
            </li>
          );
        })}
      </ul>
    </Page>
  );
}
