import { ArrowRight, Bookmark, BriefcaseBusiness, Check, ChevronRight, GraduationCap, MapPin, ShieldCheck, SlidersHorizontal } from "lucide-react";
import { Link } from "react-router-dom";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { WebsiteBrand } from "@/components/layout/WebsiteBrand";
import { isSupabaseConfigured } from "@/lib/supabase";
import { useAuth } from "@/stores/useAuth";

export function PublicHeader() {
  const signedIn = useAuth(state => Boolean(state.session));
  return <header className="site-header">
    <div className="site-header-inner">
      <WebsiteBrand />
      <nav aria-label="Website navigation" className="public-nav">
        <Link to="/jobs">Find jobs</Link>
        {!signedIn && <Link to="/signup?role=employer" className="hidden sm:inline-flex">For employers</Link>}
      </nav>
      <div className="flex items-center gap-2">
        {signedIn ? <Link to="/" className="site-button site-button-primary">My dashboard <ArrowRight size={16}/></Link> : <>
        <Link to="/signin" className="site-button site-button-quiet">Sign in</Link>
        <Link to="/signup" className="site-button site-button-primary public-start">Get started <ArrowRight size={16} /></Link></>}
      </div>
    </div>
  </header>;
}

export function WebsiteHome() {
  return <div className="website">
    <PublicHeader />
    <main className="site-main">
      <section className="site-hero">
        <div className="hero-content">
          <div className="site-kicker"><span className="status-dot" /> Singapore student job discovery · Beta</div>
          <h1>Find work that<br className="hidden lg:block" /> fits <span>your life.</span></h1>
          <p>Discover internships, part-time roles and entry-level opportunities in one place. Find a role you like, save it, or apply directly when you're ready.</p>
          <div className="hero-actions">
            {isSupabaseConfigured && <Link className="site-button site-button-primary" to="/jobs">Browse real jobs <ArrowRight size={19}/></Link>}
            <Link to="/preview" className="site-button site-button-primary">Explore the demo <ArrowRight size={19}/></Link>
            <Link to="/signup" className="site-button site-button-secondary">Create an account</Link>
          </div>
          <p className="hero-note"><Check size={15}/> Try the experience without signing up.</p>
        </div>
        <div className="hero-preview" aria-label="Illustration of the job discovery experience">
          <div className="hero-preview-top"><div className="flex items-center gap-2"><span className="status-dot"/><span>Job discovery</span></div><span className="preview-label">Sample listing</span></div>
          <div className="hero-preview-body">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3"><div className="sample-logo"><BriefcaseBusiness size={27} /></div><div><p className="font-bold text-white">Northstar Studio</p><p className="text-xs text-muted">Illustrative employer</p></div></div>
              <span className="sample-tag"><GraduationCap size={14}/> Internship</span>
            </div>
            <h2>Digital Design Intern</h2>
            <div className="hero-salary">S$900 – S$1,200 <span>/ month</span></div>
            <div className="flex flex-wrap gap-2"><span className="site-chip"><MapPin size={14}/> Singapore</span><span className="site-chip">Hybrid</span><span className="site-chip">Entry level</span></div>
            <div className="hero-card-divider"/>
            <p className="font-semibold text-sm text-white">What you'll do</p>
            <p className="text-sm text-muted leading-relaxed">Support a creative team with research, visual design and digital projects. Build hands-on experience while learning from mentors.</p>
            <div className="flex flex-wrap gap-2"><span className="skill-pill">Design</span><span className="skill-pill">Figma</span><span className="skill-pill">Teamwork</span></div>
            <Link className="hero-preview-action" to="/preview">Try the job deck <ChevronRight size={18}/></Link>
          </div>
        </div>
      </section>
      {!isSupabaseConfigured && <div className="website-notice"><ShieldCheck size={20} className="shrink-0 text-accent"/><div><strong>Preview mode</strong><p>Explore the experience with sample listings. Live accounts and applications are not connected yet.</p></div></div>}
      <section className="website-features" aria-labelledby="how-it-works">
        <div className="feature-heading"><h2 id="how-it-works">Less searching. More opportunity.</h2><p>Everything you need to get from discovery to your next step.</p></div>
        <div className="feature-grid">
          <article><span className="feature-icon"><SlidersHorizontal size={23}/></span><h3>Find relevant jobs</h3><p>Explore roles that match your preferences and experience, one at a time.</p></article>
          <article><span className="feature-icon"><Bookmark size={23}/></span><h3>Save what interests you</h3><p>Keep external listings in one place and return to the original job portal to apply.</p></article>
          <article><span className="feature-icon"><ShieldCheck size={23}/></span><h3>Stay in control</h3><p>Choose when to submit an in-app application and share your résumé.</p></article>
        </div>
      </section>
      <section className="employer-banner">
        <div><h2>Hiring students?</h2><p>Create a listing for review and manage applicants from your employer dashboard.</p></div>
        <Link to="/signup?role=employer" className="site-button site-button-secondary">Get started as an employer <ArrowRight size={18}/></Link>
      </section>
    </main>
    <SiteFooter />
  </div>;
}
