import { z } from 'zod';

import { CONDITIONS, PLATFORM_KEYS, type Condition, type PlatformKey } from './enums';
import type { GenreKey } from './genres';
import type { Game, ListingDoc } from './schemas';

// Algolia indexes (PRD §5.2): written only by Cloud Functions, searched by the app with the search-only key.

export const SEARCH_INDEXES = { games: 'games', listings: 'listings' } as const;

/** A `games` index record: what game search shows and filters on. */
export const gameRecordSchema = z.object({
  objectID: z.string().min(1),
  title: z.string().min(1),
  slug: z.string().min(1),
  platforms: z.array(z.enum(PLATFORM_KEYS as [PlatformKey, ...PlatformKey[]])),
  coverImageId: z.string().optional(),
  releaseYear: z.number().int().optional(),
  genres: z.array(z.string()),
  /** Searchable only: Algolia doesn't send it back (`attributesToRetrieve`), so hits come without it. */
  altNames: z.array(z.string()).default([]),
});
export type GameRecord = z.infer<typeof gameRecordSchema>;

export function toGameRecord(id: string, game: Game): GameRecord {
  return {
    objectID: id,
    title: game.title,
    slug: game.slug,
    platforms: game.platforms,
    ...(game.coverImageId ? { coverImageId: game.coverImageId } : {}),
    ...(game.releaseDate
      ? { releaseYear: new Date(game.releaseDate.toMillis()).getUTCFullYear() }
      : {}),
    genres: game.genres,
    altNames: game.altNames,
  };
}

const plain = (title: string) =>
  title
    .normalize('NFD')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
const EDITION = /\b(edition|bundle|collection|set|pack)\b/;

/**
 * Catalog hits with the exact title first, then other games, then special editions ("Collector's Edition"), each in
 * Algolia's order. Algolia puts newer games first among titles with the same words, which buries the game itself.
 */
export function rankGames<T extends { title: string }>(hits: readonly T[], query: string): T[] {
  const wanted = plain(query);
  const rank = (title: string) => {
    const name = plain(title);
    if (name === wanted) return 0;
    return EDITION.test(name) && !EDITION.test(wanted) ? 2 : 1;
  };
  return [...hits].sort((a, b) => rank(a.title) - rank(b.title));
}

/** Algolia filter for one platform, e.g. `platforms:ps5`. */
export function platformFilter(platform: PlatformKey): string {
  return `platforms:${platform}`;
}

/**
 * A `listings` index record (PRD §5.2): only `active` listings, located at area level (the listing's area point,
 * never an address). `createdAtMs` and `hasPhotos` drive ranking.
 */
export const listingRecordSchema = z.object({
  objectID: z.string().min(1),
  userId: z.string().min(1),
  igdbGameId: z.number().int().positive(),
  gameTitle: z.string().min(1),
  platform: z.enum(PLATFORM_KEYS as [PlatformKey, ...PlatformKey[]]),
  coverImageId: z.string().optional(),
  genres: z.array(z.string()).default([]),
  condition: z.enum(CONDITIONS),
  isForTrade: z.boolean(),
  isForSale: z.boolean(),
  askingPriceAgorot: z.number().int().optional(),
  hasPhotos: z.boolean(),
  /** The owner's first photo in Storage: cards show it instead of the cover. */
  photoPath: z.string().optional(),
  areaName: z.string().min(1),
  cityId: z.string().optional(),
  _geoloc: z.object({ lat: z.number(), lng: z.number() }),
  createdAtMs: z.number().int(),
});
export type ListingRecord = z.infer<typeof listingRecordSchema>;

/** The search record of a listing, or null when it shouldn't be searchable (anything but `active`). */
export function toListingRecord(id: string, listing: ListingDoc): ListingRecord | null {
  if (listing.status !== 'active') return null;
  return {
    objectID: id,
    userId: listing.userId,
    igdbGameId: listing.igdbGameId,
    gameTitle: listing.gameTitle,
    platform: listing.platform,
    ...(listing.coverImageId ? { coverImageId: listing.coverImageId } : {}),
    genres: listing.genres,
    condition: listing.condition,
    isForTrade: listing.isForTrade,
    isForSale: listing.isForSale,
    ...(listing.askingPriceAgorot !== undefined
      ? { askingPriceAgorot: listing.askingPriceAgorot }
      : {}),
    hasPhotos: listing.hasPhotos,
    ...(listing.photoPaths[0] ? { photoPath: listing.photoPaths[0] } : {}),
    areaName: listing.location.areaName,
    ...(listing.location.cityId ? { cityId: listing.location.cityId } : {}),
    _geoloc: { lat: listing.location.lat, lng: listing.location.lng },
    createdAtMs: listing.createdAt.toMillis(),
  };
}

/** Search tab filters (PRD W4). A price range only matches listings for sale (trade-only ones have no price). */
export type ListingFilters = {
  platform?: PlatformKey;
  genre?: GenreKey;
  /** Only these catalog games (the searcher's want list). */
  gameIds?: readonly number[];
  /** Only these people's games to trade: they want a game of the searcher's. */
  swapWithUserIds?: readonly string[];
  /** Only listings with real photos. */
  withPhotos?: boolean;
  /** Trade only, sale only, or either. */
  mode?: 'trade' | 'sale';
  conditions?: readonly Condition[];
  minPriceAgorot?: number;
  maxPriceAgorot?: number;
  /** Only listings published after this time (Home "New near you"). */
  listedAfterMs?: number;
  /** The searcher's own and blocked users' listings never show. */
  excludeUserIds?: readonly string[];
};

/** Most users excluded by ID in one query (Algolia limits filter length; block lists are short). */
export const MAX_EXCLUDED_USERS = 100;

/** User IDs are free-form strings to Algolia's filter parser. */
const quoted = (uid: string) => `"${uid.replace(/["\\]/g, '')}"`;

/** Most people the "can be swapped for my game" filter looks at, for the same reason. */
export const MAX_SWAP_PARTNERS = 50;

/** Algolia `filters` string for listing search, e.g. `platform:ps5 AND isForTrade:true AND NOT userId:u1`. */
export function listingFilters(filters: ListingFilters): string {
  const parts: string[] = [];
  if (filters.platform) parts.push(`platform:${filters.platform}`);
  if (filters.genre) parts.push(`genres:${filters.genre}`);
  if (filters.gameIds && filters.gameIds.length > 0) {
    const any = filters.gameIds.map((id) => `igdbGameId:${id}`).join(' OR ');
    parts.push(filters.gameIds.length > 1 ? `(${any})` : any);
  }
  const partners = filters.swapWithUserIds ?? [];
  if (partners.length > 0) {
    const any = partners.map((uid) => `userId:${quoted(uid)}`).join(' OR ');
    parts.push(partners.length > 1 ? `(${any})` : any);
  }
  if (filters.withPhotos) parts.push('hasPhotos:true');
  if (filters.mode === 'trade' || partners.length > 0) parts.push('isForTrade:true');
  const priced = filters.minPriceAgorot !== undefined || filters.maxPriceAgorot !== undefined;
  if (filters.mode === 'sale' || priced) parts.push('isForSale:true');
  if (priced) {
    const min = filters.minPriceAgorot ?? 0;
    const max = filters.maxPriceAgorot ?? Number.MAX_SAFE_INTEGER;
    parts.push(`askingPriceAgorot:${min} TO ${max}`);
  }
  if (filters.conditions && filters.conditions.length > 0) {
    const any = filters.conditions.map((c) => `condition:${c}`).join(' OR ');
    parts.push(filters.conditions.length > 1 ? `(${any})` : any);
  }
  if (filters.listedAfterMs !== undefined)
    parts.push(`createdAtMs > ${Math.floor(filters.listedAfterMs)}`);
  for (const uid of (filters.excludeUserIds ?? []).slice(0, MAX_EXCLUDED_USERS)) {
    parts.push(`NOT userId:${quoted(uid)}`);
  }
  return parts.join(' AND ');
}

/** How search results are ordered: nearest (with a location; otherwise photos and newest first), newest or cheapest. */
export type ListingSort = 'near' | 'new' | 'price';

/**
 * Puts listings in the chosen order. Done here rather than by Algolia, whose other orders need copies of the index
 * that count against the free plan. Listings without a price come last by price.
 */
export function sortListings(hits: readonly ListingRecord[], sort: ListingSort): ListingRecord[] {
  const price = (l: ListingRecord) => l.askingPriceAgorot ?? Number.MAX_SAFE_INTEGER;
  if (sort === 'new') return [...hits].sort((a, b) => b.createdAtMs - a.createdAtMs);
  if (sort === 'price') return [...hits].sort((a, b) => price(a) - price(b));
  return [...hits];
}
