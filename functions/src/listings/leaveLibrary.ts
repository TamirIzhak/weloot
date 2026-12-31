import type { Firestore, Timestamp } from 'firebase-admin/firestore';

import { libraryKey, type PlatformKey } from '@weloot/shared';

type Listing = {
  userId: string;
  igdbGameId: number;
  platform: PlatformKey;
  status: string;
  updatedAt?: Timestamp;
};

const GONE = ['traded', 'sold'];

/**
 * A game that was swapped or sold is no longer the user's: it leaves their library, so nothing suggests it again.
 * One put there after the listing closed is another copy and stays (also when this event arrives late).
 */
export async function leaveLibrary(
  db: Firestore,
  before: Partial<Listing> | undefined,
  after: Partial<Listing> | undefined,
): Promise<void> {
  const { userId, igdbGameId, platform, status, updatedAt } = after ?? {};
  if (!userId || !igdbGameId || !platform || !status) return;
  if (!GONE.includes(status) || before?.status === status) return;
  const game = db
    .collection('library')
    .doc(userId)
    .collection('games')
    .doc(libraryKey(igdbGameId, platform));
  await db.runTransaction(async (tx) => {
    const owned = await tx.get(game);
    if (!owned.exists) return;
    const added = owned.get('createdAt') as Timestamp | undefined;
    if (added && updatedAt && added.toMillis() > updatedAt.toMillis()) return;
    tx.delete(game);
  });
}
