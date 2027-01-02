import type { Session } from "@supabase/supabase-js";
import { create } from "zustand";

import { supabase } from "@/lib/supabase";
import {
  completeOnboarding,
  ensureAppUser,
  fetchAppUser,
  setUserRole,
} from "@/services/profiles";
import type { AppUser, UserRole } from "@/lib/types";
import { useJobQueue } from "./useJobQueue";
import { useToast } from "./useToast";

/**
 * Where the app should be, given the current auth state. `App.tsx` reads this
 * and renders the matching routes, so routing lives in exactly one place.
 */
export type AuthStage =
  "loading" | "error" | "signed-out" | "needs-role" | "needs-onboarding" | "ready";

interface AuthState {
  session: Session | null;
  appUser: AppUser | null;
  initialising: boolean;
  authError: boolean;

  init: () => () => void;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  signUpWithEmail: (
    email: string,
    password: string,
    role: UserRole,
    fullName: string,
  ) => Promise<{ needsEmailConfirmation: boolean }>;
  signInWithGoogle: () => Promise<void>;
  chooseRole: (role: UserRole) => Promise<void>;
  finishOnboarding: () => Promise<void>;
  refreshAppUser: () => Promise<void>;
  signOut: () => Promise<void>;
}

export const useAuth = create<AuthState>((set, get) => ({
  session: null,
  appUser: null,
  initialising: true,
  authError: false,

  /**
   * Called once from App. Restores any stored session, then keeps it in sync.
   * Returns an unsubscribe function.
   */
  init: () => {
    let active = true;
    let generation = 0;
    const timeout = window.setTimeout(() => {
      if (active && get().initialising) {
        generation++;
        set({ initialising: false, authError: true });
      }
    }, 15000);
    set({ initialising: true, authError: false });
    // Supabase emits INITIAL_SESSION. Defer database calls until the auth
    // callback exits so they do not contend for its session lock.
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      const ticket = ++generation;
      const changed = get().session?.user.id !== session?.user.id;
      if (changed) {
        useJobQueue.getState().reset();
        useToast.getState().dismiss();
      }
      set({ session, ...(changed ? { appUser: null } : {}), authError: false });
      if (!session) {
        set({ appUser: null, initialising: false });
        return;
      }
      if (get().appUser && !changed) {
        set({ initialising: false });
        return;
      }
      set({ initialising: true });
      setTimeout(async () => {
        if (!active || ticket !== generation) return;
        try {
          const meta = session.user.user_metadata ?? {};
          const row = await ensureAppUser(session.user.id, session.user.email ?? "",
            typeof meta.full_name === "string" ? meta.full_name : null);
          if (active && ticket === generation) set({ appUser: row, initialising: false });
        } catch {
          if (active && ticket === generation) set({ appUser: null, authError: true, initialising: false });
        }
      }, 0);
    });
    return () => { active = false; window.clearTimeout(timeout); data.subscription.unsubscribe(); };
  },

  signInWithEmail: async (email, password) => {
    const { error } = await supabase.auth.signInWithPassword({
      email: email.trim().toLowerCase(),
      password,
    });
    if (error) throw error;
  },

  signUpWithEmail: async (email, password, role, fullName) => {
    const { data, error } = await supabase.auth.signUp({
      email: email.trim().toLowerCase(),
      password,
      // Read by the handle_new_user trigger to seed public.users with the role.
      options: { data: { role, full_name: fullName.trim() } },
    });
    if (error) throw error;

    // With email confirmations on there's no session until the link is clicked.
    return { needsEmailConfirmation: !data.session };
  },

  signInWithGoogle: async () => {
    // In a browser this is a full redirect; `detectSessionInUrl` picks up the
    // tokens when Google sends us back.
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: window.location.origin },
    });
    if (error) throw error;
  },

  chooseRole: async (role) => {
    const userId = get().session?.user?.id;
    if (!userId) throw new Error("You need to be signed in to pick a role.");
    set({ appUser: await setUserRole(userId, role) });
  },

  finishOnboarding: async () => {
    const userId = get().session?.user?.id;
    if (!userId) throw new Error("You need to be signed in.");
    set({ appUser: await completeOnboarding(userId) });
  },

  refreshAppUser: async () => {
    const userId = get().session?.user?.id;
    if (!userId) return;
    const row = await fetchAppUser(userId);
    if (row) set({ appUser: row });
  },

  signOut: async () => {
    const { error } = await supabase.auth.signOut();
    if (error) throw error;
    useJobQueue.getState().reset();
    useToast.getState().dismiss();
    set({ session: null, appUser: null });
  },
}));

/** Derived routing stage. Kept as a selector so components re-render on change. */
export function useAuthStage(): AuthStage {
  return useAuth((state) => {
    if (state.initialising) return "loading";
    if (state.authError) return "error";
    if (!state.session) return "signed-out";
    if (!state.appUser) return "error"; // session exists, profile still loading
    if (!state.appUser.role) return "needs-role";
    if (!state.appUser.onboarding_completed) return "needs-onboarding";
    return "ready";
  });
}
