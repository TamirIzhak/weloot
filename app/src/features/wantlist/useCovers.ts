import { doc, getDoc, getFirestore } from '@react-native-firebase/firestore';
import { useEffect, useState } from 'react';

/** Covers read since the app opened, so each game is read once: null has none. */
const known = new Map<number, string | null>();

async function readCover(igdbGameId: number): Promise<void> {
  try {
    const cover: unknown = (await getDoc(doc(getFirestore(), 'games', String(igdbGameId)))).data()
      ?.coverImageId;
    known.set(igdbGameId, typeof cover === 'string' ? cover : null);
  } catch {
    // Offline: asked again the next time the screen opens.
  }
}

/** The covers of these games, from the catalog. A game that isn't there yet, or has none, is missing. */
export function useCovers(igdbGameIds: number[]): (igdbGameId: number) => string | undefined {
  const [, setRead] = useState(0);
  const ids = [...new Set(igdbGameIds)].sort((a, b) => a - b).join(',');
  useEffect(() => {
    let left = false;
    const missing = ids
      .split(',')
      .filter(Boolean)
      .map(Number)
      .filter((id) => !known.has(id));
    if (missing.length === 0) return;
    void Promise.all(missing.map(readCover)).then(() => {
      if (!left) setRead((n) => n + 1);
    });
    return () => {
      left = true;
    };
  }, [ids]);
  return (igdbGameId) => known.get(igdbGameId) ?? undefined;
}
