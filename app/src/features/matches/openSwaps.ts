import type { MatchTile } from '@/features/home/feeds';
import type { Listing } from '@/features/listings/useListing';
import { useMyConversations, type Conversation } from '@/features/offers/offersApi';

/** My game for theirs. */
export type Swap = MatchTile & { mine: Listing };

export const swapKey = (swap: { id: string; mine: { id: string } }) => `${swap.id}:${swap.mine.id}`;

/**
 * Whether a swap still waits for an offer: the two don't talk about these games already, and no offer is open between
 * them. One offer to a person at a time here (owner, 2027-01-01); more of them are made in the chat.
 */
export function swapIsOpen(
  chats: readonly Conversation[],
): (theirs: { id: string; ownerId: string }, mineId: string) => boolean {
  const busy = new Set(
    chats
      .filter((chat) => Object.values(chat.open).some((offer) => offer.state !== 'completed'))
      .flatMap((chat) => chat.participants),
  );
  const talked = new Set(
    // Also theirs to me, about my game: it's answered in the chat.
    chats.flatMap((chat) =>
      chat.about.flatMap((id) => chat.participants.map((person) => `${id}/${person}`)),
    ),
  );
  return ({ id, ownerId }, mineId) =>
    !busy.has(ownerId) && !talked.has(`${id}/${ownerId}`) && !talked.has(`${mineId}/${ownerId}`);
}

/** The perfect matches that still wait for an offer. `null` while loading. */
export function useOpenSwaps(
  uid: string | undefined,
  perfect: readonly MatchTile[] | null,
): Swap[] | null {
  const chats = useMyConversations(uid);
  if (perfect === null || chats === null) return null;
  const open = swapIsOpen(chats);
  return perfect.flatMap((tile) =>
    tile.mine && open(tile, tile.mine.id) ? [{ ...tile, mine: tile.mine }] : [],
  );
}
