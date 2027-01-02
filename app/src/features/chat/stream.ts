import type { Offer } from '@/features/offers/offersApi';

import type { Message } from './chatApi';

export type StreamItem =
  | { kind: 'message'; key: string; at: number; message: Message }
  | { kind: 'offer'; key: string; at: number; offer: Offer }
  /** Something happened to an offer whose card is further up: says what, and leads there. */
  | { kind: 'event'; key: string; at: number; event: string; offer: Offer };

/**
 * The chat, newest first: each offer is one card, where it was sent, and shows how it stands now. What happened to it
 * later gets a line of its own only when something was said in between; next to the card it would only repeat it.
 */
export function streamOf(
  messages: readonly Message[],
  offers: ReadonlyMap<string, Offer>,
  /** Offers still open: shown even when they were sent before the messages that are loaded. */
  open: readonly string[],
): StreamItem[] {
  const items: StreamItem[] = [];
  const carded = new Set<string>();
  let last: string | undefined;
  for (const message of [...messages].reverse()) {
    const at = message.createdAt.toMillis();
    const offer = message.offerId ? offers.get(message.offerId) : undefined;
    if (message.offerId && !offer) continue;
    if (!offer) {
      items.push({ kind: 'message', key: message.id, at, message });
      // The safety tips follow an accepted offer by themselves.
      if (message.type !== 'safety_tips') last = undefined;
    } else if (message.type === 'offer') {
      items.push({ kind: 'offer', key: offer.id, at, offer });
      carded.add(offer.id);
      last = offer.id;
    } else if (last !== offer.id) {
      items.push({ kind: 'event', key: message.id, at, event: message.event ?? 'unknown', offer });
      last = offer.id;
    }
  }
  const older = open.flatMap((id) => {
    const offer = carded.has(id) ? undefined : offers.get(id);
    return offer
      ? [{ kind: 'offer' as const, key: id, at: offer.createdAt.toMillis(), offer }]
      : [];
  });
  return [...older.sort((a, b) => a.at - b.at), ...items].reverse();
}

/** Offers that ended because one of their games went to someone else. */
export const goneOffers = (messages: readonly Message[]): ReadonlySet<string> =>
  new Set(
    messages.flatMap((m) => (m.event === 'offer_invalidated' && m.offerId ? [m.offerId] : [])),
  );
