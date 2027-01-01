import type { Firestore } from 'firebase-admin/firestore';
import { HttpsError, type CallableRequest } from 'firebase-functions/v2/https';

import {
  distanceKm,
  wantedNearYouInputSchema,
  wantsListing,
  wantlistItemSchema,
  type PlatformKey,
  type WantedNearYouResult,
} from '@weloot/shared';

import { listingsOf, placesOf } from './lists';

// "Wanted near you" (PRD W3, Home): for each game the caller has listed, how many people near the browsing location
// want it. Want lists are private and users have no stored location, so this runs server-side and returns counts
// only, never who. A wanter counts as near when one of their saved addresses or active listings is in the radius.

/** Wanters looked at per game, so a very popular game can't make one call unbounded. */
export const MAX_WANTERS_PER_GAME = 200;
const MAX_GAMES = 10;
/**
 * Smallest radius counted, and wanters' places are snapped to the ~1 km area grid first: probing with tiny circles
 * around different points can't pin down where a wanter lives.
 */
export const MIN_WANTED_RADIUS_KM = 5;

export async function handleWantedNearYou(
  auth: CallableRequest['auth'],
  data: unknown,
  deps: { db: Firestore },
): Promise<WantedNearYouResult> {
  if (!auth) {
    throw new HttpsError('unauthenticated', 'Sign in first', { reason: 'signInRequired' });
  }
  const input = wantedNearYouInputSchema.safeParse(data);
  if (!input.success) {
    throw new HttpsError('invalid-argument', 'Invalid input', { reason: 'invalidInput' });
  }
  const { db } = deps;
  const here = { lat: input.data.lat, lng: input.data.lng };
  const uid = auth.uid;
  const radiusKm = Math.max(MIN_WANTED_RADIUS_KM, input.data.radiusKm);

  const [mine, settings] = await Promise.all([
    listingsOf(db, uid),
    db.collection('users').doc(uid).collection('private').doc('settings').get(),
  ]);
  const blockedValue: unknown = settings.get('blockedUserIds');
  const blocked = new Set(Array.isArray(blockedValue) ? (blockedValue as string[]) : []);

  // One entry per game and console the caller has listed.
  const games = new Map<
    string,
    {
      igdbGameId: number;
      gameTitle: string;
      platform: PlatformKey;
      alsoXboxOne?: boolean | undefined;
    }
  >();
  for (const { igdbGameId, gameTitle = '', platform, alsoXboxOne } of mine) {
    games.set(`${igdbGameId}_${platform}`, { igdbGameId, gameTitle, platform, alsoXboxOne });
  }

  const nearCache = new Map<string, Promise<boolean>>();
  const isNear = (other: string) => {
    let near = nearCache.get(other);
    if (!near) {
      near = placesOf(db, other).then((points) =>
        points.some((p) => distanceKm(here, p) <= radiusKm),
      );
      nearCache.set(other, near);
    }
    return near;
  };

  const results: WantedNearYouResult['games'] = [];
  for (const game of [...games.values()].slice(0, MAX_GAMES)) {
    const wants = await db
      .collectionGroup('items')
      .where('igdbGameId', '==', game.igdbGameId)
      .limit(MAX_WANTERS_PER_GAME)
      .get();
    const wanters = new Set<string>();
    for (const d of wants.docs) {
      const owner = d.ref.parent.parent;
      if (!owner || owner.parent.id !== 'wantlist') continue;
      if (owner.id === uid || blocked.has(owner.id)) continue;
      const parsed = wantlistItemSchema.safeParse(d.data());
      if (!parsed.success) continue;
      // The same game isn't "wanted" for a copy that doesn't play on their console.
      if (!wantsListing(parsed.data, game)) continue;
      wanters.add(owner.id);
    }
    let count = 0;
    for (const other of wanters) if (await isNear(other)) count++;
    const { igdbGameId, gameTitle, platform } = game;
    if (count > 0) results.push({ igdbGameId, gameTitle, platform, count });
  }
  results.sort((a, b) => b.count - a.count || a.gameTitle.localeCompare(b.gameTitle));
  return { games: results };
}
