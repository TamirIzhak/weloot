import { doc, getFirestore, onSnapshot } from '@react-native-firebase/firestore';
import { useEffect, useState } from 'react';

import { matchSchema } from '@weloot/shared';

import { useListingsByIds } from '@/features/home/homeData';
import type { Listing } from '@/features/listings/useListing';

const NONE: string[] = [];

/**
 * The viewer's game that another user wants, when the two have a perfect match (PRD W3): what to offer them. With
 * `listingId`, only when that listing is part of it: the same person may list other games the viewer doesn't want. Null
 * while loading, without a match, or signed out.
 */
export function useSwapMatch(
  uid: string | undefined,
  other: string | undefined,
  listingId?: string,
): Listing | null {
  return useSwapMatchState(uid, other, listingId).mine;
}

/** The same, and whether it's still loading. */
export function useSwapMatchState(
  uid: string | undefined,
  other: string | undefined,
  listingId?: string,
): { loading: boolean; mine: Listing | null } {
  const pair = uid && other && uid !== other ? `${uid}/items/${other}` : '';
  const [state, setState] = useState<{ pair: string; mine: string[]; theirs: string[] } | null>(
    null,
  );

  useEffect(() => {
    if (pair === '') return;
    return onSnapshot(
      doc(getFirestore(), `matches/${pair}`),
      (snapshot) => {
        const parsed = matchSchema.safeParse(snapshot.data({ serverTimestamps: 'estimate' }));
        const match = parsed.success && parsed.data.perfect ? parsed.data : null;
        setState({
          pair,
          mine: match?.myListingIds ?? NONE,
          theirs: match?.theirListingIds ?? NONE,
        });
      },
      () => setState({ pair, mine: NONE, theirs: NONE }),
    );
  }, [pair]);

  const fits =
    pair !== '' &&
    state?.pair === pair &&
    (listingId === undefined || state.theirs.includes(listingId));
  const mine = useListingsByIds(fits ? state.mine : NONE);
  return {
    loading: pair !== '' && (state?.pair !== pair || mine.status === 'loading'),
    mine: mine.status === 'ready' ? (mine.value[0] ?? null) : null,
  };
}
