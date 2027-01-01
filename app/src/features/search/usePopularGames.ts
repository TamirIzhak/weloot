import { useEffect, useState } from 'react';

import { SEARCH_INDEXES } from '@weloot/shared';

import { searchClient } from './algolia';
import type { SearchArea } from './useListingSearch';

export type PopularGame = {
  title: string;
  count: number;
  /** Missing when none of the newest listings is of it. */
  igdbGameId?: number;
  coverImageId?: string;
};
export const POPULAR_GAMES_COUNT = 8;

const gameOf = (hits: Record<string, unknown>[] | undefined, title: string) => {
  const hit = hits?.find((listing) => listing.gameTitle === title);
  return {
    ...(typeof hit?.igdbGameId === 'number' ? { igdbGameId: hit.igdbGameId } : {}),
    ...(typeof hit?.coverImageId === 'string' ? { coverImageId: hit.coverImageId } : {}),
  };
};

/**
 * The games with the most active listings in the search area (PRD W4, empty query). Real counts from the index's
 * facets, never padded: with no listings yet it's an empty list. `null` while loading.
 */
export function usePopularGames(area: SearchArea | null): PopularGame[] | null {
  const key = JSON.stringify(area);
  const [result, setResult] = useState<{ key: string; games: PopularGame[] } | null>(null);

  useEffect(() => {
    const client = searchClient();
    if (!client) return;
    const request: SearchArea | null = JSON.parse(key);
    let cancelled = false;
    client
      .searchForHits<Record<string, unknown>>({
        requests: [
          {
            indexName: SEARCH_INDEXES.listings,
            query: '',
            // The counts have only names: the covers come from listings, in the same search.
            hitsPerPage: 100,
            attributesToRetrieve: ['gameTitle', 'igdbGameId', 'coverImageId'],
            facets: ['gameTitle'],
            maxValuesPerFacet: POPULAR_GAMES_COUNT,
            ...(request
              ? {
                  aroundLatLng: `${request.lat}, ${request.lng}`,
                  ...(request.radiusKm !== null ? { aroundRadius: request.radiusKm * 1000 } : {}),
                }
              : {}),
          },
        ],
      })
      .then(
        ({ results }) => {
          if (cancelled) return;
          const counts = results[0]?.facets?.gameTitle ?? {};
          const games = Object.entries(counts)
            .map(([title, count]) => ({ title, count, ...gameOf(results[0]?.hits, title) }))
            .sort((a, b) => b.count - a.count || a.title.localeCompare(b.title))
            .slice(0, POPULAR_GAMES_COUNT);
          setResult({ key, games });
        },
        // Popular games are a nice-to-have on the empty screen; on failure they're just not shown.
        () => {
          if (!cancelled) setResult({ key, games: [] });
        },
      );
    return () => {
      cancelled = true;
    };
  }, [key]);

  return result?.key === key ? result.games : null;
}
