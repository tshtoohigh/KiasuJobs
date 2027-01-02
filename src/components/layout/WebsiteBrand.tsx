import { BriefcaseBusiness } from "lucide-react";
import { Link } from "react-router-dom";

export function WebsiteBrand({ to = "/" }: { to?: string }) {
  return <Link to={to} className="brand-link" aria-label="KiasuJobs home">
    <span className="brand-icon"><BriefcaseBusiness size={22} strokeWidth={2.2} /></span>
    <span>Kiasu<span className="text-accent">Jobs</span></span>
  </Link>;
}
