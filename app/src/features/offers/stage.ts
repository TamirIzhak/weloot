import { RATING_DAYS, type OpenOffer } from '@weloot/shared';

import type { Conversation, Offer } from './offersApi';

// Where an offer stands for the one who looks at it. What needs both sides (the swap itself) has two stages of its
// own: `confirm` when the other side already said it happened, `waiting` when I did and they still have to.

export const STAGES = ['answer', 'confirm', 'rate', 'waiting', 'deal', 'sent'] as const;
export type Stage = (typeof STAGES)[number];

/** These wait for me. */
export const MY_TURN: ReadonlySet<Stage> = new Set(['answer', 'confirm', 'rate']);

const DAY_MS = 24 * 60 * 60 * 1000;

/** From what the conversation keeps of it. `null` when it asks nothing any more. */
export function stageOfOpen(offer: OpenOffer, me: string, now = Date.now()): Stage | null {
  const mine = offer.waitsFor.includes(me);
  if (offer.state === 'pending') return mine ? 'answer' : 'sent';
  if (offer.state === 'agreed') return 'deal';
  if (offer.state === 'awaiting_confirmation') return mine ? 'confirm' : 'waiting';
  return mine && now - offer.at.toMillis() < RATING_DAYS * DAY_MS ? 'rate' : null;
}

/** From the offer itself. `null` once it's over. */
export function stageOf(offer: Offer, me: string, now = Date.now()): Stage | null {
  if (offer.status === 'pending') return offer.toUid === me ? 'answer' : 'sent';
  const { deal } = offer;
  if (deal?.status === 'agreed') return 'deal';
  if (deal?.status === 'awaiting_confirmation')
    return deal.confirmedBy.includes(me) ? 'waiting' : 'confirm';
  return deal?.status === 'completed' &&
    deal.ratedBy &&
    !deal.ratedBy.includes(me) &&
    now - (deal.completedAt?.toMillis() ?? 0) < RATING_DAYS * DAY_MS
    ? 'rate'
    : null;
}

export type Open = OpenOffer & { id: string; stage: Stage };

/** A conversation's open offers: what waits for me first, and within that the oldest first. */
export function openOffers(conversation: Conversation, me: string, now = Date.now()): Open[] {
  return Object.entries(conversation.open)
    .flatMap(([id, offer]) => {
      const stage = stageOfOpen(offer, me, now);
      return stage ? [{ ...offer, id, stage }] : [];
    })
    .sort(
      (a, b) =>
        STAGES.indexOf(a.stage) - STAGES.indexOf(b.stage) || a.at.toMillis() - b.at.toMillis(),
    );
}

/** An offer from my side: each side's games and money, and whether it's a sale (games for money only). */
export function sidesFor(
  offer: Pick<
    OpenOffer,
    'fromUid' | 'itemsFrom' | 'itemsTo' | 'items' | 'cashAgorot' | 'cashPayerId'
  >,
  me: string,
) {
  const games = (ids: readonly string[]) =>
    ids.flatMap((id) => {
      const item = offer.items[id];
      return item ? [{ key: id, ...item }] : [];
    });
  const [from, to] = [games(offer.itemsFrom), games(offer.itemsTo)];
  const { cashAgorot, cashPayerId } = offer;
  const sides = offer.fromUid === me ? { give: from, get: to } : { give: to, get: from };
  return {
    ...sides,
    giveCash: cashPayerId === me ? cashAgorot : 0,
    getCash: cashPayerId !== me ? cashAgorot : 0,
    sale: cashAgorot > 0 && (sides.give.length === 0 || sides.get.length === 0),
  };
}
