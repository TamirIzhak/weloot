import { bySimilarity, type ListingRecord, type SearchTaste } from '@weloot/shared';

import { useListingSearch, type SearchArea } from './useListingSearch';

/** Loaded at a time. Listed until there are none left. */
export const OTHER_LISTINGS_PAGE = 100;

export type OtherListings = {
  /** `null` while loading. */
  hits: ListingRecord[] | null;
  /** Loads more, when there are any. */
  loadMore?: () => void;
  loadingMore: boolean;
};

/**
 * What else is listed once a search has shown everything it found, so there's always more to scroll: nearest first,
 * from anywhere, similar ones ahead, without `shown`. It's the same request whatever was searched for, so a visit to
 * search adds about one to Algolia's monthly count, not one per search (docs/COSTS.md). Waits until `on`.
 */
export function useOtherListings({
  on,
  area,
  excludeUserIds,
  shown,
  taste,
}: {
  on: boolean;
  area: SearchArea | null;
  excludeUserIds: readonly string[];
  shown: readonly ListingRecord[];
  taste: SearchTaste;
}): OtherListings {
  const state = useListingSearch(
    on
      ? {
          query: '',
          filters: { excludeUserIds },
          area: area ? { lat: area.lat, lng: area.lng, radiusKm: null } : null,
          perPage: OTHER_LISTINGS_PAGE,
        }
      : null,
    0,
  );
  if (state.status === 'loading') return { hits: null, loadingMore: false };
  if (state.status !== 'ready') return { hits: [], loadingMore: false };
  const seen = new Set(shown.map((hit) => hit.objectID));
  return {
    hits: bySimilarity(state.hits, taste, OTHER_LISTINGS_PAGE).filter(
      (hit) => !seen.has(hit.objectID),
    ),
    ...(state.hasMore ? { loadMore: state.loadMore } : {}),
    loadingMore: state.loadingMore,
  };
}
