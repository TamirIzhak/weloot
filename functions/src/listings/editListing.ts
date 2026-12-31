import { FieldValue, type Firestore } from 'firebase-admin/firestore';
import { HttpsError, type CallableRequest } from 'firebase-functions/v2/https';

import { editListingInputSchema, type EditListingError } from '@weloot/shared';

import { requireTrader } from '../auth/requireTrader';
import { wishesOf } from './publishListing';

function fail(
  code: 'invalid-argument' | 'not-found' | 'permission-denied' | 'failed-precondition',
  reason: EditListingError,
): never {
  throw new HttpsError(code, `Listing edit failed: ${reason}`, { reason });
}

/**
 * The owner corrects a published listing (#278): condition, case, trade or sale, price, games wanted and notes. Not
 * while it's promised to someone, nor after it closed. Offers already made stay: each has its own terms.
 */
export async function handleEditListing(
  auth: CallableRequest['auth'],
  data: unknown,
  deps: { db: Firestore },
): Promise<{ ok: true }> {
  const uid = requireTrader(auth);
  const input = editListingInputSchema.safeParse(data);
  if (!input.success) fail('invalid-argument', 'invalidInput');
  const { listingId, changes } = input.data;
  const { db } = deps;
  const swapFor = changes.isForTrade ? await wishesOf(db, changes.swapFor) : [];

  const ref = db.collection('listings').doc(listingId);
  await db.runTransaction(async (tx) => {
    const listing = await tx.get(ref);
    if (!listing.exists) fail('not-found', 'notFound');
    if (listing.get('userId') !== uid) fail('permission-denied', 'notOwner');
    if (!['active', 'paused'].includes(listing.get('status') as string)) {
      fail('failed-precondition', 'notOpen');
    }
    tx.update(ref, {
      condition: changes.condition,
      hasCase: changes.hasCase,
      notes: changes.notes.trim(),
      isForTrade: changes.isForTrade,
      isForSale: changes.isForSale,
      askingPriceAgorot: changes.isForSale ? changes.askingPriceAgorot : FieldValue.delete(),
      swapFor,
      openToOffers: swapFor.length === 0 || changes.openToOffers,
      updatedAt: FieldValue.serverTimestamp(),
    });
  });
  return { ok: true };
}
