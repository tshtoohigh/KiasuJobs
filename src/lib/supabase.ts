import { createClient } from "@supabase/supabase-js";

import type { Database } from "./database";
import { liveReleaseEnabled } from "./release";

// Only public browser credentials belong in VITE_ variables.
const SUPABASE_URL = (import.meta.env.VITE_SUPABASE_URL ?? "").trim();
const SUPABASE_ANON_KEY = (import.meta.env.VITE_SUPABASE_ANON_KEY ?? "").trim();

function validProjectUrl(url: string) {
  try {
    const parsed = new URL(url);
    return (parsed.protocol === "https:" || (parsed.protocol === "http:" && ["localhost","127.0.0.1","[::1]"].includes(parsed.hostname))) && !parsed.username && !parsed.password && !parsed.search && !parsed.hash && parsed.pathname === "/" && !parsed.hostname.includes("your-project");
  } catch { return false; }
}
export const isSupabaseConfigured = liveReleaseEnabled && validProjectUrl(SUPABASE_URL) &&
  SUPABASE_ANON_KEY.length > 20 &&
  !SUPABASE_ANON_KEY.startsWith("sb_secret_") &&
  !SUPABASE_ANON_KEY.includes("YOUR-") && (() => {
    if (!SUPABASE_ANON_KEY.includes(".")) return true;
    try { return JSON.parse(atob(SUPABASE_ANON_KEY.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))).role === "anon"; } catch { return false; }
  })();
export const isGoogleEnabled = import.meta.env.VITE_GOOGLE_AUTH === "true";

export const supabase = createClient<Database>(
  isSupabaseConfigured ? SUPABASE_URL : "https://invalid.invalid",
  isSupabaseConfigured ? SUPABASE_ANON_KEY : "unconfigured-public-key",
  {
    auth: {
      // localStorage keeps you signed in across reloads and app restarts.
      persistSession: isSupabaseConfigured,
      autoRefreshToken: isSupabaseConfigured,
      // A browser/Capacitor app does come back with tokens in the URL after OAuth.
      detectSessionInUrl: isSupabaseConfigured,
      flowType: "pkce",
    },
  },
);

/** Turns the many error shapes supabase-js throws into something user-facing. */
export function describeSupabaseError(
  error: unknown,
  fallback = "Something went wrong.",
): string {
  if (!error) return fallback;
  if (typeof error === "string") return error;

  const message =
    error instanceof Error
      ? error.message
      : typeof error === "object" && "message" in error
        ? String((error as { message?: unknown }).message ?? "")
        : "";

  if (!message) return fallback;

  // Translate the failures we actually expect to hit.
  if (message.includes("applications_unique_seeker_job")) {
    return "You have already applied to this job.";
  }
  if (message.toLowerCase().includes("failed to fetch")) {
    return "No connection to the server. Check your network and your Supabase URL.";
  }
  if (message.includes("Invalid login credentials")) {
    return "That email and password combination is not right.";
  }
  if (message.includes("Email not confirmed")) {
    return "Confirm your email address first, then sign in.";
  }

  return message;
}

/** How many cards the deck buffers, and when it tops up. */
export const FEED_CONFIG = {
  pageSize: 10,
  refillThreshold: 5,
} as const;

/** Avoid loading arbitrary tracking pixels or external employer logos. */
export function isProjectLogoUrl(value:string|null|undefined) {
  if (!isSupabaseConfigured||!value) return false;
  try {const url=new URL(value);return url.origin===new URL(SUPABASE_URL).origin&&url.pathname.startsWith("/storage/v1/object/public/company-logos/")&&!url.username&&!url.password;}catch{return false;}
}
