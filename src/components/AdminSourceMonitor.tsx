import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { providerName } from "@/lib/externalJobs";
import type { AdminSourceInventory } from "@/lib/models";

const known=["employer","curated","jobicy","smartrecruiters","lever","greenhouse","adzuna"];
export function AdminSourceMonitor({refresh}:{refresh:number}){
  const [rows,setRows]=useState<AdminSourceInventory[]|null>(null);
  const [error,setError]=useState(false);
  useEffect(()=>{
    let active=true;setError(false);
    void supabase.rpc("admin_source_inventory").then(({data,error})=>{
      if(active){setRows(data??[]);setError(!!error);}
    },()=>{if(active)setError(true);});
    return ()=>{active=false;};
  },[refresh]);
  const sources=[...new Set([...known,...(rows??[]).map(r=>r.source)])];
  return <section className="my-5 rounded-2xl border border-border bg-card p-4 sm:p-5" aria-label="Job source inventory">
    <h2 className="font-bold text-white text-lg">Job source inventory</h2>
    <p className="mt-1 text-xs text-muted">Database counts, not API connection status. A source with no rows may not be configured.</p>
    {error?<p className="mt-3 text-sm text-muted">Source inventory unavailable. Apply the v11 freshness migration.</p>:rows===null?<p className="mt-3 text-sm text-muted">Loading source inventory…</p>:
      <div className="mt-4 overflow-x-auto"><table className="w-full min-w-[520px] text-left text-sm"><thead className="text-xs text-muted"><tr><th className="pb-2">Source</th><th>Draft</th><th>Live</th><th>Stale</th><th>Closed</th><th>Last provider check</th></tr></thead>
        <tbody>{sources.map(source=>{const r=rows.find(row=>row.source===source);return <tr key={source} className="border-t border-border"><th className="py-3 pr-3 font-semibold">{source==="employer"?"Direct employer":source==="curated"?"Curated":providerName(source)}</th><td>{r?.draft??0}</td><td className="text-green">{r?.live??0}</td><td className={r?.stale?"text-amber-300":""}>{r?.stale??0}</td><td>{r?.closed??0}</td><td className="text-xs text-muted">{r?.last_provider_check?new Date(r.last_provider_check).toLocaleString():"—"}</td></tr>;})}</tbody></table></div>}
  </section>;
}
