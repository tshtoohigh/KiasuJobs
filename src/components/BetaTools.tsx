import { useEffect,useRef,useState } from "react";
import { Link } from "react-router-dom";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/stores/useAuth";
import { recordBetaEvent } from "@/lib/betaAnalytics";

export function AnalyticsPreference({compact=false}:{compact?:boolean}) {
  const account=useAuth(s=>s.session?.user.id);
  const [value,setValue]=useState<boolean|null|undefined>(undefined);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState(false);
  useEffect(()=>{setValue(undefined);setError(false);if(!account)return;let alive=true;
    void supabase.rpc("get_beta_analytics_consent").then(({data,error})=>{if(alive){if(error)setError(true);else {setValue(data);if(data)recordBetaEvent("active");}}},()=>{if(alive)setError(true);});
    return()=>{alive=false;};
  },[account]);
  async function change(enabled:boolean) {
    if(busy||!account)return;setBusy(true);setError(false);
    try {const result=await supabase.rpc("set_beta_analytics_consent",{p_enabled:enabled});if(result.error)throw result.error;if(useAuth.getState().session?.user.id!==account)return;setValue(enabled);if(enabled)recordBetaEvent("active");}
    catch{setError(true);}finally{setBusy(false);}
  }
  if(!account || (compact&&(value!==null||error)))return null;
  return <section className="web-panel beta-preference"><h2>Optional beta analytics</h2><p>Help improve discovery with daily activity counts. No search text, job identifiers or advertising trackers. You can opt out and erase these counts at any time. <Link to="/privacy" className="underline">Privacy details</Link>.</p>
    {error&&<p role="alert">Analytics preference unavailable. No opt-in was assumed.</p>}
    <div className="flex flex-wrap gap-2 mt-3"><button type="button" disabled={busy||value===undefined||value===true} onClick={()=>void change(true)} className="site-button site-button-secondary">{value===true?"Analytics enabled":"Allow analytics"}</button><button type="button" disabled={busy||value===undefined||value===false} onClick={()=>void change(false)} className="site-button site-button-secondary">{value===false?"Analytics disabled":"No thanks / opt out"}</button></div>
  </section>;
}
export function BetaSupportForm({topic,job}:{topic:string;job:string}) {
  const account=useAuth(s=>s.session?.user.id);
  const [kind,setKind]=useState(topic==="Report a listing"?"report":"feedback");
  const [body,setBody]=useState("");
  const [title,setTitle]=useState("");const [company,setCompany]=useState("");const [url,setUrl]=useState("");
  const [notice,setNotice]=useState("");const [busy,setBusy]=useState(false);const lock=useRef(false);
  useEffect(()=>{setKind(topic==="Report a listing"?"report":"feedback");setBody("");setTitle("");setCompany("");setUrl("");setNotice("");},[topic,job,account]);
  if(topic==="Privacy or account request")return null;
  if(!account)return <p><Link className="underline" to="/signin">Sign in</Link> to submit feedback or suggest a vacancy.</p>;
  return <form className="beta-form" onSubmit={async e=>{
    e.preventDefault();if(lock.current)return;lock.current=true;setBusy(true);setNotice("");
    try {const result=kind==="suggestion"?await supabase.rpc("submit_beta_job_suggestion",{p_title:title.trim(),p_company:company.trim(),p_url:url.trim()}):await supabase.rpc("submit_beta_feedback",{p_kind:kind,p_body:body.trim(),p_job_id:kind==="report"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(job)?job:null});
      if(result.error)throw result.error;if(useAuth.getState().session?.user.id!==account)return;setNotice("Submitted for private admin review. Thank you.");setBody("");setTitle("");setCompany("");setUrl("");
    }catch(e){if(useAuth.getState().session?.user.id===account)setNotice(typeof e==="object"&&e&&"message" in e?String(e.message):"Could not submit. Try again.");}
    finally{lock.current=false;setBusy(false);}
  }}>
    <label>What would you like to send?<select value={kind} onChange={e=>{setKind(e.target.value);setNotice("");}}><option value="feedback">Feedback</option><option value="bug">Bug report</option><option value="report">Report a listing</option><option value="suggestion">Suggest a Singapore vacancy</option></select></label>
    {kind==="suggestion"?<><label>Job title<input required minLength={2} maxLength={160} value={title} onChange={e=>setTitle(e.target.value)}/></label><label>Company<input required minLength={2} maxLength={120} value={company} onChange={e=>setCompany(e.target.value)}/></label><label>Original public listing URL<input required type="url" maxLength={500} placeholder="https://…" value={url} onChange={e=>setUrl(e.target.value)}/></label><p>Suggestions are reviewed before publication. Don't paste private links or referral codes.</p></>:<label>Details<textarea required minLength={10} maxLength={1000} rows={5} value={body} onChange={e=>setBody(e.target.value)} placeholder="Describe the problem or idea. Do not include personal information."/></label>}
    <button disabled={busy} className="site-button site-button-primary">{busy?"Submitting…":"Send for review"}</button>{notice&&<p role="status">{notice}</p>}
  </form>;
}
