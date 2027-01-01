import {
  collection,
  doc,
  getDoc,
  getFirestore,
  limit,
  onSnapshot,
  orderBy,
  query,
} from '@react-native-firebase/firestore';
import { useEffect, useState } from 'react';

import { listingSchema, matchSchema, type MatchDoc } from '@weloot/shared';

import type { Listing } from '@/features/listings/useListing';
import { setPerfect } from '@/features/matches/perfect';

export type Match = MatchDoc & { otherUserId: string };
export type Loadable<T> =
  { status: 'loading' } | { status: 'ready'; value: T } | { status: 'error' };

/** Matches computed for this user (#21), best first. */
export const MATCHES_SHOWN = 50;

/** `matches/{uid}/items`: who has games I want (and whether it's mutual), best first. */
export function useMatches(uid: string | undefined): Loadable<Match[]> {
  const [state, setState] = useState<{ uid: string; value: Loadable<Match[]> } | null>(null);

  useEffect(() => {
    if (!uid) {
      setPerfect([]);
      return;
    }
    return onSnapshot(
      query(
        collection(getFirestore(), 'matches', uid, 'items'),
        orderBy('score', 'desc'),
        limit(MATCHES_SHOWN),
      ),
      (snapshot) => {
        const matches = snapshot.docs.flatMap((d) => {
          const parsed = matchSchema.safeParse(d.data({ serverTimestamps: 'estimate' }));
          return parsed.success ? [{ ...parsed.data, otherUserId: d.id }] : [];
        });
        setPerfect(matches.flatMap((m) => (m.perfect ? m.theirListingIds : [])));
        setState({ uid, value: { status: 'ready', value: matches } });
      },
      () => setState({ uid, value: { status: 'error' } }),
    );
  }, [uid]);

  if (!uid) return { status: 'ready', value: [] };
  return state?.uid === uid ? state.value : { status: 'loading' };
}

/**
 * Listings by ID, in the given order, active only: one a match points to may have been paused a moment ago (it
 * can't be read then, or isn't active), and is just left out. A new `version` reads them again (a price may have
 * changed); what's there stays meanwhile.
 */
export function useListingsByIds(ids: readonly string[], version = 0): Loadable<Listing[]> {
  const key = ids.join(',');
  const [state, setState] = useState<{ key: string; value: Loadable<Listing[]> } | null>(null);

  useEffect(() => {
    if (key === '') return;
    let cancelled = false;
    void Promise.all(
      key.split(',').map(async (id) => {
        try {
          const snapshot = await getDoc(doc(getFirestore(), 'listings', id));
          const parsed = listingSchema.safeParse(snapshot.data());
          return parsed.success && parsed.data.status === 'active' ? { ...parsed.data, id } : null;
        } catch {
          return null;
        }
      }),
    ).then((listings) => {
      if (!cancelled) {
        setState({
          key,
          value: { status: 'ready', value: listings.filter((l): l is Listing => l !== null) },
        });
      }
    });
    return () => {
      cancelled = true;
    };
  }, [key, version]);

  if (key === '') return { status: 'ready', value: [] };
  return state?.key === key ? state.value : { status: 'loading' };
}
