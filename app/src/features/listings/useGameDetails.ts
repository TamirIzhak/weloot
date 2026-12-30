import { getApp } from '@react-native-firebase/app';
import { doc, getDoc, getFirestore } from '@react-native-firebase/firestore';
import { getFunctions, httpsCallable } from '@react-native-firebase/functions';
import { useEffect, useState } from 'react';

import {
  FIREBASE_REGION,
  GAME_DETAILS_MAX_AGE_MS,
  gameDetailsResultSchema,
  gameDetailsSchema,
  type GameDetailsInput,
  type GameDetailsResult,
} from '@weloot/shared';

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
  const [result, setResult] = useState<{ id: number; details: GameDetailsResult } | null>(null);
  useEffect(() => {
    let cancelled = false;
    loadGameDetails(igdbGameId).then(
      (details) => {
        if (!cancelled) setResult({ id: igdbGameId, details });
      },
      () => undefined,
    );
    return () => {
      cancelled = true;
    };
  }, [igdbGameId]);
  return result?.id === igdbGameId ? result.details : null;
}
