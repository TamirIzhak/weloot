import {
  FieldValue,
  Timestamp,
  type DocumentReference,
  type Firestore,
} from 'firebase-admin/firestore';

import { dealMachine, listingMachine, offerMachine } from '@weloot/shared';

import { readDeal, systemMessage } from './deals';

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
 * Every conversation is its own transaction and re-checks its state, so running it again only finishes what's left.
 */
export function leaveConversations(db: Firestore, clock: () => Date = () => new Date()) {
  return async (uid: string): Promise<void> => {
    const conversations = await db
      .collection('conversations')
      .where('participants', 'array-contains', uid)
      .get();
    for (const conversation of conversations.docs) {
      await leaveConversation(db, conversation.id, uid, clock);
    }
  };
}

async function leaveConversation(
  db: Firestore,
  conversationId: string,
  uid: string,
  clock: () => Date,
): Promise<void> {
  await db.runTransaction(async (tx) => {
    const read = await readDeal(tx, db, conversationId, uid);
    const { deal, participants, currentOfferId } = read.conversation;
    const offerRef: DocumentReference | null = currentOfferId
      ? read.ref.collection('offers').doc(currentOfferId)
      : null;
    const offer = offerRef ? await tx.get(offerRef) : null;

    const now = Timestamp.fromDate(clock());
    const others = participants.filter((p) => p !== uid);

    if (offerRef && offer?.get('status') === 'pending') {
      tx.update(offerRef, {
        status: offerMachine.transition('pending', 'invalidate'),
        updatedAt: now,
      });
      tx.update(read.ref, { pendingOfferTo: FieldValue.delete() });
      systemMessage(tx, read.ref, 'offer_invalidated', now, others, offerRef.id);
    }

    if (deal?.status !== 'agreed' && deal?.status !== 'awaiting_confirmation') return;
    const cancelled = deal.status === 'agreed';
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
    if (cancelled) {
      tx.update(read.ref, {
        'deal.status': dealMachine.transition(deal.status, 'cancel'),
        'deal.cancelReason': ACCOUNT_DELETED_REASON,
        updatedAt: now,
      });
      systemMessage(tx, read.ref, 'deal_cancelled', now, others);
    }
  });
}
