import { useState } from 'react';

import type { ListingFilters, ListingRecord } from '@weloot/shared';

import { useBrowsingLocation } from '@/features/location/browsingLocation';
import type { ListingTileData } from '@/features/listings/grid/ListingTile';
import { listingToTile } from '@/features/listings/tileData';
import { toTile } from '@/features/search/searchFilters';
import { useListingSearch } from '@/features/search/useListingSearch';
import { useViewer } from '@/features/search/useViewer';
import { currentLanguage } from '@/i18n';

import { useListingsByIds, useMatches } from './homeData';

export type MatchFeed = 'perfect' | 'wanted';

/**
 * Home's categories, in display order: listings that match `filters`, nearest first, from anywhere in Israel. Facts
 * about real listings only (PRD §1.2): "hot" or "trending" needs real demand data first.
 */
export const CATEGORIES = {
  ps5: { platforms: ['ps5'] },
  rpg: { genres: ['rpg'] },
  switch2: { platforms: ['switch2'] },
  switch: { platforms: ['switch'] },
  bargains: { maxPriceAgorot: 100_00 },
  adventure: { genres: ['adventure'] },
  xboxSeries: { platforms: ['xbox_series'] },
  shooter: { genres: ['shooter'] },
  sport: { genres: ['sport'] },
  racing: { genres: ['racing'] },
  sealed: { conditions: ['new_sealed'] },
  ps4: { platforms: ['ps4'] },
  xboxOne: { platforms: ['xbox_one'] },
} as const satisfies Record<string, ListingFilters>;
export type Category = keyof typeof CATEGORIES;
export const CATEGORY_KINDS = Object.keys(CATEGORIES) as Category[];

export type FeedKind = MatchFeed | 'new' | Category;
export const FEED_KINDS: readonly FeedKind[] = ['perfect', 'wanted', 'new', ...CATEGORY_KINDS];
/** Titles of the feeds that search (Home rows and their "See all"). */
export const FEED_TITLE_KEYS: Record<FeedKind, string> = {
  perfect: 'home.perfect.title',
  wanted: 'home.wanted.title',
  new: 'home.new.title',
  ps5: 'home.categories.ps5',
  rpg: 'genres.rpg',
  adventure: 'genres.adventure',
  shooter: 'genres.shooter',
  sport: 'genres.sport',
  racing: 'genres.racing',
  switch2: 'home.categories.switch2',
  switch: 'home.categories.switch',
  bargains: 'home.categories.bargains',
  xboxSeries: 'home.categories.xboxSeries',
  sealed: 'home.categories.sealed',
  ps4: 'home.categories.ps4',
  xboxOne: 'home.categories.xboxOne',
};

/** How far back "New near you" looks. */
export const NEW_LISTING_DAYS = 14;
const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Listings from the user's matches (#21), best match first: `perfect` = mutual matches (their first matching
 * listing each), `wanted` = what one-way matches have for the user (mutual ones are already under Perfect).
 * Keeps to the viewer's search radius once they chose a location. A perfect match says which of the viewer's games
 * the other person wants. `null` while loading.
 */
export function useMatchFeed(kind: MatchFeed, max: number): ListingTileData[] | null {
  const viewer = useViewer();
  const browsing = useBrowsingLocation((s) => s.location);
  const matches = useMatches(viewer.uid);
  const relevant =
    matches.status === 'ready'
      ? matches.value.filter((m) => (kind === 'perfect') === m.perfect)
      : [];
  // Some may turn out too far: load a few more than are shown.
  const ids = [
    ...new Set(
      relevant.flatMap((m) =>
        kind === 'perfect' ? m.theirListingIds.slice(0, 1) : m.theirListingIds,
      ),
    ),
  ].slice(0, max * 2);
  // What to give back, by the listing it's for.
  const mineFor = new Map(
    kind === 'perfect'
      ? relevant.map((m) => [m.theirListingIds[0] ?? '', m.myListingIds[0] ?? ''])
      : [],
  );
  const listings = useListingsByIds(ids);
  const mine = useListingsByIds([...new Set([...mineFor.values()].filter(Boolean))]);
  if (matches.status === 'loading' || listings.status === 'loading') return null;
  if (matches.status === 'error' || listings.status === 'error') return [];
  const language = currentLanguage();
  const titles = new Map(mine.status === 'ready' ? mine.value.map((l) => [l.id, l.gameTitle]) : []);
  return listings.value
    .map((l) => {
      const wantsYours = titles.get(mineFor.get(l.id) ?? '');
      return { ...listingToTile(l, browsing, language), ...(wantsYours ? { wantsYours } : {}) };
    })
    .filter((tile) => tile.distanceKm === undefined || tile.distanceKm <= viewer.radiusKm)
    .slice(0, max);
}

/**
 * "New near you": active listings from the last two weeks around the browsing location (anywhere without one),
 * real photos and recency first within a distance band; never the user's own or blocked users'.
 */
export function useNewNearYou() {
  const viewer = useViewer();
  const browsing = useBrowsingLocation((s) => s.location);
  // Fixed per mount (to the day), so the query key stays stable while the screen is open.
  const [since] = useState(() => (Math.floor(Date.now() / DAY_MS) - NEW_LISTING_DAYS) * DAY_MS);
  const search = useListingSearch({
    query: '',
    filters: { listedAfterMs: since, excludeUserIds: [...viewer.excludedUserIds].sort() },
    area: browsing ? { lat: browsing.lat, lng: browsing.lng, radiusKm: viewer.radiusKm } : null,
  });
  return { search, pending: viewer.pending, browsing };
}

function useExcluded() {
  const viewer = useViewer();
  return { excludeUserIds: [...viewer.excludedUserIds].sort(), pending: viewer.pending };
}

/** One category in full, nearest first ("See all"). */
export function useCategoryFeed(category: Category) {
  const { excludeUserIds, pending } = useExcluded();
  const browsing = useBrowsingLocation((s) => s.location);
  const search = useListingSearch({
    query: '',
    filters: { ...CATEGORIES[category], excludeUserIds },
    area: browsing ? { lat: browsing.lat, lng: browsing.lng, radiusKm: null } : null,
  });
  return { search, pending, browsing };
}

/** Listings loaded to fill all of Home's categories. */
export const CATEGORY_POOL = 100;
/** Keeps Home light: the first categories with enough listings. */
export const MAX_CATEGORY_ROWS = 6;
/** Fewer listings than this don't make a row. */
export const MIN_CATEGORY_LISTINGS = 2;

/** Whether a listing is in a category: the same rules as `listingFilters` for the filters used above. */
export function inCategory(hit: ListingRecord, category: Category): boolean {
  const { platforms, genres, maxPriceAgorot, conditions }: ListingFilters = CATEGORIES[category];
  if (platforms && !platforms.includes(hit.platform)) return false;
  if (genres && !genres.some((genre) => hit.genres.includes(genre))) return false;
  if (conditions && !conditions.includes(hit.condition)) return false;
  if (maxPriceAgorot === undefined) return true;
  return hit.isForSale && (hit.askingPriceAgorot ?? Infinity) <= maxPriceAgorot;
}

/**
 * Home's category rows from **one** search, split on the phone: a search per row would use up Algolia's monthly
 * allowance ten times as fast (docs/COSTS.md). `null` while loading; a failed search shows no rows.
 */
export function useCategoryRows(max: number) {
  const { excludeUserIds, pending } = useExcluded();
  const browsing = useBrowsingLocation((s) => s.location);
  const search = useListingSearch({
    query: '',
    filters: { excludeUserIds },
    area: browsing ? { lat: browsing.lat, lng: browsing.lng, radiusKm: null } : null,
    perPage: CATEGORY_POOL,
  });
  if (pending || search.status === 'loading') return null;
  if (search.status !== 'ready') return [];
  const language = currentLanguage();
  return CATEGORY_KINDS.flatMap((category) => {
    const hits = search.hits.filter((hit) => inCategory(hit, category));
    if (hits.length < MIN_CATEGORY_LISTINGS) return [];
    return [{ category, items: hits.slice(0, max).map((hit) => toTile(hit, browsing, language)) }];
  }).slice(0, MAX_CATEGORY_ROWS);
}
