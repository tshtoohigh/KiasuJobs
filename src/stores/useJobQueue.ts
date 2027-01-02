import { create } from "zustand";

import { FEED_CONFIG, describeSupabaseError } from "@/lib/supabase";
import { applyToJob, fetchJobFeed, saveExternalJob, skipJob, undoSkip } from "@/services/jobs";
import type { JobFeedItem, SwipeDirection } from "@/lib/types";
import { showToast } from "./useToast";

interface JobQueueState {
  queue: JobFeedItem[];
  seekerId: string | null;
  generation: number;
  isLoading: boolean;
  isRefilling: boolean;
  isCommitting: boolean;
  exhausted: boolean;
  error: string | null;
  appliedCount: number;
  decidedIds: string[];
  lastSkippedId: string|null;
  undoLastSkip: () => Promise<void>;
  initialise: (force?: boolean, seekerId?: string) => Promise<void>;
  refillIfNeeded: () => Promise<void>;
  commitSwipe: (direction: SwipeDirection, seekerId: string, jobId: string, generation: number) => void;
  reset: () => void;
}

const initialState = {
  queue: [] as JobFeedItem[], seekerId: null as string | null,
  isLoading: false, isRefilling: false, isCommitting: false,
  exhausted: false, error: null as string | null, appliedCount: 0, decidedIds: [] as string[], lastSkippedId:null as string|null,
};

export const useJobQueue = create<JobQueueState>((set, get) => ({
  ...initialState,
  generation: 0,

  initialise: async (force = false, seekerId = get().seekerId ?? undefined) => {
    if (!seekerId) return;
    if (seekerId !== get().seekerId) {
      set({ ...initialState, seekerId, generation: get().generation + 1 });
    }
    const state = get();
    if (state.isLoading || state.isCommitting || (state.queue.length > 0 && !force)) return;
    const generation = state.generation + 1;
    set({ generation, isLoading: true, isRefilling: false, error: null, exhausted: false });
    try {
      const jobs = await fetchJobFeed(state.decidedIds, FEED_CONFIG.pageSize);
      if (get().generation !== generation) return;
      const unique = [...new Map(jobs.filter(j=>!get().decidedIds.includes(j.id)).map(j=>[j.id,j])).values()];
      set({ queue: unique, isLoading: false, exhausted: unique.length === 0 });
    } catch (error) {
      if (get().generation !== generation) return;
      set({ isLoading: false, error: describeSupabaseError(error, "Could not load jobs.") });
    }
  },

  refillIfNeeded: async () => {
    const { queue, isRefilling, isLoading, isCommitting, exhausted, generation, seekerId } = get();
    if (!seekerId || isRefilling || isLoading || isCommitting || exhausted ||
        queue.length > FEED_CONFIG.refillThreshold) return;
    set({ isRefilling: true });
    try {
      const jobs = await fetchJobFeed([...queue.map((job) => job.id), ...get().decidedIds], FEED_CONFIG.pageSize);
      if (get().generation !== generation) return;
      set((state) => {
        const held = new Set([...state.queue.map((job) => job.id), ...state.decidedIds]);
        const fresh=jobs.filter(job=>{ if(held.has(job.id)) return false; held.add(job.id); return true; });
        return { queue: [...state.queue, ...fresh], isRefilling: false, exhausted: fresh.length === 0 };
      });
    } catch (error) {
      if (get().generation !== generation) return;
      set({ isRefilling: false, ...(get().queue.length === 0
        ? { error: describeSupabaseError(error, "Could not load more jobs.") } : {}) });
    }
  },

  commitSwipe: (direction, seekerId, jobId, generation) => {
    const state = get();
    const [card, ...rest] = state.queue;
    // The animation callback belongs to this exact account, deck and job.
    if (!card || card.id !== jobId || state.seekerId !== seekerId ||
        state.generation !== generation || state.isCommitting || state.isLoading) return;

    // Invalidate any older background refill that might contain the swiped job.
    const writeGeneration = generation + 1;
    set({ queue: rest, isCommitting: true, isRefilling: false, generation: writeGeneration, error: null });
    void (async () => {
      try {
        if (direction === "left") await skipJob(seekerId, card.id);
        else if (card.is_external) await saveExternalJob(card.id);
        else await applyToJob(card.id);

        if (get().generation !== writeGeneration) return;
        set((s) => ({ isCommitting: false, decidedIds: [...s.decidedIds, card.id].slice(-500),
          lastSkippedId: direction==="left"?card.id:null,
          appliedCount: s.appliedCount + (direction === "right" && !card.is_external ? 1 : 0) }));
        if (direction === "right") {
          showToast(card.is_external
            ? `Saved ${card.title} — apply on the original site from Saved jobs`
            : `Application submitted to ${card.title}`, "success");
        }
        await get().refillIfNeeded();
      } catch (error) {
        if (get().generation !== writeGeneration) return;
        set((s) => ({ queue: [card, ...s.queue.filter((j) => j.id !== card.id)],
          isCommitting: false, exhausted: false }));
        showToast(describeSupabaseError(error, "That did not go through. Please retry."), "error");
      }
    })();
  },

  undoLastSkip: async () => {
    const state=get();const jobId=state.lastSkippedId;const seekerId=state.seekerId;
    if(!jobId||!seekerId||state.isCommitting||state.isLoading)return;
    const generation=state.generation+1;
    set({generation,isCommitting:true,isRefilling:false,error:null});
    try {
      await undoSkip(seekerId,jobId);
      if(get().generation!==generation)return;
      set(s=>({lastSkippedId:null,decidedIds:s.decidedIds.filter(id=>id!==jobId),isCommitting:false,exhausted:false}));
      await get().initialise(true,seekerId);
      showToast("Skip undone. The deck has been refreshed.","success");
    }catch(e){if(get().generation===generation){set({isCommitting:false});showToast(describeSupabaseError(e,"Could not undo skip."),"error");}}
  },
  reset: () => set({ ...initialState, generation: get().generation + 1 }),
}));
