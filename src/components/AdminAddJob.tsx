import { useState } from "react";
import { Plus } from "lucide-react";
import { Button, Field, ErrorNotice } from "@/components/ui";
import { supabase, describeSupabaseError } from "@/lib/supabase";
import { safeExternalJobUrl } from "@/lib/externalJobs";
import { type EmploymentType, type JobType } from "@/lib/types";

export function AdminAddJob({onAdded}:{onAdded:()=>void}){
  const [open,setOpen]=useState(false);
  const [title,setTitle]=useState("");
  const [company,setCompany]=useState("");
  const [url,setUrl]=useState("");
  const [location,setLocation]=useState("Singapore");
  const [description,setDescription]=useState("");
  const [type,setType]=useState<EmploymentType>("internship");
  const [workplace,setWorkplace]=useState<JobType|"">("");
  const [industry,setIndustry]=useState("");
  const [error,setError]=useState("");
  const [busy,setBusy]=useState(false);
  const submit=async()=>{
    if(busy)return;
    const link=safeExternalJobUrl(url.trim());
    if(!link||!workplace||!title.trim()||!company.trim()||description.trim().length<20){setError("Enter the original employer URL, role, employer, confirmed work arrangement and an original summary of at least 20 characters.");return;}
    setError("");setBusy(true);
    try {
      const clean=new URL(link);clean.hash="";for(const k of [...clean.searchParams.keys()])if(k.toLowerCase().startsWith("utm_")||k==="trid")clean.searchParams.delete(k);
      const {error}=await supabase.rpc("admin_add_singapore_job",{p_title:title,p_company:company,p_url:clean.href,p_description:description,p_employment:type,p_workplace:workplace,p_location:location,p_industry:industry});
      if(error)throw error;
      setTitle("");setCompany("");setUrl("");setDescription("");setIndustry("");setWorkplace("");setOpen(false);onAdded();
    }catch(e){setError(describeSupabaseError(e,"Could not add draft."));}finally{setBusy(false);}
  };
  return <section className="web-panel my-5" aria-label="Add a Singapore employer listing">
    <div className="flex flex-wrap justify-between gap-3 items-center"><div><h2>Singapore job supply</h2><p className="text-sm text-muted">Add an original employer career-page link to the review queue.</p></div><button type="button" className="site-button site-button-secondary" aria-expanded={open} onClick={()=>setOpen(x=>!x)}><Plus size={17}/> {open?"Hide form":"Add Singapore job"}</button></div>
    {open&&<form className="mt-5" onSubmit={e=>{e.preventDefault();void submit();}}>
      {error&&<ErrorNotice message={error}/>}
      <div className="grid sm:grid-cols-2 gap-3"><Field label="Job title" value={title} onChange={e=>setTitle(e.target.value)} maxLength={160} required/><Field label="Employer" value={company} onChange={e=>setCompany(e.target.value)} maxLength={120} required/></div>
      <Field label="Original employer listing URL" type="url" placeholder="https://..." value={url} onChange={e=>setUrl(e.target.value)} maxLength={1000} required/>
      <div className="grid sm:grid-cols-2 gap-3"><Field label="Singapore location" value={location} onChange={e=>setLocation(e.target.value)} maxLength={120} required/><Field label="Industry (optional)" value={industry} onChange={e=>setIndustry(e.target.value)} maxLength={100}/></div>
      <div className="grid sm:grid-cols-2 gap-3 mb-4"><label className="text-sm font-semibold">Employment type<select className="mt-2 block w-full rounded-xl border border-border bg-bg p-3" value={type} onChange={e=>setType(e.target.value as EmploymentType)}><option value="internship">Internship</option><option value="part_time">Part-time</option><option value="full_time">Full-time</option><option value="contract">Contract</option></select></label><label className="text-sm font-semibold">Work arrangement<select required className="mt-2 block w-full rounded-xl border border-border bg-bg p-3" value={workplace} onChange={e=>setWorkplace(e.target.value as JobType|"")}><option value="">Confirm arrangement</option><option value="onsite">On-site</option><option value="hybrid">Hybrid</option><option value="remote">Remote</option></select></label></div>
      <label className="block text-sm font-semibold mb-3">Original short summary<textarea required minLength={20} maxLength={1800} value={description} onChange={e=>setDescription(e.target.value)} rows={4} className="mt-2 w-full rounded-xl border border-border bg-bg p-3" placeholder="Summarise the factual role and student eligibility in your own words."/></label>
      <p className="text-xs text-muted mb-4">Only add permitted source links; verify the employer, listing status, Singapore eligibility, and age-appropriate work. Do not copy descriptions or invent salaries. The new listing stays a draft until reviewed.</p>
      <Button type="submit" loading={busy} disabled={busy}>Add to review queue</Button>
    </form>}
  </section>;
}
