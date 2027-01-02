import { isSupabaseConfigured, supabase } from "./supabase";
import { useAuth } from "@/stores/useAuth";
export type BetaEvent = "active" | "search" | "zero_results" | "job_view" | "external_click";
export function recordBetaEvent(event:BetaEvent) {
  if (!isSupabaseConfigured || !useAuth.getState().session) return;
  // Deliberately never send search terms, job IDs, URLs or profile data.
  void Promise.resolve(supabase.rpc("record_beta_event",{p_event:event})).catch(()=>{});
}
