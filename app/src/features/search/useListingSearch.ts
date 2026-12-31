import { getAnalytics, logEvent } from '@react-native-firebase/analytics';
import { useCallback, useEffect, useRef, useState } from 'react';

import {
  distanceKm,
  listingFilters,
  listingRecordSchema,
  SEARCH_INDEXES,
  sortListings,
  titlesContaining,
  type ListingFilters,
  type ListingRecord,
  type ListingSort,
} from '@weloot/shared';

import { isSearchConfigured, searchClient } from './algolia';

/** Where results are measured from and how far they may be (area-level browsing location, PRD W1/W4). */
export type SearchArea = { lat: number; lng: number; radiusKm: number | null };

export type ListingSearchParams = {
  query: string;
  filters: ListingFilters;
  area: SearchArea | null;
  /** Results per page, when not `LISTINGS_PER_PAGE`. */
  perPage?: number;
  /** Nearest first unless set. */
  sort?: ListingSort;
};

export type ListingSearchState =
  | { status: 'notConfigured' }
  | { status: 'loading' }
  | { status: 'error'; retry: () => void }
  | {
      status: 'ready';
      hits: ListingRecord[];
      /** All matches, across pages. */
      total: number;
      hasMore: boolean;
      loadingMore: boolean;
      loadMore: () => void;
    };

/** `reload` asks for the first page again and keeps the old one meanwhile, also when that fails. */
export type ListingSearch = ListingSearchState & { reload: () => Promise<void> };

/** Asking again for something new, at most this often: Algolia's free plan counts each time (docs/COSTS.md). */
export const RELOAD_EVERY_MS = 60_000;

/** Wait this long after the last keystroke or filter change before searching. */
export const LISTING_SEARCH_DELAY_MS = 250;
/** The same while choosing filters: several quick choices make one search (the free plan counts them). */
export const FILTER_COUNT_DELAY_MS = 600;
export const LISTINGS_PER_PAGE = 30;
/**
 * Newest and cheapest are sorted on the device, so all results come at once (still one search). The most Algolia
 * returns: past that, the nearest 1,000 are sorted.
 */
export const SORTED_RESULTS = 1000;
/**
 * Results within this distance count as equally near, so photos and recency decide their order (Algolia otherwise
 * ranks strictly by meters first).
 */
const DISTANCE_BAND_METERS = 3000;

/** Which band a listing is in: 0 is the nearest. Shuffling within one keeps "nearest first" true. */
export function distanceBand(area: SearchArea | null) {
  return ({ _geoloc }: ListingRecord) =>
    area ? Math.floor((distanceKm(area, _geoloc) * 1000) / DISTANCE_BAND_METERS) : 0;
}

/** Shorter text is inside too many titles. */
const INSIDE_WORDS_MIN = 3;
/** The most different titles Algolia lists, and the most a filter gets. */
const LISTED_TITLES = 1000;
const MATCHED_TITLES = 50;

type Pages = { key: string; hits: ListingRecord[]; total: number; nbPages: number; page: number };

/** A page of listings. */
async function fetchPage(params: ListingSearchParams, page: number) {
  const client = searchClient();
  if (!client) throw new Error('search not configured');
  const { area, sort = 'near' } = params;
  const query = params.query.trim();
  const within = (filters: ListingFilters) => {
    const value = listingFilters(filters);
    return {
      ...(value ? { filters: value } : {}),
      ...(area
        ? {
            aroundLatLng: `${area.lat}, ${area.lng}`,
            aroundPrecision: DISTANCE_BAND_METERS,
            ...(area.radiusKm !== null ? { aroundRadius: area.radiusKm * 1000 } : {}),
          }
        : {}),
    };
  };
  const search = async (text: string, filters: ListingFilters) => {
    const { results } = await client.searchForHits<Record<string, unknown>>({
      requests: [
        {
          indexName: SEARCH_INDEXES.listings,
          query: text,
          page,
          hitsPerPage: sort === 'near' ? (params.perPage ?? LISTINGS_PER_PAGE) : SORTED_RESULTS,
          ...within(filters),
        },
      ],
    });
    return results[0];
  };

  let result = await search(query, params.filters);
  // Algolia matches words from their start. With no match, look inside the listed titles ("rio" in "Mario").
  if (result?.nbHits === 0 && query.length >= INSIDE_WORDS_MIN) {
    const { results } = await client.searchForHits<Record<string, unknown>>({
      requests: [
        {
          indexName: SEARCH_INDEXES.listings,
          query: '',
          hitsPerPage: 0,
          facets: ['gameTitle'],
          maxValuesPerFacet: LISTED_TITLES,
          ...within(params.filters),
        },
      ],
    });
    const titles = titlesContaining(Object.keys(results[0]?.facets?.gameTitle ?? {}), query);
    if (titles.length > 0) {
      result = await search('', { ...params.filters, titles: titles.slice(0, MATCHED_TITLES) });
    }
  }
  const hits = (result?.hits ?? []).flatMap((hit) => {
    const parsed = listingRecordSchema.safeParse(hit);
    return parsed.success ? [parsed.data] : [];
  });
  return {
    hits: sortListings(hits, sort),
    total: result?.nbHits ?? hits.length,
    nbPages: result?.nbPages ?? 1,
  };
}

/** Counts a search the user looked at (not every change made while choosing filters). */
export function logSearch(params: ListingSearchParams, total: number) {
  try {
    const analytics = getAnalytics();
    // No search text: queries can contain anything (PRD §11, no PII in events).
    const event = {
      has_query: params.query.trim() !== '',
      filtered: listingFilters(params.filters) !== '',
      results: total,
    };
    logEvent(analytics, 'search_performed', event);
    if (total === 0) logEvent(analytics, 'search_no_results', event);
  } catch {
    // Analytics never breaks search.
  }
}

/**
 * Listing search over the Algolia `listings` index (PRD W4): only active listings, filtered and limited to a
 * distance around the browsing location. Debounced; pages load with `loadMore`. Hits that don't match the record
 * shape are dropped. Without `params` it waits.
 */
export function useListingSearch(
  params: ListingSearchParams | null,
  delayMs = LISTING_SEARCH_DELAY_MS,
): ListingSearch {
  const key = params ? JSON.stringify(params) : '';
  const [pages, setPages] = useState<Pages | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  /** The page in `pages`. */
  const loaded = useRef('');
  /** When its first page was asked for. */
  const askedAt = useRef(0);
  // `attempt` re-runs a failed page: "Try again", or the end of the list reached again.
  const [wanted, setWanted] = useState({ key: '', page: 0, attempt: 0 });
  const page = wanted.key === key ? wanted.page : 0;
  const attempt = wanted.key === key ? wanted.attempt : 0;

  const latest = useRef(key);
  useEffect(() => {
    latest.current = key;
  }, [key]);
  const reload = useCallback(async () => {
    if (!isSearchConfigured() || key === '') return;
    if (Date.now() - askedAt.current < RELOAD_EVERY_MS) return;
    try {
      // The client answers a search it has seen from memory.
      await searchClient()?.clearCache();
      const result = await fetchPage(JSON.parse(key) as ListingSearchParams, 0);
      if (latest.current !== key) return;
      askedAt.current = Date.now();
      loaded.current = `${key}#0#0`;
      setFailed(null);
      setWanted({ key, page: 0, attempt: 0 });
      setPages({ key, page: 0, total: result.total, nbPages: result.nbPages, hits: result.hits });
    } catch {
      // What's on screen stays.
    }
  }, [key]);

  useEffect(() => {
    if (!isSearchConfigured() || key === '') return;
    // Only the wait changed (the filter screen closed), and the answer is already here.
    const wantedPage = `${key}#${page}#${attempt}`;
    if (loaded.current === wantedPage) return;
    const request: ListingSearchParams = JSON.parse(key);
    let cancelled = false;
    // Only the first page waits for typing to settle; "load more" is fetched at once.
    const timer = setTimeout(
      () => {
        fetchPage(request, page).then(
          (result) => {
            if (cancelled) return;
            loaded.current = wantedPage;
            if (page === 0) askedAt.current = Date.now();
            setPages((current) => ({
              key,
              page,
              total: result.total,
              nbPages: result.nbPages,
              hits:
                page === 0 || current?.key !== key
                  ? result.hits
                  : [
                      ...current.hits,
                      // A listing added meanwhile can shift pages; never show one twice.
                      ...result.hits.filter(
                        (h) => !current.hits.some((c) => c.objectID === h.objectID),
                      ),
                    ],
            }));
          },
          () => {
            if (!cancelled) setFailed(`${key}#${page}`);
          },
        );
      },
      page === 0 ? delayMs : 0,
    );
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [key, page, attempt, delayMs]);

  if (!isSearchConfigured()) return { status: 'notConfigured', reload };
  if (!params) return { status: 'loading', reload };
  const current = pages?.key === key ? pages : null;
  if (!current || current.page < page) {
    if (failed === `${key}#${page}`) {
      // A failed "load more" keeps what's shown; a failed first page is an error.
      const retry = () => {
        setFailed(null);
        setWanted({ key, page, attempt: attempt + 1 });
      };
      if (!current) return { status: 'error', retry, reload };
      return { ...readyState(current, false, retry), reload };
    }
    if (!current) return { status: 'loading', reload };
  }
  const loadingMore = current.page < page;
  return {
    ...readyState(current, loadingMore, () => {
      if (!loadingMore && current.page + 1 < current.nbPages) {
        setWanted({ key, page: current.page + 1, attempt: 0 });
      }
    }),
    reload,
  };
}

function readyState(pages: Pages, loadingMore: boolean, loadMore: () => void): ListingSearchState {
  return {
    status: 'ready',
    hits: pages.hits,
    total: pages.total,
    hasMore: pages.page + 1 < pages.nbPages,
    loadingMore,
    loadMore,
  };
}
