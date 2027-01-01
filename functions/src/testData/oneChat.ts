import { FieldValue, type Firestore, type Timestamp } from 'firebase-admin/firestore';

import type { OfferItem } from '@weloot/shared';

import { itemOf, talkedGame, type ListingData } from '../conversations/conversations';
import { openOfferOf, type Deal, type OfferData } from '../conversations/openOffers';

type OldDeal = Deal & {
  offerId?: string;
  itemsOwner?: string[];
  itemsOther?: string[];
  cashAgorot?: number;
  cashPayerId?: string;
};

/**
 * The `one-chat` job (#326), once after its release: chats from before it kept one offer and one deal on the
 * conversation. They move onto the offers, so those chats go on working as they are. Running it again changes nothing.
 */
export async function oneChat(db: Firestore) {
  const counts = { chats: 0, deals: 0, open: 0 };
  const conversations = await db.collection('conversations').get();
  for (const conversation of conversations.docs) {
    if (conversation.get('open')) continue;
    const batch = db.batch();
    const old = conversation.get('deal') as OldDeal | undefined;
    const ownerId = conversation.get('ownerId') as string;
    const otherId = conversation.get('otherId') as string;
    const open: Record<string, unknown> = {};
    const offers = new Map(
      (await conversation.ref.collection('offers').get()).docs.map((d) => [
        d.id,
        d.data() as OfferData,
      ]),
    );
    if (old) {
      const {
        offerId,
        itemsOwner = [],
        itemsOther = [],
        cashAgorot = 0,
        cashPayerId,
        ...deal
      } = old;
      const ref = offerId
        ? conversation.ref.collection('offers').doc(offerId)
        : conversation.ref.collection('offers').doc();
      let offer = offers.get(ref.id);
      if (!offer) {
        const listingIds = [...itemsOwner, ...itemsOther];
        const items: Record<string, OfferItem> = {};
        for (const id of listingIds) {
          const listing = await db.collection('listings').doc(id).get();
          if (!listing.exists) continue;
          items[id] = itemOf(listing.data() as ListingData);
        }
        offer = {
          fromUid: ownerId,
          toUid: otherId,
          itemsFrom: itemsOwner,
          itemsTo: itemsOther,
          listingIds,
          items,
          cashAgorot,
          ...(cashPayerId ? { cashPayerId } : {}),
          status: 'accepted',
          expiresAt: deal.agreedAt,
        };
        batch.set(ref, { ...offer, createdAt: deal.agreedAt, updatedAt: deal.agreedAt });
        batch.set(conversation.ref.collection('messages').doc(), {
          senderId: ownerId,
          type: 'offer',
          offerId: ref.id,
          createdAt: deal.agreedAt,
        });
      }
      offers.set(ref.id, { ...offer, deal });
      batch.update(ref, { deal });
      // What they got in it is found by its deal.
      for (const uid of [ownerId, otherId]) {
        const got = await db
          .collection('library')
          .doc(uid)
          .collection('games')
          .where('fromDeal', '==', conversation.id)
          .get();
        for (const game of got.docs) batch.update(game.ref, { fromDeal: ref.id });
      }
      counts.deals++;
    }
    for (const [id, offer] of offers) {
      const at = offer.deal?.completedAt ?? (conversation.get('updatedAt') as Timestamp);
      const entry = openOfferOf(offer, at);
      if (entry) {
        open[id] = entry;
        counts.open++;
      }
    }
    const listingId = conversation.get('listingId') as string | undefined;
    const listing = listingId ? await db.collection('listings').doc(listingId).get() : null;
    batch.update(conversation.ref, {
      ...(listingId && listing?.exists
        ? { game: talkedGame(listingId, itemOf(listing.data() as ListingData)) }
        : {}),
      about: listingId ? [listingId] : [],
      open,
      deal: FieldValue.delete(),
      currentOfferId: FieldValue.delete(),
      pendingOfferTo: FieldValue.delete(),
    });
    await batch.commit();
    counts.chats++;
  }
  return counts;
}
