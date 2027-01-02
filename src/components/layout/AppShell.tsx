import { AnalyticsPreference } from "@/components/BetaTools";
import { NavLink } from "react-router-dom";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { useAuth } from "@/stores/useAuth";
import { SiteFooter } from "./SiteFooter";
import { WebsiteBrand } from "./WebsiteBrand";

export interface NavItem { to: string; label: string; icon: ReactNode; }

export function AppShell({ items, children }: { items: NavItem[]; children: ReactNode }) {
  const user = useAuth(state=>state.appUser);
  const initials = user?.full_name?.split(/\s+/).filter(Boolean).slice(0,2).map(x=>x[0]).join("").toUpperCase() || "K";
  const profile = user?.role === "employer" ? "/company" : "/profile";
  return <div className="dashboard">
    <header className="site-header dashboard-header">
      <div className="site-header-inner">
        <WebsiteBrand/>
        <nav aria-label="Main navigation" className="dashboard-nav">
          {items.map(item=><NavLink key={item.to} to={item.to} end={item.to === "/"} className={({isActive})=>cn("dashboard-nav-link",isActive && "dashboard-nav-active")}>{item.icon}<span>{item.label}</span></NavLink>)}
        </nav>
        <NavLink to={profile} aria-label="Your account" className="account-avatar">{initials}</NavLink>
      </div>
    </header>
    <main className="dashboard-main">{children}<AnalyticsPreference compact/></main>
    <SiteFooter />
  </div>;
}

export function Page({ children }: { children: ReactNode }) {
  return <div className="dashboard-page">{children}</div>;
}
