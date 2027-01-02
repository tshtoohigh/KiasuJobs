import { ArrowRight, BriefcaseBusiness, GraduationCap, MapPin, Search, SlidersHorizontal, Users } from "lucide-react";
import { recordBetaEvent } from "@/lib/betaAnalytics";
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { WebsiteBrand } from "@/components/layout/WebsiteBrand";
import { isSupabaseConfigured } from "@/lib/supabase";
import { useAuth } from "@/stores/useAuth";

export function PublicHeader() {
  const signedIn=useAuth(s=>Boolean(s.session));
  return <header className="site-header"><div className="site-header-inner">
    <WebsiteBrand/>
    <nav aria-label="Website navigation" className="public-nav">
      <Link to="/jobs">Find jobs</Link>
      <Link to={signedIn?"/":"/preview"}>Swipe discovery</Link>
      {!signedIn&&<Link to="/signup?role=employer" className="hidden sm:inline-flex">For employers</Link>}
    </nav>
    <div className="flex items-center gap-2">{signedIn?<Link to="/" className="site-button site-button-primary">My dashboard</Link>:<>
      <Link to="/signin" className="site-button site-button-quiet">Sign in</Link>
      <Link to="/signup" className="site-button site-button-primary public-start">Create account</Link>
    </>}</div>
  </div></header>;
}
const categories=[
  {title:"Internships",detail:"Build experience in your field",type:"internship",Icon:GraduationCap},
  {title:"Part-time jobs",detail:"Work around your studies",type:"part_time",Icon:BriefcaseBusiness},
  {title:"Entry-level roles",detail:"Find your next step",type:"full_time",Icon:Users},
];
export function WebsiteHome(){
  const [keyword,setKeyword]=useState("");const nav=useNavigate();
  return <div className="website"><PublicHeader/>
    <main className="site-main home-main">
      <section className="search-home">
        <div className="home-context"><MapPin size={15}/> Singapore student job discovery</div>
        <h1>Find work that fits your life.</h1>
        <p className="home-lead">Search student-friendly internships, part-time work and entry-level opportunities. Save jobs and apply when you're ready.</p>
        <form className="home-search" onSubmit={e=>{e.preventDefault();recordBetaEvent("search");nav("/jobs?"+new URLSearchParams({q:keyword.trim()}).toString())}}>
          <label className="home-input"><Search size={21}/><input aria-label="Search for a job" placeholder="Job title, company or keyword" value={keyword} maxLength={120} onChange={e=>setKeyword(e.target.value)}/></label>
          <div className="home-location"><MapPin size={18}/> Singapore</div>
          <button className="site-button site-button-primary" type="submit">Search jobs <ArrowRight size={17}/></button>
        </form>
        <div className="home-quick"><span>Popular searches:</span>{["IT","Engineering","Research","Retail"].map(q=><Link key={q} to={"/jobs?"+new URLSearchParams({q}).toString()}>{q}</Link>)}</div>
      </section>
      {!isSupabaseConfigured&&<div className="website-notice home-notice"><div><strong>Preview mode</strong><p>Live listings aren't connected in this build. Try the demo with fictional jobs.</p></div><Link to="/preview" className="site-button site-button-secondary">Explore the demo <ArrowRight size={16}/></Link></div>}
      <section className="home-categories"><div className="home-section-title"><h2>Browse by job type</h2><Link to="/jobs">All jobs <ArrowRight size={16}/></Link></div>
        <div className="category-grid">{categories.map(({title,detail,type,Icon})=><Link key={type} to={"/jobs?type="+type} className="category-item"><span className="category-icon"><Icon size={22}/></span><div><h3>{title}</h3><p>{detail}</p></div><ArrowRight className="category-arrow" size={18}/></Link>)}</div>
      </section>
      <section className="home-secondary"><div><SlidersHorizontal size={28}/><h2>Prefer one job at a time?</h2><p>Use swipe discovery to skip or save opportunities, then return to your saved list.</p><Link to="/preview" className="site-button site-button-secondary">{isSupabaseConfigured?"Try the demo deck":"Try the sample deck"} <ArrowRight size={16}/></Link></div>
        <div><BriefcaseBusiness size={28}/><h2>Hiring students?</h2><p>Submit a vacancy for review and manage direct applications from your employer dashboard.</p><Link to="/signup?role=employer" className="site-button site-button-secondary">Post a job <ArrowRight size={16}/></Link></div>
      </section>
    </main><SiteFooter/>
  </div>;
}
