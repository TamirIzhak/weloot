import { create } from 'zustand';

/** The swap in the trade window, by listing: set from the stash or the inbox before going there. */
export const useTradePair = create<{
  give: string | null;
  get: string | null;
  set: (give: string | null, get: string | null) => void;
}>()((set) => ({
  give: null,
  get: null,
  set: (give, get) => void set({ give, get }),
}));
