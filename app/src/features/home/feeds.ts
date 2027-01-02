import { useState } from 'react';

import {
  dealt,
  distanceKm,
  sortListings,
  type Deal,
  type ListingFilters,
  type ListingRecord,
  type PlatformKey,
} from '@weloot/shared';

import { useBrowsingLocation } from '@/features/location/browsingLocation';
import type { ListingTileData } from '@/features/listings/grid/ListingTile';
import type { Listing } from '@/features/listings/useListing';
import { listingToTile } from '@/features/listings/tileData';
import { toTile } from '@/features/search/searchFilters';
import { distanceBand, useListingSearch } from '@/features/search/useListingSearch';
import { useViewer } from '@/features/search/useViewer';
import { currentLanguage } from '@/i18n';

import { useListingsByIds, useMatches } from './homeData';

export type MatchFeed = 'perfect' | 'wanted';

/**
 * Lists Home opens: listings that match the filters, nearest first, from anywhere in Israel but `near`. Facts
 * about real listings only (PRD §1.2): "hot" or "trending" needs real demand data first.
 */
export const CATEGORIES = {
  near: {},
  games: {},
  bargains: { maxPriceAgorot: 100_00 },
} as const satisfies Record<string, ListingFilters>;
export type Category = keyof typeof CATEGORIES;
export const CATEGORY_KINDS = Object.keys(CATEGORIES) as Category[];

export type FeedKind = MatchFeed | Category;
export const FEED_KINDS: readonly FeedKind[] = ['perfect', 'wanted', ...CATEGORY_KINDS];
/** Titles of the feeds that search (Home rows and their "See all"). */
export const FEED_TITLE_KEYS: Record<FeedKind, string> = {
  perfect: 'home.perfect.title',
  wanted: 'home.wanted.title',
  near: 'home.near.title',
  games: 'home.near.titleAnywhere',
  bargains: 'home.categories.bargains',
};

/** "Near you" is at most this far, and less for who chose less in Settings (owner, 2027-01-01). */
export const NEAR_KM = 25;
/** `mine`: the viewer's listing that the owner of a perfect match wants; `ownerId`: that owner. */
export type MatchTile = ListingTileData & { ownerId: string; mine?: Listing };

/**
 * Listings from the user's matches (#21), best match first: `perfect` = mutual matches (their first matching
 * listing each), `wanted` = what one-way matches have for the user (mutual ones are already under Perfect).
 * Keeps to the viewer's search radius once they chose a location. A perfect match says which of the viewer's games
 * the other person wants. `null` while loading; a new `version` reads the listings again.
 */
export function useMatchFeed(kind: MatchFeed, max: number, version = 0): MatchTile[] | null {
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
  const listings = useListingsByIds(ids, version);
  const mine = useListingsByIds([...new Set([...mineFor.values()].filter(Boolean))]);
  if (matches.status === 'loading' || listings.status === 'loading') return null;
  if (matches.status === 'error' || listings.status === 'error') return [];
  const language = currentLanguage();
  const given = new Map(mine.status === 'ready' ? mine.value.map((l) => [l.id, l]) : []);
  return listings.value
    .map((l) => {
      const yours = given.get(mineFor.get(l.id) ?? '');
      return {
        ...listingToTile(l, browsing, language),
        ownerId: l.userId,
        ...(yours ? { wantsYours: yours.gameTitle, mine: yours } : {}),
      };
    })
    .filter((tile) => tile.distanceKm === undefined || tile.distanceKm <= viewer.radiusKm)
    .slice(0, max);
}

function useExcluded() {
  const viewer = useViewer();
  return {
    excludeUserIds: [...viewer.excludedUserIds].sort(),
    pending: viewer.pending,
    nearKm: Math.min(NEAR_KM, viewer.radiusKm),
  };
}

/** One category in full, nearest first ("See all"). */
export function useCategoryFeed(category: Category, platform?: PlatformKey) {
  const { excludeUserIds, pending, nearKm } = useExcluded();
  const browsing = useBrowsingLocation((s) => s.location);
  const search = useListingSearch({
    query: '',
    filters: {
      ...CATEGORIES[category],
      ...(platform ? { playableOn: [platform] } : {}),
      excludeUserIds,
    },
    area: browsing
      ? { lat: browsing.lat, lng: browsing.lng, radiusKm: category === 'near' ? nearKm : null }
      : null,
  });
  return { search, pending, browsing };
}

const gameKey = (hit: { igdbGameId: number; platform: PlatformKey }) =>
  `${hit.igdbGameId}_${hit.platform}`;

/**
 * Every copy of one game, nearest first, from anywhere: for one console (a grouped card on Home), with those of an
 * older one that play on it (`withOlder`), or for any console.
 */
export function useCopies(
  igdbGameId: number,
  platform: PlatformKey | undefined,
  withOlder: boolean,
) {
  const { excludeUserIds, pending } = useExcluded();
  const browsing = useBrowsingLocation((s) => s.location);
  const search = useListingSearch({
    query: '',
    filters: {
      ...(platform ? { [withOlder ? 'playableOn' : 'platforms']: [platform] } : {}),
      gameIds: [igdbGameId],
      excludeUserIds,
    },
    area: browsing ? { lat: browsing.lat, lng: browsing.lng, radiusKm: null } : null,
  });
  return { search, pending, browsing };
}

/** Listings loaded to fill Home. */
export const HOME_POOL = 100;
/** Matches looked at for Home. */
export const SHELF_SIZE = 10;
/** In the picture of what's new: a big one and four small. */
export const FRESH_SHOWN = 5;
/** On the wall of bargains, in full rows of three. */
export const BARGAINS_SHOWN = 9;

/** When yesterday began, here. */
const yesterday = () => {
  const day = new Date();
  day.setHours(0, 0, 0, 0);
  day.setDate(day.getDate() - 1);
  return day.getTime();
};

/**
 * What Home shows from the listings of all of Israel (owner, 2027-01-01): what was listed last, a wall of bargains, near
 * ones first, and everything else. From **two** searches, however much is shown: a search per part would use up
 * Algolia's monthly allowance several times as fast (docs/COSTS.md). Each game shows once: `first` lead what's new
 * (found for the viewer), `shown` are elsewhere on the page, and more copies of a game are counted on its picture. After
 * a pull `deal` picks others. `around` is `null` while loading, and with `retry` when it failed.
 */
export function useHomeListings(
  first: readonly ListingTileData[],
  shown: ReadonlySet<string>,
  deal: Deal | null,
) {
  const { excludeUserIds, pending, nearKm } = useExcluded();
  const browsing = useBrowsingLocation((s) => s.location);
  // Fixed while the page is open, so what's new doesn't change under the user's finger.
  const [since] = useState(yesterday);
  const newest = useListingSearch({
    query: '',
    filters: { excludeUserIds },
    area: null,
    perPage: HOME_POOL,
  });
  const cheap = useListingSearch({
    query: '',
    filters: { ...CATEGORIES.bargains, excludeUserIds },
    area: browsing ? { lat: browsing.lat, lng: browsing.lng, radiusKm: null } : null,
  });
  const all = newest.status === 'ready' ? sortListings(newest.hits, 'new') : [];
  const bargains = cheap.status === 'ready' ? cheap.hits : [];
  const loaded = uniqueHits([...all, ...bargains]);
  const source = {
    retry: undefined as (() => void) | undefined,
    reload: () => Promise.all([newest.reload(), cheap.reload()]),
    /** All that could be shown. */
    known: loaded.map((hit) => hit.objectID),
    /** `tiles` and the other copies of their games. */
    copiesOf: (tiles: readonly ListingTileData[]) => {
      const games = new Set(tiles.map(gameKey));
      return loaded.filter((hit) => games.has(gameKey(hit))).map((hit) => hit.objectID);
    },
  };
  const searches = [newest, cheap];
  if (pending || searches.some((search) => search.status === 'loading'))
    return { around: null, ...source };
  if (loaded.length === 0 && searches.some((search) => search.status === 'error')) {
    const retry = () =>
      searches.forEach((search) => (search.status === 'error' ? search.retry() : undefined));
    return { ...source, around: null, retry };
  }

  const language = currentLanguage();
  const copies = new Map<string, number>();
  for (const hit of loaded) copies.set(gameKey(hit), (copies.get(gameKey(hit)) ?? 0) + 1);
  const used = new Set([...shown, ...first.map((tile) => tile.id)]);
  const games = new Set(first.map(gameKey));
  const tile = (hit: ListingRecord): ListingTileData => {
    const count = copies.get(gameKey(hit)) ?? 1;
    return { ...toTile(hit, browsing, language), ...(count > 1 ? { copies: count } : {}) };
  };
  const take = (
    hits: readonly ListingRecord[],
    max: number,
    group?: (hit: ListingRecord) => number,
  ) => {
    const taken: ListingRecord[] = [];
    for (const hit of dealt(hits, deal, (h) => h.objectID, group ? { group } : {})) {
      if (taken.length === max) break;
      if (used.has(hit.objectID) || games.has(gameKey(hit))) continue;
      games.add(gameKey(hit));
      taken.push(hit);
    }
    return taken;
  };
  const isNew = (hit: ListingRecord) => hit.createdAtMs >= since;
  const fresh = take(all, FRESH_SHOWN - first.length);
  // Pulled or not, nearer bargains come before farther ones.
  const wall = take(
    bargains,
    BARGAINS_SHOWN,
    distanceBand(browsing && { ...browsing, radiusKm: null }),
  );
  const rest = take(loaded, Infinity);
  const full = wall.length - (wall.length % 3);
  const near = (hit: ListingRecord) =>
    browsing !== null && distanceKm(browsing, hit._geoloc) <= nearKm;
  const pictured = oncePerGame(loaded.filter((hit) => hit.coverImageId));
  return {
    around: {
      fresh: [...first, ...fresh.map(tile)],
      newIds: fresh.filter(isNew).map((hit) => hit.objectID),
      /** All of them are from today or yesterday. */
      allNew: fresh.length > 0 && fresh.every(isNew),
      bargains: sortListings(wall.slice(0, full), 'price').map(tile),
      more: [...wall.slice(full), ...rest].map(tile),
      /** For the stage and the picker: real games, with a picture. */
      near: pictured.filter(near).map(tile),
      pictured: pictured.map(tile),
    },
    ...source,
  };
}

function oncePerGame(hits: readonly ListingRecord[]): ListingRecord[] {
  return [...new Map([...hits].reverse().map((hit) => [hit.igdbGameId, hit])).values()].reverse();
}

function uniqueHits(hits: readonly ListingRecord[]): ListingRecord[] {
  return [...new Map(hits.map((hit) => [hit.objectID, hit])).values()];
}
