import { useEffect,useState,useRef } from "react";
import { supabase } from "@/lib/supabase";
import type { Database } from "@/lib/database";
type Fn=Database["public"]["Functions"];
type Metrics=Fn["admin_beta_metrics"]["Returns"][number];
type Feedback=Fn["admin_list_beta_feedback"]["Returns"][number];
type Suggestion=Fn["admin_list_beta_suggestions"]["Returns"][number];
export function AdminBetaTools({refresh}:{refresh:number}) {
 const [metrics,setMetrics]=useState<Metrics|null>(null);
 const [feedback,setFeedback]=useState<Feedback[]>([]);
 const [suggestions,setSuggestions]=useState<Suggestion[]>([]);
 const [error,setError]=useState("");const [version,setVersion]=useState(0);const [busy,setBusy]=useState(false);const lock=useRef(false);
 useEffect(()=>{let alive=true;setError("");
   void Promise.all([supabase.rpc("admin_beta_metrics"),supabase.rpc("admin_list_beta_feedback"),supabase.rpc("admin_list_beta_suggestions")]).then(([m,f,s])=>{
     if(!alive)return;if(m.error||f.error||s.error){setMetrics(null);setFeedback([]);setSuggestions([]);setError("Beta tools unavailable. Check the v12 migration and admin access.");return;}
     setMetrics(m.data?.[0]??null);setFeedback(f.data??[]);setSuggestions(s.data??[]);
   },()=>{if(alive)setError("Could not load beta tools.");});return()=>{alive=false;};
 },[refresh,version]);
 async function resolve(id:string,action:string){if(lock.current)return;lock.current=true;setBusy(true);setError("");
  try{const result=action==="feedback"?await supabase.rpc("admin_resolve_beta_feedback",{p_id:id}):await supabase.rpc("admin_resolve_beta_suggestion",{p_id:id,p_resolution:action});if(result.error)throw result.error;setVersion(x=>x+1);}
  catch{setError("Could not resolve; refresh and retry.");}finally{lock.current=false;setBusy(false);}
 }
 const entries: [string,number][] = metrics?[["Accounts (all time)",metrics.accounts],["Analytics opt-ins",metrics.opt_in_accounts],["Active opt-in users",metrics.active_7d],["Search submissions",metrics.searches_7d],["Empty keyword results",metrics.zero_7d],["Job detail selections",metrics.views_7d],["Original-site clicks",metrics.external_clicks_7d],["External saves",metrics.saves_7d],["Direct applications",metrics.applications_7d],["Open feedback",metrics.open_feedback],["Pending suggestions",metrics.pending_suggestions]]:[];
 return <section className="web-panel p-5 my-5">
   <div className="flex flex-wrap justify-between gap-3 items-center"><h2 className="text-xl font-bold">Beta analytics & feedback</h2><button className="site-button site-button-secondary" onClick={()=>setVersion(v=>v+1)}>Refresh analytics</button></div>
   <p className="text-sm text-muted mt-2">Last seven UTC calendar days unless noted. Activity events are opt-in and capped; saves and applications are operational records. Clicks do not mean applications.</p>
   {error&&<p role="alert" className="text-red text-sm mt-2">{error}</p>}
   {metrics?<div className="grid grid-cols-2 md:grid-cols-4 gap-3 my-4">{entries.map(([label,count])=><div className="border border-border rounded-lg p-3" key={label}><p className="text-xs text-muted">{label}</p><p className="text-2xl font-semibold tabular-nums">{count.toLocaleString()}</p></div>)}</div>:!error?<p>Loading beta metrics…</p>:null}
   <h3 className="font-semibold mt-5">Feedback and reports</h3><p className="text-xs text-muted">Oldest first, reports prioritised. Resolve only after investigating; this does not close a listing.</p>
   {feedback.map(f=><article key={f.id} className="border border-border rounded-lg p-3 my-2"><p className="text-sm font-semibold">{f.kind} · {new Date(f.created_at).toLocaleDateString("en-SG")}</p>{f.job_id&&<p className="text-xs break-all">Listing: {f.job_id}</p>}<p className="whitespace-pre-wrap break-words my-2">{f.body}</p><button disabled={busy} className="site-button site-button-secondary" onClick={()=>void resolve(f.id,"feedback")}>Mark resolved</button></article>)}
   {metrics&&!feedback.length&&<p className="text-sm text-muted mt-2">No open feedback.</p>}
   <h3 className="font-semibold mt-5">Suggested Singapore vacancies</h3><p className="text-xs text-muted">Untrusted links: inspect the original source and permission to list it before using Add Singapore job below. Nothing is fetched or published automatically.</p>
   {suggestions.map(s=><article key={s.id} className="border border-border rounded-lg p-3 my-2"><p className="font-semibold">{s.title} · {s.company}</p><p className="text-sm break-all text-muted">{s.url}</p><div className="flex flex-wrap gap-2 mt-3"><button disabled={busy} className="site-button site-button-secondary" onClick={()=>void resolve(s.id,"processed")}>Mark reviewed</button><button disabled={busy} className="site-button site-button-secondary" onClick={()=>void resolve(s.id,"dismissed")}>Dismiss</button></div></article>)}
   {metrics&&!suggestions.length&&<p className="text-sm text-muted mt-2">No pending suggestions.</p>}
 </section>;
}
