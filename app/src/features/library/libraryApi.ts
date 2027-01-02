import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getFirestore,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
} from '@react-native-firebase/firestore';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';

import {
  gameSchema,
  libraryItemSchema,
  libraryKey,
  type LibraryItem,
  type PlatformKey,
} from '@weloot/shared';

import { useRequireAuth } from '@/features/auth/authGate';
import { useAddDraft } from '@/features/listings/addDraft';

// `library/{uid}/games/{libraryKey}` (#181): games the user has. Owner only: no one sees one until it's offered.

export type OwnedGame = LibraryItem & { id: string };
export type LibraryState =
  { status: 'loading' } | { status: 'ready'; games: OwnedGame[] } | { status: 'error' };

const games = (uid: string) => collection(getFirestore(), 'library', uid, 'games');

/** The user's library, newest first. */
export function useLibrary(uid: string): LibraryState {
  const [state, setState] = useState<{ uid: string; value: LibraryState } | null>(null);
  useEffect(
    () =>
      onSnapshot(
        query(games(uid), orderBy('createdAt', 'desc')),
        (snapshot) => {
          const list = snapshot.docs.flatMap((d) => {
            const parsed = libraryItemSchema.safeParse(d.data({ serverTimestamps: 'estimate' }));
            return parsed.success ? [{ ...parsed.data, id: d.id }] : [];
          });
          setState({ uid, value: { status: 'ready', games: list } });
        },
        () => setState({ uid, value: { status: 'error' } }),
      ),
    [uid],
  );
  return state?.uid === uid ? state.value : { status: 'loading' };
}

export type NewOwned = {
  igdbGameId: number;
  platform: PlatformKey;
  gameTitle: string;
  coverImageId?: string | undefined;
};

export function addOwned(uid: string, game: NewOwned): Promise<void> {
  return setDoc(doc(games(uid), libraryKey(game.igdbGameId, game.platform)), {
    igdbGameId: game.igdbGameId,
    platform: game.platform,
    gameTitle: game.gameTitle,
    ...(game.coverImageId ? { coverImageId: game.coverImageId } : {}),
    createdAt: serverTimestamp(),
  });
}

export function removeOwned(uid: string, id: string): Promise<void> {
  return deleteDoc(doc(games(uid), id));
}

/**
 * Asks how to list a game the user has. In the middle of an offer (Quick Add), the whole form, which goes back there.
 * `before` runs first, once they're signed in.
 */
export function useOfferOwned() {
  const router = useRouter();
  const requireAuth = useRequireAuth();
  return (game: NewOwned, before?: () => void) =>
    requireAuth('add', () => {
      before?.();
      const go = (platforms: PlatformKey[]) => {
        const { quick } = useAddDraft.getState();
        if (quick) useAddDraft.getState().startQuick();
        else useAddDraft.getState().reset();
        useAddDraft.getState().setIdentified(
          {
            igdbGameId: game.igdbGameId,
            title: game.gameTitle,
            ...(game.coverImageId ? { coverImageId: game.coverImageId } : {}),
            platforms,
          },
          game.platform,
          null,
        );
        router.push(quick ? '/add/details' : '/add/publish');
      };
      // Its other consoles only matter to one question on the form: it opens without them too.
      getDoc(doc(getFirestore(), 'games', String(game.igdbGameId))).then(
        (snapshot) => {
          const parsed = gameSchema.safeParse(snapshot.data());
          go(parsed.success ? parsed.data.platforms : [game.platform]);
        },
        () => go([game.platform]),
      );
    });
}
