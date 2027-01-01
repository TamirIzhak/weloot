import { getApp } from '@react-native-firebase/app';
import { doc, getDoc, getFirestore } from '@react-native-firebase/firestore';
import { getFunctions, httpsCallable } from '@react-native-firebase/functions';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect } from 'react';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import {
  FIREBASE_REGION,
  GAME_DETAILS_MAX_AGE_MS,
  gameDetailsResultSchema,
  gameDetailsSchema,
  type GameDetailsInput,
  type GameDetailsResult,
} from '@weloot/shared';

type Kept = { id: number; at: number; details: GameDetailsResult };

/** Games looked at last: enough for the ones people come back to. */
const KEPT = 200;
/** Descriptions hardly change, but a game without one may get it. */
const KEPT_FOR_MS = 30 * 24 * 60 * 60 * 1000;

/** What's known about games on this phone, so a game opened again shows at once and reads nothing. */
export const useKeptDetails = create<{ kept: readonly Kept[] }>()(
  persist(() => ({ kept: [] as readonly Kept[] }), {
    name: 'weloot.gameDetails',
    storage: createJSONStorage(() => AsyncStorage),
  }),
);

const keep = (entry: Kept) =>
  useKeptDetails.setState(({ kept }) => ({
    kept: [...kept.filter(({ id }) => id !== entry.id), entry].slice(-KEPT),
  }));

/** The saved copy when there's a fresh one; otherwise the server loads it from IGDB and saves it for everyone. */
async function loadGameDetails(igdbGameId: number): Promise<GameDetailsResult> {
  const snapshot = await getDoc(doc(getFirestore(), 'gameDetails', String(igdbGameId)));
  const saved = gameDetailsSchema.safeParse(snapshot.data());
  if (saved.success && Date.now() - saved.data.loadedAt.toMillis() < GAME_DETAILS_MAX_AGE_MS) {
    return saved.data;
  }
  const call = httpsCallable<GameDetailsInput, unknown>(
    getFunctions(getApp(), FIREBASE_REGION),
    'gameDetails',
  );
  return gameDetailsResultSchema.parse((await call({ igdbGameId })).data);
}

/** Age rating and description of a game (#128). Null while loading, and when they can't be loaded: extras only. */
export function useGameDetails(igdbGameId: number): GameDetailsResult | null {
  const known = useKeptDetails((s) => s.kept.find(({ id }) => id === igdbGameId));
  useEffect(() => {
    const now = Date.now();
    const saved = useKeptDetails.getState().kept.find(({ id }) => id === igdbGameId);
    if (saved && now - saved.at < KEPT_FOR_MS) return;
    loadGameDetails(igdbGameId).then(
      // Dates and the like stay behind: only what's shown is kept.
      ({ ageRating, summary }) =>
        keep({
          id: igdbGameId,
          at: now,
          details: { ...(ageRating ? { ageRating } : {}), ...(summary ? { summary } : {}) },
        }),
      () => undefined,
    );
  }, [igdbGameId]);
  return known?.details ?? null;
}
