import { create } from 'zustand';

import type { MatchTile } from '@/features/home/feeds';
import type { Listing } from '@/features/listings/useListing';
import { useMyConversations, type Conversation } from '@/features/offers/offersApi';

/** My game for theirs. */
export type Swap = MatchTile & { mine: Listing };

export const swapKey = (swap: { id: string; mine: { id: string } }) => `${swap.id}:${swap.mine.id}`;

/** Older ones are long gone. */
const KEPT = 200;

export const useSwapChoices = create<{
  /** An offer is on its way for these. */
  offered: readonly string[];
  offer: (key: string, on: boolean) => void;
}>()((set) => ({
  offered: [],
  offer: (key, on) =>
    void set(({ offered }) => {
      const rest = offered.filter((other) => other !== key);
      return { offered: on ? [...rest, key].slice(-KEPT) : rest };
    }),
}));

/** Whether a swap still waits for an offer: none is on its way, and the two don't talk about it already. */
export function swapIsOpen(
  chats: readonly Conversation[],
  offered: readonly string[],
): (theirs: { id: string; ownerId: string }, mineId: string) => boolean {
  const talked = new Set(
    // Also theirs to me, about my game: it's answered in the chat.
    chats.flatMap((chat) =>
      chat.about.flatMap((id) => chat.participants.map((person) => `${id}/${person}`)),
    ),
  );
  const sent = new Set(offered);
  return ({ id, ownerId }, mineId) =>
    !talked.has(`${id}/${ownerId}`) &&
    !talked.has(`${mineId}/${ownerId}`) &&
    !sent.has(`${id}:${mineId}`);
}

/** The perfect matches that still wait for an offer. `null` while loading. */
export function useOpenSwaps(
  uid: string | undefined,
  perfect: readonly MatchTile[] | null,
): Swap[] | null {
  const chats = useMyConversations(uid);
  const offered = useSwapChoices((s) => s.offered);
  if (perfect === null || chats === null) return null;
  const open = swapIsOpen(chats, offered);
  return perfect.flatMap((tile) =>
    tile.mine && open(tile, tile.mine.id) ? [{ ...tile, mine: tile.mine }] : [],
  );
}
