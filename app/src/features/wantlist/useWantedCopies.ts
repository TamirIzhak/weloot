import { useState } from 'react';

import type { ListingRecord } from '@weloot/shared';

import { useBrowsingLocation } from '@/features/location/browsingLocation';
import { SORTED_RESULTS, useListingSearch } from '@/features/search/useListingSearch';
import { useViewer } from '@/features/search/useViewer';

import type { Want } from './wantlistApi';

/** Copies of a wanted game that are listed now. */
export type WantedCopies = {
  count: number;
  /** The cheapest one for sale; none when they're only for swap. */
  cheapestAgorot: number | null;
  nearestId: string;
};

const answers = (want: Want, hit: ListingRecord) =>
  want.igdbGameId === hit.igdbGameId &&
  (want.platform === undefined ||
    want.platform === hit.platform ||
    (!want.exactConsole && (hit.playsOn ?? []).includes(want.platform)));

/**
 * What's listed of each wanted game within the user's distance (anywhere without a location), by the wish's id; a
 * wish nobody answers isn't there. One search for the whole list (docs/COSTS.md). `null` until it's known.
 */
export function useWantedCopies(wants: readonly Want[]) {
  const viewer = useViewer();
  const location = useBrowsingLocation((s) => s.location);
  // Taking a game off the list doesn't search again; a new one does.
  const [asked, setAsked] = useState<number[]>([]);
  if (wants.some((want) => !asked.includes(want.igdbGameId)))
    setAsked([...new Set(wants.map((want) => want.igdbGameId))]);
  const search = useListingSearch(
    asked.length === 0 || viewer.pending
      ? null
      : {
          query: '',
          filters: { gameIds: asked, excludeUserIds: [...viewer.excludedUserIds].sort() },
          area: location
            ? { lat: location.lat, lng: location.lng, radiusKm: viewer.radiusKm }
            : null,
          perPage: SORTED_RESULTS,
        },
  );
  const near = location !== null;
  if (search.status !== 'ready') return { near, copies: null };
  const copies = new Map<string, WantedCopies>();
  for (const want of wants) {
    const found = search.hits.filter((hit) => answers(want, hit));
    const [nearest] = found;
    if (!nearest) continue;
    const prices = found.flatMap((hit) =>
      hit.isForSale && hit.askingPriceAgorot !== undefined ? [hit.askingPriceAgorot] : [],
    );
    copies.set(want.id, {
      count: found.length,
      cheapestAgorot: prices.length > 0 ? Math.min(...prices) : null,
      nearestId: nearest.objectID,
    });
  }
  return { near, copies };
}
