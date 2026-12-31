import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

/** The cards on Home that ask for something. */
export type Suggestion = 'join' | 'quickMatch' | 'add' | 'want';

/** A closed one comes back after this long, when the app starts. */
export const CLOSED_MS = 30 * 24 * 60 * 60 * 1000;

type SuggestionStore = {
  /** The device's storage was read. Until then none shows, so a closed one doesn't flash. */
  ready: boolean;
  /** When each was closed. */
  closed: Partial<Record<Suggestion, number>>;
  close: (suggestion: Suggestion) => void;
};

export const useSuggestions = create<SuggestionStore>()(
  persist(
    (set) => ({
      ready: false,
      closed: {},
      close: (suggestion) =>
        void set(({ closed }) => ({ closed: { ...closed, [suggestion]: Date.now() } })),
    }),
    {
      name: 'weloot.suggestions',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: ({ closed }) => ({ closed }),
      merge: (persisted, current) => {
        const saved = (persisted as Partial<SuggestionStore> | undefined)?.closed ?? {};
        const recent = Object.entries(saved).filter(([, at]) => Date.now() - at < CLOSED_MS);
        return { ...current, closed: Object.fromEntries(recent) };
      },
      // Also when reading failed: then they all show.
      onRehydrateStorage: () => () => useSuggestions.setState({ ready: true }),
    },
  ),
);
