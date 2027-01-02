import {
  FieldValue,
  Timestamp,
  type DocumentReference,
  type DocumentSnapshot,
  type Firestore,
  type Transaction,
} from 'firebase-admin/firestore';
import { HttpsError, type CallableRequest } from 'firebase-functions/v2/https';

import {
  applyConfirmation,
  applyDispute,
  dealActionInputSchema,
  DealActionError,
  dealTargetId,
  dealMachine,
  initialDeal,
  libraryKey,
  listingMachine,
  TransitionError,
  type ConversationError,
  type DealStatus,
  type ListingStatus,
  type OfferItem,
  type PlatformKey,
  type SystemEvent,
} from '@weloot/shared';

import { requireTrader } from '../auth/requireTrader';

import { keepOpen, type Deal, type OfferData } from './openOffers';

// Deals (PRD W6, #47). Listings close on their owner's word alone; trust (trade counts, ratings) needs both people:
// the first "Swapped" moves the deal to awaiting_confirmation, the other's "Yes" completes it. Everything happens
// in transactions through the deal and listing state machines.

const DAY_MS = 24 * 60 * 60 * 1000;

function fail(
  code: 'invalid-argument' | 'not-found' | 'permission-denied' | 'failed-precondition',
  reason: ConversationError,
): never {
  throw new HttpsError(code, `Deal action failed: ${reason}`, { reason });
}

/** A deal that's still on: listings can be confirmed into it. */
export const isOpenDeal = (deal: Deal | undefined): boolean =>
  deal?.status === 'agreed' || deal?.status === 'awaiting_confirmation';

export function systemMessage(
  tx: Transaction,
  conversationRef: DocumentReference,
  event: SystemEvent,
  now: Timestamp,
  notify: readonly string[],
  offerId?: string,
) {
  tx.set(conversationRef.collection('messages').doc(), {
    senderId: 'system',
    type: 'system',
    event,
    ...(offerId ? { offerId } : {}),
    createdAt: now,
  });
  const update: Record<string, unknown> = { lastMessageAt: now, updatedAt: now };
  for (const uid of notify) update[`unread.${uid}`] = FieldValue.increment(1);
  tx.update(conversationRef, update);
}

/** A swapped listing closes as Sold when the other side only paid cash, as Swapped otherwise. */
function closeEvent(offer: OfferData, ownerOfListing: string) {
  const otherSideGames = ownerOfListing === offer.fromUid ? offer.itemsTo : offer.itemsFrom;
  return otherSideGames.length === 0 && offer.cashAgorot > 0 ? 'closeSold' : 'closeTraded';
}

type ReadConversation = {
  ref: DocumentReference;
  participants: [string, string];
  about: string[];
};
export type ReadDeal = ReadConversation & {
  offerRef: DocumentReference;
  offer: OfferData;
  /** Every listing in the offer, by ID. */
  listings: Map<string, DocumentSnapshot>;
};

async function readConversation(
  tx: Transaction,
  db: Firestore,
  conversationId: string,
  uid: string,
): Promise<ReadConversation> {
  const ref = db.collection('conversations').doc(conversationId);
  const snapshot = await tx.get(ref);
  if (!snapshot.exists) fail('not-found', 'notFound');
  const participants = snapshot.get('participants') as [string, string];
  if (!participants.includes(uid)) fail('permission-denied', 'notParticipant');
  return { ref, participants, about: (snapshot.get('about') as string[] | undefined) ?? [] };
}

async function withListings(
  tx: Transaction,
  conversation: ReadConversation,
  snapshot: DocumentSnapshot,
): Promise<ReadDeal> {
  const offer = snapshot.data() as OfferData;
  const listings = new Map<string, DocumentSnapshot>();
  const snapshots = await Promise.all(
    offer.listingIds.map((id) => tx.get(conversation.ref.firestore.collection('listings').doc(id))),
  );
  snapshots.forEach((s) => listings.set(s.id, s));
  return { ...conversation, offerRef: snapshot.ref, offer, listings };
}

/** Reads an offer and its listings (all reads before any write, as transactions require). */
export async function readDeal(
  tx: Transaction,
  db: Firestore,
  conversationId: string,
  offerId: string,
  uid: string,
): Promise<ReadDeal> {
  const conversation = await readConversation(tx, db, conversationId, uid);
  const snapshot = await tx.get(conversation.ref.collection('offers').doc(offerId));
  if (!snapshot.exists) fail('not-found', 'notFound');
  return withListings(tx, conversation, snapshot);
}

/**
 * For "Who with?" (PRD W6): the deal the two have about a listing, the open one first. `deal` is null when there is
 * none to confirm; `known` says whether they talked about the listing at all.
 */
export async function readDealAbout(
  tx: Transaction,
  db: Firestore,
  conversationId: string,
  listingId: string,
  uid: string,
): Promise<{ conversation: ReadConversation; deal: ReadDeal | null; known: boolean }> {
  const conversation = await readConversation(tx, db, conversationId, uid);
  const { docs } = await tx.get(
    conversation.ref.collection('offers').where('listingIds', 'array-contains', listingId),
  );
  const dealOf = (d: DocumentSnapshot) => d.get('deal') as Deal | undefined;
  const found =
    docs.find((d) => isOpenDeal(dealOf(d))) ??
    docs.find((d) => ['completed', 'disputed'].includes(dealOf(d)?.status ?? ''));
  return {
    conversation,
    deal: found ? await withListings(tx, conversation, found) : null,
    known: docs.length > 0 || conversation.about.includes(listingId),
  };
}

/** Closes a reserved deal listing (system side of a confirmation). */
function closeListing(tx: Transaction, listing: DocumentSnapshot, read: ReadDeal, now: Timestamp) {
  const status = listing.get('status') as ListingStatus;
  if (status !== 'reserved') return;
  const owner = listing.get('userId') as string;
  const other = read.participants.find((p) => p !== owner) as string;
  tx.update(listing.ref, {
    status: listingMachine.transition(status, closeEvent(read.offer, owner)),
    closedWith: { kind: 'deal', userId: other, conversationId: read.ref.id },
    closedAt: now,
    updatedAt: now,
  });
}

/** A game that changed hands enters its new owner's library (#240): only they see it, until they offer it. */
function receive(tx: Transaction, listing: DocumentSnapshot, read: ReadDeal, now: Timestamp) {
  const { userId, igdbGameId, platform, gameTitle, coverImageId } = (listing.data() ?? {}) as {
    userId?: string;
    igdbGameId: number;
    platform: PlatformKey;
    gameTitle: string;
    coverImageId?: string;
  };
  const receiver = read.participants.find((p) => p !== userId);
  if (!userId || !receiver) return;
  tx.set(
    read.ref.firestore
      .collection('library')
      .doc(receiver)
      .collection('games')
      .doc(libraryKey(igdbGameId, platform)),
    {
      igdbGameId,
      platform,
      gameTitle,
      ...(coverImageId ? { coverImageId } : {}),
      fromDeal: read.offerRef.id,
      createdAt: now,
    },
  );
}

/** Writes a deal's new state to its offer, and to what the conversation keeps of it. */
function writeDeal(tx: Transaction, read: ReadDeal, change: Partial<Deal>, now: Timestamp) {
  const deal = { ...(read.offer.deal as Deal), ...change };
  const update: Record<string, unknown> = { updatedAt: now };
  for (const [key, value] of Object.entries(change)) update[`deal.${key}`] = value;
  tx.update(read.offerRef, update);
  keepOpen(tx, read.ref, read.offerRef.id, { ...read.offer, deal }, now);
}

/**
 * An owner's "Swapped" with someone they agreed with in the chat, without an offer (PRD W6): the deal starts with
 * their confirmation, as a card of its own, and the other person is asked.
 */
export function startOwnerDeal(
  tx: Transaction,
  conversation: ReadConversation,
  uid: string,
  game: { listingId: string; item: OfferItem },
  now: Timestamp,
): DealStatus {
  const other = conversation.participants.find((p) => p !== uid) as string;
  const deal: Deal & { fulfillmentMethod: string } = {
    ...initialDeal('ownerSwap', uid),
    confirmedBy: [uid],
    agreedAt: now,
    awaitingSince: now,
    confirmRemindersSent: 0,
    fulfillmentMethod: 'in_person',
  };
  const offer: OfferData = {
    fromUid: uid,
    toUid: other,
    itemsFrom: [game.listingId],
    itemsTo: [],
    listingIds: [game.listingId],
    items: { [game.listingId]: game.item },
    cashAgorot: 0,
    status: 'accepted',
    deal,
    expiresAt: now,
  };
  const ref = conversation.ref.collection('offers').doc();
  tx.set(ref, { ...offer, createdAt: now, updatedAt: now });
  tx.set(conversation.ref.collection('messages').doc(), {
    senderId: uid,
    type: 'offer',
    offerId: ref.id,
    createdAt: now,
  });
  keepOpen(tx, conversation.ref, ref.id, offer, now);
  // After its card.
  const next = Timestamp.fromMillis(now.toMillis() + 1);
  systemMessage(tx, conversation.ref, 'deal_confirmed', next, [other], ref.id);
  return deal.status;
}

/**
 * Records `uid`'s confirmation that the swap happened (PRD W6). Closes the caller's games still reserved in the
 * deal (except `alreadyClosed`, which the caller closes itself). The second confirmation completes the deal: trade
 * counts +1 for both, any game still reserved in it closes, and each side's new games enter their library.
 */
export function writeConfirmation(
  tx: Transaction,
  read: ReadDeal,
  uid: string,
  now: Timestamp,
  options: { alreadyClosed?: string; ignoreRepeat?: boolean } = {},
): DealStatus {
  const { participants } = read;
  const before = read.offer.deal as Deal;
  const other = participants.find((p) => p !== uid) as string;
  let next;
  try {
    next = applyConfirmation(before, participants, uid);
  } catch (error) {
    if (error instanceof DealActionError && error.reason === 'already_confirmed') {
      if (options.ignoreRepeat) return before.status;
      fail('failed-precondition', 'alreadyConfirmed');
    }
    throw error;
  }
  const completed = next.status === 'completed';
  for (const listing of read.listings.values()) {
    if (listing.id === options.alreadyClosed) continue;
    // My games close with my confirmation; everything still reserved closes once the deal completes.
    if (completed || listing.get('userId') === uid) closeListing(tx, listing, read, now);
  }
  writeDeal(
    tx,
    read,
    {
      status: next.status,
      confirmedBy: [...next.confirmedBy],
      ...(completed
        ? // The inbox asks for a rating until each side is in `ratedBy`.
          { completedAt: now, ratedBy: [], inLibrary: true }
        : { awaitingSince: now, confirmRemindersSent: 0 }),
    },
    now,
  );
  if (completed) {
    for (const listing of read.listings.values()) receive(tx, listing, read, now);
    for (const participant of participants) {
      tx.set(
        read.ref.firestore.collection('users').doc(participant),
        { completedTrades: FieldValue.increment(1) },
        { merge: true },
      );
    }
  }
  systemMessage(
    tx,
    read.ref,
    completed ? 'deal_completed' : 'deal_confirmed',
    now,
    completed ? participants : [other],
    read.offerRef.id,
  );
  return next.status;
}

/** Calls a deal off. What happens to the games reserved in it is up to the caller. */
export function cancelDeal(
  tx: Transaction,
  read: ReadDeal,
  reason: string,
  now: Timestamp,
  notify: readonly string[],
): DealStatus {
  const status = dealMachine.transition((read.offer.deal as Deal).status, 'cancel');
  writeDeal(tx, read, { status, cancelReason: reason }, now);
  systemMessage(tx, read.ref, 'deal_cancelled', now, notify, read.offerRef.id);
  return status;
}

/**
 * The actions on a deal's card: confirm ("Swapped", "Yes, we swapped"), dispute ("No, it didn't happen": a
 * report for support), cancel (before anyone confirmed; the reserved games go back to active).
 */
export async function handleDealAction(
  auth: CallableRequest['auth'],
  data: unknown,
  deps: { db: Firestore; now?: () => Date },
): Promise<{ status: DealStatus }> {
  const uid = requireTrader(auth);
  const parsed = dealActionInputSchema.safeParse(data);
  if (!parsed.success) fail('invalid-argument', 'invalidInput');
  const { conversationId, offerId, action, reason } = parsed.data;
  const { db } = deps;

  return db.runTransaction(async (tx) => {
    const read = await readDeal(tx, db, conversationId, offerId, uid);
    const { deal } = read.offer;
    if (!deal) fail('failed-precondition', 'noDeal');
    const now = Timestamp.fromDate(deps.now?.() ?? new Date());
    const other = read.participants.find((p) => p !== uid) as string;

    try {
      if (action === 'confirm') {
        if (!isOpenDeal(deal)) fail('failed-precondition', 'invalidTransition');
        return { status: writeConfirmation(tx, read, uid, now) };
      }
      if (action === 'dispute') {
        const { status } = applyDispute(deal, read.participants, uid);
        writeDeal(tx, read, { status }, now);
        // Support resolves it from the console (PRD W9).
        const targetId = dealTargetId(conversationId, offerId);
        tx.set(db.collection('reports').doc(`${uid}_deal_${targetId}`), {
          reporterId: uid,
          targetType: 'deal',
          targetId,
          reason: 'swap_didnt_happen',
          createdAt: now,
        });
        systemMessage(tx, read.ref, 'deal_disputed', now, [other], offerId);
        return { status };
      }
      const status = cancelDeal(tx, read, reason as string, now, [other]);
      for (const listing of read.listings.values()) {
        if (listing.get('status') === 'reserved') {
          tx.update(listing.ref, {
            status: listingMachine.transition('reserved', 'release'),
            updatedAt: now,
          });
        }
      }
      return { status };
    } catch (error) {
      if (error instanceof TransitionError) fail('failed-precondition', 'invalidTransition');
      if (error instanceof DealActionError) {
        fail(
          'failed-precondition',
          error.reason === 'own_confirmation' ? 'alreadyConfirmed' : 'notParticipant',
        );
      }
      throw error;
    }
  });
}

/**
 * Scheduled (PRD W6): "Did the swap happen?" 2 days after acceptance; confirmation reminders on day 1 and 3 of
 * waiting; after 7 days without the second confirmation the deal is `unconfirmed` (no trade count, no ratings).
 */
export async function runDealReminders(db: Firestore, now = new Date()): Promise<number> {
  const at = Timestamp.fromDate(now);
  const offers = db.collectionGroup('offers');
  let changed = 0;

  /** Runs on a deal as it is now, with its conversation. */
  const onDeal = (
    offerRef: DocumentReference,
    change: (tx: Transaction, read: ReadDeal, deal: Deal) => boolean,
  ) =>
    db.runTransaction(async (tx) => {
      const ref = offerRef.parent.parent as DocumentReference;
      const [snapshot, conversation] = await Promise.all([tx.get(offerRef), tx.get(ref)]);
      const offer = snapshot.data() as OfferData | undefined;
      if (!offer?.deal || !conversation.exists) return;
      const read: ReadDeal = {
        ref,
        participants: conversation.get('participants') as [string, string],
        about: [],
        offerRef,
        offer,
        listings: new Map(),
      };
      if (change(tx, read, offer.deal)) changed++;
    });

  const agreed = await offers
    .where('deal.status', '==', 'agreed')
    .where('deal.agreedAt', '<=', Timestamp.fromMillis(now.getTime() - 2 * DAY_MS))
    .get();
  for (const doc of agreed.docs) {
    if (doc.get('deal.swapReminderAt')) continue;
    await onDeal(doc.ref, (tx, read, deal) => {
      if (deal.status !== 'agreed' || deal.swapReminderAt) return false;
      tx.update(doc.ref, { 'deal.swapReminderAt': at });
      systemMessage(tx, read.ref, 'deal_swap_reminder', at, read.participants, doc.id);
      return true;
    });
  }

  // With the date, which every deal has: the index for it is there already.
  const waiting = await offers
    .where('deal.status', '==', 'awaiting_confirmation')
    .where('deal.agreedAt', '<=', at)
    .get();
  for (const doc of waiting.docs) {
    await onDeal(doc.ref, (tx, read, deal) => {
      if (deal.status !== 'awaiting_confirmation' || !deal.awaitingSince) return false;
      const waited = now.getTime() - deal.awaitingSince.toMillis();
      const sent = deal.confirmRemindersSent ?? 0;
      if (waited >= 7 * DAY_MS) {
        writeDeal(tx, read, { status: dealMachine.transition(deal.status, 'expire') }, at);
        systemMessage(tx, read.ref, 'deal_unconfirmed', at, read.participants, doc.id);
        return true;
      }
      if ((sent === 0 && waited >= DAY_MS) || (sent === 1 && waited >= 3 * DAY_MS)) {
        const pending = read.participants.filter((p) => !deal.confirmedBy.includes(p));
        tx.update(doc.ref, { 'deal.confirmRemindersSent': sent + 1 });
        systemMessage(tx, read.ref, 'deal_confirm_reminder', at, pending, doc.id);
        return true;
      }
      return false;
    });
  }
  return changed;
}
