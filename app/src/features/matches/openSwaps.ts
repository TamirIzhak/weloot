import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import type { MatchTile } from '@/features/home/feeds';
import type { Listing } from '@/features/listings/useListing';
import { useMyConversations } from '@/features/offers/offersApi';

/** My game for theirs. */
export type Swap = MatchTile & { mine: Listing };

export const swapKey = (swap: { id: string; mine: { id: string } }) => `${swap.id}:${swap.mine.id}`;

/** Older ones are long gone. */
const KEPT = 200;

export const useSwapChoices = create<{
  /** Not for me, on this device. */
  skipped: readonly string[];
  /** An offer is on its way for these. */
  offered: readonly string[];
  skip: (key: string, on: boolean) => void;
  offer: (key: string, on: boolean) => void;
}>()(
  persist(
    (set) => {
      const put = (list: readonly string[], key: string, on: boolean) => {
        const rest = list.filter((other) => other !== key);
        return on ? [...rest, key].slice(-KEPT) : rest;
      };
      return {
        skipped: [],
        offered: [],
        skip: (key, on) => void set(({ skipped }) => ({ skipped: put(skipped, key, on) })),
        offer: (key, on) => void set(({ offered }) => ({ offered: put(offered, key, on) })),
      };
    },
    {
      name: 'weloot.swaps',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: ({ skipped }) => ({ skipped }),
    },
  ),
);

/**
 * The perfect matches that still wait for an answer: not skipped, not offered, and not already talked about. `null`
 * while loading.
 */
export function useOpenSwaps(
  uid: string | undefined,
  perfect: readonly MatchTile[] | null,
): Swap[] | null {
  const chats = useMyConversations(uid);
  const { skipped, offered } = useSwapChoices();
  if (perfect === null || chats === null) return null;
  return perfect.flatMap((tile) => {
    const { mine } = tile;
    if (!mine) return [];
    const swap = { ...tile, mine };
    const key = swapKey(swap);
    const talked = chats.some(
      (chat) =>
        chat.listingId === tile.id ||
        // Theirs to me, about my game: it's answered in the chat.
        (chat.listingId === mine.id && chat.participants.includes(tile.ownerId)),
    );
    return talked || skipped.includes(key) || offered.includes(key) ? [] : [swap];
  });
}
