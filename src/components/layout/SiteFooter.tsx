import { ShieldCheck } from "lucide-react";
import { Link } from "react-router-dom";
import { useAuth } from "@/stores/useAuth";

/** Shared website footer. The admin link is public; the database grants access. */
export function SiteFooter() {
  const signedIn = useAuth(state => Boolean(state.session));
  return (
    <footer className="site-footer">
      <nav aria-label="Footer navigation" className="site-footer-links">
        <Link to="/">{signedIn ? "My dashboard" : "Home"}</Link>
        <Link to="/jobs">Find jobs</Link>
        <Link to="/preview">Explore demo</Link>
        {!signedIn && <Link to="/signup?role=employer">For employers</Link>}
        <Link to="/about">About</Link>
        <Link to="/privacy">Privacy</Link>
        <Link to="/safety">Job safety</Link>
        <Link to="/support">Feedback & support</Link>
        <Link to="/admin/login" className="footer-admin-link"><ShieldCheck size={15} aria-hidden="true"/>Admin login</Link>
      </nav>
      <span className="site-footer-copyright">© {new Date().getFullYear()} KiasuJobs</span>
    </footer>
  );
}
