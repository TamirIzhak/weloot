import {
  bySimilarity,
  dealt,
  type Deal,
  type ListingRecord,
  type SearchTaste,
} from '@weloot/shared';

import { distanceBand, useListingSearch, type SearchArea } from './useListingSearch';

/** Loaded at a time. Listed until there are none left. */
export const OTHER_LISTINGS_PAGE = 100;

export type OtherListings = {
  /** `null` while loading. */
  hits: ListingRecord[] | null;
  /** Loads more, when there are any. */
  loadMore?: () => void;
  loadingMore: boolean;
  /** Asks again for what's new. */
  reload: () => Promise<void>;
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
  deal,
}: {
  on: boolean;
  area: SearchArea | null;
  excludeUserIds: readonly string[];
  shown: readonly ListingRecord[];
  taste: SearchTaste;
  /** The order after a pull; similar and nearer ones stay ahead. */
  deal: Deal | null;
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
  const { reload } = state;
  if (state.status === 'loading') return { hits: null, loadingMore: false, reload };
  if (state.status !== 'ready') return { hits: [], loadingMore: false, reload };
  const seen = new Set(shown.map((hit) => hit.objectID));
  const order = dealt(state.hits, deal, (hit) => hit.objectID, {
    page: OTHER_LISTINGS_PAGE,
    group: distanceBand(area),
  });
  return {
    hits: bySimilarity(order, taste, OTHER_LISTINGS_PAGE).filter((hit) => !seen.has(hit.objectID)),
    ...(state.hasMore ? { loadMore: state.loadMore } : {}),
    loadingMore: state.loadingMore,
    reload,
  };
}
