import { useEffect, useState, useRef } from "react";
import { CheckCircle2, ClipboardCheck, ExternalLink, LockKeyhole, RefreshCw, Search, ShieldCheck, XCircle } from "lucide-react";
import { Link } from "react-router-dom";
import { AdminBetaTools } from "@/components/AdminBetaTools";
import { AdminSourceMonitor } from "@/components/AdminSourceMonitor";
import { AdminAddJob } from "@/components/AdminAddJob";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { WebsiteBrand } from "@/components/layout/WebsiteBrand";
import { Button, ErrorNotice, Spinner } from "@/components/ui";
import { describeSupabaseError, supabase } from "@/lib/supabase";
import { safeExternalJobUrl, providerName } from "@/lib/externalJobs";
import { formatSalaryRange } from "@/lib/types";
import type { AdminJob, AdminJobCounts, AdminDuplicate, JobStatus } from "@/lib/types";
import { useAuth } from "@/stores/useAuth";

const tabs: {status: JobStatus; label: string; icon: typeof ClipboardCheck}[] = [
  {status:"draft",label:"Pending review",icon:ClipboardCheck},
  {status:"published",label:"Published",icon:CheckCircle2},
  {status:"closed",label:"Closed / rejected",icon:XCircle},
];
const PAGE_SIZE=50;

export function AdminDashboard() {
  const [access,setAccess]=useState<"loading"|"allowed"|"denied"|"error">("loading");
  const [status,setStatus]=useState<JobStatus>("draft");
  const [search,setSearch]=useState("");
  const [query,setQuery]=useState("");
  const [offset,setOffset]=useState(0);
  const [rows,setRows]=useState<AdminJob[]>([]);
  const [counts,setCounts]=useState<AdminJobCounts>({draft:0,published:0,closed:0});
  const [loading,setLoading]=useState(false);
  const [error,setError]=useState("");
  const [notice,setNotice]=useState("");
  const [review,setReview]=useState<AdminJob|null>(null);
  const [duplicates,setDuplicates]=useState<AdminDuplicate[]>([]);
  const [duplicateError,setDuplicateError]=useState(false);
  const [confirmed,setConfirmed]=useState(false);
  const [reason,setReason]=useState("");
  const [busy,setBusy]=useState(false);
  const working=useRef(false);
  const generation=useRef(0);
  const [refresh,setRefresh]=useState(0);
  const signOut=useAuth(s=>s.signOut);

  useEffect(()=>{
    let alive=true;
    void supabase.rpc("is_job_admin").then(({data,error})=>{
      if(alive) setAccess(error?"error":data===true?"allowed":"denied");
    },()=>{if(alive)setAccess("error");});
    return ()=>{alive=false;};
  },[]);
  useEffect(()=>{
    if(access!=="allowed")return;
    const ticket=++generation.current;
    setLoading(true);setError("");setRows([]);setReview(null);
    void Promise.all([
      supabase.rpc("admin_list_jobs",{p_status:status,p_search:query,p_offset:offset}),
      supabase.rpc("admin_job_counts"),
    ]).then(([list,total])=>{
      if(ticket!==generation.current)return;
      if(list.error||total.error)throw (list.error??total.error);
      setRows(list.data??[]);
      if(total.data?.[0])setCounts(total.data[0]);
    }).catch(e=>{
      if(ticket===generation.current)setError(describeSupabaseError(e,"Could not load moderation queue."));
    }).finally(()=>{if(ticket===generation.current)setLoading(false);});
    return ()=>{generation.current++;};
  },[access,status,query,offset,refresh]);

  useEffect(()=>{
    setDuplicates([]);setDuplicateError(false);
    if(!review)return;
    let active=true;
    void supabase.rpc("admin_possible_duplicates",{p_job_id:review.id}).then(({data,error})=>{
      if(active){setDuplicates(data??[]);setDuplicateError(!!error);}
    },()=>{if(active)setDuplicateError(true);});
    return ()=>{active=false;};
  },[review?.id]);

  function open(job:AdminJob) {setReview(job);setConfirmed(false);setReason("");setNotice("");setError("");}
  async function decide(action:"approve"|"reject"|"close"|"recheck") {
    if(!review||working.current)return;
    if((action==="approve"||action==="recheck")&&!confirmed)return;
    if((action==="reject"||action==="close")&&!reason.trim())return;
    working.current=true;setBusy(true);setError("");setNotice("");
    try {
      const {error}=await supabase.rpc("admin_moderate_job",{
        p_job_id:review.id,p_expected_updated_at:review.updated_at,p_action:action,
        p_confirmed:confirmed,p_reason:reason.trim(),
      });
      if(error)throw error;
      setNotice(action==="approve"?"Listing approved and published.":action==="recheck"?"Availability review recorded.":"Listing closed; it will no longer appear in discovery.");
      setReview(null);setOffset(0);setRefresh(n=>n+1);
    }catch(e){setError(describeSupabaseError(e,"Could not update this listing. Refresh and try again."));}
    finally{working.current=false;setBusy(false);}
  }

  return <div className="dashboard">
    <header className="site-header dashboard-header"><div className="site-header-inner">
      <WebsiteBrand/><div className="flex flex-wrap items-center gap-3"><Link className="site-button site-button-quiet" to="/">Back to website</Link><button className="site-button site-button-secondary" onClick={()=>void signOut().catch(()=>window.location.reload())}>Sign out</button></div>
    </div></header>
    <main className="dashboard-main w-full min-w-0">
      {access==="loading"?<Spinner label="Checking administrator access…"/>:
       access!=="allowed"?<section className="mx-auto mt-12 max-w-lg rounded-2xl border border-border bg-card p-7 text-center">
        <LockKeyhole className="mx-auto mb-4 text-accent" size={32}/><h1 className="text-2xl font-bold">{access==="denied"?"Administrator access required":"Unable to verify admin access"}</h1>
        <p className="mt-3 text-muted">{access==="denied"?"This account has not been granted moderation access.":"Apply the admin migration and verify the database connection, then reload."}</p>
        <div className="mt-5 flex flex-wrap justify-center gap-3"><Link className="site-button site-button-secondary" to="/">Return to KiasuJobs</Link>{access==="denied" && <button className="site-button site-button-primary" onClick={()=>void signOut().catch(()=>window.location.reload())}>Use another account</button>}</div></section>:
      <section className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div><div className="mb-2 flex items-center gap-2 text-sm font-semibold text-accent"><ShieldCheck size={18}/> Administrator</div>
          <h1 className="text-3xl font-extrabold tracking-tight text-white sm:text-4xl">Listing moderation</h1><p className="mt-2 text-sm text-muted">Review imported and employer-created jobs before they reach students.</p></div>
          <button className="site-button site-button-secondary" onClick={()=>setRefresh(n=>n+1)} disabled={loading||busy}><RefreshCw size={16}/> Refresh queue</button>
        </div>
        <AdminSourceMonitor refresh={refresh}/>
        <AdminBetaTools refresh={refresh}/>
        <AdminAddJob onAdded={()=>{setStatus("draft");setSearch("");setQuery("");setOffset(0);setNotice("Singapore listing added as a draft.");setRefresh(n=>n+1);}}/>
        <div className="my-6 grid grid-cols-1 gap-3 sm:grid-cols-3">
          {tabs.map(({status:s,label,icon:Icon})=><button key={s} type="button" aria-pressed={status===s} disabled={busy} onClick={()=>{setStatus(s);setOffset(0);setReview(null);}} className={`rounded-2xl border p-4 text-left transition ${status===s?"border-accent bg-accent/10":"border-border bg-card hover:border-muted"}`}>
            <div className="flex items-center justify-between gap-2 text-sm text-muted">{label}<Icon size={18} className={s==="published"?"text-green":s==="closed"?"text-muted":"text-accent"}/></div><div className="mt-2 text-3xl font-bold tabular-nums text-white">{counts[s]}</div>
          </button>)}
        </div>
        <form className="mb-4 flex flex-wrap gap-2" onSubmit={e=>{e.preventDefault();setQuery(search.trim());setOffset(0);setReview(null);}}>
          <label className="flex min-w-0 flex-1 items-center gap-2 rounded-xl border border-border bg-card px-4 py-3"><Search size={18} className="shrink-0 text-muted"/><input aria-label="Search listings" className="min-w-0 flex-1 bg-transparent text-sm outline-none" placeholder="Search title, company, source or location" value={search} maxLength={120} onChange={e=>setSearch(e.target.value)} /></label>
          <button type="submit" disabled={busy} className="site-button site-button-secondary">Search</button>
        </form>
        {notice&&<p role="status" className="mb-4 rounded-xl border border-green/30 bg-green/10 p-4 text-sm text-green">{notice}</p>}
        {error&&<div className="mb-4"><ErrorNotice message={error} onRetry={()=>setRefresh(n=>n+1)}/></div>}
        {loading?<Spinner label="Loading listings…"/>:<div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
          <div className="min-w-0 overflow-hidden rounded-2xl border border-border bg-card">
            <div className="border-b border-border px-4 py-3 text-sm font-semibold text-muted">{tabs.find(t=>t.status===status)?.label} · {rows.length?offset+1:0}–{offset+Math.min(rows.length,PAGE_SIZE)}</div>
            {rows.length===0?<p className="p-8 text-center text-muted">No listings match this view.</p>:rows.slice(0,PAGE_SIZE).map(job=><button key={job.id} disabled={busy} onClick={()=>open(job)} aria-pressed={review?.id===job.id} className={`block w-full border-b border-border p-4 text-left last:border-0 hover:bg-card-hover ${review?.id===job.id?"bg-accent/10":""}`}>
              <p className="break-words font-bold text-white">{job.title}</p><p className="mt-1 text-sm text-muted">{job.company_name??"Company not provided"} · {job.location||"Unspecified location"}</p><p className="mt-2 text-xs text-accent">{job.source==="employer"?"Direct employer":providerName(job.source)}</p>
            </button>)}
            <div className="flex justify-between gap-2 border-t border-border p-3"><button className="site-button site-button-secondary" disabled={offset===0||busy} onClick={()=>setOffset(Math.max(0,offset-PAGE_SIZE))}>Previous</button><button className="site-button site-button-secondary" disabled={rows.length<=PAGE_SIZE||busy} onClick={()=>setOffset(offset+PAGE_SIZE)}>Next</button></div>
          </div>
          <div className="min-w-0 rounded-2xl border border-border bg-card p-5">
            {!review?<div className="py-12 text-center"><ClipboardCheck size={36} className="mx-auto mb-3 text-muted"/><p className="font-semibold">Select a listing to review</p><p className="mt-2 text-sm text-muted">Inspect the source and requirements before making a decision.</p></div>:<div key={review.id}>
              <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-accent"><span>{review.source==="employer"?"Direct employer":providerName(review.source)}</span><span>·</span><span>{review.status}</span></div>
              <h2 className="mt-3 break-words text-2xl font-bold text-white">{review.title}</h2><p className="mt-1 text-muted">{review.company_name??"Company not provided"} · {review.location||"Unspecified location"}</p>
              <p className="mt-3 text-sm">{review.employment_type.replace(/_/g," ")} · {review.job_type} · {formatSalaryRange(review.salary_min,review.salary_max,review.salary_currency)}</p>
              {safeExternalJobUrl(review.external_url??review.employer_website)&&<a className="site-button site-button-secondary mt-4" href={safeExternalJobUrl(review.external_url??review.employer_website)!} target="_blank" rel="noopener noreferrer">Open original source <ExternalLink size={15}/></a>}
              {review.source!=="employer"&&<p className="mt-3 text-sm text-muted">Provider availability: {review.external_provider_status??"Not checked"}{review.external_status_checked_at?" · "+new Date(review.external_status_checked_at).toLocaleString():""}</p>}
              {duplicates.length>0&&<aside className="mt-4 rounded-xl border border-amber-500/40 p-3 text-sm"><strong className="text-amber-300">Possible duplicate listings</strong><p className="mt-1 text-muted">Compare these before approving. Similar metadata is not proof they are the same vacancy.</p><ul className="mt-2 list-disc pl-5">{duplicates.map(d=><li key={d.id}>{d.title} · {providerName(d.source)} · {d.status}</li>)}</ul></aside>}
              {duplicateError&&<p className="mt-3 text-xs text-muted">Duplicate check unavailable. Review the original listing manually.</p>}
              <h3 className="mt-5 font-semibold">Description</h3><p className="mt-2 max-h-72 overflow-y-auto whitespace-pre-wrap break-words text-sm leading-relaxed text-muted">{review.description}</p>
              {review.requirements.length>0&&<><h3 className="mt-4 font-semibold">Requirements</h3><ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-muted">{review.requirements.map((item,i)=><li key={i} className="break-words">{item}</li>)}</ul></>}
              {review.status!=="closed"&&<div className="mt-6 space-y-4 border-t border-border pt-5">
                {review.status==="draft"&&<><label className="flex items-start gap-3 text-sm"><input type="checkbox" className="mt-1 h-4 w-4 accent-cyan-400" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)} disabled={busy}/> I checked the employer, original listing, Singapore eligibility, age-appropriate duties, and current availability.</label><Button full loading={busy} disabled={!confirmed||busy||["closed","unknown"].includes(review.external_provider_status??"")} onClick={()=>void decide("approve")}>Approve &amp; publish</Button></>}
                {review.status==="published"&&review.source!=="employer"&&<><label className="flex items-start gap-3 text-sm"><input type="checkbox" className="mt-1 h-4 w-4 accent-cyan-400" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)} disabled={busy}/> I rechecked the original vacancy, availability and student suitability.</label><Button full loading={busy} disabled={!confirmed||busy||["closed","unknown"].includes(review.external_provider_status??"")} onClick={()=>void decide("recheck")}>Record fresh review</Button></>}
                <label className="block text-sm font-semibold">Reason for rejection or closure<textarea className="mt-2 w-full rounded-xl border border-border bg-bg p-3 text-sm" value={reason} onChange={e=>setReason(e.target.value)} maxLength={500} rows={2} disabled={busy}/></label>
                <button className="site-button site-button-secondary w-full text-red-300 disabled:opacity-50" disabled={!reason.trim()||busy} onClick={()=>void decide(review.status==="draft"?"reject":"close")}>{review.status==="draft"?"Reject listing":"Close listing"}</button>
              </div>}
            </div>}
          </div>
        </div>}
      </section>}
    </main>
    <SiteFooter />
  </div>;
}
