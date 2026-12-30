import type { Firestore } from 'firebase-admin/firestore';
import { HttpsError, type CallableRequest } from 'firebase-functions/v2/https';

import {
  listingSchema,
  MAX_SWAP_PARTNERS,
  wantlistItemSchema,
  wantsListing,
  type SwapPartnersResult,
} from '@weloot/shared';

import { MAX_WANTERS_PER_GAME } from './wantedNearYou';

// "Can be swapped for my game" (PRD W4): people who want a game the caller lists for trade, and list something for
// trade themselves. Their listings are public; the answer says who, not which game or what else they want.

const MAX_GAMES = 10;

export async function handleSwapPartners(
  auth: CallableRequest['auth'],
  deps: { db: Firestore },
): Promise<SwapPartnersResult> {
  if (!auth) {
    throw new HttpsError('unauthenticated', 'Sign in first', { reason: 'signInRequired' });
  }
  const { db } = deps;
  const { uid } = auth;
  const activeOf = (owner: string) =>
    db.collection('listings').where('userId', '==', owner).where('status', '==', 'active').get();
  const [listings, settings] = await Promise.all([
    activeOf(uid),
    db.collection('users').doc(uid).collection('private').doc('settings').get(),
  ]);
  const blocked = new Set(
    ['blockedUserIds', 'blockedByUserIds'].flatMap((field) => {
      const value: unknown = settings.get(field);
      return Array.isArray(value) ? (value as string[]) : [];
    }),
  );
  const mine = listings.docs
    .flatMap((d) => {
      const parsed = listingSchema.safeParse(d.data());
      if (!parsed.success || !parsed.data.isForTrade) return [];
      return [{ ...parsed.data, id: d.id, ...parsed.data.location }];
    })
    .slice(0, MAX_GAMES);

  const wanters = new Set<string>();
  for (const igdbGameId of new Set(mine.map((l) => l.igdbGameId))) {
    const wants = await db
      .collectionGroup('items')
      .where('igdbGameId', '==', igdbGameId)
      .limit(MAX_WANTERS_PER_GAME)
      .get();
    for (const d of wants.docs) {
      const owner = d.ref.parent.parent;
      if (!owner || owner.parent.id !== 'wantlist') continue;
      if (owner.id === uid || blocked.has(owner.id)) continue;
      const want = wantlistItemSchema.safeParse(d.data());
      if (want.success && mine.some((l) => wantsListing(want.data, l))) wanters.add(owner.id);
    }
  }

  const userIds: string[] = [];
  for (const other of wanters) {
    if (userIds.length === MAX_SWAP_PARTNERS) break;
    const theirs = await activeOf(other);
    if (theirs.docs.some((d) => d.get('isForTrade') === true)) userIds.push(other);
  }
  return { userIds: userIds.sort() };
}
