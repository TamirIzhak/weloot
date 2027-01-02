import { doc, getDoc, getFirestore } from '@react-native-firebase/firestore';
import { useEffect, useState } from 'react';

import { homeBoardsSchema, type HomeBoards } from '@weloot/shared';

/**
 * What came out lately and what's swapped and wanted most, as worked out last night: one read each time Home opens.
 * `null` until it's there; it's left out when it can't be read.
 */
export function useHomeBoards(version: number): HomeBoards | null {
  const [boards, setBoards] = useState<HomeBoards | null>(null);
  useEffect(() => {
    let cancelled = false;
    getDoc(doc(getFirestore(), 'config', 'home')).then(
      (snapshot) => {
        const parsed = homeBoardsSchema.safeParse(snapshot.data());
        if (!cancelled && parsed.success) setBoards(parsed.data);
      },
      () => undefined,
    );
    return () => {
      cancelled = true;
    };
  }, [version]);
  return boards;
}
