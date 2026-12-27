import { SlidersHorizontal } from "lucide-react";
import { Link } from "react-router-dom";
import { SwipeDeck } from "@/components/deck/SwipeDeck";
import { Spinner } from "@/components/ui";
import { useAuth } from "@/stores/useAuth";

export function Discover() {
  const userId = useAuth((state) => state.session?.user?.id);
  const fullName = useAuth((state) => state.appUser?.full_name ?? "");
  if (!userId) return <Spinner />;
  const firstName = fullName.trim().split(/\s+/)[0];
  return <div className="discover-page">
    <header className="discover-heading"><div><p className="text-sm text-muted">{firstName ? `Welcome back, ${firstName}` : "Your job discovery"}</p><h1>Find your next opportunity</h1><p className="text-muted text-sm">Browse one role at a time. Swipe, use the buttons, or press ← and →.</p></div><Link className="site-button site-button-secondary" to="/profile"><SlidersHorizontal size={17}/> Preferences</Link></header>
    <SwipeDeck seekerId={userId} />
  </div>;
}
