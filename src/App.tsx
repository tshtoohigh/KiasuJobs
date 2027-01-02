import { Bookmark, Briefcase, ListChecks, Plus, User } from "lucide-react";
import { useEffect } from "react";
import { Link, Navigate, Route, Routes, useLocation } from "react-router-dom";

import { SiteFooter } from "@/components/layout/SiteFooter";
import { AppShell, type NavItem } from "@/components/layout/AppShell";
import { ToastHost } from "@/components/ToastHost";
import { Spinner } from "@/components/ui";
import { isSupabaseConfigured } from "@/lib/supabase";
import { useAuth, useAuthStage } from "@/stores/useAuth";

import { AdminDashboard } from "@/pages/AdminDashboard";
import { Applicants } from "@/pages/Applicants";
import { Applications } from "@/pages/Applications";
import { Discover } from "@/pages/Discover";
import { EmployerProfile } from "@/pages/EmployerProfile";
import { ResetPassword } from "@/pages/ResetPassword";
import { Login } from "@/pages/Login";
import { NewJob } from "@/pages/NewJob";
import { OnboardEmployer } from "@/pages/OnboardEmployer";
import { OnboardSeeker } from "@/pages/OnboardSeeker";
import { Postings } from "@/pages/Postings";
import { RoleSelect } from "@/pages/RoleSelect";
import { SavedJobs } from "@/pages/SavedJobs";
import { SeekerProfile } from "@/pages/SeekerProfile";
import { SetupNotice } from "@/pages/SetupNotice";
import { WebsiteHome, PublicHeader } from "@/pages/WebsiteHome";
import { WebsitePreview } from "@/pages/WebsitePreview";
import { JobCatalogue } from "@/pages/JobCatalogue";
import { SiteInfo, type InfoPage } from "@/pages/SiteInfo";

const SEEKER_NAV: NavItem[] = [
  { to: "/", label: "Discover", icon: <Briefcase className="h-5 w-5" /> },
  {
    to: "/applications",
    label: "Applications",
    icon: <ListChecks className="h-5 w-5" />,
  },
  { to: "/saved", label: "Saved", icon: <Bookmark className="h-5 w-5" /> },
  { to: "/profile", label: "Profile", icon: <User className="h-5 w-5" /> },
];

const EMPLOYER_NAV: NavItem[] = [
  { to: "/", label: "Postings", icon: <ListChecks className="h-5 w-5" /> },
  { to: "/new-job", label: "Post a job", icon: <Plus className="h-5 w-5" /> },
  { to: "/company", label: "Company", icon: <User className="h-5 w-5" /> },
];

/**
 * Every routing decision lives here.
 *
 * `useAuthStage` derives one of five stages from the session and profile row,
 * and each stage maps to exactly one set of routes. Pages never redirect on
 * auth state themselves.
 */
export function App() {
  const init = useAuth((state) => state.init);
  const role = useAuth((state) => state.appUser?.role ?? null);
  const stage = useAuthStage();
  const location = useLocation();
  const userId = useAuth((state) => state.session?.user.id);
  const adminRoute = location.pathname === "/admin" || location.pathname === "/admin/login";

  useEffect(() => {
    // Returns an unsubscribe function for the auth listener.
    if (isSupabaseConfigured) return init();
  }, [init]);

  // Preview never creates a session or accesses real data.
  if (location.pathname === "/jobs") return <JobCatalogue />;
  if (location.pathname === "/preview") return <WebsitePreview />;
  const infoPage = location.pathname.slice(1);
  if (["about", "privacy", "safety", "support"].includes(infoPage)) return <SiteInfo key={infoPage} page={infoPage as InfoPage} />;
  if (!isSupabaseConfigured) {
    if (location.pathname === "/signin" || location.pathname === "/signup" || adminRoute) return <div className="website"><PublicHeader/><div className="site-main preview-main"><div className="website-notice"><div><strong>Live accounts are not connected yet</strong><p>You can still explore the interactive demo, which uses fictional jobs.</p></div></div><Link className="site-button site-button-primary mt-5" to="/preview">Explore the demo</Link>{import.meta.env.DEV && <SetupNotice />}</div><SiteFooter /></div>;
    return <WebsiteHome />;
  }

  if (stage === "loading") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-bg">
        <Spinner label="Starting KiasuJobs…" />
      </div>
    );
  }

  if (location.pathname === "/reset-password") return <ResetPassword />;
  if (stage === "error") return <div className="flex min-h-screen flex-col items-center justify-center gap-4 p-6 text-center">
    <h1 className="text-xl font-bold">Could not load your account</h1>
    <p className="text-muted">Check your connection and try again.</p>
    <button className="text-accent font-semibold" onClick={() => window.location.reload()}>Try again</button>
    <button className="text-muted" onClick={() => void useAuth.getState().signOut().catch(() => window.location.reload())}>Sign out</button>
    <Link to="/preview" className="site-button site-button-secondary">Explore the demo instead</Link>
  </div>;

  if (stage === "signed-out") {
    return (
      <>
        <Routes>
          <Route path="/" element={<WebsiteHome />} />
          <Route path="/signin" element={<Login key="signin" initialMode="signin" />} />
          <Route path="/signup" element={<Login key="signup" initialMode="signup" />} />
          <Route path="/admin" element={<Navigate to="/admin/login" replace />} />
          <Route path="/admin/login" element={<Login key="admin" adminOnly />} />
          <Route path="*" element={<Navigate to="/signin" replace />} />
        </Routes>
        <ToastHost />
      </>
    );
  }

  if (location.pathname === "/admin/login") return <Navigate to="/admin" replace />;
  if (location.pathname === "/admin") return <AdminDashboard key={userId} />;

  if (stage === "needs-role") {
    return (
      <div className="website">
        <div className="flex-1">
          <Routes>
            <Route path="/*" element={<RoleSelect />} />
          </Routes>
        </div>
        <SiteFooter />
        <ToastHost />
      </div>
    );
  }

  if (stage === "needs-onboarding") {
    return (
      <div className="website">
        <div className="flex-1">
          <Routes>
            <Route
              path="/*"
              element={
                role === "employer" ? <OnboardEmployer /> : <OnboardSeeker />
              }
            />
          </Routes>
        </div>
        <SiteFooter />
        <ToastHost />
      </div>
    );
  }

  // stage === 'ready'
  return (
    <>
      {role === "employer" ? (
        <AppShell key={userId} items={EMPLOYER_NAV}>
          <Routes>
            <Route path="/" element={<Postings />} />
            <Route path="/new-job" element={<NewJob />} />
            <Route path="/postings/:id" element={<Applicants />} />
            <Route path="/company" element={<EmployerProfile />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </AppShell>
      ) : (
        <AppShell key={userId} items={SEEKER_NAV}>
          <Routes>
            <Route path="/" element={<Discover />} />
            <Route path="/applications" element={<Applications />} />
            <Route path="/saved" element={<SavedJobs />} />
            <Route path="/profile" element={<SeekerProfile />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </AppShell>
      )}
      <ToastHost />
    </>
  );
}
