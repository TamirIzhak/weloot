import { getDocs, collection, getFirestore } from '@react-native-firebase/firestore';

import { MAX_WANTLIST_ITEMS, wantKey, type SwapWish } from '@weloot/shared';

import { addWant } from '@/features/wantlist/wantlistApi';

/**
 * Games asked for in a swap (#173) belong in the stash too: that's what finds matches and alerts. Never blocks the
 * listing; one that's already there keeps its place.
 */
export function stashWishes(uid: string, wishes: readonly SwapWish[]): void {
  if (wishes.length === 0) return;
  void (async () => {
    const stash = await getDocs(collection(getFirestore(), 'wantlist', uid, 'items'));
    const keys = new Set(stash.docs.map((d) => d.id));
    const missing = wishes.filter((w) => !keys.has(wantKey(w.igdbGameId, w.platform)));
    await Promise.all(
      missing.slice(0, Math.max(0, MAX_WANTLIST_ITEMS - keys.size)).map((w) => addWant(uid, w)),
    );
  })().catch(() => undefined);
}
