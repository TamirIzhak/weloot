import { Timestamp, type Firestore } from 'firebase-admin/firestore';

import { listingMachine, offerMachine } from '@weloot/shared';

import { cancelDeal, isOpenDeal, readDeal, systemMessage } from './deals';
import { keepOpen } from './openOffers';

/** Shown to support as the reason of a deal cancelled this way. */
export const ACCOUNT_DELETED_REASON = 'account_deleted';

/**
 * Delete account (PRD W9, #101): closes everything still open between the person leaving and the people they were
 * talking to, so nobody's games stay reserved for someone who is gone.
 *
 * - A pending offer, either way, is declined by the system.
 * - An agreed deal is cancelled and the other person's games go back to active.
 * - A deal already waiting for a confirmation stays: the other person can still answer, or it becomes unconfirmed
 *   after 7 days as usual.
 * - The leaving person's own reserved games go straight to removed, never passing through active, so they don't
 *   trigger alerts or matches on the way out.
 *
 * Every offer is its own transaction and re-checks its state, so running it again only finishes what's left.
 */
export function leaveConversations(db: Firestore, clock: () => Date = () => new Date()) {
  return async (uid: string): Promise<void> => {
    const conversations = await db
      .collection('conversations')
      .where('participants', 'array-contains', uid)
      .get();
    for (const conversation of conversations.docs) {
      for (const offerId of Object.keys((conversation.get('open') as object | undefined) ?? {})) {
        await leaveOffer(db, conversation.id, offerId, uid, clock);
      }
    }
  };
}

async function leaveOffer(
  db: Firestore,
  conversationId: string,
  offerId: string,
  uid: string,
  clock: () => Date,
): Promise<void> {
  await db.runTransaction(async (tx) => {
    const read = await readDeal(tx, db, conversationId, offerId, uid);
    const { offer } = read;
    const now = Timestamp.fromDate(clock());
    const others = read.participants.filter((p) => p !== uid);

    if (offer.status === 'pending') {
      const status = offerMachine.transition('pending', 'invalidate');
      tx.update(read.offerRef, { status, updatedAt: now });
      keepOpen(tx, read.ref, offerId, { ...offer, status }, now);
      systemMessage(tx, read.ref, 'offer_invalidated', now, others, offerId);
      return;
    }

    if (!isOpenDeal(offer.deal)) return;
    const cancelled = offer.deal?.status === 'agreed';
    for (const listing of read.listings.values()) {
      if (listing.get('status') !== 'reserved') continue;
      const mine = listing.get('userId') === uid;
      if (!mine && !cancelled) continue;
      const released = listingMachine.transition('reserved', 'release');
      tx.update(listing.ref, {
        status: mine ? listingMachine.transition(released, 'remove') : released,
        updatedAt: now,
      });
    }
    if (cancelled) cancelDeal(tx, read, ACCOUNT_DELETED_REASON, now, others);
  });
}
