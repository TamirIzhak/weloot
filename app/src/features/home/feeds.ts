import { useState } from 'react';

import {
  dealt,
  distanceKm,
  GENRE_KEYS,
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
import { useListingSearch } from '@/features/search/useListingSearch';
import { useViewer } from '@/features/search/useViewer';
import { currentLanguage } from '@/i18n';

import { useListingsByIds, useMatches } from './homeData';

export type MatchFeed = 'perfect' | 'wanted';

/**
 * Lists Home opens: listings that match the filters, nearest first, from anywhere in Israel. Facts
 * about real listings only (PRD §1.2): "hot" or "trending" needs real demand data first.
 */
export const CATEGORIES = {
  near: {},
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
  platformer: { genres: ['platformer'] },
  fighting: { genres: ['fighting'] },
  strategy: { genres: ['strategy'] },
  simulator: { genres: ['simulator'] },
  puzzle: { genres: ['puzzle'] },
  party: { genres: ['party'] },
  indie: { genres: ['indie'] },
  sealed: { conditions: ['new_sealed'] },
  ps4: { platforms: ['ps4'] },
  xboxOne: { platforms: ['xbox_one'] },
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
  ps5: 'home.categories.ps5',
  rpg: 'genres.rpg',
  adventure: 'genres.adventure',
  shooter: 'genres.shooter',
  sport: 'genres.sport',
  racing: 'genres.racing',
  platformer: 'genres.platformer',
  fighting: 'genres.fighting',
  strategy: 'genres.strategy',
  simulator: 'genres.simulator',
  puzzle: 'genres.puzzle',
  party: 'genres.party',
  indie: 'genres.indie',
  switch2: 'home.categories.switch2',
  switch: 'home.categories.switch',
  bargains: 'home.categories.bargains',
  xboxSeries: 'home.categories.xboxSeries',
  sealed: 'home.categories.sealed',
  ps4: 'home.categories.ps4',
  xboxOne: 'home.categories.xboxOne',
};

/** What's listed within this many days leads Home's first row. */
export const NEW_LISTING_DAYS = 14;
const DAY_MS = 24 * 60 * 60 * 1000;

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

/**
 * New around: active listings from the last two weeks around the browsing location (anywhere without one),
 * real photos and recency first within a distance band; never the user's own or blocked users'.
 */
function useNewNearYou() {
  const viewer = useViewer();
  const browsing = useBrowsingLocation((s) => s.location);
  // Fixed per mount (to the day), so the query key stays stable while the screen is open.
  const [since] = useState(() => (Math.floor(Date.now() / DAY_MS) - NEW_LISTING_DAYS) * DAY_MS);
  const search = useListingSearch({
    query: '',
    filters: {
      listedAfterMs: since,
      excludeUserIds: [...viewer.excludedUserIds].sort(),
    },
    area: browsing ? { lat: browsing.lat, lng: browsing.lng, radiusKm: viewer.radiusKm } : null,
  });
  return { search, pending: viewer.pending, browsing, since, radiusKm: viewer.radiusKm };
}

function useExcluded() {
  const viewer = useViewer();
  return { excludeUserIds: [...viewer.excludedUserIds].sort(), pending: viewer.pending };
}

/** One category in full, nearest first ("See all"). */
export function useCategoryFeed(category: Category, platform?: PlatformKey) {
  const { excludeUserIds, pending } = useExcluded();
  const browsing = useBrowsingLocation((s) => s.location);
  const search = useListingSearch({
    query: '',
    filters: {
      ...CATEGORIES[category],
      ...(platform ? { playableOn: [platform] } : {}),
      excludeUserIds,
    },
    area: browsing ? { lat: browsing.lat, lng: browsing.lng, radiusKm: null } : null,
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
/** Cards in a row Home scrolls sideways; "See all" has the rest. */
export const SHELF_SIZE = 10;
/** Bargains listed on Home. */
export const BARGAINS_SHOWN = 3;
const BARGAIN_AGOROT = CATEGORIES.bargains.maxPriceAgorot;

/**
 * What Home shows from the listings around: games near the user (new ones first, then the nearest, however old or
 * far), bargains that aren't among them, and which genres there are. The first row is never empty while anyone lists
 * anything: a console nobody lists for shows the others' games (`others`; owner, 2027-01-01). From **two**
 * searches however many rows and consoles there are, split on the phone: a search per row or per tap on a console
 * would use up Algolia's monthly allowance many times as fast (docs/COSTS.md). Only a console with few
 * games among the nearest `HOME_POOL` gets a search of its own. A game shows once: `shown` are already higher up, and
 * more copies of it are counted on its card. After a pull `deal` picks others. `around` is `null` while loading, and
 * with `retry` when it failed.
 */
export function useHomeListings(
  platform: PlatformKey | null,
  shown: ReadonlySet<string>,
  deal: Deal | null,
) {
  const { excludeUserIds, pending } = useExcluded();
  const fresh = useNewNearYou();
  const { browsing, since, radiusKm } = fresh;
  const pool = useListingSearch({
    query: '',
    filters: { excludeUserIds },
    area: browsing ? { lat: browsing.lat, lng: browsing.lng, radiusKm: null } : null,
    perPage: HOME_POOL,
  });
  const fits = (hit: ListingRecord) =>
    platform === null || hit.platform === platform || (hit.playsOn ?? []).includes(platform);
  const rare =
    platform !== null &&
    pool.status === 'ready' &&
    pool.hasMore &&
    pool.hits.filter(fits).length < SHELF_SIZE;
  const own = useListingSearch(
    rare
      ? {
          query: '',
          filters: { playableOn: [platform], excludeUserIds },
          area: browsing ? { lat: browsing.lat, lng: browsing.lng, radiusKm: null } : null,
        }
      : null,
  );
  const newest = fresh.search.status === 'ready' ? fresh.search.hits : [];
  const nearest = pool.status === 'ready' ? pool.hits : [];
  const nearestFitting =
    rare && own.status === 'ready' ? own.hits.filter(fits) : nearest.filter(fits);
  const loaded = uniqueHits([...newest, ...nearest, ...nearestFitting]);
  const source = {
    retry: undefined as (() => void) | undefined,
    reload: () => Promise.all([fresh.search.reload(), pool.reload()]),
    /** All that could be shown. */
    known: loaded.map((hit) => hit.objectID),
    /** `tiles` and the other copies of their games. */
    copiesOf: (tiles: readonly ListingTileData[]) => {
      const games = new Set(tiles.map(gameKey));
      return loaded.filter((hit) => games.has(gameKey(hit))).map((hit) => hit.objectID);
    },
  };
  const searches = [fresh.search, pool];
  const waiting =
    pending ||
    searches.some((search) => search.status === 'loading') ||
    (rare && own.status === 'loading' && nearestFitting.length === 0);
  if (waiting) return { around: null, ...source };
  if (loaded.length === 0 && searches.some((search) => search.status === 'error')) {
    const retry = () =>
      searches.forEach((search) => (search.status === 'error' ? search.retry() : undefined));
    return { ...source, around: null, retry };
  }

  const language = currentLanguage();
  const fitting = uniqueHits([...newest.filter(fits), ...nearestFitting]);
  const others = platform !== null && fitting.length === 0 && loaded.length > 0;
  const near = (hit: ListingRecord) => !browsing || distanceKm(browsing, hit._geoloc) <= radiusKm;
  const isNew = (hit: ListingRecord) => hit.createdAtMs > since && near(hit);
  const fromFresh = new Set(newest.map((hit) => hit.objectID));
  /** New ones nearby, then the rest nearby, then further away. */
  const turn = (hit: ListingRecord) =>
    fromFresh.has(hit.objectID) || isNew(hit) ? 0 : near(hit) ? 1 : 2;
  const around = others ? loaded : fitting;
  const row = [0, 1, 2].flatMap((n) => around.filter((hit) => turn(hit) === n));
  const used = new Set(shown);
  // Copies of the same game for the same console share one card: the nearest, with how many there are.
  const games = new Set<string>();
  const copies = new Map<string, Set<string>>();
  for (const hit of around) {
    const key = gameKey(hit);
    copies.set(key, (copies.get(key) ?? new Set()).add(hit.objectID));
  }
  const take = (
    hits: readonly ListingRecord[],
    max: number,
    group?: (hit: ListingRecord) => number,
  ) => {
    const taken: ListingTileData[] = [];
    for (const hit of dealt(hits, deal, (h) => h.objectID, group ? { group } : {})) {
      if (taken.length === max) break;
      const key = gameKey(hit);
      if (used.has(hit.objectID) || games.has(key)) continue;
      games.add(key);
      const count = copies.get(key)?.size ?? 1;
      taken.push({ ...toTile(hit, browsing, language), ...(count > 1 ? { copies: count } : {}) });
    }
    return taken;
  };
  const isBargain = (hit: ListingRecord) =>
    hit.isForSale && (hit.askingPriceAgorot ?? Infinity) <= BARGAIN_AGOROT;
  // The row of games chooses first, cheap ones too, so that it's there for every console (owner, 2027-01-01).
  const nearby = take(row, SHELF_SIZE, turn);
  return {
    around: {
      near: nearby,
      others,
      bargains: others ? [] : take(around.filter(isBargain), BARGAINS_SHOWN),
      genres: others
        ? []
        : GENRE_KEYS.filter((genre) => around.some((hit) => hit.genres.includes(genre))),
    },
    ...source,
  };
}

function uniqueHits(hits: readonly ListingRecord[]): ListingRecord[] {
  return [...new Map(hits.map((hit) => [hit.objectID, hit])).values()];
}
