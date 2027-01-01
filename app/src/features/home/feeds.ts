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

/** How far back "New near you" looks. */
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
 * "New near you": active listings from the last two weeks around the browsing location (anywhere without one),
 * real photos and recency first within a distance band; never the user's own or blocked users'.
 */
export function useNewNearYou(platform?: PlatformKey) {
  const viewer = useViewer();
  const browsing = useBrowsingLocation((s) => s.location);
  // Fixed per mount (to the day), so the query key stays stable while the screen is open.
  const [since] = useState(() => (Math.floor(Date.now() / DAY_MS) - NEW_LISTING_DAYS) * DAY_MS);
  const search = useListingSearch({
    query: '',
    filters: {
      ...(platform ? { playableOn: [platform] } : {}),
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
 * What Home shows from the listings around: new ones nearby, bargains, and which genres there are. From **two**
 * searches however many rows and consoles there are, split on the phone: a search per row or per tap on a console
 * would use up Algolia's monthly allowance many times as fast (docs/COSTS.md). A game shows once: `shown` are
 * already higher up, and more copies of it are counted on its card. After a pull `deal` picks others. `around` is
 * `null` while loading; a failed search shows nothing.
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
  const loaded = [
    ...(fresh.search.status === 'ready' ? fresh.search.hits : []),
    ...(pool.status === 'ready' ? pool.hits : []),
  ];
  const source = {
    reload: () => Promise.all([fresh.search.reload(), pool.reload()]),
    /** All that could be shown. */
    known: loaded.map((hit) => hit.objectID),
    /** `tiles` and the other copies of their games. */
    copiesOf: (tiles: readonly ListingTileData[]) => {
      const games = new Set(tiles.map(gameKey));
      return loaded.filter((hit) => games.has(gameKey(hit))).map((hit) => hit.objectID);
    },
  };
  if (pending || pool.status === 'loading' || fresh.search.status === 'loading')
    return { around: null, ...source };

  const language = currentLanguage();
  const fits = (hit: ListingRecord) =>
    platform === null || hit.platform === platform || (hit.playsOn ?? []).includes(platform);
  const around = pool.status === 'ready' ? pool.hits.filter(fits) : [];
  const near = (hit: ListingRecord) => !browsing || distanceKm(browsing, hit._geoloc) <= radiusKm;
  // The newest nearby first, then others the bigger search found (a chosen console may leave few of the first).
  const latest = [
    ...(fresh.search.status === 'ready' ? fresh.search.hits.filter(fits) : []),
    ...around.filter((hit) => hit.createdAtMs > since && near(hit)),
  ];
  const used = new Set(shown);
  // Copies of the same game for the same console share one card: the nearest, with how many there are.
  const games = new Set<string>();
  const copies = new Map<string, Set<string>>();
  for (const hit of [...latest, ...around]) {
    const key = gameKey(hit);
    copies.set(key, (copies.get(key) ?? new Set()).add(hit.objectID));
  }
  const take = (hits: readonly ListingRecord[], max: number) => {
    const taken: ListingTileData[] = [];
    for (const hit of dealt(hits, deal, (h) => h.objectID)) {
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
  // Bargains choose first: otherwise the row above takes them all while there are few listings.
  const bargains = take(around.filter(isBargain), BARGAINS_SHOWN);
  return {
    around: {
      latest: take(latest, SHELF_SIZE),
      bargains,
      genres: GENRE_KEYS.filter((genre) => around.some((hit) => hit.genres.includes(genre))),
    },
    ...source,
  };
}
