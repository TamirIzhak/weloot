import { alsoPlaysOn, PLAYS_OLDER } from './consoles';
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

/**
 * The one game the text means, or null when several fit ("rio": Rio, Riot, …), so the app never picks one for the
 * person. Special editions of the same game don't count as others. `ranked` comes from `rankGames`.
 */
export function meantGame<T extends { title: string }>(
  ranked: readonly T[],
  query: string,
): T | null {
  const wanted = plain(query);
  const words = wanted.split(' ');
  // Titles with every typed word (or its start). Without any, a match on another name or with a typo.
  const literal = ranked.filter(({ title }) => {
    const name = plain(title).split(' ');
    return words.every((word) => name.some((part) => part.startsWith(word)));
  });
  const fits = literal.length > 0 ? literal : ranked;
  const best = fits[0];
  if (!best) return null;
  const name = plain(best.title);
  if (name === wanted) return best;
  return fits.every(({ title }) => plain(title) === name || plain(title).startsWith(`${name} `))
    ? best
    : null;
}

/** The titles that contain every typed word, also inside a word ("rio" in "Mario Kart"). */
export function titlesContaining(titles: readonly string[], query: string): string[] {
  const words = plain(query).split(' ').filter(Boolean);
  if (words.length === 0) return [];
  return titles.filter((title) => words.every((word) => plain(title).includes(word)));
}

/** Letters to change, add or drop to turn one word into the other. */
function editDistance(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) {
      const swap = (row[j - 1] ?? 0) + (a[i - 1] === b[j - 1] ? 0 : 1);
      next.push(Math.min(swap, (row[j] ?? 0) + 1, (next[j - 1] ?? 0) + 1));
    }
    row = next;
  }
  return row[b.length] ?? 0;
}

/**
 * Titles near enough to the text to ask "did you mean", closest first: at least half of the typed words are in the
 * title, whole, started or with a small typo. One shared word in a longer text isn't enough.
 */
export function closeTitles(titles: readonly string[], query: string): string[] {
  const words = plain(query).split(' ').filter(Boolean);
  if (words.length === 0) return [];
  const typos = (word: string) => (word.length >= 8 ? 2 : word.length >= 4 ? 1 : 0);
  /** 1 for the word itself or its start, less for a typo, 0 for another word. */
  const near = (word: string, part: string) => {
    if (word === part || (word.length >= 3 && part.startsWith(word))) return 1;
    return part.length >= 3 && editDistance(word, part) <= typos(word) ? 0.75 : 0;
  };
  return titles
    .map((title) => {
      const parts = plain(title).split(' ');
      const fits = words.map((word) => Math.max(...parts.map((part) => near(word, part))));
      return {
        title,
        share: fits.reduce((sum, fit) => sum + fit, 0) / words.length,
        real: words.some((word, i) => word.length >= 3 && (fits[i] ?? 0) > 0),
      };
    })
    .filter(({ share, real }) => real && share >= 0.5)
    .sort((a, b) => b.share - a.share)
    .map(({ title }) => title);
}

/** What a search was about, to put similar games first among the ones it didn't ask for. */
export type SearchTaste = {
  genres: readonly string[];
  platforms: readonly PlatformKey[];
};

/**
 * Listings that weren't searched for, the more similar ones first (shared genre, then console), otherwise in the order
 * given (nearest first). Sorted `page` by `page`, so loading more never moves what's already on screen.
 */
export function bySimilarity(
  hits: readonly ListingRecord[],
  taste: SearchTaste,
  page: number,
): ListingRecord[] {
  const score = (hit: ListingRecord) =>
    (hit.genres.some((genre) => taste.genres.includes(genre)) ? 2 : 0) +
    ([hit.platform, ...(hit.playsOn ?? [])].some((key) => taste.platforms.includes(key)) ? 1 : 0);
  const sorted: ListingRecord[] = [];
  for (let i = 0; i < hits.length; i += page)
    sorted.push(...hits.slice(i, i + page).sort((a, b) => score(b) - score(a)));
  return sorted;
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
  /** Other consoles this copy plays on. */
  playsOn: z.array(z.enum(PLATFORM_KEYS as [PlatformKey, ...PlatformKey[]])).optional(),
  coverImageId: z.string().optional(),
  genres: z.array(z.string()).default([]),
  condition: z.enum(CONDITIONS),
  isForTrade: z.boolean(),
  isForSale: z.boolean(),
  askingPriceAgorot: z.number().int().optional(),
  hasPhotos: z.boolean(),
  /** The owner's first photo in Storage: cards show it instead of the cover. */
  photoPath: z.string().optional(),
  /** All of them in order, when there's more than one: cards swipe through them. */
  photoPaths: z.array(z.string()).optional(),
  areaName: z.string().min(1),
  cityId: z.string().optional(),
  _geoloc: z.object({ lat: z.number(), lng: z.number() }),
  createdAtMs: z.number().int(),
});
export type ListingRecord = z.infer<typeof listingRecordSchema>;

/** The search record of a listing, or null when it shouldn't be searchable (anything but `active`). */
export function toListingRecord(id: string, listing: ListingDoc): ListingRecord | null {
  if (listing.status !== 'active') return null;
  const others = alsoPlaysOn(listing);
  return {
    objectID: id,
    userId: listing.userId,
    igdbGameId: listing.igdbGameId,
    gameTitle: listing.gameTitle,
    platform: listing.platform,
    ...(others.length > 0 ? { playsOn: others } : {}),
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
    ...(listing.photoPaths.length > 1 ? { photoPaths: listing.photoPaths } : {}),
    areaName: listing.location.areaName,
    ...(listing.location.cityId ? { cityId: listing.location.cityId } : {}),
    _geoloc: { lat: listing.location.lat, lng: listing.location.lng },
    createdAtMs: listing.createdAt.toMillis(),
  };
}

/** Search tab filters (PRD W4). A price range only matches listings for sale (trade-only ones have no price). */
export type ListingFilters = {
  /** Made for any of these consoles. */
  platforms?: readonly PlatformKey[];
  /** Plays on any of these consoles, whichever it was made for. */
  playableOn?: readonly PlatformKey[];
  /** Any of these genres. */
  genres?: readonly GenreKey[];
  /** Only these catalog games (the searcher's want list). */
  gameIds?: readonly number[];
  /** Only these exact titles. */
  titles?: readonly string[];
  /** Only these people's listings. */
  userIds?: readonly string[];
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
  const anyOf = (field: string, values: readonly (string | number)[] = []) => {
    if (values.length === 0) return;
    const any = values.map((value) => `${field}:${value}`).join(' OR ');
    parts.push(values.length > 1 ? `(${any})` : any);
  };
  anyOf('platform', filters.platforms);
  const playable = filters.playableOn ?? [];
  if (playable.length > 0) {
    const any = playable.flatMap((key) =>
      // Only these take another console's copies.
      PLAYS_OLDER[key] || key === 'xbox_one'
        ? [`platform:${key}`, `playsOn:${key}`]
        : [`platform:${key}`],
    );
    parts.push(any.length > 1 ? `(${any.join(' OR ')})` : any.join(''));
  }
  anyOf('genres', filters.genres);
  anyOf('igdbGameId', filters.gameIds);
  anyOf('gameTitle', (filters.titles ?? []).map(quoted));
  anyOf('userId', (filters.userIds ?? []).map(quoted));
  const partners = filters.swapWithUserIds ?? [];
  anyOf('userId', partners.map(quoted));
  if (filters.withPhotos) parts.push('hasPhotos:true');
  if (filters.mode === 'trade' || partners.length > 0) parts.push('isForTrade:true');
  const priced = filters.minPriceAgorot !== undefined || filters.maxPriceAgorot !== undefined;
  if (filters.mode === 'sale' || priced) parts.push('isForSale:true');
  if (priced) {
    const min = filters.minPriceAgorot ?? 0;
    const max = filters.maxPriceAgorot ?? Number.MAX_SAFE_INTEGER;
    parts.push(`askingPriceAgorot:${min} TO ${max}`);
  }
  anyOf('condition', filters.conditions);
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

/** A new order after the user asked for other games: what was just on screen and what was known before. */
export type Deal = { seed: number; seen: ReadonlySet<string>; known: ReadonlySet<string> };

/** Mixes `text` into a number that looks random, the same each time. */
function scramble(text: string): number {
  let hash = 2166136261;
  for (const char of text) hash = Math.imul(hash ^ (char.codePointAt(0) ?? 0), 16777619);
  hash = Math.imul(hash ^ (hash >>> 15), 2246822507);
  return (hash ^ (hash >>> 13)) >>> 0;
}

/**
 * The items in the order of a deal: ones that are new since, then ones that weren't on screen, then the rest, each
 * shuffled. `group` keeps what has to stay in order (e.g. nearer ones first). Ordered `page` by `page`, so loading more
 * never moves what's already on screen. Without a deal nothing moves.
 */
export function dealt<T>(
  items: readonly T[],
  deal: Deal | null,
  id: (item: T) => string,
  { page = Infinity, group = () => 0 }: { page?: number; group?: (item: T) => number } = {},
): T[] {
  if (!deal) return [...items];
  const placed = items.map((item, i) => {
    const key = id(item);
    return {
      item,
      order: [
        page === Infinity ? 0 : Math.floor(i / page),
        group(item),
        !deal.known.has(key) ? 0 : !deal.seen.has(key) ? 1 : 2,
        scramble(`${deal.seed}:${key}`),
      ],
    };
  });
  return placed
    .sort((a, b) => a.order.map((n, i) => n - (b.order[i] ?? 0)).find((d) => d !== 0) ?? 0)
    .map(({ item }) => item);
}
