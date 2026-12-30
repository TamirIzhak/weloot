import { getApp } from '@react-native-firebase/app';
import { getFunctions, httpsCallable } from '@react-native-firebase/functions';
import { useEffect, useState } from 'react';

import { FIREBASE_REGION, type SwapPartnersResult } from '@weloot/shared';

const NONE: string[] = [];

/**
 * People with games to trade who want one of the user's (the "Can be swapped for my game" filter). Asked when the
 * filters open (`enabled`), so searching alone never costs a call. Empty while loading and on failure.
 */
export function useSwapPartners(uid: string | undefined, enabled: boolean): string[] {
  const [state, setState] = useState<{ uid: string; userIds: string[] } | null>(null);

  useEffect(() => {
    if (!uid || !enabled) return;
    let cancelled = false;
    httpsCallable<undefined, SwapPartnersResult>(
      getFunctions(getApp(), FIREBASE_REGION),
      'swapPartners',
    )().then(
      ({ data }) => {
        if (!cancelled) setState({ uid, userIds: data.userIds });
      },
      () => undefined,
    );
    return () => {
      cancelled = true;
    };
  }, [uid, enabled]);

  return state && state.uid === uid ? state.userIds : NONE;
}
