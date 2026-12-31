import { doc, getDoc, getFirestore } from '@react-native-firebase/firestore';
import { useEffect } from 'react';
import { create } from 'zustand';

/** Covers read since the app opened, so each game is read once: null has none. */
const useKnownCovers = create<{ covers: Readonly<Record<number, string | null>> }>(() => ({
  covers: {},
}));

async function readCover(igdbGameId: number): Promise<[number, string | null] | null> {
  try {
    const snapshot = await getDoc(doc(getFirestore(), 'games', String(igdbGameId)));
    const cover: unknown = snapshot.data()?.coverImageId;
    return [igdbGameId, typeof cover === 'string' ? cover : null];
  } catch {
    // Offline: asked again the next time the screen opens.
    return null;
  }
}

/** The covers of these games by ID, from the catalog. A game not read yet, or without one, has none. */
export function useCovers(igdbGameIds: number[]): Readonly<Record<number, string | null>> {
  const covers = useKnownCovers((state) => state.covers);
  const ids = [...new Set(igdbGameIds)].sort((a, b) => a - b).join(',');
  useEffect(() => {
    const { covers: read } = useKnownCovers.getState();
    const missing = ids
      .split(',')
      .filter(Boolean)
      .map(Number)
      .filter((id) => read[id] === undefined);
    if (missing.length === 0) return;
    void Promise.all(missing.map(readCover)).then((found) => {
      const now = Object.fromEntries(found.filter((entry) => entry !== null));
      useKnownCovers.setState((state) => ({ covers: { ...state.covers, ...now } }));
    });
  }, [ids]);
  return covers;
}
