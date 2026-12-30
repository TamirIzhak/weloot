import { doc, getFirestore, onSnapshot } from '@react-native-firebase/firestore';
import { useEffect, useState } from 'react';

import { matchSchema } from '@weloot/shared';

import { useListingsByIds } from '@/features/home/homeData';
import type { Listing } from '@/features/listings/useListing';

const NONE: string[] = [];

/**
 * The viewer's game that another user wants, when the two have a perfect match (PRD W3): what to offer them. Null
 * while loading, without a match, or signed out.
 */
export function useSwapMatch(uid: string | undefined, other: string | undefined): Listing | null {
  const pair = uid && other && uid !== other ? `${uid}/items/${other}` : '';
  const [state, setState] = useState<{ pair: string; ids: string[] } | null>(null);

  useEffect(() => {
    if (pair === '') return;
    return onSnapshot(
      doc(getFirestore(), `matches/${pair}`),
      (snapshot) => {
        const parsed = matchSchema.safeParse(snapshot.data({ serverTimestamps: 'estimate' }));
        const ids = parsed.success && parsed.data.perfect ? parsed.data.myListingIds : NONE;
        setState({ pair, ids });
      },
      () => setState({ pair, ids: NONE }),
    );
  }, [pair]);

  const mine = useListingsByIds(pair !== '' && state?.pair === pair ? state.ids : NONE);
  return mine.status === 'ready' ? (mine.value[0] ?? null) : null;
}
