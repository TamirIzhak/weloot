import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

/** What one person has noticed on this device. */
type Noticed = {
  /** People they have a perfect match with; none yet = never looked, so nothing counts as new. */
  matches?: string[];
  /** Swaps the Matches tab showed them. */
  swaps?: string[];
  /** How many ratings they had. */
  ratings?: number;
  /** Offers, swaps and questions that waited for them, as `<conversation>:<action>`. */
  waiting?: string[];
};
/** Older ones are long gone from the screen. */
const KEPT = 200;

type NewsStore = {
  /** The device's storage was read. Until then nothing is new, and nothing is written. */
  ready: boolean;
  noticed: Record<string, Noticed>;
  /** Home has something new to show (while another tab is open). */
  home: boolean;
  /** Matches has a swap it hasn't shown yet. */
  matches: boolean;
  /** New listings Home showed since the app started and nobody opened yet: they keep their dot. */
  fresh: readonly string[];
  noticeMatches: (uid: string, people: readonly string[]) => void;
  noticeRatings: (uid: string, count: number) => void;
  noticeWaiting: (uid: string, key: string) => void;
  noticeSwaps: (uid: string, swaps: readonly string[]) => void;
  setMatches: (matches: boolean) => void;
  setHome: (home: boolean) => void;
  addFresh: (listingIds: readonly string[]) => void;
  openFresh: (listingId: string) => void;
};

const joined = (old: readonly string[] | undefined, more: readonly string[]) =>
  [...new Set([...(old ?? []), ...more])].slice(-KEPT);

/**
 * What the red dots know (#210, PRD W3): a dot leads to something new and goes once it was seen. What was seen is
 * remembered on the device; listings found for the user are marked on the server (`seenAt`).
 */
export const useNews = create<NewsStore>()(
  persist(
    (set, get) => {
      const notice = (uid: string, change: (old: Noticed) => Noticed) => {
        if (!get().ready) return;
        set(({ noticed }) => ({ noticed: { ...noticed, [uid]: change(noticed[uid] ?? {}) } }));
      };
      // `void`: with `persist`, `set` gives back a promise. As an effect's result, React would call it on leaving.
      return {
        ready: false,
        noticed: {},
        home: false,
        matches: false,
        fresh: [],
        noticeMatches: (uid, people) =>
          notice(uid, (old) => ({ ...old, matches: joined(old.matches, people) })),
        noticeRatings: (uid, count) => notice(uid, (old) => ({ ...old, ratings: count })),
        noticeWaiting: (uid, key) =>
          notice(uid, (old) => ({ ...old, waiting: joined(old.waiting, [key]) })),
        noticeSwaps: (uid, swaps) =>
          notice(uid, (old) => ({ ...old, swaps: joined(old.swaps, swaps) })),
        setMatches: (matches) => void set({ matches }),
        setHome: (home) => void set({ home }),
        addFresh: (ids) => void set(({ fresh }) => ({ fresh: joined(fresh, ids) })),
        openFresh: (id) =>
          void set(({ fresh }) => ({ fresh: fresh.filter((other) => other !== id) })),
      };
    },
    {
      name: 'weloot.news',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: ({ noticed }) => ({ noticed }),
      // Also when reading failed: then what's known starts over.
      onRehydrateStorage: () => () => useNews.setState({ ready: true }),
    },
  ),
);

export const waitingKey = (conversationId: string, action: string) => `${conversationId}:${action}`;
