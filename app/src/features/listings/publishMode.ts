import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

export const PUBLISH_MODES = ['swap', 'price', 'both'] as const;
export type PublishMode = (typeof PUBLISH_MODES)[number];

/** How the last game was offered, for the next one. Never its price: that's another game's. */
export const usePublishMode = create<{
  mode: PublishMode;
  setMode: (mode: PublishMode) => void;
}>()(
  persist((set) => ({ mode: 'swap', setMode: (mode) => set({ mode }) }), {
    name: 'weloot.publishMode',
    storage: createJSONStorage(() => AsyncStorage),
    partialize: ({ mode }) => ({ mode }),
    merge: (saved, current) => {
      const mode = (saved as { mode?: PublishMode } | undefined)?.mode;
      return { ...current, mode: mode && PUBLISH_MODES.includes(mode) ? mode : current.mode };
    },
  }),
);
