import { useEffect, useRef, useState } from "react";
import { ArrowRight, Bookmark, BriefcaseBusiness, Check, ExternalLink, Flag, MapPin, Search, SlidersHorizontal, Sparkles } from "lucide-react";
import { recordBetaEvent } from "@/lib/betaAnalytics";
import { Link, useSearchParams } from "react-router-dom";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { PublicHeader } from "./WebsiteHome";
import { CompanyLogo, ErrorNotice, Spinner } from "@/components/ui";
import { isSupabaseConfigured, supabase, describeSupabaseError } from "@/lib/supabase";
import { providerName, safeExternalJobUrl } from "@/lib/externalJobs";
import { formatEmploymentType, formatLocation, formatSalaryRange } from "@/lib/types";
import { applyToJob, saveExternalJob } from "@/services/jobs";
import { useAuth } from "@/stores/useAuth";
import { useJobQueue } from "@/stores/useJobQueue";

import type { CatalogueJob } from "@/lib/models";

export function JobCatalogue({embedded=false}: {embedded?:boolean}) {
  const user = useAuth(s=>s.appUser);
  const sessionId = useAuth(s=>s.session?.user.id);
  const canDecide = user?.role==="seeker" && user.onboarding_completed && !!sessionId;
  const [params]=useSearchParams();
  const initialKeyword=(params.get("q")??"").slice(0,120);
  const initialType=["internship","part_time","full_time","contract"].includes(params.get("type")??"")?params.get("type")!:"";
  const [keyword,setKeyword]=useState(initialKeyword);
  const [query,setQuery]=useState(initialKeyword);
  const [type,setType]=useState(initialType);
  const [workplace,setWorkplace]=useState("");
  const [location,setLocation]=useState("singapore");
  const [offset,setOffset]=useState(0);
  const [rows,setRows]=useState<CatalogueJob[]>([]);
  const [selected,setSelected]=useState<CatalogueJob|null>(null);
  const [loading,setLoading]=useState(false);
  const [error,setError]=useState("");
  const [notice,setNotice]=useState("");
  const [busy,setBusy]=useState(false);
  const [more,setMore]=useState(false);
  const [retry,setRetry]=useState(0);
  const [decided,setDecided]=useState<Record<string,boolean>>({});
  const detailsRef=useRef<HTMLElement>(null);
  const locking=useRef(false);
  useEffect(()=>{setDecided({});setNotice("");},[sessionId]);
  useEffect(()=>{
    if(!isSupabaseConfigured)return;
    let current=true;setLoading(true);setError("");setNotice("");setSelected(null);setRows([]);
    void Promise.resolve(supabase.rpc("search_published_jobs",{p_query:query,p_employment:type,p_workplace:workplace,p_location:location,p_offset:offset})).then(({data,error})=>{
      if(!current)return;
      if(error)throw error;
      const results=data??[];
      if(results.length===0&&query)recordBetaEvent("zero_results");
      setRows(results.slice(0,24));setMore(results.length>24);setSelected(results[0]??null);
    }).catch(e=>{if(current)setError(describeSupabaseError(e,"Could not load jobs."));}).finally(()=>{if(current)setLoading(false);});
    return ()=>{current=false;};
  },[query,type,workplace,location,offset,retry]);
  const decide=async(job:CatalogueJob)=>{
    if(!canDecide||locking.current||!sessionId)return;
    if(!job.is_external&&!window.confirm(`Apply to ${job.company_name}? Your profile and any attached résumé will be shared.`))return;
    locking.current=true;setBusy(true);setNotice("");
    try {
      if(job.is_external)await saveExternalJob(job.id);else await applyToJob(job.id);
      if(useAuth.getState().session?.user.id!==sessionId)return;
      setDecided(d=>({...d,[job.id]:true}));setNotice(job.is_external?"Saved to your jobs.":"Application submitted.");
      useJobQueue.getState().reset();
    }catch(e){if(useAuth.getState().session?.user.id===sessionId)setNotice(describeSupabaseError(e,"Could not complete this action."));}
    finally{locking.current=false;setBusy(false);}
  };
  const content=<section className="catalogue">
    {!embedded&&<div className="catalogue-heading"><div><div className="site-kicker"><MapPin size={15}/> Singapore-focused opportunities</div><h1>Find your next job.</h1><p className="text-muted">Search internships, part-time work and entry-level roles.</p></div><Link to={canDecide?"/":"/signup"} className="site-button site-button-secondary"><Sparkles size={17}/> {canDecide?"Swipe jobs":"Create a profile"}</Link></div>}
    <form className="catalogue-search" onSubmit={e=>{e.preventDefault();recordBetaEvent("search");setOffset(0);setQuery(keyword.trim());setRetry(r=>r+1);}}>
      <label className="catalogue-field"><Search size={20}/><input aria-label="Job title, company or keyword" placeholder="Job title, company or keyword" maxLength={120} value={keyword} onChange={e=>setKeyword(e.target.value)}/></label>
      <label className="catalogue-field"><MapPin size={19}/><select aria-label="Job location" value={location} onChange={e=>{setOffset(0);setLocation(e.target.value);}}><option value="singapore">Singapore</option><option value="regional">APAC / worldwide remote</option><option value="">All approved locations</option></select></label>
      <button className="site-button site-button-primary" type="submit">Search jobs</button>
    </form>
    <div className="catalogue-filters"><SlidersHorizontal size={18}/><label><span>Job type</span><select aria-label="Employment type" value={type} onChange={e=>{setOffset(0);setType(e.target.value);}}><option value="">All types</option><option value="internship">Internship</option><option value="part_time">Part-time</option><option value="full_time">Full-time</option><option value="contract">Contract</option></select></label><label><span>Work arrangement</span><select aria-label="Work arrangement" value={workplace} onChange={e=>{setOffset(0);setWorkplace(e.target.value);}}><option value="">Any</option><option value="onsite">On-site</option><option value="hybrid">Hybrid</option><option value="remote">Remote</option></select></label><button type="button" onClick={()=>{setKeyword("");setQuery("");setType("");setWorkplace("");setLocation("singapore");setOffset(0);}} className="text-xs text-accent underline">Reset filters</button></div>
    {!isSupabaseConfigured?<div className="website-notice"><div><strong>Live jobs are not connected yet</strong><p>Actual verified listings will appear here when the live service is enabled.</p><Link className="site-button site-button-secondary mt-3" to="/preview">Explore the demo</Link></div></div>:loading?<Spinner label="Searching approved jobs…"/>:error?<ErrorNotice message={error} onRetry={()=>setRetry(r=>r+1)}/>:rows.length===0?<div className="catalogue-empty"><BriefcaseBusiness size={32}/><h2>No matching jobs yet</h2><p>Try a different keyword, work arrangement or location.</p><Link className="site-button site-button-secondary mt-3" to="/support">Suggest a vacancy</Link></div>:<>
      <div className="catalogue-results-label"><strong>{rows.length} {offset?"more ":""}matching jobs{more?" on this page":""}</strong><span>Internships & part-time first · Newest within each group</span></div>
      <div className="catalogue-grid">
        <div className="catalogue-list" aria-label="Job search results">
          {rows.map(job=><button type="button" key={job.id} aria-pressed={selected?.id===job.id} className={`catalogue-item ${selected?.id===job.id?"catalogue-item-active":""}`} onClick={()=>{setSelected(job);recordBetaEvent("job_view");setNotice("");if(window.innerWidth<850)requestAnimationFrame(()=>detailsRef.current?.scrollIntoView({behavior:"smooth",block:"start"}));}}>
            <div className="flex items-center gap-3"><CompanyLogo name={job.company_name} size={44}/><div className="min-w-0"><h3>{job.title}</h3><p>{job.company_name}</p></div></div>
            <div className="catalogue-meta"><MapPin size={14}/>{formatLocation(job.location,job.job_type)} <span>·</span> {formatEmploymentType(job.employment_type)}</div>
            <div className="flex flex-wrap justify-between items-center gap-2"><strong className="text-green text-sm">{formatSalaryRange(job.salary_min,job.salary_max,job.salary_currency)}</strong><span className="text-xs text-muted">{job.is_external?"External listing":"Direct employer"}</span></div>
          </button>)}
          <div className="flex justify-between gap-2"><button className="site-button site-button-secondary" disabled={!offset} onClick={()=>setOffset(x=>Math.max(0,x-24))}>Previous</button><button className="site-button site-button-secondary" disabled={!more} onClick={()=>setOffset(x=>x+24)}>Next <ArrowRight size={15}/></button></div>
        </div>
        {selected&&<article ref={detailsRef} className="catalogue-detail">
          <div className="flex gap-3 items-center"><CompanyLogo name={selected.company_name} size={56}/><div><p className="text-muted text-sm">{selected.company_name}</p><h2>{selected.title}</h2></div></div>
          <div className="catalogue-meta mt-4"><MapPin size={16}/>{formatLocation(selected.location,selected.job_type)}</div>
          <div className="flex flex-wrap gap-2 mt-3"><span className="site-chip">{formatEmploymentType(selected.employment_type)}</span>{selected.industry&&<span className="site-chip">{selected.industry}</span>}</div>
          <p className="text-green font-bold mt-4">{formatSalaryRange(selected.salary_min,selected.salary_max,selected.salary_currency)}</p>
          <div className="catalogue-actions">
            {selected.is_external&&safeExternalJobUrl(selected.external_url)&&<a className="site-button site-button-primary" href={safeExternalJobUrl(selected.external_url)!} target="_blank" rel="noopener noreferrer" onClick={()=>recordBetaEvent("external_click")}>Apply on {providerName(selected.source)} <ExternalLink size={16}/></a>}
            {canDecide?<button className="site-button site-button-secondary" disabled={busy||decided[selected.id]} onClick={()=>void decide(selected)}>{decided[selected.id]?<Check size={16}/>:<Bookmark size={16}/>} {decided[selected.id]?"Done":selected.is_external?"Save job":"Apply directly"}</button>:<Link to="/signin" className="site-button site-button-secondary">Sign in to {selected.is_external?"save":"apply"}</Link>}
          </div>
          {notice&&<p role="status" className="text-sm text-accent mt-3">{notice}</p>}
          <div className="hero-card-divider"/><h3>About the role</h3><p className="whitespace-pre-line text-muted leading-relaxed">{selected.description}</p>
          {!!selected.requirements.length&&<><h3>Requirements</h3><ul className="requirements-list">{selected.requirements.map((r,i)=><li key={i}><Check size={15}/>{r}</li>)}</ul></>}
          <p className="text-xs text-muted mt-5">{selected.is_external?"Check the employer’s original posting for current availability, age eligibility and application requirements. Saving does not submit an application.":"A direct application shares your profile and any attached résumé only after confirmation."}</p>
          <Link className="inline-flex gap-2 mt-4 text-sm text-muted underline" to={`/support?topic=report&job=${encodeURIComponent(selected.id)}`}><Flag size={15}/>Report this job</Link>
        </article>}
      </div>
    </>}
  </section>;
  return embedded?content:<div className="website"><PublicHeader/><main className="site-main catalogue-main">{content}</main><SiteFooter/></div>;
}
