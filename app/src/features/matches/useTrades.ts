import {
  collection,
  getFirestore,
  limit,
  onSnapshot,
  orderBy,
  query,
  where,
} from '@react-native-firebase/firestore';
import { useEffect, useState } from 'react';

import { matchSchema } from '@weloot/shared';

import { useListingsByIds, type Loadable, type Match } from '@/features/home/homeData';
import { listingToTile } from '@/features/listings/tileData';
import { useBrowsingLocation } from '@/features/location/browsingLocation';
import { useMyConversations } from '@/features/offers/offersApi';
import { toTile } from '@/features/search/searchFilters';
import { useListingSearch } from '@/features/search/useListingSearch';
import { useViewer } from '@/features/search/useViewer';
import { currentLanguage } from '@/i18n';

import { swapIsOpen, useSwapChoices } from './openSwaps';
import { arrangeTrades, type Trade } from './trades';

// What one opening may read, however big the collections are: these many people, and these many games of each side.
const PEOPLE = 50;
const MINE = 60;
const WANTED = 60;
/** One search for what everyone of them lists. */
const LISTED = 100;

/** The people who want a game of mine that's open to trade, best first. */
function useSwapMatches(uid: string): Loadable<Match[]> {
  const [state, setState] = useState<{ uid: string; value: Loadable<Match[]> } | null>(null);
  useEffect(
    () =>
      onSnapshot(
        query(
          collection(getFirestore(), 'matches', uid, 'items'),
          where('swap', '==', true),
          orderBy('score', 'desc'),
          limit(PEOPLE),
        ),
        (snapshot) => {
          const value = snapshot.docs.flatMap((d) => {
            const parsed = matchSchema.safeParse(d.data({ serverTimestamps: 'estimate' }));
            return parsed.success ? [{ ...parsed.data, otherUserId: d.id }] : [];
          });
          setState({ uid, value: { status: 'ready', value } });
        },
        () => setState({ uid, value: { status: 'error' } }),
      ),
    [uid],
  );
  return state?.uid === uid ? state.value : { status: 'loading' };
}

const unique = (ids: readonly string[], max: number) => [...new Set(ids)].slice(0, max);

/**
 * My games someone wants, each with what they have for it, and `firsts`: the perfect matches Home tells about, as
 * swap keys. `null` while loading.
 */
export function useTrades(
  uid: string,
):
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ready'; trades: Trade[]; firsts: string[] } {
  const viewer = useViewer();
  const browsing = useBrowsingLocation((s) => s.location);
  const offered = useSwapChoices((s) => s.offered);
  const chats = useMyConversations(uid);
  const found = useSwapMatches(uid);
  const matches =
    found.status === 'ready'
      ? found.value.filter((match) => !viewer.excludedUserIds.includes(match.otherUserId))
      : [];
  const perfect = matches.filter((match) => match.perfect);
  const mine = useListingsByIds(
    unique(
      matches.flatMap((match) => match.myListingIds),
      MINE,
    ),
  );
  const wanted = useListingsByIds(
    unique(
      perfect.flatMap((match) => match.theirListingIds),
      WANTED,
    ),
  );
  const people = matches.map((match) => match.otherUserId).sort();
  const listed = useListingSearch(
    people.length > 0
      ? {
          query: '',
          filters: { swapWithUserIds: people },
          area: browsing
            ? { lat: browsing.lat, lng: browsing.lng, radiusKm: viewer.radiusKm }
            : null,
          perPage: LISTED,
        }
      : null,
  );
  if (found.status === 'error') return { status: 'error' };
  if (
    viewer.pending ||
    chats === null ||
    [found.status, mine.status, wanted.status].includes('loading') ||
    (people.length > 0 && listed.status === 'loading')
  )
    return { status: 'loading' };
  const language = currentLanguage();
  const trades = arrangeTrades({
    matches,
    mine: mine.status === 'ready' ? mine.value.filter((listing) => listing.isForTrade) : [],
    theirs: [
      ...(wanted.status === 'ready' ? wanted.value : []).map((listing) => ({
        ...listingToTile(listing, browsing, language),
        ownerId: listing.userId,
      })),
      // Without the search, the perfect matches are still there.
      ...(listed.status === 'ready' ? listed.hits : []).map((hit) => ({
        ...toTile(hit, browsing, language),
        ownerId: hit.userId,
      })),
    ],
    radiusKm: viewer.radiusKm,
    isOpen: swapIsOpen(chats, offered),
  });
  const firsts = perfect.map((match) => `${match.theirListingIds[0]}:${match.myListingIds[0]}`);
  return { status: 'ready', trades, firsts };
}
