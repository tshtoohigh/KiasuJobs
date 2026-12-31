import { ArrowLeft, ArrowRight, Bookmark, BriefcaseBusiness, Check, MapPin, RotateCcw, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useSwipeCard } from "@/hooks/useSwipeCard";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { PublicHeader } from "./WebsiteHome";

// Fictional examples, intentionally isolated from all account and job APIs.
const samples = [
  { id:"design", title:"Digital Design Intern", company:"Northstar Studio", pay:"S$900 – S$1,200 / month", location:"Singapore · Hybrid", type:"Internship", initials:"NS", description:"Support a creative team with research, visual design and digital projects. Build hands-on experience while learning from mentors.", requirements:["Interest in visual design","Familiarity with Figma is helpful","Good communication and teamwork"], skills:["Design","Figma","Teamwork"] },
  { id:"library", title:"Library Assistant", company:"Maple Learning Centre", pay:"S$12 – S$14 / hour", location:"Singapore · On-site", type:"Part-time", initials:"ML", description:"Help organise learning materials, assist visitors and maintain a welcoming study environment. Flexible weekend shifts are available.", requirements:["Organised and reliable","Enjoy helping others","Available for agreed shifts"], skills:["Organisation","Communication","Customer support"] },
  { id:"tech", title:"Software Engineering Intern", company:"Harbour Labs", pay:"S$1,000 – S$1,400 / month", location:"Singapore · Hybrid", type:"Internship", initials:"HL", description:"Work with a small engineering team to build and test web features. Learn version control, frontend development and debugging through guided projects.", requirements:["Basic JavaScript or Python","Curiosity and willingness to learn","Clear communication"], skills:["JavaScript","Python","Git"] },
  { id:"events", title:"Student Events Assistant", company:"Pioneer Community Studio", pay:"S$13 – S$15 / hour", location:"Singapore · On-site", type:"Part-time", initials:"PC", description:"Support educational workshops and community activities, help with registration, and prepare materials for daytime events.", requirements:["Comfortable working in a team","Punctual and organised","Available for daytime shifts"], skills:["Teamwork","Planning","Communication"] },
];

export function WebsitePreview() {
  const [index,setIndex] = useState(0);
  const [saved,setSaved] = useState<string[]>([]);
  const [feedback,setFeedback] = useState("");
  const job = samples[index];
  const decision = useRef(false);
  const timer = useRef<number | null>(null);
  const [busy,setBusy] = useState(false);
  useEffect(()=>()=>{if(timer.current!==null)window.clearTimeout(timer.current)},[]);
  function begin() {
    if(decision.current) return false;
    decision.current=true;setBusy(true);return true;
  }
  function decide(save: boolean) {
    if (!job) return;
    if (save) setSaved(previous => previous.includes(job.id) ? previous : [...previous, job.id]);
    setFeedback(save ? `Saved ${job.title} in this demo.` : `Skipped ${job.title}.`);
    setIndex(i => i + 1);
    timer.current=window.setTimeout(()=>{decision.current=false;setBusy(false);timer.current=null;},260);
  }
  return <div className="website">
    <PublicHeader/>
    <main className="site-main preview-main">
      <Link to="/" className="back-link"><ArrowLeft size={16}/> Back to home</Link>
      <header className="preview-heading"><div><h1>Explore job opportunities</h1><p>Swipe left to skip, right to save, or use the buttons.</p></div><Link to="/signup" className="site-button site-button-primary">Create account <ArrowRight size={16}/></Link></header>
      <div className="website-notice"><BriefcaseBusiness size={20} className="shrink-0 text-accent"/><div><strong>Interactive demo — fictional jobs</strong><p>These examples are not real vacancies. No application, account or résumé is submitted; saved examples are lost when you leave this page.</p></div></div>
      <div className="preview-grid">
        <section className="preview-card" aria-label="Sample job">
          <div className="preview-card-top"><span>{job ? `Job ${index+1} of ${samples.length}` : "All examples viewed"}</span><span className="preview-label">Demo</span></div>
          <div className="preview-progress"><span style={{width:`${index / samples.length * 100}%`}}/></div>
          {job ? <DemoSwipeCard key={job.id} job={job} busy={busy} begin={begin} decide={decide}/> : <div className="preview-card-content preview-finish"><Check size={36} className="text-accent"/><h2>You've explored all four examples.</h2><p className="text-muted">Restart to try again or create an account when the live beta is available.</p><button className="site-button site-button-secondary" disabled={busy} onClick={()=>{setIndex(0);setSaved([]);setFeedback("Demo restarted.");}}><RotateCcw size={17}/> Restart demo</button></div>}
          <p role="status" className="preview-status">{feedback}</p>
        </section>
        <aside className="preview-side">
          {job && <section className="web-panel"><h2>About this role</h2><p className="leading-relaxed text-muted">{job.description}</p><h3>What they're looking for</h3><ul className="requirements-list">{job.requirements.map(r=><li key={r}><Check size={16}/>{r}</li>)}</ul></section>}
          <section className="web-panel"><div className="flex items-center justify-between"><h2>Saved examples</h2><span className="count-pill">{saved.length}</span></div>{saved.length ? <ul className="saved-example-list">{samples.filter(s=>saved.includes(s.id)).map(s=><li key={s.id}><Bookmark size={16}/><div><strong>{s.title}</strong><p>{s.company}</p></div></li>)}</ul>:<p className="text-sm text-muted">Save a job to see it here.</p>}</section>
        </aside>
      </div>
    </main>
    <SiteFooter />
  </div>;
}

function DemoSwipeCard({job,busy,begin,decide}:{job:typeof samples[number];busy:boolean;begin:()=>boolean;decide:(save:boolean)=>void}) {
  const {ref,handlers,flyOut}=useSwipeCard({enabled:!busy,onTap:()=>{},beforeSwipe:begin,onSwiped:d=>decide(d==="right")});
  return <div className="preview-card-content">
    <div ref={ref} {...handlers} className="swipe-surface demo-swipe-card cursor-grab active:cursor-grabbing" data-testid="demo-swipe-card">
      <div className="flex items-center gap-3"><span className="sample-logo">{job.initials}</span><div><p className="font-bold text-white">{job.company}</p><p className="text-xs text-muted">Illustrative employer</p></div></div>
      <h2>{job.title}</h2><p className="hero-salary">{job.pay}</p>
      <div className="flex flex-wrap gap-2"><span className="site-chip"><MapPin size={14}/>{job.location}</span><span className="site-chip">{job.type}</span></div>
      <p className="text-sm text-muted leading-relaxed">{job.description}</p>
      <div className="flex flex-wrap gap-2">{job.skills.map(skill=><span key={skill} className="skill-pill">{skill}</span>)}</div>
      <div aria-hidden="true" className="demo-decision-stamp demo-save-stamp" style={{opacity:"var(--apply-op,0)"}}>SAVE</div>
      <div aria-hidden="true" className="demo-decision-stamp demo-skip-stamp" style={{opacity:"var(--skip-op,0)"}}>SKIP</div>
    </div>
    <div className="preview-actions"><button type="button" disabled={busy} className="site-button site-button-secondary disabled:opacity-50" onClick={()=>flyOut("left")}><X size={19}/> Skip</button><button type="button" disabled={busy} className="site-button site-button-primary disabled:opacity-50" onClick={()=>flyOut("right")}><Bookmark size={18}/> Save example</button></div>
  </div>;
}
