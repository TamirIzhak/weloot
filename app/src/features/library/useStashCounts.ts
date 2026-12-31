import { libraryKey } from '@weloot/shared';

import { isLive } from '@/features/listings/MyListing';
import { useMyListings } from '@/features/listings/myListings';
import { useWantlist } from '@/features/wantlist/wantlistApi';

import type { StashList } from './AddGamesScreen';
import { useLibrary } from './libraryApi';

/** How many games are on each list; `null` until it's known. A listed game counts once. */
export function useStashCounts(uid: string): Record<StashList, number | null> {
  const wants = useWantlist(uid);
  const library = useLibrary(uid);
  const mine = useMyListings(uid);
  return {
    wantlist: wants.status === 'ready' ? wants.items.length : null,
    library:
      library.status === 'ready' && mine.status === 'ready'
        ? new Set(
            library.games
              .map((game) => game.id)
              .concat(
                mine.listings.filter(isLive).map((l) => libraryKey(l.igdbGameId, l.platform)),
              ),
          ).size
        : null,
  };
}
