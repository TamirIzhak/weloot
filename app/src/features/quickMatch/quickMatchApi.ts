import { getAnalytics, logEvent } from '@react-native-firebase/analytics';
import { getApp } from '@react-native-firebase/app';
import {
  arrayRemove,
  arrayUnion,
  doc,
  getFirestore,
  onSnapshot,
  setDoc,
} from '@react-native-firebase/firestore';
import { getFunctions, httpsCallable } from '@react-native-firebase/functions';
import { useEffect, useState } from 'react';

import {
  FIREBASE_REGION,
  quickMatchStateSchema,
  type PlatformKey,
  type QuickMatchInput,
  type QuickMatchResult,
  type QuickMatchState,
  type QuickMatchSwapsInput,
  type QuickMatchSwapsResult,
} from '@weloot/shared';

// Quick Match (#181). `quickMatch/{uid}` holds the consoles and the games that are not for the user; the server picks
// the games and finds the swaps.

const stateOf = (uid: string) => doc(getFirestore(), 'quickMatch', uid);

/** The user's consoles and hidden games. `null` while loading; an unreadable one asks again. */
export function useQuickMatchState(uid: string): QuickMatchState | null {
  const [state, setState] = useState<{ uid: string; value: QuickMatchState } | null>(null);
  useEffect(() => {
    const none: QuickMatchState = { platforms: [], hidden: [] };
    return onSnapshot(
      stateOf(uid),
      (snapshot) => {
        const parsed = quickMatchStateSchema.safeParse(snapshot.data() ?? {});
        setState({ uid, value: parsed.success ? parsed.data : none });
      },
      () => setState({ uid, value: none }),
    );
  }, [uid]);
  return state?.uid === uid ? state.value : null;
}

export const saveConsoles = (uid: string, platforms: PlatformKey[]): Promise<void> =>
  setDoc(stateOf(uid), { platforms }, { merge: true });

export const hideGame = (uid: string, igdbGameId: number): Promise<void> =>
  setDoc(stateOf(uid), { hidden: arrayUnion(igdbGameId) }, { merge: true });

export const unhideGame = (uid: string, igdbGameId: number): Promise<void> =>
  setDoc(stateOf(uid), { hidden: arrayRemove(igdbGameId) }, { merge: true });

const call = <I, O>(name: string, input: I): Promise<O> =>
  httpsCallable<I, O>(getFunctions(getApp(), FIREBASE_REGION), name)(input).then((r) => r.data);

export const loadGames = (input: QuickMatchInput) =>
  call<QuickMatchInput, QuickMatchResult>('quickMatchGames', input);
export const loadSwaps = (input: QuickMatchSwapsInput) =>
  call<QuickMatchSwapsInput, QuickMatchSwapsResult>('quickMatchSwaps', input);

export function track(event: string, params: Record<string, string | number>) {
  try {
    logEvent(getAnalytics(), event, params);
  } catch {
    // Analytics never blocks an answer.
  }
}
