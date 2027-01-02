import { useState } from "react";
import { JobCatalogue } from "./JobCatalogue";
import { LayoutGrid, Layers, SlidersHorizontal } from "lucide-react";
import { Link } from "react-router-dom";
import { SwipeDeck } from "@/components/deck/SwipeDeck";
import { Spinner } from "@/components/ui";
import { useAuth } from "@/stores/useAuth";

export function Discover() {
  const userId = useAuth((state) => state.session?.user?.id);
  const fullName = useAuth((state) => state.appUser?.full_name ?? "");
  const [mode,setMode]=useState<"swipe"|"browse">("swipe");
  if (!userId) return <Spinner />;
  const firstName = fullName.trim().split(/\s+/)[0];
  return <div className="discover-page">
    <header className="discover-heading"><div><p className="text-sm text-muted">{firstName ? `Welcome back, ${firstName}` : "Your job discovery"}</p><h1>Find your next opportunity</h1><p className="text-muted text-sm">Browse one role at a time. Swipe, use the buttons, or press ← and →.</p></div><Link className="site-button site-button-secondary" to="/profile"><SlidersHorizontal size={17}/> Preferences</Link></header>
    <div className="discovery-switch" aria-label="Discovery mode"><button type="button" aria-pressed={mode==="swipe"} onClick={()=>setMode("swipe")}><Layers size={20}/> Swipe to discover</button><button type="button" aria-pressed={mode==="browse"} onClick={()=>setMode("browse")}><LayoutGrid size={20}/> Browse jobs</button></div>
    {mode==="swipe"?<SwipeDeck seekerId={userId}/>:<JobCatalogue embedded/>}
  </div>;
}
