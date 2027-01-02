import { recordBetaEvent } from "@/lib/betaAnalytics";
import { Link } from "react-router-dom";
import { Bookmark, Check, ChevronUp, ExternalLink, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

import { safeExternalJobUrl, providerName } from "@/lib/externalJobs";
import { cn } from "@/lib/cn";
import { formatEmploymentType, formatLocation, formatSalaryRange } from "@/lib/types";
import type { JobFeedItem, SwipeDirection } from "@/lib/types";
import { useJobQueue } from "@/stores/useJobQueue";

import { EmptyState, ErrorNotice, Spinner } from "../ui";
import { JobDetailsModal } from "./JobDetailsModal";
import { SwipeCard, type SwipeCommand } from "./SwipeCard";

// A single visible card avoids stacked cards looking like multiple swipes.

export function SwipeDeck({ seekerId }: { seekerId: string }) {
  const queue = useJobQueue((state) => state.queue);
  const isLoading = useJobQueue((state) => state.isLoading);
  const generation = useJobQueue((state) => state.generation);
  const activeSeekerId = useJobQueue((state) => state.seekerId);
  const isCommitting = useJobQueue((state) => state.isCommitting);
  const busy = isLoading || isCommitting || activeSeekerId !== seekerId;
  const isRefilling = useJobQueue((state) => state.isRefilling);
  const error = useJobQueue((state) => state.error);
  const exhausted = useJobQueue((state) => state.exhausted);
  const initialise = useJobQueue((state) => state.initialise);
  const lastSkippedId=useJobQueue(s=>s.lastSkippedId);
  const undoLastSkip=useJobQueue(s=>s.undoLastSkip);
  const commitSwipe = useJobQueue((state) => state.commitSwipe);

  const lock = useRef<{jobId:string;generation:number} | null>(null);
  const [transitioning, setTransitioning] = useState(false);
  const [command, setCommand] = useState<SwipeCommand | null>(null);
  const [detailsJob, setDetailsJob] = useState<JobFeedItem | null>(null);

  useEffect(() => {
    void initialise(false, seekerId);
  }, [initialise, seekerId]);

  /**
   * Runs when a card finishes flying off screen. Clearing the command in the
   * same update as the queue shift matters: the card promoted to the top would
   * otherwise inherit the old command and fly straight off too.
   */
  const handleSwiped = useCallback(
    (direction: SwipeDirection, jobId: string) => {
      setCommand(null);
      commitSwipe(direction, seekerId, jobId, generation);
    },
    [commitSwipe, seekerId, generation],
  );

  const topJobId = queue[0]?.id;
  const release = useCallback(() => {
    lock.current = null;
    setTransitioning(false);
    setCommand(null);
  }, []);
  // Keep all controls locked through the animation, server response and a
  // brief cooldown. A queued repeat click cannot decide the next job.
  useEffect(() => {
    if (!lock.current || lock.current.generation === generation || isCommitting) return;
    const timeout = window.setTimeout(release, 260);
    return () => window.clearTimeout(timeout);
  }, [generation, isCommitting, release]);

  const beginDecision = useCallback(() => {
    if (busy || !topJobId) return false;
    if (lock.current) return lock.current.jobId === topJobId && lock.current.generation === generation;
    lock.current = {jobId:topJobId,generation};
    setTransitioning(true);
    return true;
  }, [busy, generation, topJobId]);

  const triggerSwipe = useCallback((direction: SwipeDirection) => {
    if (lock.current || !beginDecision() || !topJobId) return;
    setCommand({ direction, nonce: Date.now(), jobId: topJobId, generation });
  }, [beginDecision, topJobId, generation]);

  // Keyboard support: genuinely useful on desktop, and free accessibility.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (detailsJob || event.repeat || event.altKey || event.ctrlKey || event.metaKey || (event.target instanceof HTMLElement && (event.target.closest("input, textarea, select, button, a, [contenteditable]")))) return; // the modal owns the keyboard while it's open
      if (event.key === "ArrowLeft") { event.preventDefault(); triggerSwipe("left"); }
      if (event.key === "ArrowRight") { event.preventDefault(); triggerSwipe("right"); }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [detailsJob, triggerSwipe]);

  if (activeSeekerId !== seekerId || ((isLoading || isCommitting || isRefilling) && queue.length === 0))
    return <Spinner label="Finding jobs for you…" />;

  if (error && queue.length === 0) {
    return (
      <div className="p-5">
        <ErrorNotice message={error} onRetry={() => void initialise(true, seekerId)} />
      </div>
    );
  }

  if (queue.length === 0) {
    return (
      <div><EmptyState
        title={exhausted ? "That's every job for now" : "No jobs yet"}
        message={
          exhausted
            ? "You have been through every posting that matches your preferences. Widen them in your profile, or check back later."
            : "Nothing matches your preferences right now. Try widening them in your profile."
        }
        actionLabel="Refresh"
        onAction={() => void initialise(true, seekerId)}
      />{lastSkippedId&&<button disabled={busy||transitioning} className="site-button site-button-secondary mx-auto" onClick={()=>void undoLastSkip()}>Undo last skip</button>}</div>
    );
  }

  const visible = queue.slice(0, 1);
  const originalUrl = queue[0].is_external ? safeExternalJobUrl(queue[0].external_url) : null;

  return (
    <div className="discovery-grid">
      <section className="deck-panel" aria-label="Job discovery cards">
      <div className="deck-header"><span>Recommended for you</span><span className="text-xs text-muted">{queue.length} in queue</span></div>
      <div className="deck-stack">
        {visible.map((job, index) => (
          <SwipeCard
            key={`${job.id}:${generation}`}
            job={job}
            isTop={index === 0 && !busy && (!transitioning || lock.current?.generation === generation)}
            depth={index}
            command={index === 0 && command?.jobId === job.id && command.generation === generation ? command : null}
            onSwiped={(direction) => handleSwiped(direction, job.id)}
            onCancel={release}
            onDecisionStart={beginDecision}
            onTap={() => { if (!lock.current) setDetailsJob(job); }}
          />
        ))}
      </div>

      <div className="flex items-start justify-center gap-6 py-5 sm:gap-8">
        <ControlButton
          label="Skip"
          disabled={busy || transitioning}
          tone="skip"
          onClick={() => triggerSwipe("left")}
          ariaLabel="Skip this job"
        >
          <X className="h-6 w-6" />
        </ControlButton>

        <ControlButton
          label="Details"
          disabled={busy || transitioning}
          tone="neutral"
          onClick={() => {recordBetaEvent("job_view");setDetailsJob(queue[0] ?? null);}}
          ariaLabel="Show the full job description"
        >
          <ChevronUp className="h-5 w-5" />
        </ControlButton>

        <ControlButton
          label={queue[0]?.is_external ? "Save" : "Apply"}
          disabled={busy || transitioning}
          tone="apply"
          onClick={() => triggerSwipe("right")}
          ariaLabel={queue[0]?.is_external ? "Save this external job" : "Apply to this job"}
        >
          {queue[0]?.is_external ? <Bookmark className="h-6 w-6" /> : <Check className="h-6 w-6" />}
        </ControlButton>
      </div>

      {lastSkippedId && <button disabled={busy||transitioning} className="site-button site-button-secondary mb-3 w-full" onClick={()=>void undoLastSkip()}>Undo last skip</button>}
      {originalUrl && !busy && !transitioning && <a href={originalUrl} target="_blank" rel="noopener noreferrer" onClick={()=>recordBetaEvent("external_click")} className="site-button site-button-primary mb-4 w-full"><ExternalLink size={18}/> Apply on {providerName(queue[0].source)}</a>}
      {isCommitting && <p role="status" className="text-center text-xs text-muted">Saving your decision…</p>}
      {error && <ErrorNotice message={error} />}
      </section>
      <aside className="web-panel live-job-details">
        <h2>Job details</h2>
        <p className="text-sm font-semibold text-accent">{queue[0].company_name}</p>
        <h3 className="!mt-1 !text-xl">{queue[0].title}</h3>
        <p className="font-semibold text-green">{formatSalaryRange(queue[0].salary_min, queue[0].salary_max, queue[0].salary_currency)}</p>
        <p className="text-sm text-muted">{formatLocation(queue[0].location, queue[0].job_type)} · {formatEmploymentType(queue[0].employment_type)}</p>
        <div className="hero-card-divider"/>
        <h3>About the role</h3>
        <p className="whitespace-pre-line leading-relaxed text-muted">{queue[0].description}</p>
        {queue[0].requirements.length > 0 && <><h3>Requirements</h3><ul className="requirements-list">{queue[0].requirements.map((r,i)=><li key={i}><Check size={15}/>{r}</li>)}</ul></>}
        <p className="mt-4 rounded-xl border border-border p-3 text-sm text-muted">{queue[0].is_external ? "External listing: apply on the original portal, or save it for later." : "Direct listing: confirm before submitting your profile and any attached résumé."}</p>
        <Link className="text-sm text-muted hover:text-accent underline" to={`/support?topic=report&job=${encodeURIComponent(queue[0].id)}`}>Report this job</Link>
      </aside>
      <JobDetailsModal
        job={detailsJob?.id === topJobId && !busy ? detailsJob : null}
        onClose={() => setDetailsJob(null)}
        onApply={() => {
          setDetailsJob(null);
          triggerSwipe("right");
        }}
        onSkip={() => {
          setDetailsJob(null);
          triggerSwipe("left");
        }}
      />
    </div>
  );
}

function ControlButton({
  label,
  tone,
  onClick,
  ariaLabel,
  children,
  disabled,
}: {
  label: string;
  tone: "skip" | "apply" | "neutral";
  onClick: () => void;
  ariaLabel: string;
  disabled?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center gap-1">
      <button
        type="button"
        onClick={onClick}
        disabled={disabled}
        aria-label={ariaLabel}
        className={cn(
          "flex items-center justify-center rounded-full bg-card transition active:scale-95 disabled:cursor-not-allowed disabled:opacity-50",
          tone === "neutral"
            ? "h-12 w-12 border border-border text-muted hover:text-white"
            : "h-16 w-16 border-2",
          tone === "skip" && "border-red text-red hover:bg-red-dim",
          tone === "apply" && "border-green text-green hover:bg-green-dim",
        )}
      >
        {children}
      </button>
      <span className="text-[11px] font-semibold text-muted-dark">{label}</span>
    </div>
  );
}
