import {
  FieldValue,
  type DocumentReference,
  type Timestamp,
  type Transaction,
} from 'firebase-admin/firestore';

import {
  RATING_DAYS,
  type DealStatus,
  type OfferItem,
  type OfferStatus,
  type OPEN_OFFER_STATES,
} from '@weloot/shared';

// A conversation holds many offers (#326). It keeps a small copy of each one that isn't over (`open`), so the inbox
// and the strip above the chat need no other reads. Every change of an offer or its deal writes that copy again here.

const DAY_MS = 24 * 60 * 60 * 1000;

export type Deal = {
  status: DealStatus;
  confirmedBy: string[];
  awaitingSince?: Timestamp;
  agreedAt: Timestamp;
  completedAt?: Timestamp;
  ratedBy?: string[];
  inLibrary?: boolean;
  cancelReason?: string;
  swapReminderAt?: Timestamp;
  confirmRemindersSent?: number;
};

export type OfferData = {
  fromUid: string;
  toUid: string;
  itemsFrom: string[];
  itemsTo: string[];
  listingIds: string[];
  items: Record<string, OfferItem>;
  cashAgorot: number;
  cashPayerId?: string;
  status: OfferStatus;
  deal?: Deal;
  expiresAt: Timestamp;
};

export type OpenOffer = Pick<
  OfferData,
  'fromUid' | 'toUid' | 'itemsFrom' | 'itemsTo' | 'items' | 'cashAgorot' | 'cashPayerId'
> & {
  state: (typeof OPEN_OFFER_STATES)[number];
  waitsFor: string[];
  at: Timestamp;
};

/** Where an offer stands and who has to do something about it. `null` once it's over. */
function stateOf(offer: OfferData): Pick<OpenOffer, 'state' | 'waitsFor'> | null {
  if (offer.status === 'pending') return { state: 'pending', waitsFor: [offer.toUid] };
  const { deal } = offer;
  const both = [offer.fromUid, offer.toUid];
  if (deal?.status === 'agreed') return { state: 'agreed', waitsFor: [] };
  if (deal?.status === 'awaiting_confirmation')
    return {
      state: deal.status,
      waitsFor: both.filter((uid) => !deal.confirmedBy.includes(uid)),
    };
  // Deals from before ratings were kept on them don't ask.
  const unrated = both.filter((uid) => deal?.ratedBy && !deal.ratedBy.includes(uid));
  return deal?.status === 'completed' && unrated.length > 0
    ? { state: deal.status, waitsFor: unrated }
    : null;
}

export function openOfferOf(offer: OfferData, at: Timestamp): OpenOffer | null {
  const state = stateOf(offer);
  if (!state) return null;
  const { fromUid, toUid, itemsFrom, itemsTo, items, cashAgorot, cashPayerId } = offer;
  return {
    fromUid,
    toUid,
    itemsFrom,
    itemsTo,
    items,
    cashAgorot,
    ...(cashPayerId ? { cashPayerId } : {}),
    ...state,
    at,
  };
}

/** Writes how an offer stands now to its conversation. */
export function keepOpen(
  tx: Transaction,
  conversationRef: DocumentReference,
  offerId: string,
  offer: OfferData,
  at: Timestamp,
) {
  tx.update(conversationRef, {
    [`open.${offerId}`]: openOfferOf(offer, at) ?? FieldValue.delete(),
  });
}

/** Forgets finished swaps nobody is asked to rate any more. */
export function dropOld(
  tx: Transaction,
  conversationRef: DocumentReference,
  open: Record<string, OpenOffer> | undefined,
  now: Timestamp,
) {
  for (const [id, offer] of Object.entries(open ?? {})) {
    if (offer.state === 'completed' && now.toMillis() - offer.at.toMillis() > RATING_DAYS * DAY_MS)
      tx.update(conversationRef, { [`open.${id}`]: FieldValue.delete() });
  }
}
